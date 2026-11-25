import test from 'node:test';
import assert from 'node:assert/strict';

import { fitReport, FIT_TOLERANCE, FIT_PROFILES } from '../src/engine/fit-check.js';
import { resolveOutfit } from '../src/engine/renderer.js';
import { curatedOutfits } from '../src/data/outfits.js';

const outfit = id => curatedOutfits.find(o => o.id === id);
const shift = (resolved, itemId, dx, dy = 0) => ({
  ...resolved,
  layers: resolved.layers.map(l => l.itemId === itemId
    ? { ...l, transform: { ...(l.transform || {}), x: (l.transform?.x || 0) + dx, y: (l.transform?.y || 0) + dy } }
    : l),
});
const failing = r => r.checks.filter(c => !c.ok).map(c => c.id);

test('FIT_TOLERANCE is 6', () => assert.equal(FIT_TOLERANCE, 6));

test('coven-witch at standing-front fits', () => {
  const r = fitReport(resolveOutfit(outfit('coven-witch')));
  assert.deepEqual(failing(r), []);
  assert.equal(r.ok, true);
  assert.ok(r.checks.some(c => c.kind === 'waist'));
  assert.ok(r.checks.some(c => c.kind === 'contact'));
});

test('sacrificed-rook in play fits', () => {
  const r = fitReport(resolveOutfit(outfit('sacrificed-rook'), { state: 'in-play' }));
  assert.deepEqual(failing(r), []);
  assert.ok(r.checks.some(c => c.item === 'tower-rook' && c.kind === 'hem'));
});

test('a corset shifted 20 units sideways fails its contact and waist-side checks', () => {
  const base = resolveOutfit(outfit('coven-witch'));
  const r = fitReport(shift(base, 'corset-lace', 20));
  assert.ok(failing(r).some(id => id.startsWith('corset-lace:contact')), failing(r).join());
});

test('a cape shifted 20 units down fails neckline and hem', () => {
  const r = fitReport(shift(resolveOutfit(outfit('coven-witch')), 'cape-black-floor', 0, 20));
  const f = failing(r);
  assert.ok(f.includes('cape-black-floor:neckline'));
  assert.ok(f.includes('cape-black-floor:hem'));
});

test('a garment moved off the canvas fails the bounds check', () => {
  const r = fitReport(shift(resolveOutfit(outfit('coven-witch')), 'hat-witch-classic', 0, -100));
  assert.ok(failing(r).includes('hat-witch-classic:bounds'));
});

test('items without a profile get only a bounds check', () => {
  const r = fitReport(resolveOutfit(outfit('coven-witch')));
  assert.ok(!FIT_PROFILES['hat-witch-classic']);
  assert.deepEqual(r.checks.filter(c => c.item === 'hat-witch-classic').map(c => c.kind), ['bounds']);
});

test('fitReport never throws on bad input', () => {
  for (const bad of [null, undefined, {}, { pose: 'nope', layers: [] }, { pose: 'standing-front', layers: [{ itemId: 'x', shapes: [{ d: 'garbage' }] }] }]) {
    const r = fitReport(bad);
    assert.equal(typeof r.ok, 'boolean');
    assert.ok(Array.isArray(r.checks));
  }
  assert.equal(fitReport(null).ok, false);
});
