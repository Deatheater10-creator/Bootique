import '../helpers/ai-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/concept.js';
import { createConcept } from '../../api/_lib/concept-service.js';
import { createTestStore, dayBucket } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { loadConceptFixture } from '../../api/_lib/mock.js';
import { verifyToken, DEV_SECRET } from '../../api/_lib/token.js';
import { FriendlyError } from '../../api/_lib/errors.js';

const NOW = Date.UTC(2025, 9, 31, 12);
const DAY = dayBucket(NOW);
const V = 'visitor1';
const IP = '203.0.113.9';

function setup({ replies = [], env = { MOCK_AI: '1' }, timeoutMs } = {}) {
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env, now: () => NOW });
  const calls = [];
  const queue = [...replies];
  const model = {
    async generate(args) {
      calls.push(args);
      const r = queue.length ? queue.shift() : JSON.stringify(loadConceptFixture());
      if (r instanceof Error) throw r;
      if (typeof r === 'function') return r();
      return r;
    },
  };
  const deps = { limiter, store, model, now: () => NOW, env, timeoutMs, sleep: async () => {}, busyRetryDelayMs: 0 };
  const run = (body, o = {}) => createConcept({ body, visitorId: V, ip: IP, deps: { ...deps, ...o } });
  const count = (k) => store.get(`${k}`);
  return { store, calls, run, count, deps };
}

const altered = (summary = 'Taller collar.') => ({ ...loadConceptFixture(), change_summary: summary });
const refusedConcept = () => ({
  refused: { reason: 'Not that one.', alternative_wish: 'A friendly ghost' },
  name: '', tagline: '', wish_quote: '', why_this_is_you: '', palette: [], pieces: [],
  visual_brief: '', safety_notes: [], change_summary: null,
});
const rejects = (p, code, status) =>
  assert.rejects(p, (e) => e instanceof FriendlyError && e.code === code && (!status || e.httpStatus === status));

test('success returns a valid concept and a token the verifier accepts, no remaining or used key written', async () => {
  const { run, store, calls } = setup();
  const r = await run({ wish: '  I run on coffee  ' });
  assert.equal(calls.length, 1);
  assert.equal(r.concept.name, 'Fangs a Latte');
  const v = verifyToken(r.paintToken, r.concept, { secret: DEV_SECRET, now: NOW });
  assert.equal(v.valid, true);
  assert.equal(await store.get(`token:${v.payload.id}:remaining`), 0);
  assert.equal(await store.get(`token:${v.payload.id}:used`), 0);
  assert.equal(await store.get(`visitor:${V}:new:${DAY}`), 1);
});

test('wish length gate: 0 and 501 rejected without counters or model call, 1 and 500 accepted', async () => {
  const { run, calls, store } = setup();
  for (const wish of ['', '   ', 'x'.repeat(501), 5, undefined]) {
    await rejects(run({ wish }), 'bad_request', 400);
  }
  assert.equal(calls.length, 0);
  assert.equal(await store.get(`visitor:${V}:concept_req:${DAY}`), 0);
  await run({ wish: 'a' });
  await run({ wish: 'b'.repeat(500) });
  assert.equal(calls.length, 2);
});

test('current and alteration must come as a valid pair', async () => {
  const { run, calls, store } = setup();
  const cur = loadConceptFixture();
  await rejects(run({ wish: 'w', current: cur }), 'bad_request');
  await rejects(run({ wish: 'w', alteration: 'taller' }), 'bad_request');
  await rejects(run({ wish: 'w', current: { nope: 1 }, alteration: 'taller' }), 'bad_request');
  await rejects(run({ wish: 'w', current: cur, alteration: '  ' }), 'bad_request');
  await rejects(run({ wish: 'w', current: cur, alteration: 'x'.repeat(501) }), 'bad_request');
  await rejects(run({ wish: 'w', current: cur, alteration: 7 }), 'bad_request');
  assert.equal(calls.length, 0);
  assert.equal(await store.get(`visitor:${V}:concept_req:${DAY}`), 0);
  assert.equal(await store.get(`visitor:${V}:alt:${DAY}`), 0);
});

test('alteration requires change_summary and uses the alteration counter', async () => {
  const { run, calls, store } = setup({ replies: [JSON.stringify(loadConceptFixture()), JSON.stringify(altered())] });
  const r = await run({ wish: 'w', current: loadConceptFixture(), alteration: 'taller collar' });
  assert.equal(calls.length, 2); // first reply had change_summary null, so it was retried
  assert.equal(r.concept.change_summary, 'Taller collar.');
  assert.equal(await store.get(`visitor:${V}:alt:${DAY}`), 1);
  assert.equal(await store.get(`visitor:${V}:new:${DAY}`), 0);
});

test('invalid JSON twice: exactly 2 calls, friendly error, no token, reservation released', async () => {
  const { run, calls, count } = setup({ replies: ['not json', '{"also":"bad"}'] });
  await rejects(run({ wish: 'w' }), 'internal_error', 502);
  assert.equal(calls.length, 2);
  assert.equal(await count(`visitor:${V}:new:${DAY}`), 0);
  assert.equal(await count(`ip:${IP}:new:${DAY}`), 0);
  assert.equal(await count(`visitor:${V}:concept_req:${DAY}`), 1);
});

