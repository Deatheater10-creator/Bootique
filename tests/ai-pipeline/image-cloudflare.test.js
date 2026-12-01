import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createImageClient } from '../../api/_lib/image.js';
import { jpegDimensions } from '../../api/_lib/jpeg.js';
import { paintView } from '../../api/_lib/paint-service.js';
import { createTestStore, dayBucket } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { loadConceptFixture } from '../../api/_lib/mock.js';
import { issueToken } from '../../api/_lib/token.js';

const TOKEN = 'cf-token-SECRET-123';
const ACCOUNT = 'acct-SECRET-456';
const ENV = {
  CLOUDFLARE_ACCOUNT_ID: ACCOUNT,
  CLOUDFLARE_API_TOKEN: TOKEN,
  CF_IMAGE_MODEL: '@cf/black-forest-labs/flux-2-klein-4b',
};

/** Smallest JPEG-shaped buffer whose SOF0 declares width x height (SOI, APP0, SOF0, EOI). */
function tinyJpeg(width, height) {
  const sof = Buffer.alloc(19);
  sof.set([0xff, 0xc0, 0, 17, 8]);
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0]), sof, Buffer.from([0xff, 0xd9])]);
}
const OUT_JPEG = tinyJpeg(384, 512);
const OUT_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const OUT_WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(16)]);
const REF = tinyJpeg(384, 512);

const ok = (buf) => ({ status: 200, body: { result: { image: buf.toString('base64') }, success: true, errors: [], messages: [] } });
function fakeFetch(reply) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const r = typeof reply === 'function' ? reply(calls.length) : reply;
    return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status: r.status });
  };
  return { fetch, calls };
}
const client = (reply, env = ENV) => {
  const f = fakeFetch(reply);
  return { ...f, image: createImageClient({ env, fetch: f.fetch }) };
};

test('jpegDimensions reads the SOF marker and returns null without one', () => {
  assert.deepEqual(jpegDimensions(tinyJpeg(300, 400)), { width: 300, height: 400 });
  assert.equal(jpegDimensions(Buffer.from([0xff, 0xd8, 0xff, 0xd9])), null);
  assert.equal(jpegDimensions(Buffer.from('nope')), null);
});

test('front view: URL, Bearer header, multipart form, no steps, no input image', async () => {
  const { image, calls } = client(ok(OUT_JPEG));
  const ctrl = new AbortController();
  await image.paint({ prompt: 'FRONT PROMPT', signal: ctrl.signal });
  assert.equal(calls.length, 1);
  const { url, init } = calls[0];
  assert.equal(
    url,
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
  );
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.ok(!Object.keys(init.headers).some((k) => k.toLowerCase() === 'content-type'));
  assert.equal(init.signal, ctrl.signal);
  assert.ok(init.body instanceof FormData);
  assert.equal(init.body.get('prompt'), 'FRONT PROMPT');
  assert.equal(init.body.get('width'), '384');
  assert.equal(init.body.get('height'), '512');
  assert.equal(init.body.has('steps'), false);
  assert.equal(init.body.has('input_image_0'), false);
});

test('side view and alteration send the reference as input_image_0 (image/jpeg Blob)', async () => {
  for (const args of [{ view: 'right' }, { view: 'front', alteration: 'taller collar' }]) {
    const { image, calls } = client(ok(OUT_JPEG));
    await image.paint({ ...args, prompt: 'P', referenceImage: { data: REF, mimeType: 'image/jpeg' } });
    const part = calls[0].init.body.get('input_image_0');
    assert.ok(part instanceof Blob);
    assert.equal(part.type, 'image/jpeg');
    assert.ok(Buffer.compare(Buffer.from(await part.arrayBuffer()), REF) === 0);
    assert.equal(calls[0].init.body.get('width'), '384');
    assert.equal(calls[0].init.body.has('steps'), false);
  }
});

test('a reference larger than 512 px is rejected with 400 and no fetch', async () => {
  for (const [w, h] of [[768, 1024], [384, 513], [513, 384]]) {
    const { image, calls } = client(ok(OUT_JPEG));
    await assert.rejects(
      image.paint({ prompt: 'P', referenceImage: { data: tinyJpeg(w, h), mimeType: 'image/jpeg' } }),
      (e) => e.code === 'bad_request' && e.httpStatus === 400
        && e.message === 'The reference image is too large for the painter.',
    );
    assert.equal(calls.length, 0);
  }
});

