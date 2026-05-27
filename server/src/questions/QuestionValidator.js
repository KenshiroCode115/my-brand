/**
 * QuestionValidator — validates raw question objects from AI generation or DB load.
 */

const VALID_TYPES = ['multiple_choice', 'image_id', 'typed'];
const VALID_DIFFICULTIES = ['easy', 'medium', 'hard'];

/**
 * Validate a single question object.
 *
 * @param {object} q  Raw question object
 * @returns {{ valid: boolean, reason?: string }}
 */
export function validateQuestion(q) {
  if (!q || typeof q !== 'object') {
    return { valid: false, reason: 'Question is not an object.' };
  }

  // Type
  if (!VALID_TYPES.includes(q.type)) {
    return { valid: false, reason: `Invalid type "${q.type}". Must be one of: ${VALID_TYPES.join(', ')}` };
  }

  // Difficulty
  if (!VALID_DIFFICULTIES.includes(q.difficulty)) {
    return { valid: false, reason: `Invalid difficulty "${q.difficulty}". Must be one of: ${VALID_DIFFICULTIES.join(', ')}` };
  }

  // Prompt
  if (!q.prompt || typeof q.prompt !== 'string' || q.prompt.trim().length === 0) {
    return { valid: false, reason: 'Missing or empty prompt.' };
  }

  // Answer
  if (!q.answer || typeof q.answer !== 'string' || q.answer.trim().length === 0) {
    return { valid: false, reason: 'Missing or empty answer.' };
  }

  // Category (optional but must be string if present)
  if (q.category !== undefined && q.category !== null && typeof q.category !== 'string') {
    return { valid: false, reason: 'Category must be a string.' };
  }

  if (q.type === 'multiple_choice' || q.type === 'image_id') {
    // Must have exactly 4 options
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      return { valid: false, reason: `${q.type} questions require exactly 4 options (got ${Array.isArray(q.options) ? q.options.length : 'none'}).` };
    }

    // All options must be non-empty strings
    for (let i = 0; i < q.options.length; i++) {
      if (typeof q.options[i] !== 'string' || q.options[i].trim().length === 0) {
        return { valid: false, reason: `Option at index ${i} is empty or not a string.` };
      }
    }

    // No duplicate options
    const normalised = q.options.map((o) => o.toLowerCase().trim());
    const unique = new Set(normalised);
    if (unique.size !== q.options.length) {
      return { valid: false, reason: 'Options contain duplicates.' };
    }

    // Answer must be one of the options (case-insensitive)
    const answerNorm = q.answer.toLowerCase().trim();
    if (!normalised.includes(answerNorm)) {
      return { valid: false, reason: `Answer "${q.answer}" is not one of the options.` };
    }

    // image_id questions should have a subject
    if (q.type === 'image_id' && (!q.subject || typeof q.subject !== 'string')) {
      return { valid: false, reason: 'image_id questions require a "subject" field.' };
    }
  }

  if (q.type === 'typed') {
    // Accepted aliases array must exist (can be empty)
    if (!Array.isArray(q.accepted)) {
      return { valid: false, reason: 'Typed questions require an "accepted" array.' };
    }

    // Check that answer doesn't appear verbatim in the prompt (trivial giveaway)
    const promptLower = q.prompt.toLowerCase();
    const answerLower = q.answer.toLowerCase().trim();
    if (answerLower.length > 2 && promptLower.includes(answerLower)) {
      return { valid: false, reason: 'Answer appears verbatim in the prompt (trivial giveaway).' };
    }
  }

  return { valid: true };
}

/**
 * Validate an array of questions, returning only valid ones.
 * Logs a warning for each rejected question.
 *
 * @param {object[]} questions
 * @returns {object[]} valid questions only
 */
export function validateBatch(questions) {
  if (!Array.isArray(questions)) return [];

  const valid = [];
  for (const q of questions) {
    const result = validateQuestion(q);
    if (result.valid) {
      valid.push(q);
    } else {
      console.warn(
        `[QuestionValidator] Rejected question "${String(q?.prompt ?? '').slice(0, 60)}": ${result.reason}`
      );
    }
  }
  return valid;
}
