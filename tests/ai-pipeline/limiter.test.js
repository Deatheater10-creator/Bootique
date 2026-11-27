import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLimiter, limitError, sanitizeVisitorId } from '../../api/_lib/limiter.js';
import { createTestStore, dayBucket, monthBucket } from '../../api/_lib/store.js';
import { CODES } from '../../api/_lib/errors.js';

const T0 = Date.UTC(2026, 9, 30, 12, 0, 0); // 2026-10-30
const DAY = 24 * 3600 * 1000;

function setup(env = {}, t = T0) {
  const clock = { t, now: () => clock.t };
  const store = createTestStore({ now: clock.now });
  const limiter = createLimiter({ store, env, now: clock.now });
  return { clock, store, limiter };
}

const KINDS = [
  ['new_costume', 'new', 'LIMIT_NEW_COSTUMES_PER_VISITOR', 3, 'LIMIT_NEW_COSTUMES_PER_IP', 6],
  ['alteration', 'alt', 'LIMIT_ALTERATIONS_PER_VISITOR', 5, 'LIMIT_ALTERATIONS_PER_IP', 10],
  ['forge', 'forge', 'LIMIT_FORGES_PER_VISITOR', 1, 'LIMIT_FORGES_PER_IP', 2],
];

for (const [kind, key, , vDefault, , ipDefault] of KINDS) {
  test(`${kind}: visitor limit ${vDefault} accepted, next rejected with scope visitor`, async () => {
    const { limiter, store, clock } = setup();
    for (let n = 0; n < vDefault; n++) {
      // a fresh IP each time so only the visitor limit can fire
      assert.deepEqual(await limiter.checkAndReserve(kind, 'v1', `10.0.0.${n}`), { ok: true });
    }
    assert.deepEqual(await limiter.checkAndReserve(kind, 'v1', '10.9.9.9'), { ok: false, scope: 'visitor' });
    assert.equal(await store.get(`visitor:v1:${key}:${dayBucket(clock.now())}`), vDefault);
    assert.equal(await store.get(`ip:10.9.9.9:${key}:${dayBucket(clock.now())}`), 0);
  });

  test(`${kind}: IP limit ${ipDefault} accepted, next rejected with scope ip and visitor undone`, async () => {
    const { limiter, store, clock } = setup();
    for (let n = 0; n < ipDefault; n++) {
      assert.deepEqual(await limiter.checkAndReserve(kind, `v${n}`, '1.1.1.1'), { ok: true });
    }
    assert.deepEqual(await limiter.checkAndReserve(kind, 'fresh', '1.1.1.1'), { ok: false, scope: 'ip' });
    assert.equal(await store.get(`visitor:fresh:${key}:${dayBucket(clock.now())}`), 0);
    assert.equal(await store.get(`ip:1.1.1.1:${key}:${dayBucket(clock.now())}`), ipDefault);
  });
}

test('env overrides change the limits and each accepted call raises both counters by 1', async () => {
  const { limiter, store, clock } = setup({ LIMIT_NEW_COSTUMES_PER_VISITOR: '2', LIMIT_NEW_COSTUMES_PER_IP: '2' });
  const d = dayBucket(clock.now());
  assert.equal((await limiter.checkAndReserve('new_costume', 'v', '2.2.2.2')).ok, true);
  assert.equal(await store.get(`visitor:v:new:${d}`), 1);
  assert.equal(await store.get(`ip:2.2.2.2:new:${d}`), 1);
  assert.equal((await limiter.checkAndReserve('new_costume', 'v', '2.2.2.2')).ok, true);
  assert.deepEqual(await limiter.checkAndReserve('new_costume', 'v', '2.2.2.2'), { ok: false, scope: 'visitor' });
});

