// Concept service: the whole /api/concept flow as one injectable function.
//
// Order (design.md, api/concept.js): validate input (400) -> concept-request cap (429)
// -> env check -> reserve new_costume/alteration (429) -> model call (retry once on bad
// JSON/schema) -> refusal handling -> issue token and seed token:{id}:remaining.
//
// Choices:
// - Visitor id comes from the `x-visitor-id` header (the handler reads it); the body is
//   never trusted for it.
// - A concept that stays invalid after the retry gives code `internal_error`, HTTP 502
//   ("the costume could not be designed"). No new error code was added.
// - The real text model (gemini.js, task 10.1) is not written yet. Until then the default
//   real model throws internal_error WITHOUT any network call and logs a server-side note.
import { FriendlyError, CODES, busyError, internalError, missingEnvError } from './errors.js';
import { parseNonNegativeInt } from './env.js';
import { SYSTEM_INSTRUCTION, buildConceptPrompt, buildAlterationPrompt } from './prompts.js';
import { validateConcept, parseConcept } from './schema.js';
import { issueToken, resolveTokenSecret, TOKEN_CALLS } from './token.js';
import { TOKEN_TTL_SECONDS, getStore } from './store.js';
import { getLimiter, limitError } from './limiter.js';
import { mockDelay, loadConceptFixture } from './mock.js';

export const MAX_TEXT = 500;
export const MAX_BODY_BYTES = 64 * 1024;
export const MODEL_TIMEOUT_MS = 30_000;

const bad = (message) => new FriendlyError(CODES.BAD_REQUEST, message, 400);

/**
 * Validates the request body. Returns { wish, current, alteration } (current and
 * alteration are null for a new costume) or throws a 400 FriendlyError.
 */
export function validateConceptRequest(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw bad('Please send a JSON object with a wish.');
  }
  const { wish, current, alteration } = body;
  if (typeof wish !== 'string') throw bad('Please tell us your wish.');
  const w = wish.trim();
  if (w.length < 1 || w.length > MAX_TEXT) {
    throw bad(`Your wish must be between 1 and ${MAX_TEXT} characters.`);
  }
  const hasCurrent = current !== undefined && current !== null;
  const hasAlteration = alteration !== undefined && alteration !== null;
  if (!hasCurrent && !hasAlteration) return { wish: w, current: null, alteration: null };
  if (hasCurrent !== hasAlteration) {
    throw bad('An alteration needs both the current costume and the change you want.');
  }
  if (typeof alteration !== 'string') throw bad('The alteration must be text.');
  const a = alteration.trim();
  if (a.length < 1 || a.length > MAX_TEXT) {
    throw bad(`The alteration must be between 1 and ${MAX_TEXT} characters.`);
  }
  const v = validateConcept(current);
  if (!v.valid || v.concept.refused) throw bad('The current costume is not valid.');
  return { wish: w, current: v.concept, alteration: a };
}

/** Mock model: fixture after the mock delay. For an alteration it adds a change_summary. */
export function createMockModel() {
  return {
    async generate({ alteration } = {}) {
      await mockDelay('concept');
      const concept = loadConceptFixture();
      if (alteration) {
        concept.change_summary = `Mock alteration: ${String(alteration).trim().slice(0, 200)}`;
      }
      return JSON.stringify(concept);
    },
  };
}

/** Placeholder until gemini.js exists (task 10.1). Makes no network call. */
export function createUnwiredRealModel() {
  return {
    async generate() {
      console.error('[api] concept: the real text model is not wired yet (gemini.js, task 10.1)');
      throw internalError();
    },
  };
}

const isRateLimit = (e) => e && (e.status === 429 || e.code === 429);