test('result.image is decoded; the format comes from the magic bytes', async () => {
  const cases = [[OUT_JPEG, 'image/jpeg'], [OUT_PNG, 'image/png'], [OUT_WEBP, 'image/webp']];
  for (const [buf, mime] of cases) {
    const r = await client(ok(buf)).image.paint({ prompt: 'p' });
    assert.equal(r.mimeType, mime);
    assert.ok(Buffer.compare(r.data, buf) === 0);
  }
  // a top-level image is accepted too
  const top = await client({ status: 200, body: { image: OUT_JPEG.toString('base64') } }).image.paint({ prompt: 'p' });
  assert.equal(top.mimeType, 'image/jpeg');
});

test('missing or unrecognised image data gives internal_error', async () => {
  for (const body of [{ result: {}, success: true }, { result: { image: Buffer.from('not an image at all').toString('base64') } }]) {
    await assert.rejects(client({ status: 200, body }).image.paint({ prompt: 'p' }), (e) => e.code === 'internal_error');
  }
});

test('HTTP 429, quota codes and quota messages give images_unavailable (503)', async () => {
  const replies = [
    { status: 429, body: { success: false, errors: [] } },
    { status: 400, body: { success: false, errors: [{ code: 3036, message: 'x' }] } },
    { status: 400, body: { success: false, errors: [{ code: 3040, message: 'x' }] } },
    { status: 200, body: { success: false, errors: [{ code: 1, message: 'Daily neurons quota exceeded' }] } },
    { status: 500, body: { success: false, errors: [{ code: 2, message: 'Capacity temporarily exceeded' }] } },
  ];
  for (const r of replies) {
    await assert.rejects(client(r).image.paint({ prompt: 'p' }), (e) =>
      e.code === 'images_unavailable' && e.httpStatus === 503
      && e.message === 'Images are unavailable today. Please come back tomorrow.');
  }
});

test('other failures give internal_error and leak neither token nor account id', async (t) => {
  const logged = [];
  t.mock.method(console, 'error', (...a) => logged.push(a.join(' ')));
  const replies = [
    { status: 500, body: { success: false, errors: [{ code: 5000, message: `bad ${TOKEN} ${ACCOUNT}` }] } },
    { status: 502, body: 'not json' },
  ];
  for (const r of replies) {
    await assert.rejects(client(r).image.paint({ prompt: 'p' }), (e) => {
      assert.equal(e.code, 'internal_error');
      assert.ok(!JSON.stringify(e.toJSON()).includes(TOKEN) && !e.message.includes(ACCOUNT));
      return true;
    });
  }
  const f = async () => { throw Object.assign(new TypeError(`fetch failed ${TOKEN} ${ACCOUNT}`), {}); };
  await assert.rejects(createImageClient({ env: ENV, fetch: f }).paint({ prompt: 'p' }), (e) => e.code === 'internal_error');
  const all = logged.join('\n');
  assert.ok(logged.length >= 3);
  assert.ok(!all.includes(TOKEN) && !all.includes(ACCOUNT));
  assert.match(all, /HTTP 500/);
  assert.match(all, /5000/);
});

test('missing Cloudflare variables give missing_env naming them and no fetch', async () => {
  const { image, calls } = client(ok(OUT_JPEG), { CF_IMAGE_MODEL: 'm' });
  await assert.rejects(image.paint({ prompt: 'p' }), (e) =>
    e.code === 'missing_env' && e.message.includes('CLOUDFLARE_ACCOUNT_ID') && e.message.includes('CLOUDFLARE_API_TOKEN'));
  assert.equal(calls.length, 0);
});

