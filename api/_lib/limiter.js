// Limiter: per-visitor, per-IP and global counters on top of the Counter_Store.
//
// Results are { ok: true } or { ok: false, scope: 'visitor' | 'ip' | 'global' }.
// store.incrWithLimit undoes its own increment when it refuses, so this module
// only calls decr() to release an increment that WAS allowed.
// Any store failure becomes a store_unavailable FriendlyError (fail closed).
import { FriendlyError, CODES } from './errors.js';
import { parseNonNegativeInt } from './env.js';
import {
  getStore, dayBucket, monthBucket, DAY_TTL_SECONDS, MONTH_TTL_SECONDS,
} from './store.js';
import { normalizeIp } from './ip.js';

const KINDS = {
  new_costume: { key: 'new', visitorEnv: 'LIMIT_NEW_COSTUMES_PER_VISITOR', visitorDefault: 3, ipEnv: 'LIMIT_NEW_COSTUMES_PER_IP', ipDefault: 6 },
  alteration: { key: 'alt', visitorEnv: 'LIMIT_ALTERATIONS_PER_VISITOR', visitorDefault: 5, ipEnv: 'LIMIT_ALTERATIONS_PER_IP', ipDefault: 10 },
  forge: { key: 'forge', visitorEnv: 'LIMIT_FORGES_PER_VISITOR', visitorDefault: 1, ipEnv: 'LIMIT_FORGES_PER_IP', ipDefault: 2 },
};

const OK = Object.freeze({ ok: true });
const fail = (scope) => ({ ok: false, scope });

/**
 * A visitor id must be 1-100 characters of [A-Za-z0-9_-]. Anything else
 * (missing, wrong type, odd characters) shares the 'unknown' bucket, so a bad
 * id can never inject key separators or dodge the limits.
 */
export function sanitizeVisitorId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id) ? id : 'unknown';
}

function kindConfig(kind) {
  const cfg = KINDS[kind];
  if (!cfg) throw new Error(`unknown limiter kind: ${String(kind)}`);
  return cfg;
}

function storeUnavailable() {
  return new FriendlyError(
    CODES.STORE_UNAVAILABLE,
    'The boutique ledger is unavailable right now. Please try again later.',
    503,
  );
}

/** Builds the 429 limit_reached error for a refused result (placeholder wording). */
export function limitError(result, { kind } = {}) {
  const scope = result && result.scope ? result.scope : 'visitor';
  let message;
  if (scope === 'global' && kind === 'image') message = 'The boutique is closed tonight.';
  else if (scope === 'global') message = 'The boutique has reached its limit for today. Please come back tomorrow.';
  else if (scope === 'ip') message = 'Too many requests from this network today. Please come back tomorrow.';
  else message = 'You have reached your limit for today. Please come back tomorrow.';
  return new FriendlyError(CODES.LIMIT_REACHED, message, 429, { scope });
}

export function createLimiter({ store, env = process.env, now = () => Date.now() } = {}) {
  const st = store || getStore();
  const lim = (name, fallback) => parseNonNegativeInt(env[name], fallback);

  async function guard(fn) {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof FriendlyError) throw e;
      throw storeUnavailable();
    }
  }
  const incr = (key, limit, ttl) => guard(() => st.incrWithLimit(key, limit, ttl));
  const decr = (key) => guard(() => st.decr(key));
  const read = (key) => guard(() => st.get(key));
  // Best effort undo while another error is already being raised.
  const decrQuiet = async (key) => { try { await st.decr(key); } catch { /* ignore */ } };

  const day = () => dayBucket(now());
  const month = () => monthBucket(now());
  const keys = (cfg, visitorId, ip) => {
    const d = day();
    return {
      v: `visitor:${sanitizeVisitorId(visitorId)}:${cfg.key}:${d}`,
      i: `ip:${normalizeIp(ip)}:${cfg.key}:${d}`,
    };
  };

  return {
    /** Counts one concept request per visitor per day. Never released. */
    async countConceptRequest(visitorId) {
      const key = `visitor:${sanitizeVisitorId(visitorId)}:concept_req:${day()}`;
      const r = await incr(key, lim('LIMIT_CONCEPT_REQUESTS_PER_VISITOR', 15), DAY_TTL_SECONDS);
      return r.allowed ? OK : fail('visitor');
    },

    /** Reserves visitor then IP; a refusal leaves no counter changed. */
    async checkAndReserve(kind, visitorId, ip) {
      const cfg = kindConfig(kind);
      const k = keys(cfg, visitorId, ip);
      const v = await incr(k.v, lim(cfg.visitorEnv, cfg.visitorDefault), DAY_TTL_SECONDS);
      if (!v.allowed) return fail('visitor');
      let i;
      try {
        i = await incr(k.i, lim(cfg.ipEnv, cfg.ipDefault), DAY_TTL_SECONDS);
      } catch (e) {
        await decrQuiet(k.v);
        throw e;
      }
      if (!i.allowed) {
        await decr(k.v);
        return fail('ip');
      }
      return OK;
    },

    /** Undoes a successful checkAndReserve after a downstream failure. */
    async release(kind, visitorId, ip) {
      const k = keys(kindConfig(kind), visitorId, ip);
      await decr(k.v);
      await decr(k.i);
    },

    /** Reads the counters without incrementing; a limit of 0 always blocks. */
    async checkOnly(kind, visitorId, ip) {
      const cfg = kindConfig(kind);
      const k = keys(cfg, visitorId, ip);
      if ((await read(k.v)) >= lim(cfg.visitorEnv, cfg.visitorDefault)) return fail('visitor');
      if ((await read(k.i)) >= lim(cfg.ipEnv, cfg.ipDefault)) return fail('ip');
      return OK;
    },

    /** Counts one upload per IP per day. Never released. */
    async countUpload(ip) {
      const key = `ip:${normalizeIp(ip)}:uploads:${day()}`;
      const r = await incr(key, lim('LIMIT_UPLOADS_PER_IP', 8), DAY_TTL_SECONDS);
      return r.allowed ? OK : fail('ip');
    },

    /** Global image caps: day first, then month. A refusal leaves both unchanged. */
    async reserveImageCall() {
      const dKey = `global:images:${day()}`;
      const mKey = `global:images_month:${month()}`;
      const d = await incr(dKey, lim('LIMIT_IMAGES_PER_DAY', 25), DAY_TTL_SECONDS);
      if (!d.allowed) return fail('global');
      let m;
      try {
        m = await incr(mKey, lim('LIMIT_IMAGES_PER_MONTH', 120), MONTH_TTL_SECONDS);
      } catch (e) {
        await decrQuiet(dKey);
        throw e;
      }
      if (!m.allowed) {
        await decr(dKey);
        return fail('global');
      }
      return OK;
    },

    async releaseImageCall() {
      await decr(`global:images:${day()}`);
      await decr(`global:images_month:${month()}`);
    },

    /** Global Tripo daily cap. */
    async reserveForgeTask() {
      const r = await incr(`global:forge:${day()}`, lim('LIMIT_TRIPO_TASKS_PER_DAY', 2), DAY_TTL_SECONDS);
      return r.allowed ? OK : fail('global');
    },

    /** Undoes a successful reserveForgeTask after a downstream failure. */
    async releaseForgeTask() {
      await decr(`global:forge:${day()}`);
    },
  };
}

let defaultLimiter = null;
/** Limiter on the runtime store, created on first use. */
export function getLimiter() {
  if (!defaultLimiter) defaultLimiter = createLimiter({ store: getStore() });
  return defaultLimiter;
}
