import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import {
  ENV_NAMES,
  isMockMode,
  requireEnv,
  assertEnv,
  getUpstashVarPair,
  getStoreKind,
  listEnvStatus,
  parseNonNegativeInt,
} from '../../api/_lib/env.js';

const SECRET = 'sk-test-SECRET-VALUE';

function withEnv(vars, fn) {
  const saved = {};
  for (const k of Object.keys(vars)) saved[k] = process.env[k];
  try {
    for (const [k, v] of Object.entries(vars)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    return fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('ENV_NAMES matches the variable names in .env.example', () => {
  const text = readFileSync(new URL('../../.env.example', import.meta.url), 'utf8');
  const names = text
    .split(/\r?\n/)
    .map((l) => /^([A-Z][A-Z0-9_]*)=/.exec(l))
    .filter(Boolean)
    .map((m) => m[1]);
  assert.deepEqual([...ENV_NAMES].sort(), [...names].sort());
});

test('isMockMode is read at call time', () => {
  withEnv({ MOCK_AI: '0' }, () => assert.equal(isMockMode(), false));
  withEnv({ MOCK_AI: '1' }, () => assert.equal(isMockMode(), true));
});

test('missing env names the variable and never prints a value', () => {
  withEnv({ GEMINI_API_KEY: SECRET, TEXT_MODEL: undefined }, () => {
    const r = requireEnv(['GEMINI_API_KEY', 'TEXT_MODEL']);
    assert.deepEqual(r, { ok: false, missing: ['TEXT_MODEL'] });
    assert.deepEqual(requireEnv(['GEMINI_API_KEY']), { ok: true });
    assert.throws(
      () => assertEnv(['GEMINI_API_KEY', 'TEXT_MODEL']),
      (e) => {
        assert.equal(e.code, 'missing_env');
        assert.equal(e.httpStatus, 500);
        assert.match(e.message, /TEXT_MODEL/);
        assert.ok(!JSON.stringify(e.toJSON()).includes(SECRET));
        assert.ok(!e.message.includes(SECRET));
        return true;
      },
    );
  });
});

test('listEnvStatus reports booleans and never a value', () => {
  withEnv({ GEMINI_API_KEY: SECRET, TEXT_MODEL: '' }, () => {
    const s = listEnvStatus();
    assert.equal(s.GEMINI_API_KEY, true);
    assert.equal(s.TEXT_MODEL, false);
    assert.deepEqual(Object.keys(s).sort(), [...ENV_NAMES].sort());
    assert.ok(Object.values(s).every((v) => typeof v === 'boolean'));
    assert.ok(!JSON.stringify(s).includes(SECRET));
  });
});

test('Upstash pair order and store kind', () => {
  const clear = {
    UPSTASH_REDIS_REST_URL: undefined,
    UPSTASH_REDIS_REST_TOKEN: undefined,
    KV_REST_API_URL: undefined,
    KV_REST_API_TOKEN: undefined,
  };
  withEnv(clear, () => {
    assert.equal(getUpstashVarPair(), null);
    assert.equal(getStoreKind(), 'memory');
  });
  withEnv({ ...clear, UPSTASH_REDIS_REST_URL: 'https://x' }, () => {
    assert.equal(getUpstashVarPair(), null);
  });
  withEnv({ ...clear, KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: SECRET }, () => {
    assert.equal(getUpstashVarPair(), 'KV_REST_API');
    assert.equal(getStoreKind(), 'upstash');
  });
  withEnv(
    {
      UPSTASH_REDIS_REST_URL: 'https://a',
      UPSTASH_REDIS_REST_TOKEN: 't',
      KV_REST_API_URL: 'https://b',
      KV_REST_API_TOKEN: 't',
    },
    () => assert.equal(getUpstashVarPair(), 'UPSTASH_REDIS_REST'),
  );
});

test('parseNonNegativeInt handles 0, empty, negative, fractional and non-numeric', () => {
  assert.equal(parseNonNegativeInt('0', 7), 0);
  assert.equal(parseNonNegativeInt(0, 7), 0);
  assert.equal(parseNonNegativeInt(' 12 ', 7), 12);
  assert.equal(parseNonNegativeInt('', 7), 7);
  assert.equal(parseNonNegativeInt(undefined, 7), 7);
  assert.equal(parseNonNegativeInt('-3', 7), 7);
  assert.equal(parseNonNegativeInt(-3, 7), 7);
  assert.equal(parseNonNegativeInt('1.5', 7), 7);
  assert.equal(parseNonNegativeInt(1.5, 7), 7);
  assert.equal(parseNonNegativeInt('abc', 7), 7);
  assert.equal(parseNonNegativeInt('NaN', 7), 7);
  assert.equal(parseNonNegativeInt(NaN, 7), 7);
});

test('parseNonNegativeInt returns whole numbers unchanged and fallback otherwise', () => {
  fc.assert(
    fc.property(fc.nat(1_000_000), fc.nat(1000), (n, fb) => {
      assert.equal(parseNonNegativeInt(String(n), fb), n);
      assert.equal(parseNonNegativeInt(-n - 1, fb), fb);
    }),
  );
});