test('IMAGE_PROVIDER=vertex uses the Vertex client and never calls Cloudflare fetch', async () => {
  const env = {
    IMAGE_PROVIDER: 'vertex', GOOGLE_CLOUD_PROJECT: 'p', GOOGLE_SERVICE_ACCOUNT_JSON: '{"client_email":"x"}', IMAGE_MODEL: 'm', ...ENV,
  };
  const f = fakeFetch(ok(OUT_JPEG));
  const seen = [];
  const sdk = () => ({ models: { generateContent: async (p) => {
    seen.push(p);
    return { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/jpeg', data: OUT_JPEG.toString('base64') } }] } }] };
  } } });
  const r = await createImageClient({ env, fetch: f.fetch, sdk }).paint({ prompt: 'p' });
  assert.equal(r.mimeType, 'image/jpeg');
  assert.equal(seen.length, 1);
  assert.equal(f.calls.length, 0);
});

test('an unknown IMAGE_PROVIDER names IMAGE_PROVIDER and calls nothing', async () => {
  const { image, calls } = client(ok(OUT_JPEG), { ...ENV, IMAGE_PROVIDER: 'midjourney' });
  await assert.rejects(image.paint({ prompt: 'p' }), (e) =>
    e.code === 'missing_env' && e.message.includes('IMAGE_PROVIDER') && !e.message.includes('midjourney'));
  assert.equal(calls.length, 0);
});

// ---- through paint-service ----
const NOW = Date.UTC(2025, 9, 31, 12);
const DAY = dayBucket(NOW);
const SERVICE_ENV = { MOCK_AI: '0', TOKEN_SECRET: 'real-secret', ...ENV };

function service(reply, env = SERVICE_ENV) {
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env, now: () => NOW });
  const concept = loadConceptFixture();
  const paintToken = issueToken(concept, { secret: 'real-secret', now: NOW, env });
  const tokenId = JSON.parse(Buffer.from(paintToken.split('.')[0], 'base64url').toString('utf8')).id;
  const { fetch, calls } = fakeFetch(reply);
  const image = createImageClient({ env, fetch });
  const run = (o = {}) => paintView({
    body: { concept, paintToken, view: 'front', ...o },
    deps: { store, limiter, env, image, now: () => NOW },
  });
  const counters = async () => [await store.get(`token:${tokenId}:used`), await store.get(`global:images:${DAY}`)];
  return { run, calls, counters };
}

test('paint-service: a PNG answer is returned as image/png with jpeg false', async () => {
  const r = await service(ok(OUT_PNG)).run();
  assert.equal(r.jpeg, false);
  assert.ok(r.dataUrl.startsWith('data:image/png;base64,'));
  const j = await service(ok(OUT_JPEG)).run();
  assert.equal(j.jpeg, true);
});

test('paint-service: images_unavailable releases the image reservation and the token call, no retry', async () => {
  const { run, calls, counters } = service({ status: 429, body: { success: false, errors: [] } });
  await assert.rejects(run(), (e) => e.code === 'images_unavailable' && e.httpStatus === 503);
  assert.equal(calls.length, 1);
  assert.deepEqual(await counters(), [0, 0]);
});

test('paint-service: a safety message is refused and is not refunded', async () => {
  const { run, counters } = service({ status: 400, body: { success: false, errors: [{ code: 9, message: 'Output flagged as NSFW' }] } });
  await assert.rejects(run(), (e) => e.code === 'refused' && e.httpStatus === 422);
  assert.deepEqual(await counters(), [1, 1]);
});

test('paint-service: real mode needs the Cloudflare variables by default and the Vertex ones for vertex', async () => {
  const noCf = { MOCK_AI: '0', TOKEN_SECRET: 'real-secret' };
  const a = service(ok(OUT_JPEG), noCf);
  await assert.rejects(a.run(), (e) => e.code === 'missing_env'
    && ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'CF_IMAGE_MODEL'].every((n) => e.message.includes(n))
    && !e.message.includes('GOOGLE'));
  const b = service(ok(OUT_JPEG), { ...noCf, IMAGE_PROVIDER: 'vertex' });
  await assert.rejects(b.run(), (e) => e.code === 'missing_env'
    && ['GOOGLE_CLOUD_PROJECT', 'GOOGLE_SERVICE_ACCOUNT_JSON', 'IMAGE_MODEL'].every((n) => e.message.includes(n)));
  const c = service(ok(OUT_JPEG), { ...noCf, IMAGE_PROVIDER: 'nope' });
  await assert.rejects(c.run(), (e) => e.code === 'missing_env' && e.message.includes('IMAGE_PROVIDER'));
  assert.equal(a.calls.length + b.calls.length + c.calls.length, 0);
});

test('paint-service: IMAGES_ENABLED=0 or false gives 503 with no counter change and no model call', async () => {
  for (const flag of ['0', 'false', 'FALSE']) {
    for (const base of [SERVICE_ENV, { MOCK_AI: '1' }]) {
      const s = service(ok(OUT_JPEG), { ...base, IMAGES_ENABLED: flag });
      await assert.rejects(s.run(), (e) => e.code === 'images_unavailable' && e.httpStatus === 503);
      assert.equal(s.calls.length, 0);
      assert.deepEqual(await s.counters(), [0, 0]);
    }
  }
  // empty or 1 means enabled
  const on = service(ok(OUT_JPEG), { ...SERVICE_ENV, IMAGES_ENABLED: '1' });
  assert.equal((await on.run()).view, 'front');
});
