import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateText, formatHealth, describeError, createVersionList } from '../../dev/pipeline-lib.js';
import { AiError } from '../../src/ai/client.js';

test('validateText: empty, whitespace, 501 invalid; 500 and 1 ok; text untouched', () => {
  for (const t of ['', '   \n', 'a'.repeat(501), undefined]) {
    const r = validateText(t);
    assert.equal(r.ok, false);
    assert.match(r.message, /between 1 and 500/);
  }
  assert.equal(validateText('a'.repeat(500)).ok, true);
  assert.equal(validateText('a').ok, true);
  const input = '  keep me  ';
  validateText(input);
  assert.equal(input, '  keep me  ');
  assert.match(validateText('', { label: 'alteration' }).message, /alteration/);
});

test('version list: add, select, list order and isolation', () => {
  const vl = createVersionList();
  assert.equal(vl.select(0), null);
  vl.add({ concept: { name: 'A' }, views: { front: 'a' } });
  vl.add({ concept: { name: 'B' }, views: {} });
  assert.deepEqual(vl.list().map((v) => v.concept.name), ['A', 'B']);
  assert.equal(vl.selectedIndex, 1);
  const a = vl.select(0);
  assert.equal(a.views.front, 'a');
  a.views.front = 'changed';
  assert.equal(vl.list()[0].views.front, 'a');
  vl.update(1, { views: { right: 'r' } });
  assert.equal(vl.list()[0].views.right, undefined);
  assert.equal(vl.list()[1].views.right, 'r');
  assert.equal(vl.select(5), null);
});

test('formatHealth: unknown for missing data, costs shown unless mock on', () => {
  const none = formatHealth(null);
  assert.equal(none.mockText, 'Mock mode: unknown');
  assert.equal(none.env, 'unknown');
  assert.equal(none.showCosts, true);
  const remote = formatHealth({ mockMode: false, storeKind: 'upstash' });
  assert.equal(remote.mockText, 'Mock mode: off');
  assert.equal(remote.upstash, 'unknown');
  assert.equal(remote.store, 'upstash');
  const mock = formatHealth({ mockMode: true, storeKind: 'memory', upstashVarPair: 'none', env: { MOCK_AI: true } });
  assert.equal(mock.showCosts, false);
  assert.equal(mock.env, 'MOCK_AI: set');
});

test('describeError names the cause', () => {
  assert.match(describeError(new AiError('busy', 'x')), /busy/i);
  assert.match(describeError(new AiError('limit_reached', 'closed', { extra: { scope: 'global' } })), /global/);
  assert.match(describeError(new AiError('invalid_token', 'x')), /token/);
  assert.match(describeError(new AiError('timeout', 'x')), /timeout/);
  assert.equal(
    describeError(new AiError('images_unavailable', 'x')),
    'Images are unavailable today. Please come back tomorrow.',
  );
  assert.equal(formatHealth({ mockMode: false, imagesEnabled: false }).imagesEnabled, false);
  assert.equal(formatHealth({ mockMode: false, imagesEnabled: true }).imagesEnabled, true);
  assert.equal(formatHealth(null).imagesEnabled, true);
});
