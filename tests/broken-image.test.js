import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBrokenImage } from '../src/engine/renderer.js';
import { buildTemplate, TEMPLATES } from '../src/engine/placeholders.js';

const cape = buildTemplate('cape', {});
const shapesOf = band => cape.find(p => p.band === band).shapes;
const hasLabel = (r, t) => r.shapes.some(s => s.text === t);

test('valid fallback returns its shapes, not missing', () => {
  const r = resolveBrokenImage({ name: 'Cape', fallback: { template: 'cape', params: {}, band: 'back' } });
  assert.equal(r.missing, false);
  assert.deepEqual(r.shapes, shapesOf('back'));
});

test('picks the fallback part matching the band', () => {
  const r = resolveBrokenImage({ fallback: { template: 'cape', params: {}, band: 'outerwear' } });
  assert.deepEqual(r.shapes, shapesOf('outerwear'));
  assert.notDeepEqual(shapesOf('back'), shapesOf('outerwear'));
  const viaLayerBand = resolveBrokenImage({ band: 'back', fallback: { template: 'cape', params: {} } });
  assert.deepEqual(viaLayerBand.shapes, shapesOf('back'));
});

test('no fallback gives a labelled outline', () => {
  const r = resolveBrokenImage({ name: 'Zed Cape', slot: 'cape' });
  assert.equal(r.missing, true);
  assert.ok(hasLabel(r, 'Zed Cape'));
});

test('unknown template gives an outline', () => {
  const r = resolveBrokenImage({ name: 'Mystery', fallback: { template: 'no-such-template', params: {} } });
  assert.equal(r.missing, true);
  assert.ok(hasLabel(r, 'Mystery'));
});

test('throwing template gives an outline', () => {
  TEMPLATES['test-thrower'] = () => { throw new Error('boom'); };
  try {
    const r = resolveBrokenImage({ name: 'Boom', fallback: { template: 'test-thrower', params: {} } });
    assert.equal(r.missing, true);
    assert.ok(hasLabel(r, 'Boom'));
  } finally { delete TEMPLATES['test-thrower']; }
});

test('null input gives an outline without throwing', () => {
  assert.equal(resolveBrokenImage(null).missing, true);
  assert.equal(resolveBrokenImage(undefined).missing, true);
});
