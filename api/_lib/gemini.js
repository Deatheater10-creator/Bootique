// Real text model: Gemini through the AI Studio API key (task 10.1).
//
// - The SDK is loaded and the client built lazily on the first call, so a missing key or a
//   missing package never fails at import time. Tests inject `sdk`, a factory
//   `(options) => ({ models: { generateContent(params) } })`.
// - Interface (concept-service): generate({ systemInstruction, prompt, signal }) -> string.
// - 429 from Google: rethrown as an error with `status: 429` (concept-service maps it to busy).
// - Safety block (promptFeedback.blockReason, or finishReason SAFETY/PROHIBITED_CONTENT/...
//   with no text): thrown as an error with `code: 'safety'`. concept-service treats any
//   non-429 error as internal_error. The normal refusal path is the `refused` field in the
//   JSON, which is returned as text.
// - Errors thrown from here carry only a status/code and a fixed message. The original SDK
//   error is not passed on and nothing is logged, so no key can leak.
import { missingEnvError, makeDetail, withDetail } from './errors.js';
import { CONCEPT_JSON_SCHEMA } from './concept-json-schema.js';

const SAFETY_REASONS = new Set([
  'SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT',
]);

/** True when a Google response was blocked for safety reasons. */
export function isSafetyBlock(response) {
  const block = response && response.promptFeedback && response.promptFeedback.blockReason;
  if (block) return true;
  const finish = response && response.candidates && response.candidates[0] && response.candidates[0].finishReason;
  return typeof finish === 'string' && SAFETY_REASONS.has(finish);
}

/** Maps an SDK error to a plain error that carries only a status or code. */
export function toSafeError(e, label, provider = 'gemini') {
  const status = e && (e.status ?? e.code);
  const err = new Error(`${label} call failed`);
  if (status === 429) err.status = 429;
  else if (typeof status === 'number') err.status = status;
  if (e && e.name === 'AbortError') err.name = 'AbortError';
  withDetail(err, detailFromSdkError(e, provider));
  return err;
}

/** Reads status, code and message from an @google/genai error (message is often a JSON string). */
export function detailFromSdkError(e, provider = 'gemini') {
  const raw = e && typeof e.message === 'string' ? e.message : null;
  let code = null;
  let message = raw;
  if (raw) {
    try {
      const inner = JSON.parse(raw);
      const o = inner && typeof inner === 'object' ? (inner.error && typeof inner.error === 'object' ? inner.error : inner) : null;
      if (o && (typeof o.message === 'string' || o.status !== undefined || o.code !== undefined)) {
        code = o.status ?? o.code ?? null;
        message = typeof o.message === 'string' ? o.message : raw;
      }
    } catch { /* plain message */ }
  }
  const status = e && typeof e.status === 'number' ? e.status : (e && typeof e.code === 'number' ? e.code : null);
  if (code === null && e && typeof e.code === 'string') code = e.code;
  return makeDetail(provider, { status, code, message });
}

/** Detail for a response with no text/image: the block or finish reason is the code. */
export function detailFromResponse(response, provider = 'gemini') {
  const reason = (response && response.promptFeedback && response.promptFeedback.blockReason)
    || (response && response.candidates && response.candidates[0] && response.candidates[0].finishReason)
    || null;
  return makeDetail(provider, { status: null, code: reason, message: reason ? `no output (${reason})` : 'no output' });
}

// @google/genai 3.6.1 defaults the Gemini API (AI Studio key) to 'v1' (GOOGLE_AI_API_DEFAULT_VERSION),
// where preview models answer 404 "not found for API version v1". The text client asks for
// 'v1beta' explicitly. The Vertex image client has no override (the SDK default for Vertex is
// already v1beta1) and is left alone.
export const TEXT_API_VERSION = 'v1beta';

/** Non-secret facts about a response, for the real-call check diagnostics. */
export function responseMeta(response, text) {
  const cand = response && response.candidates && response.candidates[0];
  return {
    finishReason: (cand && cand.finishReason) || null,
    blockReason: (response && response.promptFeedback && response.promptFeedback.blockReason) || null,
    textEmpty: !(typeof text === 'string' && text !== ''),
  };
}

/** Default SDK factory: imports @google/genai only when first used. */
export async function defaultSdkFactory(options) {
  const { GoogleGenAI } = await import('@google/genai');
  return new GoogleGenAI(options);
}

function requireVars(env, names) {
  const missing = names.filter((n) => typeof env[n] !== 'string' || env[n].trim() === '');
  if (missing.length) throw missingEnvError(missing);
}

/**
 * @param {{ env?: object, sdk?: (options: object) => object | Promise<object> }} [opts]
 */
export function createTextModel({ env = process.env, sdk = defaultSdkFactory } = {}) {
  let clientPromise = null;
  const getClient = () => {
    if (!clientPromise) {
      requireVars(env, ['GEMINI_API_KEY', 'TEXT_MODEL']);
      clientPromise = Promise.resolve(sdk({ apiKey: env.GEMINI_API_KEY, httpOptions: { apiVersion: TEXT_API_VERSION } }));
      clientPromise.catch(() => { clientPromise = null; });
    }
    return clientPromise;
  };

  return {
    // `model` overrides TEXT_MODEL for one call (the fallback model). `onMeta(meta)` receives
    // non-secret facts about the response (finishReason, blockReason, textEmpty) for diagnostics.
    async generate({ systemInstruction, prompt, signal, model, onMeta } = {}) {
      requireVars(env, ['GEMINI_API_KEY', 'TEXT_MODEL']);
      let response;
      try {
        const client = await getClient();
        response = await client.models.generateContent({
          model: (typeof model === 'string' && model.trim()) || env.TEXT_MODEL,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseJsonSchema: CONCEPT_JSON_SCHEMA,
            ...(signal ? { abortSignal: signal } : {}),
          },
        });
      } catch (e) {
        if (e && e.name === 'FriendlyError') throw e;
        throw toSafeError(e, 'text model');
      }
      const text = response && response.text;
      if (typeof onMeta === 'function') {
        try { onMeta(responseMeta(response, text)); } catch { /* diagnostics only */ }
      }
      if (typeof text === 'string' && text !== '') return text;
      const err = new Error(isSafetyBlock(response) ? 'text model blocked' : 'text model returned no text');
      if (isSafetyBlock(response)) err.code = 'safety';
      withDetail(err, detailFromResponse(response, 'gemini'));
      throw err;
    },
  };
}
