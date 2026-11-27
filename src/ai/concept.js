// Concept client: POST /api/concept.
// The Paint_Token comes back with the result and is kept by the caller (in memory only;
// it is never written to localStorage).
import { AiError, postJSON } from './client.js';

export const MAX_TEXT = 500;

function checked(value, label) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < 1 || text.length > MAX_TEXT) {
    throw new AiError('bad_request', `Your ${label} must be between 1 and ${MAX_TEXT} characters.`);
  }
  return text;
}

/** @returns {Promise<{ concept, paintToken } | { refused: { reason, alternative_wish } }>} */
export async function createConcept(wish, { signal, fetch } = {}) {
  const body = { wish: checked(wish, 'wish') };
  return postJSON('/api/concept', body, { signal, fetch });
}

/** Alters `current`; same result shape as createConcept (a new Paint_Token for the new concept). */
export async function alterConcept({ wish, current, alteration, signal, fetch } = {}) {
  if (!current || typeof current !== 'object') {
    throw new AiError('bad_request', 'There is no costume to alter yet.');
  }
  const body = { wish: checked(wish, 'wish'), current, alteration: checked(alteration, 'alteration') };
  return postJSON('/api/concept', body, { signal, fetch });
}
