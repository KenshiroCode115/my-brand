import { v4 as uuidv4 } from 'uuid';
import { query } from '../db/postgres.js';
import { generateQuestions } from './QuestionGenerator.js';
import { validateBatch } from './QuestionValidator.js';

const INITIAL_BATCH_SIZE = 30;
const TOP_UP_BATCH_SIZE = 20;
const LOW_POOL_THRESHOLD = 20;
const TOP_UP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * QuestionPool — maintains a pool of ready-to-use questions.
 *
 * Questions are loaded from PostgreSQL on startup and generated via AI when low.
 * Used questions are removed from the pool to avoid repetition within a session.
 */
export class QuestionPool {
  constructor() {
    /** @type {object[]} In-memory question pool */
    this.pool = [];
    this._topUpTimer = null;
    this._topUpInProgress = false;
  }

  /**
   * Initialise the pool: load from DB, generate more if needed.
   * Must be awaited before the server starts accepting games.
   */
  async init() {
    console.log('[QuestionPool] Initialising...');

    // Load non-quarantined questions from DB
    await this._loadFromDb();

    // If pool is still low, generate initial batch
    if (this.pool.length < INITIAL_BATCH_SIZE) {
      const needed = INITIAL_BATCH_SIZE - this.pool.length;
      console.log(`[QuestionPool] Generating ${needed} questions to fill initial pool...`);
      await this._generateAndStore(needed);
    }

    console.log(`[QuestionPool] Ready with ${this.pool.length} questions.`);

    // Start background top-up
    this._startTopUpLoop();
  }

  /**
   * Get `count` questions from the pool.
   * Removes returned questions to prevent reuse in the same game.
   *
   * @param {number} count
   * @param {{ difficulty?: string }} settings
   * @returns {object[]}
   */
  async getQuestions(count, settings = {}) {
    const { difficulty = 'mixed' } = settings;

    let candidates;
    if (difficulty === 'mixed') {
      candidates = this.pool.filter((q) => !q.quarantined);
    } else {
      candidates = this.pool.filter((q) => !q.quarantined && q.difficulty === difficulty);
      // Fall back to any difficulty if not enough
      if (candidates.length < count) {
        candidates = this.pool.filter((q) => !q.quarantined);
      }
    }

    // If still not enough, try generating on-demand
    if (candidates.length < count) {
      console.warn(`[QuestionPool] Pool low (${candidates.length}), generating on-demand...`);
      await this._generateAndStore(Math.max(TOP_UP_BATCH_SIZE, count - candidates.length + 5));
      candidates = this.pool.filter((q) => !q.quarantined);
    }

    // Pick up to `count` questions and remove from pool
    const selected = candidates.slice(0, count);
    const selectedIds = new Set(selected.map((q) => q.id));
    this.pool = this.pool.filter((q) => !selectedIds.has(q.id));

    return selected;
  }

  /**
   * Increment the reported count for a question.
   * Quarantine it if it reaches 3 reports.
   *
   * @param {string} questionId
   */
  async reportQuestion(questionId) {
    try {
      const { rows } = await query(
        `UPDATE question_pool
         SET reported_count = reported_count + 1,
             quarantined = (reported_count + 1 >= 3)
         WHERE id = $1
         RETURNING reported_count, quarantined`,
        [questionId]
      );

      if (rows.length) {
        const { reported_count, quarantined } = rows[0];
        // Remove from in-memory pool if quarantined
        if (quarantined) {
          this.pool = this.pool.filter((q) => q.id !== questionId);
          console.warn(`[QuestionPool] Question ${questionId} quarantined after ${reported_count} reports.`);
        }
      }
    } catch (err) {
      console.error('[QuestionPool] reportQuestion error:', err.message);
    }
  }

  /** Manually trigger a pool top-up. */
  async topUp() {
    if (this._topUpInProgress) return;
    this._topUpInProgress = true;
    try {
      await this._generateAndStore(TOP_UP_BATCH_SIZE);
    } finally {
      this._topUpInProgress = false;
    }
  }

  /** Current pool size. */
  size() {
    return this.pool.length;
  }

  // ─── Internal ──────────────────────────────────────────────────────────────

  async _loadFromDb() {
    try {
      const { rows } = await query(
        `SELECT
           id, type, prompt, options, answer, accepted, difficulty,
           category, image_url, image_attribution, subject,
           reported_count, quarantined
         FROM question_pool
         WHERE quarantined = FALSE
         ORDER BY created_at ASC
         LIMIT 500`,
        []
      );

      const loaded = rows.map((r) => ({
        id: r.id,
        type: r.type,
        prompt: r.prompt,
        options: r.options || [],
        answer: r.answer,
        accepted: r.accepted || [],
        difficulty: r.difficulty,
        category: r.category || 'General',
        imageUrl: r.image_url || null,
        imageAttribution: r.image_attribution || null,
        subject: r.subject || null,
        quarantined: r.quarantined,
      }));

      // Merge without duplicates
      const existingIds = new Set(this.pool.map((q) => q.id));
      const novel = loaded.filter((q) => !existingIds.has(q.id));
      this.pool.push(...novel);

      console.log(`[QuestionPool] Loaded ${novel.length} questions from DB (pool: ${this.pool.length}).`);
    } catch (err) {
      console.error('[QuestionPool] _loadFromDb error:', err.message);
    }
  }

  async _generateAndStore(count) {
    const defaultSettings = {
      difficulty: 'mixed',
      typeWeights: { multiple_choice: 0.4, image_id: 0.3, typed: 0.3 },
    };

    try {
      const generated = await generateQuestions(count, defaultSettings);
      if (!generated.length) {
        console.warn('[QuestionPool] AI generation returned 0 questions.');
        return;
      }

      const stored = await this._storeInDb(generated);
      this.pool.push(...stored);
      console.log(
        `[QuestionPool] Generated and stored ${stored.length} questions (pool: ${this.pool.length}).`
      );
    } catch (err) {
      console.error('[QuestionPool] _generateAndStore error:', err.message);
    }
  }

  /**
   * Persist an array of generated questions to PostgreSQL.
   * @param {object[]} questions
   * @returns {Promise<object[]>} questions with DB-assigned or pre-assigned IDs
   */
  async _storeInDb(questions) {
    const stored = [];
    for (const q of questions) {
      try {
        const id = q.id || uuidv4();
        await query(
          `INSERT INTO question_pool
             (id, type, prompt, options, answer, accepted, difficulty, category,
              image_url, image_attribution, subject)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (id) DO NOTHING`,
          [
            id,
            q.type,
            q.prompt,
            JSON.stringify(q.options || []),
            q.answer,
            JSON.stringify(q.accepted || []),
            q.difficulty,
            q.category || 'General',
            q.imageUrl || null,
            q.imageAttribution || null,
            q.subject || null,
          ]
        );
        stored.push({ ...q, id });
      } catch (err) {
        console.warn(`[QuestionPool] Failed to store question "${q.prompt?.slice(0, 40)}":`, err.message);
      }
    }
    return stored;
  }

  _startTopUpLoop() {
    this._topUpTimer = setInterval(async () => {
      if (this.pool.length < LOW_POOL_THRESHOLD) {
        console.log(`[QuestionPool] Pool below threshold (${this.pool.length}), topping up...`);
        await this.topUp();
      }
    }, TOP_UP_INTERVAL_MS);

    // Don't block Node.js exit
    if (this._topUpTimer.unref) {
      this._topUpTimer.unref();
    }
  }
}
