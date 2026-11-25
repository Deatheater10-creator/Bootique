import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveOutfit } from '../src/engine/renderer.js';
import { curatedOutfits } from '../src/data/outfits.js';
import { validateOutfitRecord } from '../src/data/catalogue.js';
import { referenceCostumes } from './fixtures/reference-costumes.js';

const count = curatedOutfits.find(o => o.id === 'nocturne-count');

test('nocturne-count is a valid vampire reference outfit', () => {
  assert.ok(count);
  assert.equal(count.themeId, 'vampire');
  assert.equal(count.reference, true);
  const v = validateOutfitRecord(count);
  assert.equal(v.valid, true);
  assert.deepEqual(v.errors, []);
});

test('nocturne-count resolves with zero warnings and every marker ok', () => {
  const r = resolveOutfit(count);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.markers.length, 3);
  for (const m of r.markers) assert.ok(m.ok && !m.skipped, `${m.id}: ${m.detail}`);
});

test('nocturne-count uses at least two distinct materials', () => {
  const r = resolveOutfit(count);
  const mats = new Set(r.layers.map(l => l.material?.id));
  assert.ok(mats.size >= 2, [...mats].join(','));
});

test('fixture marker ids match the outfit markers', () => {
  for (const [id, entry] of Object.entries(referenceCostumes)) {
    const o = curatedOutfits.find(x => x.id === id);
    assert.ok(o, id);
    assert.deepEqual(entry.markers, (o.silhouetteMarkers || []).map(m => m.id), id);
  }
});
