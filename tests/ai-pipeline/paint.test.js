import '../helpers/ai-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/paint.js';
import { paintView } from '../../api/_lib/paint-service.js';
import { createTestStore, dayBucket, monthBucket } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { loadConceptFixture, loadFixture } from '../../api/_lib/mock.js';
import { issueToken, DEV_SECRET } from '../../api/_lib/token.js';
import { FriendlyError } from '../../api/_lib/errors.js';
import { createImageClient } from '../../api/_lib/image.js';

const NOW = Date.UTC(2025, 9, 31, 12);
const DAY = dayBucket(NOW);
const MONTH = monthBucket(NOW);
const ENV = { MOCK_AI: '1' };
const FRONT = loadFixture('view-front.jpg');
const FRONT_URL = `data:image/jpeg;base64,${FRONT.toString('base64')}`;
const concept = () => loadConceptFixture();
const tokenFor = (c = concept(), now = NOW) => issueToken(c, { secret: DEV_SECRET, now, env: ENV });
const tokenId = (t) => JSON.parse(Buffer.from(t.split('.')[0], 'base64url').toString('utf8')).id;

function setup({ image, env = ENV, timeoutMs, limits = {} } = {}) {
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env: { ...env, ...limits }, now: () => NOW });
  const calls = [];
  const client = image || { async paint() { return { data: FRONT, mimeType: 'image/jpeg' }; } };
  const wrapped = { async paint(a) { calls.push(a); return client.paint(a); } };
  const deps = { limiter, store, image: wrapped, now: () => NOW, env, timeoutMs };
  const token = tokenFor();
  const body = (o = {}) => ({ concept: concept(), paintToken: token, view: 'front', ...o });
  const run = (o) => paintView({ body: body(o), deps });
  const used = () => store.get(`token:${tokenId(token)}:used`);
  const images = async () => [await store.get(`global:images:${DAY}`), await store.get(`global:images_month:${MONTH}`)];
  return { store, calls, run, used, images, token, body, deps };
}

const rejects = (p, code, status) =>
  assert.rejects(p, (e) => e instanceof FriendlyError && e.code === code && (!status || e.httpStatus === status));

test('front view returns a JPEG data URL under 1 MB and under 4.5 MB of JSON', async () => {
  const { run, calls, used } = setup();
  const r = await run();
  assert.equal(r.view, 'front');
  assert.equal(r.jpeg, true);
  assert.equal(r.bytes, FRONT.length);
  assert.ok(r.bytes <= 1024 * 1024);
  assert.ok(r.dataUrl.startsWith('data:image/jpeg;base64,'));
  assert.ok(Buffer.byteLength(JSON.stringify(r)) < 4.5 * 1024 * 1024);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].referenceImage, null);
  assert.match(calls[0].prompt, /Front view/);
  assert.equal(await used(), 1);
});

test('side view passes the front image as reference', async () => {
  const { run, calls } = setup();
  await run({ view: 'right', frontImage: FRONT_URL });
  assert.equal(calls.length, 1);
  assert.ok(Buffer.compare(calls[0].referenceImage.data, FRONT) === 0);
  assert.match(calls[0].prompt, /right side/);
});

test('alteration edits the front reference; bare base64 reference is accepted', async () => {
  const { run, calls } = setup();
  await run({ alteration: '  taller collar ', frontImage: FRONT.toString('base64') });
  assert.match(calls[0].prompt, /taller collar/);
  assert.equal(calls[0].alteration, 'taller collar');
});

test('invalid requests give 400, no model call and no counter change', async () => {
  const { run, calls, used, images } = setup();
  const bad = [
    { view: 'right' },
    { view: 'top' },
    { concept: { name: 'x' } },
    { alteration: 'x'.repeat(501), frontImage: FRONT_URL },
    { alteration: '   ', frontImage: FRONT_URL },
    { alteration: 'ok' },
    { view: 'back', alteration: 'ok', frontImage: FRONT_URL },
    { view: 'left', frontImage: 'data:image/png;base64,AAAA' },
    { view: 'left', frontImage: Buffer.from('not a jpeg').toString('base64') },
    { view: 'left', frontImage: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1024 * 1024)]).toString('base64') },
  ];
  for (const o of bad) await rejects(run(o), 'bad_request', 400);
  assert.equal(calls.length, 0);
  assert.equal(await used(), 0);
  assert.deepEqual(await images(), [0, 0]);
});

test('missing, forged, expired and other-concept tokens give 403 with no change', async () => {
  const { deps, body, calls, images, store } = setup();
  const other = { ...concept(), name: 'Another One' };
  const tokens = [
    undefined,
    'garbage',
    tokenFor().replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')),
    tokenFor(concept(), NOW - 2 * 3_600_000),
    tokenFor(other),
  ];
  for (const t of tokens) {
    await rejects(paintView({ body: body({ paintToken: t }), deps }), 'invalid_token', 403);
  }
  assert.equal(calls.length, 0);
  assert.deepEqual(await images(), [0, 0]);
  assert.equal(await store.get(`token:${tokenId(tokenFor())}:used`), 0);
});

test('six calls succeed and the seventh is rejected', async () => {
  const { run, calls, used } = setup();
  for (let i = 0; i < 6; i += 1) await run();
  await rejects(run(), 'invalid_token', 403);
  assert.equal(calls.length, 6);
  assert.equal(await used(), 6);
});

