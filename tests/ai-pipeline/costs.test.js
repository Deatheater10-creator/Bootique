import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { COSTS, TRIPO_LABEL, forgeCost, costLabel } from '../../src/ai/costs.js';

test('image counts per action', () => {
  assert.equal(COSTS.concept.images, 1);
  assert.equal(COSTS.alteration.images, 1);
  assert.equal(COSTS.sides.images, 3);
  assert.equal(TRIPO_LABEL, 'about 20–55 credits');
});

test('forge costs one image per missing side, 0 when none', () => {
  assert.equal(forgeCost(0).images, 0);
  assert.equal(forgeCost(3).images, 3);
  assert.equal(forgeCost(2).tripoLabel, TRIPO_LABEL);
  assert.equal(forgeCost(9).images, 3);
});

test('labels', () => {
  assert.equal(costLabel('concept'), '1 image');
  assert.equal(costLabel('alteration'), '1 image');
  assert.equal(costLabel('sides'), '3 images');
  assert.equal(costLabel('forge', { missing: 3 }), '3 images + about 20–55 credits');
  assert.equal(costLabel('forge', { missing: 0 }), 'about 20–55 credits');
  assert.throws(() => costLabel('nope'));
});
