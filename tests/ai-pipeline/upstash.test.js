import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createUpstashStore, pickUpstashCredentials } from '../../api/_lib/upstash.js';
import { createLimiter } from '../../api/_lib/limiter.js';

/** In-memory stand-in for the @upstash/redis client; records every call. */
function fakeClient() {
  const data = new Map();
  const calls = [];
  const rec = (name, ...args) => calls.push([name, ...args]);
  return {
    data,
    calls,
    async incr(k) { rec('incr', k); const v = (data.get(k) ?? 0) + 1; data.set(k, v); return v; },
    async decr(k) { rec('decr', k); const v = (data.get(k) ?? 0) - 1; data.set(k, v); return v; },
    async expire(k, s, opt) { rec('expire', k, s, opt); return 1; },
    async get(k) { rec('get', k); return data.has(k) ? data.get(k) : null; },
    async set(k, v, opts) { rec('set', k, v, opts); data.set(k, v); return 'OK'; },
    async ping() { rec('ping'); return 'PONG'; },
  };
}

test('EXPIRE NX runs only when INCR returns 1, with the given ttl', async () => {
  const c = fakeClient();
  const s = createUpstashStore({ client: c });
  await s.incrWithLimit('k', 5, 90);
  await s.incrWithLimit('k', 5, 90);
  const expires = c.calls.filter(([n]) => n === 'expire');
  assert.deepEqual(expires, [['expire', 'k', 90, 'NX']]);
});

test('refusal at limit+1 undoes the increment and reports the earlier value', async () => {
  const c = fakeClient();
  const s = createUpstashStore({ client: c });
  for (let i = 1; i <= 2; i++) assert.deepEqual(await s.incrWithLimit('k', 2, 60), { allowed: true, value: i });
  assert.deepEqual(await s.incrWithLimit('k', 2, 60), { allowed: false, value: 2 });
  assert.equal(c.data.get('k'), 2);
  assert.equal(await s.get('k'), 2);
});

test('limit 0 is never allowed and leaves 0', async () => {
  const c = fakeClient();
  const s = createUpstashStore({ client: c });
  assert.deepEqual(await s.incrWithLimit('k', 0, 60), { allowed: false, value: 0 });
  assert.equal(c.data.get('k'), 0);
});

test('decr floors at 0 and keeps the TTL', async () => {
  const c = fakeClient();
  const s = createUpstashStore({ client: c });
  await s.decr('k');
  assert.equal(c.data.get('k'), 0);
  assert.deepEqual(c.calls.at(-1), ['set', 'k', 0, { keepTtl: true }]);
  await s.incrWithLimit('k', 5, 60);
  await s.decr('k');
  assert.equal(c.data.get('k'), 0);
});

test('get absent is 0; set uses EX; health true', async () => {
  const c = fakeClient();
  const s = createUpstashStore({ client: c });
  assert.equal(await s.get('nope'), 0);
  await s.set('a', 6, 3600);
  assert.deepEqual(c.calls.at(-1), ['set', 'a', 6, { ex: 3600 }]);
  assert.equal(await s.get('a'), 6);
  assert.equal(await s.health(), true);
});

test('credentials: UPSTASH pair wins over KV; none throws store_unavailable', () => {
  const both = {
    UPSTASH_REDIS_REST_URL: 'https://u.example', UPSTASH_REDIS_REST_TOKEN: 'tu',
    KV_REST_API_URL: 'https://k.example', KV_REST_API_TOKEN: 'tk',
  };
  assert.deepEqual(pickUpstashCredentials(both), { url: 'https://u.example', token: 'tu' });
  const kvOnly = { KV_REST_API_URL: 'https://k.example', KV_REST_API_TOKEN: 'tk', UPSTASH_REDIS_REST_URL: 'https://u.example' };
  assert.deepEqual(pickUpstashCredentials(kvOnly), { url: 'https://k.example', token: 'tk' });
  assert.equal(pickUpstashCredentials({}), null);
  assert.throws(() => createUpstashStore({ env: {} }), (e) => e.code === 'store_unavailable' && e.httpStatus === 503);
});

test('health is false (and never throws) when ping fails', async () => {
  const c = fakeClient();
  c.ping = async () => { throw new Error('down'); };
  assert.equal(await createUpstashStore({ client: c }).health(), false);
});

test('a failing client makes the limiter answer store_unavailable, with no memory fallback', async () => {
  const secret = 'SECRET-TOKEN-123';
  const c = fakeClient();
  c.incr = async () => { throw new Error(`boom ${secret}`); };
  const limiter = createLimiter({ store: createUpstashStore({ client: c }), env: {} });
  await assert.rejects(
    () => limiter.checkAndReserve('new_costume', 'visitor1', '1.2.3.4'),
    (e) => {
      assert.equal(e.code, 'store_unavailable');
      assert.equal(e.httpStatus, 503);
      assert.ok(!String(e.message).includes(secret));
      return true;
    },
  );
  assert.equal(c.data.size, 0);
});

test('missing-credentials error does not contain the token', () => {
  const env = { UPSTASH_REDIS_REST_URL: 'https://u.example', UPSTASH_REDIS_REST_TOKEN: '   ' };
  try {
    createUpstashStore({ env });
    assert.fail('should throw');
  } catch (e) {
    assert.ok(!e.message.includes('u.example'));
  }
});
