import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
// Busy retry, fallback model, invalid-output retry, diagnostics, v1beta and the response schema.
// Everything is a fake: no real service, key or network is used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import handler from '../../api/concept.js';
import { createConcept } from '../../api/_lib/concept-service.js';
import { createTextModel } from '../../api/_lib/gemini.js';
import { CONCEPT_JSON_SCHEMA } from '../../api/_lib/concept-json-schema.js';
import { createTestStore } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { loadConceptFixture } from '../../api/_lib/mock.js';
import {
  FriendlyError, getDetail, getDiagnostics, withDiagnostics, sendFriendlyError, busyError,
} from '../../api/_lib/errors.js';
import { validateConcept } from '../../api/_lib/schema.js';
import { buildConceptPrompt } from '../../api/_lib/prompts.js';

const NOW = Date.UTC(2025, 9, 31, 12);
const FIXTURE = JSON.stringify(loadConceptFixture());
const busy = (status) => Object.assign(new Error('busy'), { status });

function setup({ replies = [], env = { MOCK_AI: '1', TEXT_MODEL: 'main-model' } } = {}) {
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env, now: () => NOW });
  const calls = [];
  const sleeps = [];
  const events = [];
  const queue = [...replies];
  const model = {
    async generate(args) {
      calls.push(args.model);
      const r = queue.length ? queue.shift() : FIXTURE;
      if (r instanceof Error) throw r;
      if (typeof r === 'function') return r(args);
      return r;
    },
  };
  const run = () => createConcept({
    body: { wish: 'I run on coffee' },
    visitorId: 'v1',
    ip: '203.0.113.9',
    deps: {
      limiter, store, model, now: () => NOW, env,
      sleep: async (ms) => { sleeps.push(ms); }, busyRetryDelayMs: 0,
      onEvent: (e) => events.push(e),
    },
  });
  return { run, calls, sleeps, events };
}

for (const status of [503, 429]) {
  test(`${status}: retry the same model once, then succeed (2 calls)`, async () => {
    const s = setup({ replies: [busy(status)] });
    const r = await s.run();
    assert.ok(r.concept);
    assert.deepEqual(s.calls, ['main-model', 'main-model']);
    assert.equal(s.sleeps.length, 1);
    assert.deepEqual(s.events.map((e) => e.type), ['retry', 'answered']);
  });
  test(`${status}: busy twice without TEXT_MODEL_FALLBACK gives busy after 2 calls`, async () => {
    const s = setup({ replies: [busy(status), busy(status)] });
    await assert.rejects(s.run(), (e) => e instanceof FriendlyError && e.code === 'busy' && e.httpStatus === 429);
    assert.deepEqual(s.calls, ['main-model', 'main-model']);
  });
  test(`${status}: busy twice then the fallback model answers (3 calls)`, async () => {
    const env = { MOCK_AI: '1', TEXT_MODEL: 'main-model', TEXT_MODEL_FALLBACK: 'lite-model' };
    const s = setup({ env, replies: [busy(status), busy(status)] });
    const r = await s.run();
    assert.ok(r.concept);
    assert.deepEqual(s.calls, ['main-model', 'main-model', 'lite-model']);
    assert.deepEqual(s.events.at(-1), { type: 'answered', model: 'lite-model' });
  });
  test(`${status}: busy on the fallback too gives busy after 3 calls`, async () => {
    const env = { MOCK_AI: '1', TEXT_MODEL: 'main-model', TEXT_MODEL_FALLBACK: 'lite-model' };
    const s = setup({ env, replies: [busy(status), busy(status), busy(status)] });
    await assert.rejects(s.run(), (e) => e.code === 'busy');
    assert.deepEqual(s.calls, ['main-model', 'main-model', 'lite-model']);
  });
}

test('invalid JSON is still at most 2 calls on the same model, then internal_error', async () => {
  const env = { MOCK_AI: '1', TEXT_MODEL: 'main-model', TEXT_MODEL_FALLBACK: 'lite-model' };
  const s = setup({ env, replies: ['{ nope', '{ nope', FIXTURE] });
  await assert.rejects(s.run(), (e) => e.code === 'internal_error' && e.httpStatus === 502);
  assert.deepEqual(s.calls, ['main-model', 'main-model']);
});

test('invalid output from the fallback model is not retried', async () => {
  const env = { MOCK_AI: '1', TEXT_MODEL: 'main-model', TEXT_MODEL_FALLBACK: 'lite-model' };
  const s = setup({ env, replies: [busy(503), busy(503), '{ nope', FIXTURE] });
  await assert.rejects(s.run(), (e) => e.code === 'internal_error');
  assert.deepEqual(s.calls, ['main-model', 'main-model', 'lite-model']);
});

test('a busy retry does not use up the invalid-output retry', async () => {
  const s = setup({ replies: [busy(503), '{ nope', FIXTURE] });
  const r = await s.run();
  assert.ok(r.concept);
  assert.equal(s.calls.length, 3);
});

