import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/health.js';
import { ENV_NAMES } from '../../api/_lib/env.js';

let saved;
beforeEach(() => {
  saved = {};
  for (const n of ENV_NAMES) {
    saved[n] = process.env[n];
    delete process.env[n];
  }
});
afterEach(() => {
  for (const n of ENV_NAMES) {
    if (saved[n] === undefined) delete process.env[n];
    else process.env[n] = saved[n];
  }
});

function fakeRes() {
  const res = {
    headers: {},
    statusCode: 0,
    body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
  return res;
}

async function call({ method = 'GET', headers = {}, remoteAddress } = {}) {
  const req = { method, headers, socket: remoteAddress ? { remoteAddress } : {} };
  const res = fakeRes();
  await handler(req, res);
  return res;
}

const REMOTE = { 'x-forwarded-for': '203.0.113.5', host: 'example.vercel.app' };

test('mock off + remote caller: only mockMode, storeKind and imagesEnabled', async () => {
  const res = await call({ headers: REMOTE });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['imagesEnabled', 'mockMode', 'storeKind']);
  assert.equal(res.body.imagesEnabled, true);
  assert.equal(res.body.mockMode, false);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('mock on + remote caller: full response', async () => {
  process.env.MOCK_AI = '1';
  const res = await call({ headers: REMOTE });
  assert.equal(res.body.mockMode, true);
  assert.equal(res.body.imagesEnabled, true);
  assert.equal(res.body.upstashVarPair, null);
  assert.equal(res.body.env.MOCK_AI, true);
  assert.equal(res.body.env.GEMINI_API_KEY, false);
});

const localCases = {
  '127.0.0.1 header': { 'x-forwarded-for': '127.0.0.1', host: 'example.vercel.app' },
  '::1 header': { 'x-forwarded-for': '::1', host: 'example.vercel.app' },
  '::ffff:127.0.0.1 header': { 'x-real-ip': '::ffff:127.0.0.1', host: 'example.vercel.app' },
  'host localhost:3000': { host: 'localhost:3000', 'x-forwarded-for': '203.0.113.5' },
};
for (const [name, headers] of Object.entries(localCases)) {
  test(`mock off + local (${name}): full response`, async () => {
    const res = await call({ headers });
    assert.equal(res.body.mockMode, false);
    assert.ok('upstashVarPair' in res.body);
    assert.equal(typeof res.body.env, 'object');
  });
}

test('mock off + loopback socket: full response', async () => {
  const res = await call({ headers: { host: 'example.vercel.app' }, remoteAddress: '::ffff:127.0.0.1' });
  assert.ok(res.body.env);
});

test('responses never contain variable values', async () => {
  const secrets = ['sk-test-gemini-1234', 'tripo-secret-5678', 'upstash-token-9012'];
  process.env.GEMINI_API_KEY = secrets[0];
  process.env.TRIPO_API_KEY = secrets[1];
  process.env.UPSTASH_REDIS_REST_URL = 'https://upstash-url-0000.example';
  process.env.UPSTASH_REDIS_REST_TOKEN = secrets[2];
  for (const headers of [REMOTE, { host: 'localhost:3000' }]) {
    const res = await call({ headers });
    const text = JSON.stringify(res.body);
    for (const s of [...secrets, 'upstash-url-0000']) assert.ok(!text.includes(s));
    assert.equal(res.body.storeKind, 'upstash');
  }
  const full = await call({ headers: { host: 'localhost' } });
  assert.equal(full.body.upstashVarPair, 'UPSTASH_REDIS_REST');
  assert.equal(full.body.env.GEMINI_API_KEY, true);
});

test('empty environment (no .env.local) does not crash', async () => {
  const res = await call({ headers: { host: 'localhost:3000' } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.mockMode, false);
  assert.equal(res.body.storeKind, 'memory');
  assert.equal(res.body.upstashVarPair, null);
  assert.ok(Object.values(res.body.env).every((v) => v === false));
});

test('IMAGES_ENABLED=0 or false gives imagesEnabled false in the remote and the full response', async () => {
  for (const flag of ['0', 'false']) {
    process.env.IMAGES_ENABLED = flag;
    assert.equal((await call({ headers: REMOTE })).body.imagesEnabled, false);
    assert.equal((await call({ headers: { host: 'localhost:3000' } })).body.imagesEnabled, false);
  }
});

test('POST gives 405 with Allow header', async () => {
  const res = await call({ method: 'POST', headers: REMOTE });
  assert.equal(res.statusCode, 405);
  assert.equal(res.body.code, 'bad_request');
  assert.equal(res.headers.allow, 'GET, HEAD');
});