test('seven parallel requests: exactly six succeed', async () => {
  const { run, calls, images } = setup();
  const res = await Promise.allSettled(Array.from({ length: 7 }, () => run()));
  assert.equal(res.filter((r) => r.status === 'fulfilled').length, 6);
  assert.equal(res.filter((r) => r.status === 'rejected' && r.reason.code === 'invalid_token').length, 1);
  assert.equal(calls.length, 6);
  assert.deepEqual(await images(), [6, 6]);
});

for (const [name, limits] of [
  ['daily', { LIMIT_IMAGES_PER_DAY: '2' }],
  ['monthly', { LIMIT_IMAGES_PER_MONTH: '2' }],
]) {
  test(`${name} cap reached: 429 global, no call, token and image counters unchanged`, async () => {
    const { run, calls, used, images } = setup({ limits });
    await run();
    await run();
    const before = await images();
    const usedBefore = await used();
    await assert.rejects(run(), (e) =>
      e.code === 'limit_reached' && e.httpStatus === 429 && e.extra.scope === 'global' &&
      e.message === 'The boutique is closed tonight.');
    assert.equal(calls.length, 2);
    assert.deepEqual(await images(), before);
    assert.equal(await used(), usedBefore);
  });
}

test('safety refusal is not refunded', async () => {
  const image = { async paint() { const e = new Error('blocked'); e.code = 'safety'; throw e; } };
  const { run, used, images } = setup({ image });
  await assert.rejects(run(), (e) =>
    e.code === 'refused' && e.httpStatus === 422 && /won't sew that one/.test(e.message));
  assert.equal(await used(), 1);
  assert.deepEqual(await images(), [1, 1]);
});

test('timeout gives timeout and releases the reservation and token call', async () => {
  const image = { paint: () => new Promise(() => {}) };
  const { run, used, images } = setup({ image, timeoutMs: 20 });
  await rejects(run(), 'timeout', 504);
  assert.equal(await used(), 0);
  assert.deepEqual(await images(), [0, 0]);
});

test('model 429 gives busy and restores counters', async () => {
  const image = { async paint() { const e = new Error('rate'); e.status = 429; throw e; } };
  const { run, used, images, calls } = setup({ image });
  await rejects(run(), 'busy', 429);
  assert.equal(calls.length, 1);
  assert.equal(await used(), 0);
  assert.deepEqual(await images(), [0, 0]);
});

test('other model errors give internal_error and restore counters', async () => {
  const image = { async paint() { throw new Error('boom'); } };
  const { run, used, images } = setup({ image });
  await rejects(run(), 'internal_error', 500);
  assert.equal(await used(), 0);
  assert.deepEqual(await images(), [0, 0]);
});

test('oversized JPEG from the model gives 502 and restores counters', async () => {
  const big = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1024 * 1024), Buffer.from([0xff, 0xd9])]);
  const image = { async paint() { return { data: big, mimeType: 'image/jpeg' }; } };
  const { run, used, images } = setup({ image });
  await rejects(run(), 'internal_error', 502);
  assert.equal(await used(), 0);
  assert.deepEqual(await images(), [0, 0]);
});

test('non-JPEG result is returned with jpeg false', async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(100)]);
  const image = { async paint() { return { data: png, mimeType: 'image/png' }; } };
  const { run } = setup({ image });
  const r = await run();
  assert.equal(r.jpeg, false);
  assert.ok(r.dataUrl.startsWith('data:image/png;base64,'));
});

test('real mode without TOKEN_SECRET gives missing_env and no call', async () => {
  const env = { MOCK_AI: '0', IMAGE_PROVIDER: 'vertex', GOOGLE_CLOUD_PROJECT: 'p', GOOGLE_SERVICE_ACCOUNT_JSON: '{}', IMAGE_MODEL: 'm' };
  const { run, calls, images } = setup({ env });
  await rejects(run(), 'missing_env', 500);
  assert.equal(calls.length, 0);
  assert.deepEqual(await images(), [0, 0]);
});

test('real mode uses the image client built on an injected fake SDK (no network)', async () => {
  const env = {
    MOCK_AI: '0', TOKEN_SECRET: 'real-secret', IMAGE_PROVIDER: 'vertex', GOOGLE_CLOUD_PROJECT: 'p',
    GOOGLE_SERVICE_ACCOUNT_JSON: '{"client_email":"x"}', IMAGE_MODEL: 'm',
  };
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env, now: () => NOW });
  const token = issueToken(concept(), { secret: 'real-secret', now: NOW, env });
  const sdk = () => ({ models: { generateContent: async () => ({
    candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/jpeg', data: FRONT.toString('base64') } }] } }],
  }) } });
  const image = createImageClient({ env, sdk });
  const r = await paintView({
    body: { concept: concept(), paintToken: token, view: 'front' },
    deps: { store, limiter, env, image, now: () => NOW },
  });
  assert.equal(r.jpeg, true);
});

function fakeRes() {
  const res = { headers: {}, statusCode: 0, body: undefined };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.status = (s) => { res.statusCode = s; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
}

test('handler: GET gives 405 with no-store', async () => {
  const res = fakeRes();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('handler: body over 4 MB gives 400 before parsing', async () => {
  const res = fakeRes();
  await handler({ method: 'POST', headers: { 'content-length': String(5 * 1024 * 1024) }, body: '{' }, res);
  assert.equal(res.statusCode, 400);
});

test('handler in mock mode returns the front fixture', async () => {
  const res = fakeRes();
  await handler({ method: 'POST', headers: {}, body: { concept: concept(), paintToken: tokenFor(concept(), Date.now()), view: 'front' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.jpeg, true);
  assert.equal(res.body.dataUrl, FRONT_URL);
});
