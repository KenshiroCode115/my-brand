import Anthropic from '@anthropic-ai/sdk';
import { v4 as uuidv4 } from 'uuid';
import config from '../config.js';
import { fetchImage } from './WikimediaFetcher.js';
import { validateBatch } from './QuestionValidator.js';

const MODEL = 'claude-sonnet-4-6';
const MAX_TOKENS = 4096;
const TEMPERATURE = 0.8;

let anthropicClient = null;

function getClient() {
  if (!anthropicClient) {
    anthropicClient = new Anthropic({ apiKey: config.anthropicApiKey });
  }
  return anthropicClient;
}

/**
 * Compute the number of each question type to request given weights.
 * @param {number} count
 * @param {{ multiple_choice: number, image_id: number, typed: number }} weights
 * @returns {{ multiple_choice: number, image_id: number, typed: number }}
 */
function distributeTypes(count, weights) {
  const total = (weights.multiple_choice || 0) + (weights.image_id || 0) + (weights.typed || 0);
  if (total === 0) return { multiple_choice: count, image_id: 0, typed: 0 };

  const dist = {
    multiple_choice: Math.round((weights.multiple_choice / total) * count),
    image_id: Math.round((weights.image_id / total) * count),
    typed: Math.round((weights.typed / total) * count),
  };

  // Fix rounding to always equal count
  const sum = dist.multiple_choice + dist.image_id + dist.typed;
  if (sum !== count) {
    dist.multiple_choice += count - sum;
  }

  return dist;
}

/**
 * Build the Claude prompt for question generation.
 */
function buildPrompt(count, settings) {
  const { difficulty = 'mixed', typeWeights = {} } = settings;
  const dist = distributeTypes(count, typeWeights);

  const difficultyInstruction =
    difficulty === 'mixed'
      ? 'Mix difficulties: roughly 1/3 easy, 1/3 medium, 1/3 hard.'
      : `All questions should be "${difficulty}" difficulty.`;

  return `Generate exactly ${count} trivia questions as a JSON array. ${difficultyInstruction}

Type distribution required:
- multiple_choice: ${dist.multiple_choice} questions
- image_id: ${dist.image_id} questions
- typed: ${dist.typed} questions

Each question MUST follow this exact JSON schema:
{
  "type": "multiple_choice | image_id | typed",
  "prompt": "Question text here",
  "subject": "Wikipedia-searchable subject name (ONLY for image_id questions, omit for others)",
  "options": ["A","B","C","D"],
  "answer": "Correct answer (must exactly match one of the options for multiple_choice/image_id)",
  "accepted": ["alias1","alias2"],
  "difficulty": "easy|medium|hard",
  "category": "e.g. Science, History, Geography, Sports, Entertainment, etc."
}

Rules:
1. For multiple_choice and image_id: options must be an array of exactly 4 strings, answer must be one of them verbatim.
2. For typed: options should be an empty array [], accepted should list common alternate spellings/phrasings.
3. For image_id: subject must be a well-known Wikipedia article title suitable for identifying from a photo.
4. Questions must be factually accurate, diverse in topic, and clearly worded.
5. No duplicate questions or options within the same question.
6. The answer must NOT appear verbatim in the prompt text (for typed questions).
7. Output ONLY the JSON array — no markdown, no preamble, no explanation.`;
}

/**
 * Call the Anthropic API to generate questions.
 * Retries once on JSON parse failure.
 *
 * @param {number} count
 * @param {object} settings
 * @returns {Promise<object[]>}
 */
async function callClaude(count, settings) {
  const client = getClient();

  const systemPrompt =
    'You are a professional trivia question writer with expertise in creating ' +
    'diverse, engaging, and factually accurate trivia questions for a real-time ' +
    'multiplayer game. Always output valid JSON with no markdown formatting, ' +
    'code fences, or extra text.';

  const userPrompt = buildPrompt(count, settings);

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const message = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        temperature: TEMPERATURE,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      });

      const text = message.content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('');

      // Strip any accidental markdown fences
      const cleaned = text
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```\s*$/i, '')
        .trim();

      return JSON.parse(cleaned);
    } catch (err) {
      if (attempt === 0) {
        console.warn('[QuestionGenerator] Parse error on first attempt, retrying...', err.message);
        continue;
      }
      console.error('[QuestionGenerator] Failed to parse Claude response after retry:', err.message);
      return [];
    }
  }
  return [];
}

/**
 * Enrich image_id questions with Wikimedia images.
 * Falls back to converting them to multiple_choice if no image is found.
 *
 * @param {object[]} questions
 * @returns {Promise<object[]>}
 */
async function enrichWithImages(questions) {
  const enriched = [];
  for (const q of questions) {
    if (q.type !== 'image_id') {
      enriched.push(q);
      continue;
    }

    const imageData = await fetchImage(q.subject);
    if (imageData) {
      enriched.push({
        ...q,
        imageUrl: imageData.url,
        imageAttribution: imageData.attribution,
        thumbUrl: imageData.thumbUrl,
      });
    } else {
      // Downgrade to multiple_choice
      console.warn(`[QuestionGenerator] No image found for "${q.subject}", converting to multiple_choice.`);
      enriched.push({ ...q, type: 'multiple_choice', subject: undefined });
    }
  }
  return enriched;
}

/**
 * Assign stable UUIDs and normalise fields on generated questions.
 * @param {object[]} questions
 * @returns {object[]}
 */
function normaliseQuestions(questions) {
  return questions.map((q) => ({
    id: uuidv4(),
    type: q.type,
    prompt: String(q.prompt || '').trim(),
    subject: q.subject || null,
    options: Array.isArray(q.options) ? q.options : [],
    answer: String(q.answer || '').trim(),
    accepted: Array.isArray(q.accepted) ? q.accepted : [],
    difficulty: q.difficulty || 'medium',
    category: q.category || 'General',
    imageUrl: q.imageUrl || null,
    imageAttribution: q.imageAttribution || null,
  }));
}

/**
 * Generate `count` trivia questions suited to the given game settings.
 *
 * @param {number} count
 * @param {object} settings  { difficulty, typeWeights }
 * @returns {Promise<object[]>}
 */
export async function generateQuestions(count, settings = {}) {
  try {
    const rawQuestions = await callClaude(count, settings);
    if (!rawQuestions.length) return [];

    const normalised = normaliseQuestions(rawQuestions);
    const valid = validateBatch(normalised);
    const enriched = await enrichWithImages(valid);

    // Re-validate after enrichment (type may have changed)
    const finalValid = validateBatch(enriched);

    if (finalValid.length < count * 0.5) {
      console.warn(
        `[QuestionGenerator] Only ${finalValid.length}/${count} questions passed validation.`
      );
    }

    return finalValid;
  } catch (err) {
    console.error('[QuestionGenerator] generateQuestions error:', err.message);
    return [];
  }
}
