import '../helpers/ai-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/forge.js';
import { uploadView, startForge, FORGE_MIN_CREDITS } from '../../api/_lib/forge-service.js';
import { parseMockTaskId } from '../../api/_lib/mock-tripo.js';
import { createTestStore, dayBucket } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { FriendlyError } from '../../api/_lib/errors.js';

const NOW = Date.UTC(2025, 9, 31, 12);
const DAY = dayBucket(NOW);
const V = 'visitor1';
const IP = '203.0.113.9';

const jpegBuf = (extra = 16) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(extra, 1), Buffer.from([0xff, 0xd9])]);
const jpegUrl = (buf = jpegBuf()) => `data:image/jpeg;base64,${buf.toString('base64')}`;
const REFS = { front: 'tok-front', right: 'tok-right', back: 'tok-back', left: 'tok-left' };

// Fake Tripo client that records every call.
function fakeTripo({ balance = { balance: 300, frozen: 0 }, startError, balanceError } = {}) {
  const calls = { upload: [], start: [], balance: 0 };
  return {
    calls,
    async upload(a) {
      calls.upload.push(a);
      return { fileToken: `tok-${a.filename.replace('.jpg', '')}` };
    },
    async startMultiviewTask(a) {
      calls.start.push(a);
      if (startError) throw startError;
      return { taskId: 'task-1' };
    },
    async status() { return {}; },
    async balance() {
      calls.balance += 1;
      if (balanceError) throw balanceError;
      return balance;
    },
  };
}

function setup({ env = { MOCK_AI: '1' }, tripo = fakeTripo(), timeoutMs } = {}) {
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env, now: () => NOW });
  const deps = { limiter, tripo, env, now: () => NOW, timeoutMs };
  return {
    store,
    tripo,
    upload: (body, o = {}) => uploadView({ body, visitorId: V, ip: IP, deps: { ...deps, ...o } }),
    start: (body, o = {}) => startForge({ body, visitorId: V, ip: IP, deps: { ...deps, ...o } }),
    forgeCounts: async () => [
      await store.get(`visitor:${V}:forge:${DAY}`),
      await store.get(`ip:${IP}:forge:${DAY}`),
      await store.get(`global:forge:${DAY}`),
    ],
    uploadCount: () => store.get(`ip:${IP}:uploads:${DAY}`),
  };
}

const rejects = (p, code, status) =>
  assert.rejects(p, (e) => e instanceof FriendlyError && e.code === code && (!status || e.httpStatus === status));

