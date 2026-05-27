import { EventEmitter } from 'events';
import { computeScores } from './Scorer.js';

/**
 * GameEngine — per-room state machine.
 *
 * State transitions:
 *   WAITING → COUNTDOWN → QUESTION → REVEAL → LEADERBOARD → (repeat N) → FINISHED
 */

const STATES = {
  WAITING: 'WAITING',
  COUNTDOWN: 'COUNTDOWN',
  QUESTION: 'QUESTION',
  REVEAL: 'REVEAL',
  LEADERBOARD: 'LEADERBOARD',
  FINISHED: 'FINISHED',
  CANCELLED: 'CANCELLED',
};

const COUNTDOWN_SECONDS = 3;
const REVEAL_DELAY_MS = 1500;   // pause before leaderboard
const LEADERBOARD_DELAY_MS = 4000; // pause before next question

export class GameEngine extends EventEmitter {
  /**
   * @param {string}   roomCode
   * @param {Array}    questions   Pre-fetched question objects
   * @param {Array}    players     Initial player list (shallow copies)
   * @param {object}   settings    Room settings (timeLimit, etc.)
   * @param {import('socket.io').Server} io
   */
  constructor(roomCode, questions, players, settings, io) {
    super();
    this.roomCode = roomCode;
    this.questions = questions;
    this.settings = settings;
    this.io = io;

    // Keyed by playerId for O(1) lookup
    this.players = new Map();
    for (const p of players) {
      this.players.set(p.id, {
        id: p.id,
        socketId: p.socketId,
        username: p.username,
        displayName: p.displayName,
        score: 0,
        streak: 0,
        prevRank: null,
        ready: p.ready || false,
        isHost: p.isHost || false,
        active: true,
      });
    }

    this.state = STATES.WAITING;
    this.currentQuestionIndex = -1;
    this.answers = new Map();   // playerId → { answer, timeMs, correct, skipped }
    this.questionStartTime = null;
    this._questionTimer = null;
    this._pendingTimer = null;
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /** Kick off the game with a 3-second countdown. */
  async start() {
    if (this.state !== STATES.WAITING) return;
    this.state = STATES.COUNTDOWN;

    // Countdown
    for (let s = COUNTDOWN_SECONDS; s > 0; s--) {
      this._emit('game:countdown', { seconds: s });
      await this._sleep(1000);
      if (this.state === STATES.CANCELLED) return;
    }

    this._emit('game:started', {});
    this._advanceToNextQuestion();
  }

  /**
   * Record a player's answer.
   * @param {string} playerId
   * @param {string} questionId
   * @param {string} answer
   */
  submitAnswer(playerId, questionId, answer) {
    if (this.state !== STATES.QUESTION) return;
    const question = this.questions[this.currentQuestionIndex];
    if (!question || question.id !== questionId) return;
    if (this.answers.has(playerId)) return; // already answered

    const timeMs = Date.now() - this.questionStartTime;
    const correct = this._checkAnswer(question, answer);

    this.answers.set(playerId, { answer, timeMs, correct, skipped: false });

    // Notify all: someone answered (count only, no identity)
    const answered = this.answers.size;
    const total = this._activePlayers().length;
    this._emit('question:answered', { answeredCount: answered, totalCount: total });

    // Advance if everyone active has answered
    if (answered >= total) {
      this._clearTimer();
      this._endQuestion();
    }
  }

  /**
   * Skip the current question (used for typed questions).
   * @param {string} playerId
   * @param {string} questionId
   */
  skipQuestion(playerId, questionId) {
    if (this.state !== STATES.QUESTION) return;
    const question = this.questions[this.currentQuestionIndex];
    if (!question || question.id !== questionId) return;
    if (this.answers.has(playerId)) return;

    const timeMs = Date.now() - this.questionStartTime;
    this.answers.set(playerId, { answer: null, timeMs, correct: false, skipped: true });

    const answered = this.answers.size;
    const total = this._activePlayers().length;
    this._emit('question:answered', { answeredCount: answered, totalCount: total });

    if (answered >= total) {
      this._clearTimer();
      this._endQuestion();
    }
  }

  /** Add a player mid-game (e.g. reconnect or late join in waiting state). */
  addPlayer(player) {
    if (!this.players.has(player.id)) {
      this.players.set(player.id, {
        id: player.id,
        socketId: player.socketId,
        username: player.username,
        displayName: player.displayName,
        score: 0,
        streak: 0,
        prevRank: null,
        ready: false,
        isHost: false,
        active: true,
      });
    } else {
      // Reconnecting — update socketId and mark active
      const p = this.players.get(player.id);
      p.socketId = player.socketId;
      p.active = true;
    }
  }

  /** Remove a player (disconnect). */
  removePlayer(playerId) {
    const p = this.players.get(playerId);
    if (!p) return;
    p.active = false;

    // If mid-question and everyone remaining already answered, end question
    if (this.state === STATES.QUESTION) {
      const answered = this.answers.size;
      const total = this._activePlayers().length;
      if (total === 0 || answered >= total) {
        this._clearTimer();
        this._endQuestion();
      }

      // Cancel game if fewer than 2 active players
      if (this._activePlayers().length < 2) {
        this._cancelGame('Not enough players to continue.');
        return;
      }
    }
  }

  /** Return serialisable snapshot for reconnecting clients. */
  getState() {
    const question = this.questions[this.currentQuestionIndex] || null;
    return {
      state: this.state,
      questionIndex: this.currentQuestionIndex,
      totalQuestions: this.questions.length,
      currentQuestion: question ? this._sanitiseQuestion(question) : null,
      players: Array.from(this.players.values()).map((p) => ({
        id: p.id,
        username: p.username,
        displayName: p.displayName,
        score: p.score,
        streak: p.streak,
        isHost: p.isHost,
      })),
    };
  }

  // ─── Internal flow ──────────────────────────────────────────────────────────

  _advanceToNextQuestion() {
    if (this.state === STATES.CANCELLED) return;
    this.currentQuestionIndex++;

    if (this.currentQuestionIndex >= this.questions.length) {
      this._finishGame();
      return;
    }

    this.answers.clear();
    this.state = STATES.QUESTION;
    this.questionStartTime = Date.now();

    const question = this.questions[this.currentQuestionIndex];
    this._emit('question:new', {
      ...this._sanitiseQuestion(question),
      questionNumber: this.currentQuestionIndex + 1,
      totalQuestions: this.questions.length,
    });

    // Timer — fire when time limit expires
    const timeLimit = question.timeLimit || this.settings.timeLimit || 20000;
    this._questionTimer = setTimeout(() => {
      this._endQuestion();
    }, timeLimit);
  }

  _endQuestion() {
    if (this.state !== STATES.QUESTION) return;
    this.state = STATES.REVEAL;
    this._clearTimer();

    const question = this.questions[this.currentQuestionIndex];

    // Build answer list for scorer (include active non-answerers as wrong)
    const allAnswers = [];
    for (const [playerId, p] of this.players) {
      if (!p.active) continue;
      const recorded = this.answers.get(playerId);
      if (recorded) {
        allAnswers.push({ playerId, timeMs: recorded.timeMs, correct: recorded.correct });
      } else {
        // No answer — treat as wrong, timeMs = question time limit
        allAnswers.push({ playerId, timeMs: this.settings.timeLimit || 20000, correct: false });
      }
    }

    const scoreMap = computeScores(allAnswers);

    // Update player totals and streaks
    const prevRanks = this._computeRanks();

    for (const [playerId, pointsEarned] of scoreMap) {
      const p = this.players.get(playerId);
      if (!p) continue;
      p.prevRank = prevRanks.get(playerId) || null;
      p.score += pointsEarned;

      const recorded = this.answers.get(playerId);
      const correct = recorded ? recorded.correct : false;
      if (correct) {
        p.streak = (p.streak || 0) + 1;
        if (p.streak > (p.bestStreak || 0)) p.bestStreak = p.streak;
      } else {
        p.streak = 0;
      }
    }

    // Emit personalised reveal to each player
    for (const [playerId, p] of this.players) {
      if (!p.active) continue;
      const recorded = this.answers.get(playerId);
      const correct = recorded ? recorded.correct : false;
      const timeMs = recorded ? recorded.timeMs : null;
      const pointsEarned = scoreMap.get(playerId) || 0;

      const socket = this.io.sockets.sockets.get(p.socketId);
      if (socket) {
        socket.emit('question:reveal', {
          correctAnswer: question.answer,
          yourScore: p.score,
          pointsEarned,
          timeMs,
          correct,
        });
      }
    }

    // After REVEAL_DELAY_MS, show leaderboard to all
    this._pendingTimer = setTimeout(() => {
      this._showLeaderboard();
    }, REVEAL_DELAY_MS);
  }

  _showLeaderboard() {
    if (this.state === STATES.CANCELLED) return;
    this.state = STATES.LEADERBOARD;

    const ranked = this._computeRankedPlayers();
    this._emit('leaderboard:show', {
      players: ranked,
      questionNumber: this.currentQuestionIndex + 1,
    });

    this._pendingTimer = setTimeout(() => {
      this._advanceToNextQuestion();
    }, LEADERBOARD_DELAY_MS);
  }

  _finishGame() {
    if (this.state === STATES.CANCELLED) return;
    this.state = STATES.FINISHED;

    const ranked = this._computeRankedPlayers();
    this._emit('game:finished', {
      players: ranked.map((p) => ({
        id: p.id,
        username: p.username,
        displayName: p.displayName,
        score: p.score,
        rank: p.rank,
        gamesPlayed: p.gamesPlayed || 0,
      })),
    });

    this.emit('finished', ranked);
  }

  _cancelGame(reason) {
    this.state = STATES.CANCELLED;
    this._clearTimer();
    if (this._pendingTimer) {
      clearTimeout(this._pendingTimer);
      this._pendingTimer = null;
    }
    this._emit('game:cancelled', { reason });
    this.emit('cancelled', reason);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  _activePlayers() {
    return Array.from(this.players.values()).filter((p) => p.active);
  }

  _computeRanks() {
    const active = this._activePlayers()
      .slice()
      .sort((a, b) => b.score - a.score);
    const rankMap = new Map();
    active.forEach((p, i) => rankMap.set(p.id, i + 1));
    return rankMap;
  }

  _computeRankedPlayers() {
    const active = this._activePlayers()
      .slice()
      .sort((a, b) => b.score - a.score);
    return active.map((p, i) => ({
      id: p.id,
      username: p.username,
      displayName: p.displayName,
      score: p.score,
      rank: i + 1,
      prevRank: p.prevRank,
      streak: p.streak,
      pointsEarned: 0, // caller can override
    }));
  }

  _checkAnswer(question, answer) {
    if (!answer || answer.trim() === '') return false;
    const normalise = (s) => String(s).toLowerCase().trim();
    const userAnswer = normalise(answer);

    if (question.type === 'multiple_choice' || question.type === 'image_id') {
      return normalise(question.answer) === userAnswer;
    }

    // typed — check answer and any accepted aliases
    if (normalise(question.answer) === userAnswer) return true;
    if (Array.isArray(question.accepted)) {
      return question.accepted.some((a) => normalise(a) === userAnswer);
    }
    return false;
  }

  /** Strip the answer from a question before sending to client. */
  _sanitiseQuestion(q) {
    const { answer: _a, accepted: _acc, ...safe } = q;
    return {
      ...safe,
      timeLimit: q.timeLimit || this.settings.timeLimit || 20000,
    };
  }

  /** Emit a socket.io event to all players in the room. */
  _emit(event, data) {
    this.io.to(this.roomCode).emit(event, data);
  }

  _clearTimer() {
    if (this._questionTimer) {
      clearTimeout(this._questionTimer);
      this._questionTimer = null;
    }
  }

  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export { STATES };
