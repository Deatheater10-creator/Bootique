import '../helpers/ai-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createImageClient } from '../../api/_lib/image.js';
import { paintView } from '../../api/_lib/paint-service.js';
import { createTestStore } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { loadConceptFixture, loadFixture } from '../../api/_lib/mock.js';
import { issueToken } from '../../api/_lib/token.js';

const CREDS = { client_email: 'svc@example.iam', private_key: 'PRIVATE-KEY-VALUE' };
const ENV = {
  IMAGE_PROVIDER: 'vertex',
  GOOGLE_CLOUD_PROJECT: 'proj-1',
  GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify(CREDS),
  IMAGE_MODEL: 'image-model-x',
};
const FRONT = loadFixture('view-front.jpg');
const jpegReply = { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/jpeg', data: FRONT.toString('base64') } }] } }] };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const pngReply = { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG.toString('base64') } }] } }] };

function fakeSdk(handler) {
  const rec = { ctor: [], calls: [] };
  const sdk = (options) => {
    rec.ctor.push(options);
    return { models: { generateContent: async (p) => { rec.calls.push(p); return handler(p); } } };
  };
  return { sdk, rec };
}

test('creating the client with no env builds nothing and does not throw', () => {
  const { sdk, rec } = fakeSdk(() => jpegReply);
  createImageClient({ env: {}, sdk });
  assert.equal(rec.ctor.length, 0);
});

test('Vertex options: vertexai, project, default location global, parsed credentials', async () => {
  const { sdk, rec } = fakeSdk(() => jpegReply);
  await createImageClient({ env: ENV, sdk }).paint({ prompt: 'P' });
  assert.deepEqual(rec.ctor, [{
    vertexai: true, project: 'proj-1', location: 'global', googleAuthOptions: { credentials: CREDS },
  }]);
  const { sdk: sdk2, rec: rec2 } = fakeSdk(() => jpegReply);
  await createImageClient({ env: { ...ENV, GOOGLE_CLOUD_LOCATION: 'us-central1' }, sdk: sdk2 }).paint({ prompt: 'P' });
  assert.equal(rec2.ctor[0].location, 'us-central1');
});

test('request: model from IMAGE_MODEL, 3:4, image/jpeg output, signal, text only for front', async () => {
  const { sdk, rec } = fakeSdk(() => jpegReply);
  const ctrl = new AbortController();
  const r = await createImageClient({ env: ENV, sdk }).paint({ prompt: 'PROMPT', signal: ctrl.signal });
  const c = rec.calls[0];
  assert.equal(c.model, 'image-model-x');
  assert.deepEqual(c.config.imageConfig, { aspectRatio: '3:4', outputMimeType: 'image/jpeg' });
  assert.deepEqual(c.config.responseModalities, ['IMAGE']);
  assert.equal(c.config.abortSignal, ctrl.signal);
  assert.deepEqual(c.contents[0].parts, [{ text: 'PROMPT' }]);
  assert.ok(Buffer.isBuffer(r.data));
  assert.equal(r.mimeType, 'image/jpeg');
  assert.ok(Buffer.compare(r.data, FRONT) === 0);
});

test('a reference image is sent as inlineData base64', async () => {
  const { sdk, rec } = fakeSdk(() => jpegReply);
  await createImageClient({ env: ENV, sdk }).paint({
    prompt: 'side', referenceImage: { data: FRONT, mimeType: 'image/jpeg' },
  });
  const parts = rec.calls[0].contents[0].parts;
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[1], { inlineData: { mimeType: 'image/jpeg', data: FRONT.toString('base64') } });
});

test('invalid GOOGLE_SERVICE_ACCOUNT_JSON names the variable and never echoes its content', async () => {
  const { sdk, rec } = fakeSdk(() => jpegReply);
  const client = createImageClient({ env: { ...ENV, GOOGLE_SERVICE_ACCOUNT_JSON: '{not json SECRET-BLOB' }, sdk });
  await assert.rejects(client.paint({ prompt: 'p' }), (e) => {
    assert.equal(e.code, 'missing_env');
    assert.ok(e.message.includes('GOOGLE_SERVICE_ACCOUNT_JSON'));
    assert.ok(!JSON.stringify(e.toJSON()).includes('SECRET-BLOB'));
    return true;
  });
  assert.equal(rec.ctor.length, 0);
});

test('429 gives status 429; other failures carry no secret; nothing is logged', async (t) => {
  const logged = [];
  t.mock.method(console, 'error', (...a) => logged.push(a.join(' ')));
  let status = 429;
  const { sdk } = fakeSdk(() => { const e = new Error('detail PRIVATE-KEY-VALUE'); e.status = status; throw e; });
  const client = createImageClient({ env: ENV, sdk });
  await assert.rejects(client.paint({ prompt: 'p' }), (e) => e.status === 429 && !e.message.includes('PRIVATE-KEY-VALUE'));
  status = 500;
  await assert.rejects(client.paint({ prompt: 'p' }), (e) => !e.message.includes('PRIVATE-KEY-VALUE'));
  assert.ok(!logged.join('\n').includes('PRIVATE-KEY-VALUE'));
});

// ---- through paint-service ----
const NOW = Date.UTC(2025, 9, 31, 12);
const SERVICE_ENV = { MOCK_AI: '0', TOKEN_SECRET: 'real-secret', ...ENV };

async function paintWith(reply) {
  const { sdk } = fakeSdk(() => reply);
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env: SERVICE_ENV, now: () => NOW });
  const concept = loadConceptFixture();
  const paintToken = issueToken(concept, { secret: 'real-secret', now: NOW, env: SERVICE_ENV });
  const image = createImageClient({ env: SERVICE_ENV, sdk });
  return paintView({
    body: { concept, paintToken, view: 'front' },
    deps: { store, limiter, env: SERVICE_ENV, image, now: () => NOW },
  });
}

test('a PNG answer reports image/png and paint-service marks jpeg false', async () => {
  const r = await paintWith(pngReply);
  assert.equal(r.jpeg, false);
  assert.ok(r.dataUrl.startsWith('data:image/png;base64,'));
});

test('a JPEG answer is marked jpeg true', async () => {
  const r = await paintWith(jpegReply);
  assert.equal(r.jpeg, true);
});

test('safety blocks (prompt feedback or finish reason) become the refused message', async () => {
  for (const reply of [
    { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } },
    { candidates: [{ finishReason: 'IMAGE_SAFETY', content: { parts: [] } }] },
    { candidates: [{ finishReason: 'SAFETY' }] },
  ]) {
    await assert.rejects(paintWith(reply), (e) => e.code === 'refused' && e.httpStatus === 422);
  }
});

test('no image and no safety reason gives internal_error', async () => {
  await assert.rejects(
    paintWith({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'sorry' }] } }] }),
    (e) => e.code === 'internal_error',
  );
});
