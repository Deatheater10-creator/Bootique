import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTripoClient, TRIPO_BASE_URL } from '../../api/_lib/tripo.js';
import { CODES } from '../../api/_lib/errors.js';
import { getForgeStatus } from '../../api/_lib/forge-status-service.js';

const KEY = 'tsk_SECRET_KEY_value_123';
const ENV = { TRIPO_API_KEY: KEY, TRIPO_MODEL_VERSION: 'v-test-1' };

function jsonRes(status, body) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}
function fakeFetch(res) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, init });
    return typeof res === 'function' ? res(url, init) : res;
  };
  f.calls = calls;
  return f;
}
const client = (fetch, env = ENV, extra = {}) => createTripoClient({ env, fetch, ...extra });
const rejectsWith = async (p, code) => {
  await assert.rejects(p, (e) => {
    assert.equal(e.code, code);
    assert.ok(!String(e.message).includes(KEY));
    return true;
  });
};

test('upload sends multipart to /files with Bearer header and returns the token', async () => {
  const f = fakeFetch(jsonRes(200, { code: 0, data: { file_token: 'file_abc' } }));
  const r = await client(f).upload({ data: Buffer.from([0xff, 0xd8, 0xff]), mimeType: 'image/jpeg', filename: 'front.jpg' });
  assert.deepEqual(r, { fileToken: 'file_abc' });
  const { url, init } = f.calls[0];
  assert.equal(url, `${TRIPO_BASE_URL}/files`);
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
  assert.ok(init.body instanceof FormData);
  assert.equal(init.body.get('file').name, 'front.jpg');
});

test('start sends view-key inputs in order, model from env, no HD options by default', async () => {
  const f = fakeFetch(jsonRes(200, { code: 0, data: { task_id: 'T1' } }));
  const uploads = { right: 'r', back: 'b', front: 'f', left: 'l' };
  const r = await client(f).startMultiviewTask({ uploads, lightGlb: false });
  assert.deepEqual(r, { taskId: 'T1' });
  const { url, init } = f.calls[0];
  assert.equal(url, `${TRIPO_BASE_URL}/generation/multiview-to-model`);
  assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
  const body = JSON.parse(init.body);
  assert.deepEqual(body, { model: 'v-test-1', inputs: [{ front: 'f' }, { left: 'l' }, { back: 'b' }, { right: 'r' }] });
});

test('start with lightGlb sends texture:false and compress:geometry', async () => {
  const f = fakeFetch(jsonRes(200, { code: 0, data: { task_id: 'T2' } }));
  await client(f).startMultiviewTask({ uploads: { front: 'f', left: 'l', back: 'b', right: 'r' }, lightGlb: true });
  const body = JSON.parse(f.calls[0].init.body);
  assert.equal(body.texture, false);
  assert.equal(body.compress, 'geometry');
  assert.ok(!('geometry_quality' in body) && !('texture_quality' in body));
});

test('status parses running and success', async () => {
  const running = fakeFetch(jsonRes(200, { code: 0, data: { status: 'running', progress: 40 } }));
  const a = await client(running).status('T1');
  assert.equal(running.calls[0].url, `${TRIPO_BASE_URL}/tasks/T1`);
  assert.equal(a.status, 'running');
  assert.equal(a.progress, 40);
  assert.equal(a.modelUrl, undefined);
  const done = fakeFetch(jsonRes(200, { code: 0, data: { status: 'success', progress: 100, output: { model_url: 'https://x/m.glb' } } }));
  const b = await client(done).status('T1');
  assert.equal(b.modelUrl, 'https://x/m.glb');
  assert.equal(b.sizeBytes, null);
});

test('status maps an unknown task to an error with status 404', async () => {
  const f = fakeFetch(jsonRes(404, { code: 2001, message: 'The task is not found' }));
  await assert.rejects(client(f).status('nope'), (e) => e.status === 404);
});

test('balance parses balance and frozen', async () => {
  const f = fakeFetch(jsonRes(200, { code: 0, data: { balance: 41.5, frozen: 2 } }));
  assert.deepEqual(await client(f).balance(), { balance: 41.5, frozen: 2 });
  assert.equal(f.calls[0].url, `${TRIPO_BASE_URL}/account/balance`);
});

test('HTTP 429 becomes busy', async () => {
  const f = fakeFetch(jsonRes(429, { code: 2000, message: 'limit' }));
  await rejectsWith(client(f).balance(), CODES.BUSY);
});

test('a request that never answers becomes timeout', async () => {
  const f = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  });
  await rejectsWith(client(f, ENV, { timeoutMs: 20 }).balance(), CODES.TIMEOUT);
});

test('non-zero code or HTTP error becomes internal_error without the key', async () => {
  const a = fakeFetch(jsonRes(200, { code: 1004, message: `bad ${KEY}` }));
  await rejectsWith(client(a).balance(), CODES.INTERNAL_ERROR);
  const b = fakeFetch(jsonRes(500, { code: 1000, message: 'boom' }));
  await rejectsWith(client(b).status('T1'), CODES.INTERNAL_ERROR);
});

test('missing env names the variable and makes no fetch', async () => {
  const f1 = fakeFetch(jsonRes(200, {}));
  await assert.rejects(client(f1, { TRIPO_MODEL_VERSION: 'v' }).balance(), (e) => {
    assert.equal(e.code, CODES.MISSING_ENV);
    assert.deepEqual(e.extra.missing, ['TRIPO_API_KEY']);
    return true;
  });
  const f2 = fakeFetch(jsonRes(200, {}));
  await assert.rejects(
    client(f2, { TRIPO_API_KEY: KEY }).startMultiviewTask({ uploads: {} }),
    (e) => e.code === CODES.MISSING_ENV && e.extra.missing[0] === 'TRIPO_MODEL_VERSION' && !e.message.includes(KEY),
  );
  assert.equal(f1.calls.length + f2.calls.length, 0);
});

test('real mode of the status service uses the real client (no network: fake fetch)', async () => {
  const saved = globalThis.fetch;
  const f = fakeFetch((url) => (url.endsWith('/account/balance')
    ? jsonRes(200, { code: 0, data: { balance: 10, frozen: 0 } })
    : jsonRes(200, { code: 0, data: { status: 'running', progress: 30 } })));
  globalThis.fetch = f;
  try {
    const out = await getForgeStatus({ query: { taskId: 'T1' }, deps: { env: { ...ENV, MOCK_AI: '0' } } });
    assert.equal(out.status, 'running');
    assert.equal(out.balance, 10);
  } finally {
    globalThis.fetch = saved;
  }
});
