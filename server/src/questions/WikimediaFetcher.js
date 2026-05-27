/**
 * WikimediaFetcher — fetches a representative image for a Wikipedia subject.
 *
 * Uses the MediaWiki Action API with pageimages prop.
 * Falls back gracefully to null on any error or missing image.
 */

const TIMEOUT_MS = 3000;
const THUMB_SIZE = 400;

/**
 * Fetch a thumbnail image for the given Wikipedia subject.
 *
 * @param {string} subject  Wikipedia page title (e.g. "Eiffel Tower")
 * @returns {Promise<{ url: string, attribution: string, thumbUrl: string } | null>}
 */
export async function fetchImage(subject) {
  if (!subject || typeof subject !== 'string') return null;

  const encoded = encodeURIComponent(subject.trim());
  const apiUrl =
    `https://en.wikipedia.org/w/api.php` +
    `?action=query` +
    `&titles=${encoded}` +
    `&prop=pageimages` +
    `&pithumbsize=${THUMB_SIZE}` +
    `&format=json` +
    `&origin=*`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(apiUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'QuizRush/1.0 (https://github.com/quizrush; educational)' },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.warn(`[WikimediaFetcher] HTTP ${response.status} for subject: ${subject}`);
      return null;
    }

    const data = await response.json();
    const pages = data?.query?.pages;
    if (!pages) return null;

    // pages is an object keyed by page ID (may be "-1" if not found)
    const page = Object.values(pages)[0];
    if (!page || page.missing !== undefined) return null;

    const thumb = page.thumbnail;
    if (!thumb || !thumb.source) return null;

    const pageUrl = `https://en.wikipedia.org/wiki/${encoded}`;

    return {
      url: thumb.source,
      thumbUrl: thumb.source,
      attribution: pageUrl,
    };
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      console.warn(`[WikimediaFetcher] Timeout fetching image for: ${subject}`);
    } else {
      console.warn(`[WikimediaFetcher] Error fetching image for "${subject}":`, err.message);
    }
    return null;
  }
}
