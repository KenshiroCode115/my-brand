import { create } from 'zustand'

const initialGameState = {
  room: null,
  players: [],
  isHost: false,
  gamePhase: 'idle',
  currentQuestion: null,
  questionNumber: 0,
  totalQuestions: 7,
  countdown: null,
  myAnswer: null,
  answerLocked: false,
  answeredCount: 0,
  revealData: null,
  leaderboardData: null,
  finalResults: null,
  error: null,
}

export const useGameStore = create((set, get) => ({
  // Auth
  token: null,
  user: null,

  // Friends
  friends: [],

  // Game state
  ...initialGameState,

  // Auth actions
  setAuth(token, user) {
    set({ token, user })
  },

  clearAuth() {
    set({ token: null, user: null })
  },

  // Room actions
  setRoom(room) {
    set({ room })
  },

  setPlayers(players) {
    const { user } = get()
    const me = players.find((p) => p.id === user?.id)
    set({
      players,
      isHost: me?.isHost ?? false,
    })
  },

  // Phase actions
  setPhase(phase) {
    set({ gamePhase: phase })
  },

  // Question actions
  setCurrentQuestion(q) {
    set({
      currentQuestion: q,
      questionNumber: q.questionNumber ?? get().questionNumber,
      totalQuestions: q.totalQuestions ?? get().totalQuestions,
      myAnswer: null,
      answerLocked: false,
      answeredCount: 0,
      revealData: null,
    })
  },

  setCountdown(n) {
    set({ countdown: n })
  },

  // Answer actions
  submitAnswerLocally(answer) {
    set({ myAnswer: answer, answerLocked: true })
  },

  setAnsweredCount(count) {
    set({ answeredCount: count })
  },

  // Reveal actions
  setRevealData(data) {
    set({ revealData: data })
  },

  // Leaderboard actions
  setLeaderboardData(data) {
    set({ leaderboardData: data })
  },

  // Final results actions
  setFinalResults(data) {
    set({ finalResults: data })
  },

  // Friends actions
  setFriends(friends) {
    set({ friends })
  },

  // Error actions
  setError(msg) {
    set({ error: msg })
  },

  clearError() {
    set({ error: null })
  },

  // Reset game state (keep auth)
  resetGame() {
    set({ ...initialGameState })
  },
}))
