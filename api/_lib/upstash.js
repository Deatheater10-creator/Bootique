// Upstash Counter_Store (REST). Same interface as the memory store in store.js.
//
// Design notes:
// - Credentials: UPSTASH_REDIS_REST_URL + _TOKEN first, then KV_REST_API_URL + _TOKEN.
//   Neither value is ever logged or put in an error message.
// - incrWithLimit: INCR, then EXPIRE key ttl NX when the value is 1 (NX needs
//   Redis 7; Upstash supports it; the SDK takes it as expire(key, seconds, 'NX')).
//   Over the limit it DECRs to undo and returns the value from before the attempt.
//   Small race: concurrent increments can briefly exceed the limit before each
//   undoes itself. Acceptable at this scale (a handful of visitors).
//   If the process dies between INCR and EXPIRE the key has no TTL; accepted.
// - decr floors at 0: DECR, and if the result is below 0, SET 0 KEEPTTL.
// - Timeouts: every request gets AbortSignal.timeout(REQUEST_TIMEOUT_MS) and SDK
//   retries are off, so an Upstash outage fails within a few seconds. Errors
//   propagate; the limiter turns them into store_unavailable (never memory).
import { Redis } from '@upstash/redis';
import { FriendlyError, CODES } from './errors.js';

export const REQUEST_TIMEOUT_MS = 4000;

const present = (v) => typeof v === 'string' && v.trim() !== '';

function unavailable() {
  return new FriendlyError(
    CODES.STORE_UNAVAILABLE,
    'The boutique ledger is unavailable right now. Please try again later.',
    503,
  );
}

/** @returns {{url: string, token: string} | null} */
export function pickUpstashCredentials(env = process.env) {
  if (present(env.UPSTASH_REDIS_REST_URL) && present(env.UPSTASH_REDIS_REST_TOKEN)) {
    return { url: env.UPSTASH_REDIS_REST_URL.trim(), token: env.UPSTASH_REDIS_REST_TOKEN.trim() };
  }
  if (present(env.KV_REST_API_URL) && present(env.KV_REST_API_TOKEN)) {
    return { url: env.KV_REST_API_URL.trim(), token: env.KV_REST_API_TOKEN.trim() };
  }
  return null;
}

/**
 * @param {{ env?: object, client?: object }} [opts] `client` is injected by tests;
 *   otherwise a real Redis client is created on first use.
 */
export function createUpstashStore({ env = process.env, client } = {}) {
  let redis = client || null;
  const getClient = () => {
    if (redis) return redis;
    const creds = pickUpstashCredentials(env);
    if (!creds) throw unavailable();
    redis = new Redis({
      url: creds.url,
      token: creds.token,
      retry: false,
      signal: () => AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return redis;
  };
  // Fail early when there is nothing to connect to.
  if (!client && !pickUpstashCredentials(env)) throw unavailable();

  return {
    kind: 'upstash',

    async incrWithLimit(key, limit, ttlSeconds) {
      const c = getClient();
      const value = Number(await c.incr(key));
      if (value === 1 && Number.isFinite(ttlSeconds) && ttlSeconds > 0) {
        await c.expire(key, ttlSeconds, 'NX');
      }
      if (value > limit) {
        await c.decr(key);
        return { allowed: false, value: value - 1 };
      }
      return { allowed: true, value };
    },

    async decr(key) {
      const c = getClient();
      const value = Number(await c.decr(key));
      if (value < 0) await c.set(key, 0, { keepTtl: true });
    },

    async get(key) {
      const n = Number(await getClient().get(key));
      return Number.isFinite(n) ? n : 0;
    },

    async set(key, value, ttlSeconds) {
      const c = getClient();
      if (Number.isFinite(ttlSeconds) && ttlSeconds > 0) await c.set(key, value, { ex: ttlSeconds });
      else await c.set(key, value);
    },

    async health() {
      try {
        await getClient().ping();
        return true;
      } catch {
        return false;
      }
    },
  };
}

let singleton = null;

/** Process-wide Upstash store, created on first use. */
export function getUpstashStore(env = process.env) {
  if (!singleton) singleton = createUpstashStore({ env });
  return singleton;
}

/** Test hook: forget the singleton, optionally installing a store built on a fake client. */
export function resetUpstashStore(client) {
  singleton = client ? createUpstashStore({ client }) : null;
}