async function callWithTimeout(model, args, timeoutMs) {
  const ctrl = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new FriendlyError(CODES.TIMEOUT, 'The spirits took too long. Please try again.', 504));
    }, timeoutMs);
  });
  try {
    return await Promise.race([model.generate({ ...args, signal: ctrl.signal }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// One model call mapped to a text result, or a FriendlyError.
async function askModel(model, args, timeoutMs) {
  try {
    return await callWithTimeout(model, args, timeoutMs);
  } catch (e) {
    if (e instanceof FriendlyError) throw e;
    if (isRateLimit(e)) throw busyError();
    console.error('[api] concept: model call failed');
    throw internalError();
  }
}

/**
 * @param {{ body: unknown, visitorId?: string, ip?: string, deps?: object }} args
 * deps: { limiter, store, model, now, env, timeoutMs }
 * @returns {Promise<{ concept, paintToken } | { refused: { reason, alternative_wish } }>}
 */
export async function createConcept({ body, visitorId, ip, deps = {} }) {
  const env = deps.env || process.env;
  const now = deps.now || (() => Date.now());
  const timeoutMs = deps.timeoutMs ?? parseNonNegativeInt(env.CONCEPT_TIMEOUT_MS, MODEL_TIMEOUT_MS);

  // 1. Validate. Nothing is counted or called on failure.
  const req = validateConceptRequest(body);
  const altering = req.alteration !== null;
  const kind = altering ? 'alteration' : 'new_costume';

  // 2. Concept-request cap (never released).
  const limiter = deps.limiter || getLimiter();
  const capped = await limiter.countConceptRequest(visitorId);
  if (!capped.ok) throw limitError(capped);

  // 3. Env check.
  const mock = env.MOCK_AI === '1';
  if (!mock) {
    const missing = ['GEMINI_API_KEY', 'TEXT_MODEL', 'TOKEN_SECRET'].filter(
      (n) => typeof env[n] !== 'string' || env[n].trim() === '',
    );
    if (missing.length) throw missingEnvError(missing);
  }
  const secret = resolveTokenSecret(env);

  // 4. Reserve.
  const reserved = await limiter.checkAndReserve(kind, visitorId, ip);
  if (!reserved.ok) throw limitError(reserved);
  const release = async () => {
    try { await limiter.release(kind, visitorId, ip); } catch { /* best effort */ }
  };

  try {
    // 5. Model call, at most 2 attempts.
    const model = deps.model || (mock ? createMockModel() : createUnwiredRealModel());
    const args = {
      systemInstruction: SYSTEM_INSTRUCTION,
      prompt: altering
        ? buildAlterationPrompt({ wish: req.wish, current: req.current, alteration: req.alteration })
        : buildConceptPrompt(req.wish),
      alteration: req.alteration,
    };
    let parsed = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt += 1) {
      const text = await askModel(model, args, timeoutMs);
      const r = parseConcept(text, { alteration: altering });
      if (r.valid) parsed = r.concept;
    }
    if (!parsed) {
      throw new FriendlyError(
        CODES.INTERNAL_ERROR,
        'The costume could not be designed. Please try again.',
        502,
      );
    }

    // 6. Refusal: free the reservation, keep the concept-request count, no token.
    if (parsed.refused) {
      await release();
      return { refused: { reason: parsed.refused.reason, alternative_wish: parsed.refused.alternative_wish } };
    }

    // 7. Token and remaining-calls counter.
    const paintToken = issueToken(parsed, { secret, now: now(), env });
    const id = paintToken.split('.')[0];
    const tokenId = JSON.parse(Buffer.from(id, 'base64url').toString('utf8')).id;
    const store = deps.store || getStore();
    try {
      await store.set(`token:${tokenId}:remaining`, TOKEN_CALLS, TOKEN_TTL_SECONDS);
    } catch {
      throw new FriendlyError(
        CODES.STORE_UNAVAILABLE,
        'The boutique ledger is unavailable right now. Please try again later.',
        503,
      );
    }
    return { concept: parsed, paintToken };
  } catch (e) {
    await release();
    throw e;
  }
}