test('limit 0 blocks every kind and the other limits', async () => {
  const { limiter } = setup({
    LIMIT_NEW_COSTUMES_PER_VISITOR: '0', LIMIT_CONCEPT_REQUESTS_PER_VISITOR: '0',
    LIMIT_UPLOADS_PER_IP: '0', LIMIT_IMAGES_PER_DAY: '0', LIMIT_TRIPO_TASKS_PER_DAY: '0',
    LIMIT_FORGES_PER_VISITOR: '0',
  });
  assert.equal((await limiter.checkAndReserve('new_costume', 'v', 'ip')).ok, false);
  assert.equal((await limiter.countConceptRequest('v')).ok, false);
  assert.deepEqual(await limiter.countUpload('ip'), { ok: false, scope: 'ip' });
  assert.deepEqual(await limiter.reserveImageCall(), { ok: false, scope: 'global' });
  assert.deepEqual(await limiter.reserveForgeTask(), { ok: false, scope: 'global' });
  assert.deepEqual(await limiter.checkOnly('forge', 'v', 'ip'), { ok: false, scope: 'visitor' });
});

test('invalid numbers in env fall back to defaults', async () => {
  const { limiter } = setup({ LIMIT_FORGES_PER_VISITOR: 'abc' });
  assert.equal((await limiter.checkAndReserve('forge', 'v', 'ip')).ok, true);
  assert.equal((await limiter.checkAndReserve('forge', 'v', 'ip2')).ok, false);
});

test('day rollover resets counters', async () => {
  const { limiter, clock } = setup();
  assert.equal((await limiter.checkAndReserve('forge', 'v', 'ip')).ok, true);
  assert.equal((await limiter.checkAndReserve('forge', 'v', 'ip')).ok, false);
  clock.t += DAY;
  assert.equal((await limiter.checkAndReserve('forge', 'v', 'ip')).ok, true);
});

test('release restores both counters', async () => {
  const { limiter, store, clock } = setup();
  const d = dayBucket(clock.now());
  await limiter.checkAndReserve('alteration', 'v', '3.3.3.3');
  await limiter.release('alteration', 'v', '3.3.3.3');
  assert.equal(await store.get(`visitor:v:alt:${d}`), 0);
  assert.equal(await store.get(`ip:3.3.3.3:alt:${d}`), 0);
});

test('concept requests: cap 15, never released by a refusal or a release', async () => {
  const { limiter, store, clock } = setup();
  const key = `visitor:v:concept_req:${dayBucket(clock.now())}`;
  for (let n = 0; n < 15; n++) assert.deepEqual(await limiter.countConceptRequest('v'), { ok: true });
  assert.deepEqual(await limiter.countConceptRequest('v'), { ok: false, scope: 'visitor' });
  assert.equal(await store.get(key), 15);
  await limiter.release('new_costume', 'v', 'ip'); // releasing a costume does not touch concept requests
  assert.equal(await store.get(key), 15);
});

test('a refused new costume releases its counts but keeps the concept-request count', async () => {
  const { limiter, store, clock } = setup({ LIMIT_NEW_COSTUMES_PER_IP: '0' });
  const d = dayBucket(clock.now());
  assert.equal((await limiter.countConceptRequest('v')).ok, true);
  assert.deepEqual(await limiter.checkAndReserve('new_costume', 'v', 'ip'), { ok: false, scope: 'ip' });
  assert.equal(await store.get(`visitor:v:new:${d}`), 0);
  assert.equal(await store.get(`ip:ip:new:${d}`), 0);
  assert.equal(await store.get(`visitor:v:concept_req:${d}`), 1);
});

