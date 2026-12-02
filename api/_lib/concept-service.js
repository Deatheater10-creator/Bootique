// Concept service: the whole /api/concept flow as one injectable function.
//
// Order (design.md, api/concept.js): validate input (400) -> concept-request cap (429)
// -> env check -> reserve new_costume/alteration (429) -> model call (retry once on bad
// JSON/schema; busy 429/503 retry and optional TEXT_MODEL_FALLBACK, see step 5) -> refusal handling -> issue the token (no counter is stored).
//
// Choices:
// - Visitor id comes from the `x-visitor-id` header (the handler reads it); the body is
//   never trusted for it.
// - A concept that stays invalid after the retry gives code `internal_error`, HTTP 502
//   ("the costume could not be designed"). No new error code was added.
// - The real text model is gemini.js (createTextModel), built lazily, chosen once by MOCK_AI.
import {
  FriendlyError, CODES, busyError, internalError, missingEnvError, copyDetail, makeDetail, withDetail,
  getDetail, withDiagnostics,
} from './errors.js';
import { parseNonNegativeInt } from './env.js';
import { SYSTEM_INSTRUCTION, buildConceptPrompt, buildAlterationPrompt } from './prompts.js';
import { validateConcept, parseConcept } from './schema.js';
import { issueToken, resolveTokenSecret } from './token.js';
import { getLimiter, limitError } from './limiter.js';
import { mockDelay, loadConceptFixture } from './mock.js';
import { createTextModel } from './gemini.js';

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

// Busy = Gemini says "slow down" (429) or "high demand" (503).
const isBusy = (e) => e && [429, 503].includes(e.status) || (e && [429, 503].includes(e.code));

