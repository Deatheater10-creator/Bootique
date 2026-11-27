// Paint_Token: signed proof that a Concept came from /api/concept.
// Format: base64url(payload JSON) + '.' + base64url(HMAC-SHA256(payloadPart, secret)).
// Payload: { id, conceptHash, exp, remaining }.
//
// This module is store-agnostic and pure: it never reads or writes a counter. The
// authoritative remaining-call count lives in the Counter_Store (token:{id}:remaining);
// callers pass it to verifyToken as `remaining`. A rejected verify changes nothing.
//
// Secret rules:
// - MOCK_AI=1 and TOKEN_SECRET empty -> the fixed DEV_SECRET.
// - MOCK_AI!=1 and TOKEN_SECRET empty -> missing_env FriendlyError naming TOKEN_SECRET.
// - MOCK_AI!=1 and the secret equals DEV_SECRET (even if set in TOKEN_SECRET) -> refused:
//   resolveTokenSecret/issueToken throw, verifyToken returns { valid:false, reason:'bad_signature' }.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { FriendlyError, CODES, missingEnvError } from './errors.js';

export const DEV_SECRET = 'mock-dev-secret-do-not-use-in-prod';
export const TOKEN_TTL_MS = 3_600_000;
export const TOKEN_CALLS = 6;

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const BASE64URL = /^[A-Za-z0-9_-]+$/;

/** Returns the signing secret for env, or throws a FriendlyError. Never logs the value. */
export function resolveTokenSecret(env = process.env) {
  const mock = env.MOCK_AI === '1';
  const raw = typeof env.TOKEN_SECRET === 'string' ? env.TOKEN_SECRET.trim() : '';
  if (raw === '') {
    if (mock) return DEV_SECRET;
    throw missingEnvError('TOKEN_SECRET');
  }
  if (raw === DEV_SECRET && !mock) {
    throw new FriendlyError(
      CODES.MISSING_ENV,
      'Server setup is incomplete. TOKEN_SECRET must not be the development secret.',
      500,
      { missing: ['TOKEN_SECRET'] },
    );
  }
  return raw;
}

function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    return `{${Object.keys(v).sort()
      .filter((k) => v[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

/** sha256 hex of the canonical (sorted-key, recursive) JSON of the concept. */
export function conceptHash(concept) {
  return createHash('sha256').update(canonical(concept)).digest('hex');
}

const sign = (part, secret) => createHmac('sha256', secret).update(part).digest();

function devSecretRefused(secret, env) {
  return secret === DEV_SECRET && env.MOCK_AI !== '1';
}

/** @returns {string} token. Throws if the secret is empty or is the dev secret outside mock mode. */
export function issueToken(concept, { secret, now = Date.now(), env = process.env } = {}) {
  if (typeof secret !== 'string' || secret === '') throw missingEnvError('TOKEN_SECRET');
  if (devSecretRefused(secret, env)) throw missingEnvError('TOKEN_SECRET');
  const payload = {
    id: randomBytes(12).toString('hex'),
    conceptHash: conceptHash(concept),
    exp: now + TOKEN_TTL_MS,
    remaining: TOKEN_CALLS,
  };
  const part = b64u(JSON.stringify(payload));
  return `${part}.${b64u(sign(part, secret))}`;
}

function parsePayload(part) {
  if (!BASE64URL.test(part)) return null;
  try {
    const p = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    if (
      p && typeof p === 'object' && typeof p.id === 'string' && p.id !== '' &&
      typeof p.conceptHash === 'string' && Number.isFinite(p.exp) &&
      Number.isInteger(p.remaining)
    ) return p;
  } catch { /* fall through */ }
  return null;
}

/**
 * Pure check; never throws, never mutates its inputs.
 * `remaining` (optional) is the server-side count from the Counter_Store; when given it
 * overrides payload.remaining. remaining <= 0 -> 'exhausted'.
 * @returns {{valid:true, payload:object} | {valid:false, reason:string}}
 */
export function verifyToken(token, concept, { secret, now = Date.now(), remaining, env = process.env } = {}) {
  if (token === undefined || token === null || token === '') return { valid: false, reason: 'missing' };
  if (typeof token !== 'string') return { valid: false, reason: 'malformed' };
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1] || !BASE64URL.test(parts[1])) {
    return { valid: false, reason: 'malformed' };
  }
  const payload = parsePayload(parts[0]);
  if (!payload) return { valid: false, reason: 'malformed' };

  if (typeof secret !== 'string' || secret === '' || devSecretRefused(secret, env)) {
    return { valid: false, reason: 'bad_signature' };
  }
  const given = Buffer.from(parts[1], 'base64url');
  const expected = sign(parts[0], secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { valid: false, reason: 'bad_signature' };
  }
  if (!(now < payload.exp)) return { valid: false, reason: 'expired' };
  if (payload.conceptHash !== conceptHash(concept)) return { valid: false, reason: 'concept_mismatch' };
  const left = typeof remaining === 'number' ? remaining : payload.remaining;
  if (!(left > 0)) return { valid: false, reason: 'exhausted' };
  return { valid: true, payload: { ...payload } };
}

/** Remaining calls after one use; never below 0. The store update happens in paint.js. */
export function decrementToken(remaining) {
  const n = Number.isFinite(remaining) ? Math.floor(remaining) : 0;
  return Math.max(0, n - 1);
}