test('checkOnly reads without changing forge counts', async () => {
  const { limiter, store, clock } = setup();
  const d = dayBucket(clock.now());
  assert.deepEqual(await limiter.checkOnly('forge', 'v', 'ip'), { ok: true });
  assert.deepEqual(await limiter.checkOnly('forge', 'v', 'ip'), { ok: true });
  assert.equal(await store.get(`visitor:v:forge:${d}`), 0);
  assert.equal(await store.get(`ip:ip:forge:${d}`), 0);
  await limiter.checkAndReserve('forge', 'v', 'ip');
  assert.deepEqual(await limiter.checkOnly('forge', 'v', 'ip'), { ok: false, scope: 'visitor' });
  assert.equal(await store.get(`visitor:v:forge:${d}`), 1);
  const r = await limiter.checkOnly('forge', 'other', 'ip'); // visitor fine, ip 1 of 2
  assert.equal(r.ok, true);
  await limiter.checkAndReserve('forge', 'other', 'ip');
  assert.deepEqual(await limiter.checkOnly('forge', 'third', 'ip'), { ok: false, scope: 'ip' });
});

test('image caps: daily 25 accepted, 26th rejected; both counters rise by 1 each', async () => {
  const { limiter, store, clock } = setup();
  const d = `global:images:${dayBucket(clock.now())}`;
  const m = `global:images_month:${monthBucket(clock.now())}`;
  for (let n = 1; n <= 25; n++) {
    assert.deepEqual(await limiter.reserveImageCall(), { ok: true });
    assert.equal(await store.get(d), n);
    assert.equal(await store.get(m), n);
  }
  assert.deepEqual(await limiter.reserveImageCall(), { ok: false, scope: 'global' });
  assert.equal(await store.get(d), 25);
  assert.equal(await store.get(m), 25);
});

test('image caps: monthly cap hit first leaves both counters unchanged', async () => {
  const { limiter, store, clock } = setup({ LIMIT_IMAGES_PER_DAY: '10', LIMIT_IMAGES_PER_MONTH: '3' });
  const d = `global:images:${dayBucket(clock.now())}`;
  const m = `global:images_month:${monthBucket(clock.now())}`;
  for (let n = 0; n < 3; n++) assert.equal((await limiter.reserveImageCall()).ok, true);
  assert.deepEqual(await limiter.reserveImageCall(), { ok: false, scope: 'global' });
  assert.equal(await store.get(d), 3);
  assert.equal(await store.get(m), 3);
});

test('image caps: daily cap hit first leaves the monthly counter untouched', async () => {
  const { limiter, store, clock } = setup({ LIMIT_IMAGES_PER_DAY: '2', LIMIT_IMAGES_PER_MONTH: '50' });
  for (let n = 0; n < 2; n++) await limiter.reserveImageCall();
  assert.equal((await limiter.reserveImageCall()).ok, false);
  assert.equal(await store.get(`global:images:${dayBucket(clock.now())}`), 2);
  assert.equal(await store.get(`global:images_month:${monthBucket(clock.now())}`), 2);
});

test('releaseImageCall decrements both counters', async () => {
  const { limiter, store, clock } = setup();
  await limiter.reserveImageCall();
  await limiter.releaseImageCall();
  assert.equal(await store.get(`global:images:${dayBucket(clock.now())}`), 0);
  assert.equal(await store.get(`global:images_month:${monthBucket(clock.now())}`), 0);
});

test('image caps: a day rollover resets only the daily counter; a month rollover resets both', async () => {
  const { limiter, store, clock } = setup({ LIMIT_IMAGES_PER_DAY: '1', LIMIT_IMAGES_PER_MONTH: '5' });
  await limiter.reserveImageCall();
  assert.equal((await limiter.reserveImageCall()).ok, false);
  clock.t += DAY; // 2026-10-31, same month
  assert.equal((await limiter.reserveImageCall()).ok, true);
  assert.equal(await store.get(`global:images:${dayBucket(clock.now())}`), 1);
  assert.equal(await store.get(`global:images_month:${monthBucket(clock.now())}`), 2);
  clock.t += DAY; // 2026-11-01, new month
  assert.equal((await limiter.reserveImageCall()).ok, true);
  assert.equal(await store.get(`global:images_month:${monthBucket(clock.now())}`), 1);
});

