// Environment helpers. Everything here reports variable NAMES only, never values.
import { FriendlyError, CODES, missingEnvError } from './errors.js';

// Keep in sync with .env.example (a unit test checks this).
export const ENV_NAMES = [
  'MOCK_AI',
  'GEMINI_API_KEY',
  'TEXT_MODEL',
  'TEXT_MODEL_FALLBACK',
  'CONCEPT_TIMEOUT_MS',
  'IMAGE_PROVIDER',
  'IMAGES_ENABLED',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_API_TOKEN',
  'CF_IMAGE_MODEL',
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

/** Painting is on unless IMAGES_ENABLED is `0` or `false` (case-insensitive). Empty = on. */
export function imagesEnabled(env = process.env) {
  const v = String(env.IMAGES_ENABLED ?? '').trim().toLowerCase();
  return !(v === '0' || v === 'false');
}

export const IMAGE_PROVIDERS = ['cloudflare', 'vertex'];

/**
 * Reads IMAGE_PROVIDER: empty gives 'cloudflare'; anything but cloudflare or vertex throws a
 * missing_env error naming IMAGE_PROVIDER (the value itself is never echoed).
 */
export function resolveImageProvider(env = process.env) {
  const v = String(env.IMAGE_PROVIDER ?? '').trim().toLowerCase();
  if (v === '') return 'cloudflare';
  if (IMAGE_PROVIDERS.includes(v)) return v;
  throw new FriendlyError(
    CODES.MISSING_ENV,
    'Server setup is incomplete. IMAGE_PROVIDER must be "cloudflare" or "vertex".',
    500,
    { missing: ['IMAGE_PROVIDER'] },
  );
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