function fakeRes() {
  return {
    headers: {}, statusCode: 0, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test('valid upload returns { view, uploadRef } and calls tripo.upload once', async () => {
  const { upload, tripo, uploadCount } = setup();
  const r = await upload({ view: 'front', image: jpegUrl() });
  assert.deepEqual(r, { view: 'front', uploadRef: 'tok-front' });
  assert.equal(tripo.calls.upload.length, 1);
  assert.equal(tripo.calls.upload[0].mimeType, 'image/jpeg');
  assert.ok(Buffer.isBuffer(tripo.calls.upload[0].data));
  assert.equal(await uploadCount(), 1);
});

test('bare base64 JPEG is accepted', async () => {
  const { upload } = setup();
  const r = await upload({ view: 'left', image: jpegBuf().toString('base64') });
  assert.equal(r.view, 'left');
});

test('invalid uploads are rejected with 400, no Tripo call and no count', async () => {
  const { upload, tripo, uploadCount, forgeCounts } = setup();
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
  const bad = [
    { view: 'front', image: `data:image/png;base64,${png.toString('base64')}` }, // PNG, not converted
    { view: 'front', image: png.toString('base64') },
    { view: 'top', image: jpegUrl() },
    { view: 'front', image: jpegUrl(jpegBuf(1024 * 1024)) }, // over 1 MB
    { view: 'front', image: '' },
    { view: 'front' },
    { image: jpegUrl() },
  ];
  for (const body of bad) await rejects(upload(body), 'bad_request', 400);
  assert.equal(tripo.calls.upload.length, 0);
  assert.equal(await uploadCount(), 0);
  assert.deepEqual(await forgeCounts(), [0, 0, 0]);
});

test('the 9th upload from one IP is rejected with scope ip and no Tripo call', async () => {
  const { upload, tripo } = setup();
  for (let i = 0; i < 8; i += 1) await upload({ view: 'front', image: jpegUrl() });
  assert.equal(tripo.calls.upload.length, 8);
  await assert.rejects(upload({ view: 'front', image: jpegUrl() }), (e) =>
    e.code === 'limit_reached' && e.httpStatus === 429 && e.extra.scope === 'ip');
  assert.equal(tripo.calls.upload.length, 8);
});

test('upload leaves the forge counts unchanged', async () => {
  const { upload, forgeCounts } = setup();
  await upload({ view: 'back', image: jpegUrl() });
  assert.deepEqual(await forgeCounts(), [0, 0, 0]);
});

test('upload is refused (checkOnly) when the visitor forge limit is already used, upload count stays', async () => {
  const { upload, start, tripo, uploadCount } = setup();
  await start({ uploads: REFS });
  await assert.rejects(upload({ view: 'front', image: jpegUrl() }), (e) =>
    e.code === 'limit_reached' && e.httpStatus === 429 && e.extra.scope === 'visitor');
  assert.equal(tripo.calls.upload.length, 0);
  assert.equal(await uploadCount(), 1);
});

test('upload failure from Tripo maps to a friendly error (429 busy, other internal)', async () => {
  const t = fakeTripo();
  t.upload = async () => { throw Object.assign(new Error('x'), { status: 429 }); };
  await rejects(setup({ tripo: t }).upload({ view: 'front', image: jpegUrl() }), 'busy', 429);
  t.upload = async () => { throw new Error('boom secret'); };
  await assert.rejects(setup({ tripo: t }).upload({ view: 'front', image: jpegUrl() }), (e) =>
    e.code === 'internal_error' && !e.message.includes('secret'));
});

test('real mode without Tripo env gives missing_env and no count', async () => {
  const { upload, uploadCount, tripo } = setup({ env: { MOCK_AI: '' } });
  await assert.rejects(upload({ view: 'front', image: jpegUrl() }), (e) =>
    e.code === 'missing_env' && e.extra.missing.includes('TRIPO_API_KEY'));
  assert.equal(await uploadCount(), 0);
  assert.equal(tripo.calls.upload.length, 0);
});

test('real mode with env set but no client wired gives internal_error without network', async () => {
  const env = { MOCK_AI: '', TRIPO_API_KEY: 'k', TRIPO_MODEL_VERSION: 'v' };
  const { upload } = setup({ env });
  await rejects(upload({ view: 'front', image: jpegUrl() }, { tripo: undefined }), 'internal_error', 500);
});

test('start success returns taskId, counts visitor/IP/global once, views sent front/left/back/right', async () => {
  const { start, tripo, forgeCounts } = setup();
  const r = await start({ uploads: REFS });
  assert.deepEqual(r, { taskId: 'task-1' });
  assert.deepEqual(await forgeCounts(), [1, 1, 1]);
  assert.equal(tripo.calls.start.length, 1);
  assert.deepEqual(Object.keys(tripo.calls.start[0].uploads), ['front', 'left', 'back', 'right']);
  assert.deepEqual(Object.values(tripo.calls.start[0].uploads), ['tok-front', 'tok-left', 'tok-back', 'tok-right']);
  assert.equal(tripo.calls.start[0].lightGlb, false);
});

test('TRIPO_LIGHT_GLB=1 is passed to Tripo', async () => {
  const { start, tripo } = setup({ env: { MOCK_AI: '1', TRIPO_LIGHT_GLB: '1' } });
  await start({ uploads: REFS });
  assert.equal(tripo.calls.start[0].lightGlb, true);
});

test('missing, duplicated or malformed views are rejected with no task and no reservation', async () => {
  const { start, tripo, forgeCounts } = setup();
  const { left, ...noLeft } = REFS;
  const bad = [
    { uploads: noLeft },
    { uploads: { ...REFS, back: '' } },
    { uploads: { ...REFS, back: REFS.front } },
    { uploads: { ...REFS, right: 7 } },
    { uploads: { ...REFS, right: 'has space' } },
    { uploads: { ...REFS, extra: 'x' } },
    { uploads: [] },
    { uploads: null },
    {},
  ];
  for (const body of bad) await rejects(start(body), 'bad_request', 400);
  assert.equal(tripo.calls.start.length, 0);
  assert.equal(tripo.calls.balance, 0);
  assert.deepEqual(await forgeCounts(), [0, 0, 0]);
});

test('the error for a missing view names the view', async () => {
  const { start } = setup();
  const { back, ...rest } = REFS;
  await assert.rejects(start({ uploads: rest }), (e) => /back/.test(e.message));
});

test('visitor forge limit reached gives 429 scope visitor with no task', async () => {
  const { start, tripo, forgeCounts } = setup();
  await start({ uploads: REFS });
  await assert.rejects(start({ uploads: REFS }), (e) =>
    e.code === 'limit_reached' && e.httpStatus === 429 && e.extra.scope === 'visitor');
  assert.equal(tripo.calls.start.length, 1);
  assert.deepEqual(await forgeCounts(), [1, 1, 1]);
});

test('global Tripo cap reached gives 429 scope global and releases visitor and IP counts', async () => {
  const { start, tripo, forgeCounts, store } = setup({ env: { MOCK_AI: '1', LIMIT_TRIPO_TASKS_PER_DAY: '1' } });
  await store.set(`global:forge:${DAY}`, 1, 3600);
  await assert.rejects(start({ uploads: REFS }), (e) =>
    e.code === 'limit_reached' && e.httpStatus === 429 && e.extra.scope === 'global');
  assert.equal(tripo.calls.balance, 0);
  assert.equal(tripo.calls.start.length, 0);
  assert.deepEqual(await forgeCounts(), [0, 0, 1]);
});

test('balance below the minimum gives a friendly error and releases all counts', async () => {
  const { start, tripo, forgeCounts } = setup({ tripo: fakeTripo({ balance: { balance: FORGE_MIN_CREDITS - 1, frozen: 0 } }) });
  await assert.rejects(start({ uploads: REFS }), (e) =>
    e.code === 'limit_reached' && e.httpStatus === 429 && /embers/.test(e.message));
  assert.equal(tripo.calls.start.length, 0);
  assert.deepEqual(await forgeCounts(), [0, 0, 0]);
});

test('balance exactly at the minimum is enough', async () => {
  const { start } = setup({ tripo: fakeTripo({ balance: { balance: FORGE_MIN_CREDITS, frozen: 0 } }) });
  assert.deepEqual(await start({ uploads: REFS }), { taskId: 'task-1' });
});

test('unreadable balance gives internal_error and releases all counts', async () => {
  for (const t of [
    fakeTripo({ balanceError: new Error('net') }),
    fakeTripo({ balance: { balance: 'lots' } }),
    fakeTripo({ balance: null }),
  ]) {
    const { start, forgeCounts } = setup({ tripo: t });
    await rejects(start({ uploads: REFS }), 'internal_error', 500);
    assert.deepEqual(await forgeCounts(), [0, 0, 0]);
    assert.equal(t.calls.start.length, 0);
  }
});

test('Tripo 429 on start gives busy and restores the counts', async () => {
  const t = fakeTripo({ startError: Object.assign(new Error('rate'), { status: 429 }) });
  const { start, forgeCounts } = setup({ tripo: t });
  await rejects(start({ uploads: REFS }), 'busy', 429);
  assert.deepEqual(await forgeCounts(), [0, 0, 0]);
});

test('Tripo timeout on start gives timeout and restores the counts; other errors give internal_error', async () => {
  const slow = fakeTripo();
  slow.startMultiviewTask = () => new Promise(() => {});
  const a = setup({ tripo: slow, timeoutMs: 20 });
  await rejects(a.start({ uploads: REFS }), 'timeout', 504);
  assert.deepEqual(await a.forgeCounts(), [0, 0, 0]);

  const b = setup({ tripo: fakeTripo({ startError: new Error('boom') }) });
  await rejects(b.start({ uploads: REFS }), 'internal_error', 500);
  assert.deepEqual(await b.forgeCounts(), [0, 0, 0]);
});

test('limiter.releaseForgeTask decrements the global forge counter', async () => {
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env: {}, now: () => NOW });
  await limiter.reserveForgeTask();
  assert.equal(await store.get(`global:forge:${DAY}`), 1);
  await limiter.releaseForgeTask();
  assert.equal(await store.get(`global:forge:${DAY}`), 0);
});

