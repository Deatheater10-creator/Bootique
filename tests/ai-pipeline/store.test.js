import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryStore, createTestStore, selectStore, getStore, dayBucket, monthBucket,
  DAY_TTL_SECONDS, MONTH_TTL_SECONDS,
} from '../../api/_lib/store.js';
import { resetUpstashStore } from '../../api/_lib/upstash.js';

const clock = (t = 1_700_000_000_000) => {
  const c = { t, now: () => c.t };
  return c;
};

test('incrWithLimit allows up to limit and refuses limit+1', async () => {
  const s = createMemoryStore();
  for (let i = 1; i <= 3; i++) assert.deepEqual(await s.incrWithLimit('k', 3, 60), { allowed: true, value: i });
  assert.deepEqual(await s.incrWithLimit('k', 3, 60), { allowed: false, value: 3 });
  assert.equal(await s.get('k'), 3);
});

test('limit 0 is never allowed', async () => {
  const s = createMemoryStore();
  assert.deepEqual(await s.incrWithLimit('k', 0, 60), { allowed: false, value: 0 });
  assert.equal(await s.get('k'), 0);
});

test('decr floors at 0', async () => {
  const s = createMemoryStore();
  await s.decr('k');
  assert.equal(await s.get('k'), 0);
  await s.incrWithLimit('k', 5, 60);
  await s.decr('k');
  await s.decr('k');
  assert.equal(await s.get('k'), 0);
});

test('get of unknown key is 0; set/get round trip', async () => {
  const s = createMemoryStore();
  assert.equal(await s.get('nope'), 0);
  await s.set('a', 6, 60);
  assert.equal(await s.get('a'), 6);
  assert.equal(await s.health(), true);
});

test('keys expire after TTL and the TTL is not extended by later increments', async () => {
  const c = clock();
  const s = createMemoryStore({ now: c.now });
  await s.incrWithLimit('k', 10, 100);
  c.t += 60_000;
  await s.incrWithLimit('k', 10, 100);
  assert.equal(await s.get('k'), 2);
  c.t += 40_000; // 100 s after creation
  assert.equal(await s.get('k'), 0);
  assert.deepEqual(await s.incrWithLimit('k', 10, 100), { allowed: true, value: 1 });
  await s.set('t', 4, 10);
  c.t += 10_000;
  assert.equal(await s.get('t'), 0);
});

test('dayBucket and monthBucket use UTC boundaries', () => {
  assert.equal(dayBucket(Date.parse('2025-10-31T23:59:59.999Z')), '2025-10-31');
  assert.equal(dayBucket(Date.parse('2025-11-01T00:00:00Z')), '2025-11-01');
  assert.equal(monthBucket(Date.parse('2025-10-31T23:59:59.999Z')), '2025-10');
  assert.equal(monthBucket(Date.parse('2025-11-01T00:00:00Z')), '2025-11');
  assert.equal(dayBucket(Date.parse('2025-12-31T23:30:00-05:00')), '2026-01-01');
  assert.match(dayBucket(), /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(DAY_TTL_SECONDS >= 24 * 3600 && MONTH_TTL_SECONDS >= 31 * 86400);
});

test('selectStore: memory without Upstash env, Upstash store (never memory) with a pair', () => {
  assert.equal(selectStore({ env: {} }).kind, 'memory');
  assert.equal(selectStore().kind, 'memory');
  assert.equal(selectStore({ env: {} }), getStore());
  assert.notEqual(createTestStore(), getStore());
  const env = { UPSTASH_REDIS_REST_URL: 'https://x.example', UPSTASH_REDIS_REST_TOKEN: 't' };
  resetUpstashStore({}); // fake client; nothing is called
  try {
    const s = selectStore({ env });
    assert.equal(s.kind, 'upstash');
    assert.notEqual(s, getStore());
    assert.equal(selectStore({ env }), s); // singleton
  } finally {
    resetUpstashStore();
  }
  const fake = { kind: 'fake' };
  assert.equal(selectStore({ env, createUpstash: () => fake }), fake);

  const saved = { ...process.env };
  process.env.KV_REST_API_URL = 'https://y.example';
  process.env.KV_REST_API_TOKEN = 't';
  resetUpstashStore({});
  try {
    assert.equal(selectStore().kind, 'upstash');
  } finally {
    resetUpstashStore();
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    assert.equal(process.env.KV_REST_API_URL, saved.KV_REST_API_URL);
  }
});