export const BUSY_RETRY_DELAY_MS = 2000;
export const PREVIEW_CHARS = 80;
const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callWithTimeout(model, args, timeoutMs) {
  const ctrl = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    const fire = () => {
      ctrl.abort();
      reject(withDetail(
        new FriendlyError(CODES.TIMEOUT, 'The spirits took too long. Please try again.', 504),
        makeDetail('gemini', { code: 'timeout', message: `no answer within the ${timeoutMs} ms deadline` }),
      ));
    };
    if (timeoutMs <= 0) fire();
    else timer = setTimeout(fire, timeoutMs);
  });
  try {
    return await Promise.race([model.generate({ ...args, signal: ctrl.signal }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// One model call: returns the text, or throws { raw, mapped }. `raw` is what the model threw
// (used for the busy decision and diagnostics); `mapped` is the FriendlyError for the visitor.
async function askModel(model, args, timeoutMs, rec) {
  try {
    return await callWithTimeout(model, args, timeoutMs);
  } catch (e) {
    rec.errorName = e && e.name ? String(e.name) : typeof e;
    rec.errorMessage = e && e.message ? String(e.message).slice(0, 300) : null;
    const detail = getDetail(e);
    if (detail) rec.providerDetail = detail;
    if (e instanceof FriendlyError) { rec.result = 'error'; throw { raw: e, mapped: e }; }
    if (isBusy(e)) { rec.result = 'busy'; throw { raw: e, mapped: copyDetail(busyError(), e) }; }
    rec.result = 'error';
    console.error('[api] concept: model call failed');
    throw { raw: e, mapped: copyDetail(internalError(), e) };
  }
}

const isWrapped = (x) => x && typeof x === 'object' && 'mapped' in x && 'raw' in x;

/**
 * @param {{ body: unknown, visitorId?: string, ip?: string, deps?: object }} args
 * deps: { limiter, model, now, env, timeoutMs }
 * @returns {Promise<{ concept, paintToken } | { refused: { reason, alternative_wish } }>}
 */
export async function createConcept({ body, visitorId, ip, deps = {} }) {
  const env = deps.env || process.env;
  const now = deps.now || (() => Date.now());
  // CONCEPT_TIMEOUT_MS: empty, invalid or 0 gives the default 30000 ms (a 0 ms timeout is meaningless).
  const timeoutMs = deps.timeoutMs ?? (parseNonNegativeInt(env.CONCEPT_TIMEOUT_MS, 0) || MODEL_TIMEOUT_MS);
  const sleep = deps.sleep || realSleep;
  const retryDelayMs = deps.busyRetryDelayMs ?? BUSY_RETRY_DELAY_MS;
  const emit = (ev) => { if (typeof deps.onEvent === 'function') { try { deps.onEvent(ev); } catch { /* ignore */ } } };
  const deadline = Date.now() + timeoutMs;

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

  const attempts = [];
  try {
    // 5. Model calls. HTTP attempts, with ONE overall deadline (timeoutMs from the start of this
    //    step; a retry or the fallback does NOT restart it, and the 2 s wait counts against it):
    //    - busy (429 or 503): wait ~2 s and retry the same model once; if that is busy again and
    //      TEXT_MODEL_FALLBACK is set, one try with that model; then `busy`. Up to 3 HTTP attempts.
    //    - invalid JSON or schema on a successful call: one retry on the same model, never on the
    //      fallback. Up to 2 attempts. A busy retry does not use this retry.
    //    - Both can happen in one request, so the absolute maximum is 4 HTTP attempts.
    const model = deps.model || (mock ? createMockModel() : createTextModel({ env }));
    const args = {
      systemInstruction: SYSTEM_INSTRUCTION,
      prompt: altering
        ? buildAlterationPrompt({ wish: req.wish, current: req.current, alteration: req.alteration })
        : buildConceptPrompt(req.wish),
      alteration: req.alteration,
    };
    let parsed = null;
    let firstError = null;
    let current = (typeof env.TEXT_MODEL === 'string' && env.TEXT_MODEL.trim()) || null;
    const fallback = (typeof env.TEXT_MODEL_FALLBACK === 'string' && env.TEXT_MODEL_FALLBACK.trim()) || null;
    let busyStage = 0; // 0 = none yet, 1 = retried same model, 2 = moved to the fallback model
    let invalidRetried = false;
    while (!parsed) {
      const rec = { attempt: attempts.length + 1, model: current };
      attempts.push(rec);
      let text;
      try {
        const remaining = deadline - Date.now();
        text = await askModel(model, { ...args, model: current, onMeta: (m) => Object.assign(rec, m) }, remaining, rec);
      } catch (w) {
        if (!isWrapped(w)) throw w;
        if (w.mapped.code === CODES.BUSY || isBusy(w.raw)) {
          if (busyStage === 0) {
            busyStage = 1;
            emit({ type: 'retry', reason: 'busy', model: current, nextModel: current });
            await sleep(Math.max(0, Math.min(retryDelayMs, deadline - Date.now())));
            continue;
          }
          if (busyStage === 1 && fallback && fallback !== current) {
            busyStage = 2;
            emit({ type: 'retry', reason: 'busy', model: current, nextModel: fallback });
            current = fallback;
            continue;
          }
          throw copyDetail(busyError(), w.raw);
        }
        throw w.mapped;
      }
      rec.length = text.length;
      rec.preview = text.slice(0, PREVIEW_CHARS);
      const r = parseConcept(text, { alteration: altering });
      if (r.valid) {
        rec.result = 'ok';
        parsed = r.concept;
        emit({ type: 'answered', model: current });
        break;
      }
      rec.result = 'invalid_output';
      if (r.parseError) rec.parseError = r.parseError;
      else rec.schemaErrors = (r.errors || []).slice(0, 20);
      if (firstError === null) firstError = (r.errors && r.errors[0]) || 'invalid output';
      // Invalid output gets one retry on the same model, never on the fallback.
      if (invalidRetried || busyStage === 2) break;
      invalidRetried = true;
      emit({ type: 'retry', reason: 'invalid_output', model: current, nextModel: current });
    }
    if (!parsed) {
      throw withDetail(new FriendlyError(
        CODES.INTERNAL_ERROR,
        'The costume could not be designed. Please try again.',
        502,
      ), makeDetail('gemini', { code: 'invalid_output', message: String(firstError).slice(0, 200) }));
    }

    // 6. Refusal: free the reservation, keep the concept-request count, no token.
    if (parsed.refused) {
      await release();
      return { refused: { reason: parsed.refused.reason, alternative_wish: parsed.refused.alternative_wish } };
    }

    // 7. Token. Paint tracks its own use count (token:{id}:used), so nothing is stored here.
    const paintToken = issueToken(parsed, { secret, now: now(), env });
    return { concept: parsed, paintToken };
  } catch (e) {
    await release();
    withDiagnostics(e, attempts);
    throw e;
  }
}
