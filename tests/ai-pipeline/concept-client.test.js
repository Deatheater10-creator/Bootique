import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createConcept, alterConcept } from '../../src/ai/concept.js';

function recorder(data) {
  const calls = [];
  const fetch = async (path, init) => {
    calls.push({ path, init, body: JSON.parse(init.body) });
    return { ok: true, status: 200, text: async () => JSON.stringify(data) };
  };
  return { calls, fetch };
}

test('createConcept posts the trimmed wish and returns concept and paintToken', async () => {
  const { calls, fetch } = recorder({ concept: { name: 'Ghosted' }, paintToken: 'tok.sig' });
  const r = await createConcept('  I never sleep ', { fetch });
  assert.equal(r.paintToken, 'tok.sig');
  assert.equal(r.concept.name, 'Ghosted');
  assert.equal(calls[0].path, '/api/concept');
  assert.deepEqual(calls[0].body, { wish: 'I never sleep' });
  assert.ok(calls[0].init.headers['x-visitor-id']);
});

test('a refused result has no token', async () => {
  const { fetch } = recorder({ refused: { reason: 'no', alternative_wish: 'a ghost' } });
  const r = await createConcept('x', { fetch });
  assert.equal(r.refused.alternative_wish, 'a ghost');
  assert.equal(r.paintToken, undefined);
});

test('alterConcept sends wish, current and alteration', async () => {
  const { calls, fetch } = recorder({ concept: {}, paintToken: 't2' });
  const current = { name: 'Ghosted' };
  const r = await alterConcept({ wish: 'w', current, alteration: ' taller collar ', fetch });
  assert.equal(r.paintToken, 't2');
  assert.deepEqual(calls[0].body, { wish: 'w', current, alteration: 'taller collar' });
});

test('length checks fail with bad_request and make no request', async () => {
  const { calls, fetch } = recorder({});
  await assert.rejects(createConcept('   ', { fetch }), { code: 'bad_request' });
  await assert.rejects(createConcept('a'.repeat(501), { fetch }), { code: 'bad_request' });
  await assert.rejects(alterConcept({ wish: 'w', current: {}, alteration: '', fetch }), { code: 'bad_request' });
  await assert.rejects(alterConcept({ wish: 'w', current: null, alteration: 'x', fetch }), { code: 'bad_request' });
  assert.equal(calls.length, 0);
});
