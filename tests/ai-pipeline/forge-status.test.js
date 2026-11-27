import '../helpers/ai-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/forge-status.js';
import modelHandler from '../../api/mock-model.js';
import forgeHandler from '../../api/forge.js';
import { getForgeStatus } from '../../api/_lib/forge-status-service.js';
import { createMockTripoClient } from '../../api/_lib/mock-tripo.js';
import { loadFixture } from '../../api/_lib/mock.js';
import { FriendlyError } from '../../api/_lib/errors.js';

const T0 = Date.UTC(2025, 9, 31, 12);
const MOCK_ENV = { MOCK_AI: '1', MOCK_DELAY_FORGE_MS: '10000' };
const GLB_SIZE = loadFixture('model.glb').length;

function mockSetup({ at = T0 } = {}) {
  const clock = { t: at };
  const now = () => clock.t;
  const tripo = createMockTripoClient({ now, env: MOCK_ENV });
  const deps = { tripo, env: MOCK_ENV, now };
  return {
    clock,
    start: async () => (await tripo.startMultiviewTask({})).taskId,
    get: (query) => getForgeStatus({ query, deps }),
  };
}

function fakeTripo({ status, balance = { balance: 120, frozen: 5 }, balanceError, statusError } = {}) {
  return {
    async status() {
      if (statusError) throw statusError;
      return status;
    },
    async balance() {
      if (balanceError) throw balanceError;
      return balance;
    },
  };
}
const fake = (o) => ({ tripo: fakeTripo(o), env: MOCK_ENV, now: () => T0 });

const rejects = (p, code, status) =>
  assert.rejects(p, (e) => e instanceof FriendlyError && e.code === code && (!status || e.httpStatus === status));