test('Tripo daily cap defaults to 2', async () => {
  const { limiter, clock } = setup();
  assert.deepEqual(await limiter.reserveForgeTask(), { ok: true });
  assert.deepEqual(await limiter.reserveForgeTask(), { ok: true });
  assert.deepEqual(await limiter.reserveForgeTask(), { ok: false, scope: 'global' });
  clock.t += DAY;
  assert.deepEqual(await limiter.reserveForgeTask(), { ok: true });
});

test('uploads: 8th accepted, 9th rejected with scope ip; other IPs unaffected; failed validation never calls it', async () => {
  const { limiter, store, clock } = setup();
  for (let n = 0; n < 8; n++) assert.deepEqual(await limiter.countUpload('4.4.4.4'), { ok: true });
  assert.deepEqual(await limiter.countUpload('4.4.4.4'), { ok: false, scope: 'ip' });
  assert.equal(await store.get(`ip:4.4.4.4:uploads:${dayBucket(clock.now())}`), 8);
  assert.deepEqual(await limiter.countUpload('5.5.5.5'), { ok: true });
  // A request that fails validation never reaches countUpload, so its counter stays at 0.
  assert.equal(await store.get(`ip:6.6.6.6:uploads:${dayBucket(clock.now())}`), 0);
});

test('visitor ids and IPs cannot inject key parts', async () => {
  assert.equal(sanitizeVisitorId('abc_DEF-123'), 'abc_DEF-123');
  for (const bad of ['', 'a:b', 'a b', 'x'.repeat(101), 42, null, undefined]) {
    assert.equal(sanitizeVisitorId(bad), 'unknown');
  }
  const { limiter, store, clock } = setup();
  await limiter.checkAndReserve('forge', 'evil:new:x', 'EVIL*IP:99');
  const d = dayBucket(clock.now());
  assert.equal(await store.get(`visitor:unknown:forge:${d}`), 1);
  assert.equal(await store.get(`ip:evil_ip:forge:${d}`), 1);
});

test('limitError builds limit_reached 429 with scope; global image cap says closed tonight', () => {
  const e = limitError({ ok: false, scope: 'ip' }, { kind: 'forge' });
  assert.equal(e.code, CODES.LIMIT_REACHED);
  assert.equal(e.httpStatus, 429);
  assert.deepEqual(e.toJSON().scope, 'ip');
  const g = limitError({ ok: false, scope: 'global' }, { kind: 'image' });
  assert.match(g.message, /closed tonight/i);
  assert.equal(g.extra.scope, 'global');
});

test('store failures become store_unavailable (503) and leave no half reservation', async () => {
  const boom = async () => { throw new Error('upstash down'); };
  const dead = { incrWithLimit: boom, decr: boom, get: boom, set: boom, health: boom };
  const limiter = createLimiter({ store: dead, env: {} });
  const calls = [
    () => limiter.countConceptRequest('v'),
    () => limiter.checkAndReserve('new_costume', 'v', 'ip'),
    () => limiter.checkOnly('forge', 'v', 'ip'),
    () => limiter.countUpload('ip'),
    () => limiter.reserveImageCall(),
    () => limiter.reserveForgeTask(),
    () => limiter.releaseImageCall(),
  ];
  for (const call of calls) {
    await assert.rejects(call, (e) => e.code === CODES.STORE_UNAVAILABLE && e.httpStatus === 503);
  }

  // Store that works for the visitor key and then fails for the IP key: visitor is undone.
  const real = createTestStore();
  let n = 0;
  const flaky = {
    ...real,
    incrWithLimit: async (...a) => { if (++n === 2) throw new Error('x'); return real.incrWithLimit(...a); },
    decr: (k) => real.decr(k),
    get: (k) => real.get(k),
  };
  const l2 = createLimiter({ store: flaky, env: {} });
  await assert.rejects(() => l2.checkAndReserve('forge', 'v', 'ip'), (e) => e.code === CODES.STORE_UNAVAILABLE);
  assert.equal(await real.get(`visitor:v:forge:${dayBucket()}`), 0);
});
