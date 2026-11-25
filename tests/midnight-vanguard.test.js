import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveOutfit } from '../src/engine/renderer.js';
import { curatedOutfits } from '../src/data/outfits.js';
import { themes } from '../src/data/themes.js';
import { validateOutfitRecord } from '../src/data/catalogue.js';

const vanguard = curatedOutfits.find(o => o.id === 'midnight-vanguard');

test('midnight-vanguard is a valid superhero reference outfit', () => {
  assert.ok(vanguard);
  assert.equal(vanguard.themeId, 'superhero');
  assert.equal(vanguard.reference, true);
  const v = validateOutfitRecord(vanguard);
  assert.equal(v.valid, true, v.errors.join('; '));
});

test('midnight-vanguard resolves with zero warnings and all three markers ok', () => {
  const r = resolveOutfit(vanguard);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.markers.length, 3);
  for (const m of r.markers) assert.ok(m.ok && !m.skipped, `${m.id}: ${m.detail}`);
});

test('midnight-vanguard uses at least two distinct materials', () => {
  const r = resolveOutfit(vanguard);
  const mats = new Set(r.layers.map(l => l.material?.id));
  assert.ok(mats.size >= 2, [...mats].join(','));
});

test('superhero visual gaps drop the emblem and short cape but keep belt and armour', () => {
  const gaps = themes.find(t => t.id === 'superhero').visualGaps.map(g => g.toLowerCase());
  assert.ok(!gaps.some(g => g.includes('chest emblem')));
  assert.ok(!gaps.some(g => g.includes('short shoulder cape')));
  assert.ok(gaps.some(g => g.includes('utility belt')));
  assert.ok(gaps.some(g => g.includes('moulded armour')));
});