test('handler: GET gives 405 with no-store', async () => {
  const res = fakeRes();
  await handler({ method: 'GET', headers: {}, socket: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.headers.allow, 'POST');
});

test('handler: unknown shape, non-JSON and oversized bodies give 400', async () => {
  for (const body of [{ hello: 1 }, '{nope', undefined, 'x'.repeat(1_600_000)]) {
    const res = fakeRes();
    await handler({ method: 'POST', headers: {}, socket: {}, body }, res);
    assert.equal(res.statusCode, 400);
  }
});

test('handler in mock mode: four uploads then start returns a mock task id', async () => {
  const headers = { 'x-visitor-id': 'e2e-forge', 'x-forwarded-for': '198.51.100.21' };
  const uploads = {};
  for (const view of ['front', 'right', 'back', 'left']) {
    const res = fakeRes();
    await handler({ method: 'POST', headers, socket: {}, body: { view, image: jpegUrl() } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.view, view);
    uploads[view] = res.body.uploadRef;
  }
  assert.equal(new Set(Object.values(uploads)).size, 4);
  const res = fakeRes();
  const before = Date.now();
  await handler({ method: 'POST', headers, socket: {}, body: { uploads } }, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body.taskId, /^mock-\d+-[0-9a-f]+$/);
  assert.ok(parseMockTaskId(res.body.taskId) >= before);
});
