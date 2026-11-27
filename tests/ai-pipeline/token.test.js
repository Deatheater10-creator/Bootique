import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  issueToken, verifyToken, decrementToken, resolveTokenSecret, conceptHash,
  DEV_SECRET, TOKEN_TTL_MS, TOKEN_CALLS,
} from '../../api/_lib/token.js';

const SECRET = 'unit-test-secret';
const NOW = 1_700_000_000_000;
const concept = { name: 'Fangs a Latte', pieces: [{ a: 1, b: 2 }], refused: null };
const other = { ...concept, name: 'Ghosted' };

const withEnv = (vars, fn) => {
  const saved = {};
  for (const k of Object.keys(vars)) saved[k] = process.env[k];
  Object.assign(process.env, vars);
  try { return fn(); } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
};

test('valid token is accepted and carries 6 calls and a 1 hour expiry', () => {
  const t = issueToken(concept, { secret: SECRET, now: NOW });
  const r = verifyToken(t, concept, { secret: SECRET, now: NOW + 1000 });
  assert.equal(r.valid, true);
  assert.equal(r.payload.remaining, TOKEN_CALLS);
  assert.equal(r.payload.exp, NOW + TOKEN_TTL_MS);
});

test('concept hash ignores key order', () => {
  assert.equal(conceptHash({ a: 1, b: { c: 2, d: 3 } }), conceptHash({ b: { d: 3, c: 2 }, a: 1 }));
  assert.notEqual(conceptHash({ a: 1 }), conceptHash({ a: 2 }));
});

test('rejections: missing, malformed, forged, expired, other concept, exhausted', () => {
  const t = issueToken(concept, { secret: SECRET, now: NOW });
  const opts = { secret: SECRET, now: NOW };
  assert.equal(verifyToken(undefined, concept, opts).reason, 'missing');
  assert.equal(verifyToken('', concept, opts).reason, 'missing');
  assert.equal(verifyToken(42, concept, opts).reason, 'malformed');
  assert.equal(verifyToken('abc', concept, opts).reason, 'malformed');
  assert.equal(verifyToken('a.b.c', concept, opts).reason, 'malformed');
  assert.equal(verifyToken('!!!.???', concept, opts).reason, 'malformed');
  // forged: signed with another secret, and a tampered signature of the wrong length
  assert.equal(verifyToken(issueToken(concept, { secret: 'other', now: NOW }), concept, opts).reason, 'bad_signature');
  assert.equal(verifyToken(t.slice(0, -4), concept, opts).reason, 'bad_signature');
  // forged payload (remaining raised) keeps the old signature
  const [p, s] = t.split('.');
  const body = JSON.parse(Buffer.from(p, 'base64url').toString());
  const forged = `${Buffer.from(JSON.stringify({ ...body, remaining: 99 })).toString('base64url')}.${s}`;
  assert.equal(verifyToken(forged, concept, opts).reason, 'bad_signature');
  assert.equal(verifyToken(t, concept, { secret: SECRET, now: NOW + TOKEN_TTL_MS }).reason, 'expired');
  assert.equal(verifyToken(t, other, opts).reason, 'concept_mismatch');
  assert.equal(verifyToken(t, concept, { ...opts, remaining: 0 }).reason, 'exhausted');
});

test('7th call is rejected: six uses allowed, then exhausted', () => {
  const t = issueToken(concept, { secret: SECRET, now: NOW });
  let remaining = TOKEN_CALLS;
  for (let i = 0; i < TOKEN_CALLS; i += 1) {
    assert.equal(verifyToken(t, concept, { secret: SECRET, now: NOW, remaining }).valid, true);
    remaining = decrementToken(remaining);
  }
  assert.equal(remaining, 0);
  assert.equal(verifyToken(t, concept, { secret: SECRET, now: NOW, remaining }).reason, 'exhausted');
});

test('decrementToken never goes below 0', () => {
  assert.equal(decrementToken(6), 5);
  assert.equal(decrementToken(1), 0);
  assert.equal(decrementToken(0), 0);
  assert.equal(decrementToken(-3), 0);
  assert.equal(decrementToken(NaN), 0);
});

test('rejection changes no counter and does not mutate inputs', () => {
  const counter = { remaining: 3 };
  const c = JSON.parse(JSON.stringify(concept));
  const t = issueToken(c, { secret: SECRET, now: NOW });
  const before = JSON.stringify({ counter, c });
  for (const [tok, con, o] of [
    ['junk', c, {}],
    [t, other, {}],
    [t, c, { now: NOW + TOKEN_TTL_MS }],
    [t, c, { secret: 'wrong' }],
  ]) {
    const r = verifyToken(tok, con, { secret: SECRET, now: NOW, remaining: counter.remaining, ...o });
    assert.equal(r.valid, false);
  }
  assert.equal(JSON.stringify({ counter, c }), before);
});

test('mock mode: empty TOKEN_SECRET resolves to the dev secret', () => {
  withEnv({ MOCK_AI: '1', TOKEN_SECRET: '' }, () => {
    assert.equal(resolveTokenSecret(), DEV_SECRET);
  });
});

test('real mode: empty TOKEN_SECRET throws missing_env naming TOKEN_SECRET', () => {
  assert.throws(
    () => resolveTokenSecret({ MOCK_AI: '0', TOKEN_SECRET: '' }),
    (e) => e.code === 'missing_env' && e.message.includes('TOKEN_SECRET'),
  );
  assert.equal(resolveTokenSecret({ MOCK_AI: '0', TOKEN_SECRET: 'real' }), 'real');
});

test('dev-secret token is refused when MOCK_AI is not 1', () => {
  const t = issueToken(concept, { secret: DEV_SECRET, now: NOW, env: { MOCK_AI: '1' } });
  const mockOk = verifyToken(t, concept, { secret: DEV_SECRET, now: NOW, env: { MOCK_AI: '1' } });
  assert.equal(mockOk.valid, true);
  const real = verifyToken(t, concept, { secret: DEV_SECRET, now: NOW, env: { MOCK_AI: '0' } });
  assert.deepEqual(real, { valid: false, reason: 'bad_signature' });
  assert.throws(() => issueToken(concept, { secret: DEV_SECRET, now: NOW, env: { MOCK_AI: '0' } }));
  assert.throws(
    () => resolveTokenSecret({ MOCK_AI: '0', TOKEN_SECRET: DEV_SECRET }),
    (e) => e.code === 'missing_env',
  );
});
