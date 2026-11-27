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
import { missingEnvError } from './errors.js';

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
export function toSafeError(e, label) {
  const status = e && (e.status ?? e.code);
  const err = new Error(`${label} call failed`);
  if (status === 429) err.status = 429;
  else if (typeof status === 'number') err.status = status;
  if (e && e.name === 'AbortError') err.name = 'AbortError';
  return err;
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
      clientPromise = Promise.resolve(sdk({ apiKey: env.GEMINI_API_KEY }));
      clientPromise.catch(() => { clientPromise = null; });
    }
    return clientPromise;
  };

  return {
    async generate({ systemInstruction, prompt, signal } = {}) {
      requireVars(env, ['GEMINI_API_KEY', 'TEXT_MODEL']);
      let response;
      try {
        const client = await getClient();
        response = await client.models.generateContent({
          model: env.TEXT_MODEL,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            ...(signal ? { abortSignal: signal } : {}),
          },
        });
      } catch (e) {
        if (e && e.name === 'FriendlyError') throw e;
        throw toSafeError(e, 'text model');
      }
      const text = response && response.text;
      if (typeof text === 'string' && text !== '') return text;
      const err = new Error(isSafetyBlock(response) ? 'text model blocked' : 'text model returned no text');
      if (isSafetyBlock(response)) err.code = 'safety';
      throw err;
    },
  };
}