function fakeRes() {
  return {
    headers: {}, statusCode: 0, body: undefined, raw: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}
function rawRes() {
  return {
    headers: {}, statusCode: 0, raw: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(b) { this.raw = b; },
  };
}

async function withEnv(patch, fn) {
  const saved = {};
  for (const k of Object.keys(patch)) {
    saved[k] = process.env[k];
    if (patch[k] === undefined) delete process.env[k]; else process.env[k] = patch[k];
  }
  try { return await fn(); } finally {
    for (const k of Object.keys(saved)) {
      if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
    }
  }
}

test('balance=1 returns the balance (and frozen) only', async () => {
  const r = await getForgeStatus({ query: { balance: '1' }, deps: fake({}) });
  assert.deepEqual(r, { balance: 120, frozen: 5 });
  const m = await mockSetup().get({ balance: '1' });
  assert.equal(m.balance, 300);
  assert.equal('status' in m, false);
});

test('mock task mid-way: integer progress, running, balance', async () => {
  const s = mockSetup();
  const id = await s.start();
  s.clock.t = T0 + 5000;
  const r = await s.get({ taskId: id });
  assert.equal(r.status, 'running');
  assert.equal(r.progress, 50);
  assert.equal(r.balance, 300);
  assert.equal('modelUrl' in r, false);
});

test('progress never decreases and reaches 100 only at the end', async () => {
  const s = mockSetup();
  const id = await s.start();
  let last = -1;
  for (let ms = 0; ms <= 12000; ms += 500) {
    s.clock.t = T0 + ms;
    const r = await s.get({ taskId: id });
    assert.ok(Number.isInteger(r.progress) && r.progress >= last);
    last = r.progress;
    if (ms < 10000) assert.ok(r.progress < 100 && r.status !== 'success');
    else assert.ok(r.progress === 100 && r.status === 'success');
  }
});

test('success carries link, fixture size and tooLargeForFunction false', async () => {
  const s = mockSetup();
  const id = await s.start();
  s.clock.t = T0 + 10000;
  const r = await s.get({ taskId: id });
  assert.equal(r.modelUrl, '/api/mock-model');
  assert.equal(r.sizeBytes, GLB_SIZE);
  assert.equal(r.tooLargeForFunction, false);
});

test('a 5 MB model is flagged tooLargeForFunction', async () => {
  const r = await getForgeStatus({
    query: { taskId: 'abc' },
    deps: fake({ status: { status: 'success', progress: 100, modelUrl: 'https://x.test/m.glb', sizeBytes: 5 * 1024 * 1024 } }),
  });
  assert.equal(r.tooLargeForFunction, true);
  assert.equal(r.modelUrl, 'https://x.test/m.glb');
});

test('missing, empty or invalid task id gives 400 and no status', async () => {
  const s = mockSetup();
  for (const q of [{}, { taskId: '' }, { taskId: '   ' }, { taskId: 'a/b' }, { taskId: 'x'.repeat(201) }]) {
    await rejects(s.get(q), 'bad_request', 400);
  }
});

test('unknown task id gives 404', async () => {
  await rejects(mockSetup().get({ taskId: 'nope' }), 'bad_request', 404);
  await rejects(
    getForgeStatus({ query: { taskId: 'abc' }, deps: fake({ statusError: Object.assign(new Error('x'), { status: 404 }) }) }),
    'bad_request', 404,
  );
});

test('cancelled, banned, expired and unknown statuses show as failed', async () => {
  for (const st of ['failed', 'cancelled', 'banned', 'expired', 'weird']) {
    const r = await getForgeStatus({ query: { taskId: 'abc' }, deps: fake({ status: { status: st, progress: 40 } }) });
    assert.equal(r.status, 'failed');
    assert.equal(r.progress, 40);
    assert.equal(typeof r.error.message, 'string');
  }
});

test('progress is clamped to an integer, 99 at most before success', async () => {
  const r = await getForgeStatus({ query: { taskId: 'abc' }, deps: fake({ status: { status: 'running', progress: 250.7 } }) });
  assert.equal(r.progress, 99);
  const n = await getForgeStatus({ query: { taskId: 'abc' }, deps: fake({ status: { status: 'queued', progress: -3 } }) });
  assert.equal(n.progress, 0);
});

test('a failing balance call still returns the status with balance null', async () => {
  const r = await getForgeStatus({
    query: { taskId: 'abc' },
    deps: fake({ status: { status: 'running', progress: 10 }, balanceError: new Error('down') }),
  });
  assert.equal(r.status, 'running');
  assert.equal(r.balance, null);
});

test('mock task older than 24 h reports failed', async () => {
  const s = mockSetup();
  const id = await s.start();
  s.clock.t = T0 + 25 * 3600 * 1000;
  assert.equal((await s.get({ taskId: id })).status, 'failed');
});

test('real mode without TRIPO_API_KEY names it; with both set nothing is called (internal_error)', async () => {
  const env = { TRIPO_MODEL_VERSION: 'v1' };
  await assert.rejects(getForgeStatus({ query: { taskId: 'abc' }, deps: { env } }), (e) =>
    e.code === 'missing_env' && e.extra.missing.includes('TRIPO_API_KEY') && !e.extra.missing.includes('TRIPO_MODEL_VERSION'));
  await rejects(
    getForgeStatus({ query: { taskId: 'abc' }, deps: { env: { TRIPO_API_KEY: 'k', TRIPO_MODEL_VERSION: 'v' } } }),
    'internal_error', 500,
  );
});

test('handler: POST gives 405, GET gives no-store JSON', async () => {
  const post = fakeRes();
  await handler({ method: 'POST', headers: {}, query: {} }, post);
  assert.equal(post.statusCode, 405);
  assert.equal(post.headers.allow, 'GET, HEAD');
  const get = fakeRes();
  await handler({ method: 'GET', headers: {}, query: { balance: '1' } }, get);
  assert.equal(get.statusCode, 200);
  assert.equal(get.body.balance, 300);
  assert.equal(get.headers['cache-control'], 'no-store');
  const bad = fakeRes();
  await handler({ method: 'GET', headers: {}, url: '/api/forge-status?taskId=' }, bad);
  assert.equal(bad.statusCode, 400);
});

test('handler in mock mode (no delay) returns success for a task started by the mock forge', async () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16, 1), Buffer.from([0xff, 0xd9])]);
  const image = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  const call = async (body) => {
    const res = fakeRes();
    await forgeHandler({ method: 'POST', headers: { 'x-visitor-id': 'status-test' }, body, socket: { remoteAddress: '203.0.113.77' } }, res);
    return res;
  };
  const uploads = {};
  for (const view of ['front', 'right', 'back', 'left']) uploads[view] = (await call({ view, image })).body.uploadRef;
  const started = await call({ uploads });
  assert.equal(started.statusCode, 200, JSON.stringify(started.body));
  const res = fakeRes();
  await handler({ method: 'GET', headers: {}, query: { taskId: started.body.taskId } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'success');
  assert.equal(res.body.progress, 100);
  assert.equal(res.body.sizeBytes, GLB_SIZE);
});

test('mock-model serves the fixture bytes in mock mode', async () => {
  const res = rawRes();
  await modelHandler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['content-type'], 'model/gltf-binary');
  assert.equal(res.headers['content-length'], String(GLB_SIZE));
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.ok(Buffer.compare(res.raw, loadFixture('model.glb')) === 0);
});

test('mock-model gives 404 when Mock_Mode is off and 405 for POST', async () => {
  await withEnv({ MOCK_AI: '0' }, async () => {
    const res = rawRes();
    await modelHandler({ method: 'GET', headers: {} }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(JSON.parse(res.raw).code, 'bad_request');
  });
  const res = rawRes();
  await modelHandler({ method: 'POST', headers: {} }, res);
  assert.equal(res.statusCode, 405);
});