test('invalid then valid succeeds with 2 calls', async () => {
  const { run, calls } = setup({ replies: ['oops'] });
  const r = await run({ wish: 'w' });
  assert.equal(calls.length, 2);
  assert.ok(r.paintToken);
});

test('refusal: no token, no retry, reservation released, concept-request count kept', async () => {
  const { run, calls, count } = setup({ replies: [JSON.stringify(refusedConcept())] });
  const r = await run({ wish: 'w' });
  assert.deepEqual(r, { refused: { reason: 'Not that one.', alternative_wish: 'A friendly ghost' } });
  assert.equal(calls.length, 1);
  assert.equal(await count(`visitor:${V}:new:${DAY}`), 0);
  assert.equal(await count(`ip:${IP}:new:${DAY}`), 0);
  assert.equal(await count(`visitor:${V}:concept_req:${DAY}`), 1);
});

test('model 429 gives busy after one retry, two calls, reservation released', async () => {
  const err = Object.assign(new Error('rate'), { status: 429 });
  const { run, calls, count } = setup({ replies: [err, err] });
  await rejects(run({ wish: 'w' }), 'busy', 429);
  assert.equal(calls.length, 2);
  assert.equal(await count(`visitor:${V}:new:${DAY}`), 0);
  assert.equal(await count(`ip:${IP}:new:${DAY}`), 0);
});

test('other model errors give internal_error and release', async () => {
  const { run, count } = setup({ replies: [new Error('boom secret-detail')] });
  await assert.rejects(run({ wish: 'w' }), (e) => e.code === 'internal_error' && !e.message.includes('secret-detail'));
  assert.equal(await count(`visitor:${V}:new:${DAY}`), 0);
});

test('model timeout gives timeout error and releases', async () => {
  const never = () => new Promise(() => {});
  const { run, count } = setup({ replies: [never], timeoutMs: 20 });
  await rejects(run({ wish: 'w' }), 'timeout', 504);
  assert.equal(await count(`visitor:${V}:new:${DAY}`), 0);
});

test('missing TOKEN_SECRET outside mock mode names it, calls nothing, leaks no values', async () => {
  const env = { MOCK_AI: '0', GEMINI_API_KEY: 'key-value-abc', TEXT_MODEL: 'model-value-xyz' };
  const { run, calls, count } = setup({ env });
  await assert.rejects(run({ wish: 'w' }), (e) => {
    assert.equal(e.code, 'missing_env');
    const s = JSON.stringify(e.toJSON());
    assert.ok(s.includes('TOKEN_SECRET'));
    assert.ok(!s.includes('key-value-abc') && !s.includes('model-value-xyz'));
    return true;
  });
  assert.equal(calls.length, 0);
  assert.equal(await count(`visitor:${V}:new:${DAY}`), 0);
});

test('the 16th request is rejected with scope visitor even if the first 15 were refusals', async () => {
  const refusal = JSON.stringify(refusedConcept());
  const { run, calls } = setup({ replies: Array(15).fill(refusal) });
  for (let i = 0; i < 15; i += 1) {
    const r = await run({ wish: `w${i}` });
    assert.ok(r.refused);
  }
  await assert.rejects(run({ wish: 'again' }), (e) =>
    e.code === 'limit_reached' && e.httpStatus === 429 && e.extra.scope === 'visitor');
  assert.equal(calls.length, 15);
});

test('new-costume cap refuses the 4th costume with 429 and no model call', async () => {
  const { run, calls } = setup();
  for (let i = 0; i < 3; i += 1) await run({ wish: 'w' });
  await rejects(run({ wish: 'w' }), 'limit_reached', 429);
  assert.equal(calls.length, 3);
});

function fakeRes() {
  return {
    headers: {}, statusCode: 0, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test('handler: GET gives 405 with no-store', async () => {
  const res = fakeRes();
  await handler({ method: 'GET', headers: {}, socket: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('handler: non-JSON and oversized bodies give 400', async () => {
  for (const body of ['{nope', undefined, 'x'.repeat(70 * 1024)]) {
    const res = fakeRes();
    await handler({ method: 'POST', headers: {}, socket: {}, body }, res);
    assert.equal(res.statusCode, 400);
  }
});

test('handler in mock mode returns the fixture concept end to end', async () => {
  const res = fakeRes();
  await handler({
    method: 'POST',
    headers: { 'x-visitor-id': 'e2e-visitor', 'x-forwarded-for': '198.51.100.7' },
    socket: {},
    body: { wish: 'I run on coffee and never sleep' },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.concept, loadConceptFixture());
  assert.equal(typeof res.body.paintToken, 'string');
});

test('handler in mock mode: alteration returns a non-empty change_summary', async () => {
  const res = fakeRes();
  await handler({
    method: 'POST',
    headers: { 'x-visitor-id': 'e2e-alt', 'x-forwarded-for': '198.51.100.8' },
    socket: {},
    body: { wish: 'coffee', current: loadConceptFixture(), alteration: 'taller collar' },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body.concept.change_summary, /^Mock alteration: taller collar/);
});
