import '../helpers/ai-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTextModel } from '../../api/_lib/gemini.js';
import { createConcept } from '../../api/_lib/concept-service.js';
import { createTestStore } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';

const ENV = { GEMINI_API_KEY: 'secret-key-123', TEXT_MODEL: 'text-model-x' };

function fakeSdk(handler) {
  const rec = { ctor: [], calls: [] };
  const sdk = (options) => {
    rec.ctor.push(options);
    return { models: { generateContent: async (p) => { rec.calls.push(p); return handler(p); } } };
  };
  return { sdk, rec };
}

test('importing gemini.js with no env does not throw and builds no client', () => {
  const { sdk, rec } = fakeSdk(() => ({ text: '{}' }));
  createTextModel({ env: {}, sdk });
  assert.equal(rec.ctor.length, 0);
});

test('passes apiKey, model, systemInstruction, json mime type and signal; returns text', async () => {
  const { sdk, rec } = fakeSdk(() => ({ text: '{"ok":true}' }));
  const model = createTextModel({ env: ENV, sdk });
  const ctrl = new AbortController();
  const out = await model.generate({ systemInstruction: 'SYS', prompt: 'P', signal: ctrl.signal });
  assert.equal(out, '{"ok":true}');
  assert.deepEqual(rec.ctor, [{ apiKey: 'secret-key-123', httpOptions: { apiVersion: 'v1beta' } }]);
  const c = rec.calls[0];
  assert.equal(c.model, 'text-model-x');
  assert.equal(c.contents, 'P');
  assert.equal(c.config.systemInstruction, 'SYS');
  assert.equal(c.config.responseMimeType, 'application/json');
  assert.equal(c.config.abortSignal, ctrl.signal);
  await model.generate({ prompt: 'again' });
  assert.equal(rec.ctor.length, 1, 'client is created once');
});

test('missing env gives missing_env naming variables only', async () => {
  const { sdk, rec } = fakeSdk(() => ({ text: '{}' }));
  const model = createTextModel({ env: { GEMINI_API_KEY: 'secret-key-123' }, sdk });
  await assert.rejects(model.generate({ prompt: 'p' }), (e) => {
    assert.equal(e.code, 'missing_env');
    assert.ok(e.message.includes('TEXT_MODEL'));
    assert.ok(!e.message.includes('secret-key-123'));
    return true;
  });
  assert.equal(rec.ctor.length, 0);
});

test('a 429 from Google surfaces as status 429 without the original message', async () => {
  const { sdk } = fakeSdk(() => { const e = new Error('quota for key secret-key-123'); e.status = 429; throw e; });
  const model = createTextModel({ env: ENV, sdk });
  await assert.rejects(model.generate({ prompt: 'p' }), (e) => {
    assert.equal(e.status, 429);
    assert.ok(!e.message.includes('secret-key-123'));
    return true;
  });
});

test('a safety block throws code safety; empty text otherwise throws a plain error', async () => {
  let reply = { promptFeedback: { blockReason: 'SAFETY' } };
  const { sdk } = fakeSdk(() => reply);
  const model = createTextModel({ env: ENV, sdk });
  await assert.rejects(model.generate({ prompt: 'p' }), (e) => e.code === 'safety');
  reply = { candidates: [{ finishReason: 'STOP' }] };
  await assert.rejects(model.generate({ prompt: 'p' }), (e) => e.code !== 'safety' && !e.status);
});

test('no secret appears in console.error output when the SDK fails', async (t) => {
  const logged = [];
  t.mock.method(console, 'error', (...a) => logged.push(a.join(' ')));
  const { sdk } = fakeSdk(() => { throw new Error('boom secret-key-123'); });
  const model = createTextModel({ env: ENV, sdk });
  await assert.rejects(model.generate({ prompt: 'p' }));
  assert.ok(!logged.join('\n').includes('secret-key-123'));
});

test('concept service in real mode runs on the injected fake SDK (no network)', async () => {
  const { loadConceptFixture } = await import('../../api/_lib/mock.js');
  const { sdk, rec } = fakeSdk(() => ({ text: JSON.stringify(loadConceptFixture()) }));
  const env = { MOCK_AI: '0', TOKEN_SECRET: 'real-secret', ...ENV };
  const store = createTestStore();
  const limiter = createLimiter({ store, env });
  const model = createTextModel({ env, sdk });
  const r = await createConcept({ body: { wish: 'coffee' }, visitorId: 'v', ip: '203.0.113.1', deps: { store, limiter, env, model } });
  assert.ok(r.concept && r.paintToken);
  assert.equal(rec.calls.length, 1);
});
