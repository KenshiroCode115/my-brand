/**
 * Scorer.js — QuizRush scoring engine
 *
 * Scoring rules:
 *  - Group correct answerers into 1-second-window buckets by answer time.
 *  - Top bucket alone AND >=1s ahead of next bucket's first answer: 10 pts
 *  - Top bucket tied (>1 answer within 1s of the fastest): 9 pts (no lone-leader bonus)
 *  - Each subsequent bucket: prevBucketScore - 1, minimum 1 pt
 *  - Wrong / no answer: 0 pts
 *
 * Worked example:
 *   A=3.1s → 10pts  (alone in bucket 0, next answer B at 5.0s is ≥1s away)
 *   B=5.0s → 9pts   (start of bucket 1; C=5.4s joins because 5.4 - 5.0 = 0.4 < 1.0)
 *   C=5.4s → 9pts   (same bucket as B)
 *   D=7.2s → 8pts   (bucket 2; 7.2 - 5.4 = 1.8 > 1.0, new bucket; prevScore 9 - 1 = 8)
 *   E=wrong → 0pts
 *
 * Unit-test verification (see TESTS comment block at the bottom).
 */

/**
 * Compute per-player scores for one question round.
 *
 * @param {Array<{ playerId: string, timeMs: number, correct: boolean }>} answers
 * @returns {Map<string, number>} playerId → points earned
 */
export function computeScores(answers) {
  const result = new Map();

  // Initialise everyone to 0
  for (const a of answers) {
    result.set(a.playerId, 0);
  }

  // Work only with correct answers
  const correct = answers.filter((a) => a.correct);
  if (correct.length === 0) return result;

  // Sort ascending by answer time
  correct.sort((a, b) => a.timeMs - b.timeMs);

  // Build 1-second-window buckets
  // A new bucket starts when the current answer's timeMs exceeds the FIRST
  // answer in the current bucket by ≥ 1000 ms.
  const buckets = [];
  let currentBucket = [correct[0]];
  let bucketStart = correct[0].timeMs;

  for (let i = 1; i < correct.length; i++) {
    if (correct[i].timeMs - bucketStart < 1000) {
      currentBucket.push(correct[i]);
    } else {
      buckets.push(currentBucket);
      currentBucket = [correct[i]];
      bucketStart = correct[i].timeMs;
    }
  }
  buckets.push(currentBucket);

  // Determine the score for the top bucket
  let topScore;
  if (buckets[0].length === 1) {
    // Lone leader — check gap to the next answer
    const loneTime = buckets[0][0].timeMs;
    const secondTime = buckets.length > 1 ? buckets[1][0].timeMs : Infinity;
    topScore = secondTime - loneTime >= 1000 ? 10 : 9;
  } else {
    // Multiple answers in the same 1s window — no lone-leader bonus
    topScore = 9;
  }

  // Assign scores to each bucket
  let bucketScore = topScore;
  for (const bucket of buckets) {
    for (const a of bucket) {
      result.set(a.playerId, bucketScore);
    }
    bucketScore = Math.max(1, bucketScore - 1);
  }

  return result;
}

/*
 * TESTS — Worked-example verification
 * ====================================
 *
 * import { computeScores } from './Scorer.js';
 *
 * // Test 1: Basic worked example
 * const answers = [
 *   { playerId: 'A', timeMs: 3100,  correct: true  },
 *   { playerId: 'B', timeMs: 5000,  correct: true  },
 *   { playerId: 'C', timeMs: 5400,  correct: true  },
 *   { playerId: 'D', timeMs: 7200,  correct: true  },
 *   { playerId: 'E', timeMs: 9000,  correct: false },
 * ];
 * const scores = computeScores(answers);
 * console.assert(scores.get('A') === 10, 'A should be 10');
 * console.assert(scores.get('B') === 9,  'B should be 9');
 * console.assert(scores.get('C') === 9,  'C should be 9');
 * console.assert(scores.get('D') === 8,  'D should be 8');
 * console.assert(scores.get('E') === 0,  'E should be 0');
 *
 * // Test 2: Top bucket has two fast answerers (no lone-leader bonus)
 * const answers2 = [
 *   { playerId: 'X', timeMs: 1000, correct: true },
 *   { playerId: 'Y', timeMs: 1500, correct: true },  // within 1s window
 *   { playerId: 'Z', timeMs: 3000, correct: true },  // new bucket
 * ];
 * const scores2 = computeScores(answers2);
 * console.assert(scores2.get('X') === 9, 'X should be 9 (tied top)');
 * console.assert(scores2.get('Y') === 9, 'Y should be 9 (tied top)');
 * console.assert(scores2.get('Z') === 8, 'Z should be 8');
 *
 * // Test 3: All wrong
 * const scores3 = computeScores([
 *   { playerId: 'A', timeMs: 2000, correct: false },
 *   { playerId: 'B', timeMs: 3000, correct: false },
 * ]);
 * console.assert(scores3.get('A') === 0, 'A should be 0');
 * console.assert(scores3.get('B') === 0, 'B should be 0');
 *
 * // Test 4: Minimum score of 1 for very slow correct answers
 * const many = [];
 * for (let i = 0; i < 12; i++) {
 *   many.push({ playerId: `p${i}`, timeMs: i * 2000, correct: true });
 * }
 * const scores4 = computeScores(many);
 * // p0 alone, >1s ahead → 10; p1 → 9; ... p9 → 1; p10 → 1; p11 → 1
 * console.assert(scores4.get('p0')  === 10, 'p0 should be 10');
 * console.assert(scores4.get('p9')  === 1,  'p9 should be 1 (floor)');
 * console.assert(scores4.get('p11') === 1,  'p11 should be 1 (floor)');
 */
