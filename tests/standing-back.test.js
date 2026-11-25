import test from 'node:test';
import assert from 'node:assert/strict';

import { POSE_SETS, isPoseReady } from '../src/data/poses.js';
import { poseReadiness } from '../src/engine/pose-readiness.js';
import { resolveOutfit, renderOutfitMarkup } from '../src/engine/renderer.js';
import { getCuratedOutfit, getCuratedOutfits } from '../src/data/catalogue.js';
import { validateManifest } from '../src/engine/asset-validation.js';

const BACK = 'standing-back';

test('standing-back is ready and passes the readiness gate on committed data', () => {
  assert.equal(POSE_SETS[BACK].status, 'ready');
  assert.ok(POSE_SETS[BACK].anchors);
  const r = poseReadiness(BACK);
  assert.deepEqual(r.reasons, []);
  assert.equal(r.ready, true);
});

test('the manifest validates with the back variants', () => {
  const r = validateManifest({ fileExists: () => true });
  assert.deepEqual(r.errors, []);
});

test('nocturne-count resolves at standing-back with every layer drawn', () => {
  const r = resolveOutfit(getCuratedOutfit('nocturne-count'), { pose: BACK });
  assert.deepEqual(r.warnings, []);
  assert.equal(r.pose, BACK);
  assert.ok(r.layers.length > 1);
  assert.ok(r.layers.every(l => !l.missing && l.pose === BACK));
  assert.deepEqual(r.canvas, { width: 400, height: 600 });
  assert.match(renderOutfitMarkup(r, 'b'), /viewBox="0 0 400 600"/);
});

test('every curated outfit resolves at standing-back without throwing', () => {
  for (const o of getCuratedOutfits()) {
    const r = resolveOutfit(o, { pose: BACK });
    const undrawn = r.components.filter(c => c.available === false);
    assert.equal(r.layers.filter(l => l.missing).length > 0, undrawn.length > 0, o.id);
    if (undrawn.length) assert.ok(r.warnings.length > 0, o.id);
  }
});

test('coven-witch at standing-back shows labelled outlines and warnings for undrawn pieces', () => {
  const r = resolveOutfit(getCuratedOutfit('coven-witch'), { pose: BACK });
  const missing = r.layers.filter(l => l.missing);
  assert.ok(missing.length >= 3);
  assert.ok(missing.every(l => l.label || l.name));
  assert.ok(r.warnings.some(w => /no drawing for pose "standing-back"/.test(w)));
  assert.ok(r.components.some(c => c.available === false));
});

test('planned poses give one labelled outline and a warning', () => {
  for (const id of ['standing-side', 'sitting-front', 'crouching-front']) {
    assert.equal(isPoseReady(id), false, id);
    const r = resolveOutfit(getCuratedOutfit('coven-witch'), { pose: id });
    assert.equal(r.layers.length, 1, id);
    assert.equal(r.layers[0].missing, true, id);
    assert.ok(r.warnings.some(w => /planned but has no model/.test(w)), id);
  }
});
