// Environment helpers. Everything here reports variable NAMES only, never values.
import { FriendlyError, CODES, missingEnvError } from './errors.js';

// Keep in sync with .env.example (a unit test checks this).
export const ENV_NAMES = [
  'MOCK_AI',
  'GEMINI_API_KEY',
  'TEXT_MODEL',
  'CONCEPT_TIMEOUT_MS',
  'GOOGLE_CLOUD_PROJECT',
  'GOOGLE_CLOUD_LOCATION',
  'GOOGLE_SERVICE_ACCOUNT_JSON',
  'IMAGE_MODEL',
  'TRIPO_API_KEY',
  'TRIPO_MODEL_VERSION',
  'TRIPO_LIGHT_GLB',
  'TOKEN_SECRET',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
  'LIMIT_NEW_COSTUMES_PER_VISITOR',
  'LIMIT_ALTERATIONS_PER_VISITOR',
  'LIMIT_FORGES_PER_VISITOR',
  'LIMIT_CONCEPT_REQUESTS_PER_VISITOR',
  'LIMIT_NEW_COSTUMES_PER_IP',
  'LIMIT_ALTERATIONS_PER_IP',
  'LIMIT_FORGES_PER_IP',
  'LIMIT_UPLOADS_PER_IP',
  'LIMIT_IMAGES_PER_DAY',
  'LIMIT_IMAGES_PER_MONTH',
  'LIMIT_TRIPO_TASKS_PER_DAY',
  'MOCK_DELAY_CONCEPT_MS',
  'MOCK_DELAY_VIEW_MS',
  'MOCK_DELAY_FORGE_MS',
];

const isSet = (name) => {
  const v = process.env[name];
  return typeof v === 'string' && v.trim() !== '';
};

export function isMockMode() {
  return process.env.MOCK_AI === '1';
}

/** @returns {{ok: true} | {ok: false, missing: string[]}} */
export function requireEnv(names) {
  const missing = names.filter((n) => !isSet(n));
  return missing.length === 0 ? { ok: true } : { ok: false, missing };
}

/** Throws a missing_env FriendlyError (HTTP 500) naming the variables, if any are unset. */
export function assertEnv(names) {
  const r = requireEnv(names);
  if (!r.ok) throw missingEnvError(r.missing);
}

export function getUpstashVarPair() {
  if (isSet('UPSTASH_REDIS_REST_URL') && isSet('UPSTASH_REDIS_REST_TOKEN')) {
    return 'UPSTASH_REDIS_REST';
  }
  if (isSet('KV_REST_API_URL') && isSet('KV_REST_API_TOKEN')) return 'KV_REST_API';
  return null;
}

export function getStoreKind() {
  return getUpstashVarPair() === null ? 'memory' : 'upstash';
}

/** @returns {Record<string, boolean>} true when the variable is set and non-empty. */
export function listEnvStatus() {
  const out = {};
  for (const name of ENV_NAMES) out[name] = isSet(name);
  return out;
}

/** Whole numbers >= 0 (number or trimmed digit string) are accepted; anything else gives fallback. */
export function parseNonNegativeInt(value, fallback) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
  }
  if (typeof value === 'string') {
    const t = value.trim();
    if (/^\d+$/.test(t)) {
      const n = Number(t);
      return Number.isSafeInteger(n) ? n : fallback;
    }
  }
  return fallback;
}

export { FriendlyError, CODES };