test('diagnostics: parse error, schema fields, length and an 80-character preview per attempt', async () => {
  const bad = JSON.stringify({ ...loadConceptFixture(), costume_name: 'x'.repeat(200) });
  const s = setup({ replies: ['{ "a": ', bad] });
  const err = await s.run().catch((e) => e);
  const d = getDiagnostics(err);
  assert.equal(d.length, 2);
  assert.equal(d[0].result, 'invalid_output');
  assert.match(d[0].parseError, /JSON/);
  assert.ok(d[1].schemaErrors.includes('concept: unknown key "costume_name"'));
  assert.equal(d[1].length, bad.length);
  assert.equal(d[1].preview, bad.slice(0, 80));
  assert.equal(getDetail(err).code, 'invalid_output');
});

test('diagnostics: empty text, finishReason and blockReason from the real client', async () => {
  const env = { MOCK_AI: '0', GEMINI_API_KEY: 'k-123456', TEXT_MODEL: 'main-model', TOKEN_SECRET: 'fake-secret-x' };
  const sdk = () => ({ models: { generateContent: async () => ({ candidates: [{ finishReason: 'MAX_TOKENS' }], promptFeedback: { blockReason: 'OTHER' } }) } });
  const model = createTextModel({ env, sdk });
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env, now: () => NOW });
  const err = await createConcept({ body: { wish: 'w' }, visitorId: 'v', ip: '203.0.113.1', deps: { env, model, limiter, store, now: () => NOW } }).catch((e) => e);
  assert.equal(err.code, 'internal_error');
  const [a] = getDiagnostics(err);
  assert.equal(a.finishReason, 'MAX_TOKENS');
  assert.equal(a.blockReason, 'OTHER');
  assert.equal(a.textEmpty, true);
});

test('visitor responses are unchanged and never contain providerDetail or diagnostics', async () => {
  const err = withDiagnostics(new FriendlyError('internal_error', 'The costume could not be designed. Please try again.', 502), [{ preview: 'SECRET-PREVIEW' }]);
  assert.equal(JSON.stringify(err).includes('SECRET-PREVIEW'), false);
  assert.equal(JSON.stringify({ ...err }).includes('SECRET-PREVIEW'), false);
  assert.equal(Object.keys(err).includes('diagnostics'), false);

  // A real busy error from the retry path, sent the way the handler sends it.
  const s = setup({ replies: [busy(503), busy(503)] });
  const e = await s.run().catch((x) => x);
  assert.ok(getDiagnostics(e).length === 2);
  let status = 0;
  let body = null;
  const res = { setHeader() {}, status(c) { status = c; return this; }, json(b) { body = b; return this; } };
  sendFriendlyError(res, e);
  assert.equal(status, 429);
  let plain = null;
  sendFriendlyError({ setHeader() {}, status() { return this; }, json(b) { plain = b; return this; } }, busyError());
  assert.deepEqual(body, plain, 'same body as a busy error before this change');
  assert.equal(/providerDetail|diagnostics|preview|main-model/.test(JSON.stringify(body)), false);

  // The HTTP handler in mock mode still answers 200 with { concept, paintToken } only.
  let hStatus = 0;
  let hBody = null;
  const hres = { setHeader() {}, status(c) { hStatus = c; return this; }, json(b) { hBody = b; return this; } };
  await handler({ method: 'POST', headers: {}, body: { wish: 'I run on coffee' }, socket: { remoteAddress: '203.0.113.2' } }, hres);
  assert.equal(hStatus, 200);
  assert.deepEqual(Object.keys(hBody).sort(), ['concept', 'paintToken']);
});

test('the SDK factory never receives apiVersion v1; the text client asks for v1beta', async () => {
  const ctor = [];
  const sdk = (o) => { ctor.push(o); return { models: { generateContent: async () => ({ text: '{}' }) } }; };
  await createTextModel({ env: { GEMINI_API_KEY: 'k-1', TEXT_MODEL: 'm' }, sdk }).generate({ prompt: 'p' });
  assert.notEqual(ctor[0].apiVersion, 'v1');
  assert.notEqual(ctor[0].httpOptions && ctor[0].httpOptions.apiVersion, 'v1');
  assert.equal(ctor[0].httpOptions.apiVersion, 'v1beta');
});

test('the text call sends a responseJsonSchema and the prompt names the exact keys', async () => {
  const calls = [];
  const sdk = () => ({ models: { generateContent: async (p) => { calls.push(p); return { text: '{}' }; } } });
  await createTextModel({ env: { GEMINI_API_KEY: 'k-1', TEXT_MODEL: 'm' }, sdk }).generate({ prompt: 'p' });
  assert.equal(calls[0].config.responseJsonSchema, CONCEPT_JSON_SCHEMA);
  const prompt = buildConceptPrompt('w');
  for (const k of CONCEPT_JSON_SCHEMA.required) assert.ok(prompt.includes(`"${k}"`), k);
});

test('response schema keys match the validator (fixture valid; any extra key is rejected by both)', () => {
  assert.equal(validateConcept(loadConceptFixture()).valid, true);
  assert.deepEqual(Object.keys(CONCEPT_JSON_SCHEMA.properties).sort(), [...CONCEPT_JSON_SCHEMA.required].sort());
  fc.assert(fc.property(
    fc.string({ minLength: 1, maxLength: 12 }).filter((k) => !(k in CONCEPT_JSON_SCHEMA.properties) && k !== '__proto__'),
    (k) => {
      const r = validateConcept({ ...loadConceptFixture(), [k]: 'x' });
      return r.valid === false && CONCEPT_JSON_SCHEMA.additionalProperties === false;
    },
  ), { numRuns: 50 });
});
