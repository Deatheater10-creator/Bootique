import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveOutfit } from '../src/engine/renderer.js';
import { curatedOutfits } from '../src/data/outfits.js';
import { hitTest } from '../src/engine/hit-test.js';

const outfit = id => curatedOutfits.find(o => o.id === id);
const witch = resolveOutfit(outfit('coven-witch'));
const rook = resolveOutfit(outfit('sacrificed-rook'), { state: 'in-play' });

test('witch: topmost component at each point', () => {
  assert.equal(hitTest(witch, 210, 30), 'hat-witch-classic');
  assert.equal(hitTest(witch, 200, 250), 'corset-lace');
  assert.equal(hitTest(witch, 200, 420), 'dress-violet-lace');
  assert.equal(hitTest(witch, 282, 250), 'broom-twig');
  assert.equal(hitTest(witch, 286, 200), 'broom-twig');
});

test('background and bare mannequin return null', () => {
  assert.equal(hitTest(witch, 20, 20), null);
  assert.equal(hitTest(witch, 200, 78), null);
});

test('hidden items are skipped', () => {
  assert.equal(hitTest(witch, 200, 250, { hidden: new Set(['corset-lace']) }), 'dress-violet-lace');
});

test('sacrificed rook in play: tower and headpiece', () => {
  assert.equal(hitTest(rook, 200, 300), 'tower-rook');
  assert.equal(hitTest(rook, 200, 30), 'headpiece-rook');
});

test('bad input returns null without throwing', () => {
  assert.equal(hitTest(null, 1, 1), null);
  assert.equal(hitTest({}, 1, 1), null);
  assert.equal(hitTest(witch, NaN, 5), null);
  assert.equal(hitTest(witch, 200, 250, { hidden: null }), 'corset-lace');
});
