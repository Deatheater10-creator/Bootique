// Counter_Store: counters with expiry for limits and Paint_Token call counts.
//
// Interface (every method returns a Promise so the Upstash store can share it):
//   incrWithLimit(key, limit, ttlSeconds) -> { allowed, value }
//   decr(key)                             -> void
//   get(key)                              -> number (0 if absent or expired)
//   set(key, value, ttlSeconds)           -> void
//   health()                              -> boolean
import { getUpstashVarPair } from './env.js';
import { getUpstashStore } from './upstash.js';

export const DAY_TTL_SECONDS = 25 * 60 * 60;
export const MONTH_TTL_SECONDS = 32 * 24 * 60 * 60;
export const TOKEN_TTL_SECONDS = 60 * 60;

const pad = (n, w = 2) => String(n).padStart(w, '0');

/** UTC day bucket 'YYYY-MM-DD'. */
export function dayBucket(now = Date.now()) {
  const d = new Date(now);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** UTC month bucket 'YYYY-MM'. */
export function monthBucket(now = Date.now()) {
  const d = new Date(now);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}`;
}

/**
 * In-memory store. Expiry is lazy: an expired key is dropped when it is read
 * or written. The TTL is set when a key is created (like INCR + EXPIRE NX)
 * and is not refreshed by later increments.
 */
export function createMemoryStore({ now = () => Date.now() } = {}) {
  const map = new Map();

  const live = (key) => {
    const e = map.get(key);
    if (!e) return undefined;
    if (e.expiresAt !== null && now() >= e.expiresAt) {
      map.delete(key);
      return undefined;
    }
    return e;
  };
  const expiry = (ttlSeconds) =>
    Number.isFinite(ttlSeconds) && ttlSeconds > 0 ? now() + ttlSeconds * 1000 : null;

  return {
    kind: 'memory',

    /**
     * Increments `key`. If the new value would exceed `limit`, this method
     * undoes its own increment and returns { allowed: false, value } with the
     * value from BEFORE the attempt. Callers must NOT call decr() after a
     * refused incrWithLimit; call decr() only to release an allowed one.
     */
    async incrWithLimit(key, limit, ttlSeconds) {
      const e = live(key);
      const current = e ? e.value : 0;
      if (current + 1 > limit) return { allowed: false, value: current };
      if (e) e.value = current + 1;
      else map.set(key, { value: 1, expiresAt: expiry(ttlSeconds) });
      return { allowed: true, value: current + 1 };
    },

    /** Decrements `key`, never below 0. The TTL is left untouched. */
    async decr(key) {
      const e = live(key);
      if (e && e.value > 0) e.value -= 1;
    },

    async get(key) {
      const e = live(key);
      return e ? e.value : 0;
    },

    async set(key, value, ttlSeconds) {
      map.set(key, { value, expiresAt: expiry(ttlSeconds) });
    },

    async health() {
      return true;
    },
  };
}

let runtimeStore = null;

/** Module-level singleton memory store used at runtime. */
export function getStore() {
  if (!runtimeStore) runtimeStore = createMemoryStore();
  return runtimeStore;
}

/** Fresh, isolated memory store for tests. */
export function createTestStore(opts) {
  return createMemoryStore(opts);
}

function hasUpstashPair(env) {
  if (env === process.env) return getUpstashVarPair() !== null;
  const set = (n) => typeof env[n] === 'string' && env[n].trim() !== '';
  return (
    (set('UPSTASH_REDIS_REST_URL') && set('UPSTASH_REDIS_REST_TOKEN')) ||
    (set('KV_REST_API_URL') && set('KV_REST_API_TOKEN'))
  );
}

/**
 * Memory store when no Upstash pair is set. With a pair, uses the injected
 * `createUpstash(env)` factory, else the Upstash singleton (never a silent
 * fall back to memory).
 */
export function selectStore({ env = process.env, createUpstash } = {}) {
  if (!hasUpstashPair(env)) return getStore();
  if (typeof createUpstash === 'function') return createUpstash(env);
  return getUpstashStore(env);
}
