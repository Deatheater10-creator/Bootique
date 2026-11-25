import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveOutfit } from '../src/engine/renderer.js';
import { curatedOutfits } from '../src/data/outfits.js';
import { validateOutfitRecord, validateCatalogue } from '../src/data/catalogue.js';

const witch = curatedOutfits.find(o => o.id === 'coven-witch');
const withMarkers = markers => ({ ...witch, silhouetteMarkers: markers });
const markerWarnings = r => r.warnings.filter(w => w.startsWith('Silhouette marker'));

test('coven-witch markers all pass at standing-front with zero warnings', () => {
  const r = resolveOutfit(witch);
  assert.equal(r.markers.length, 5);
  for (const m of r.markers) assert.ok(m.ok && !m.skipped, `${m.id}: ${m.detail}`);
  assert.deepEqual(r.warnings, []);
});

test('a hidden marker item is skipped without a warning', () => {
  const r = resolveOutfit(witch, { hidden: ['hat-witch-classic'] });
  const hat = r.markers.filter(m => m.id.startsWith('hat-'));
  assert.equal(hat.length, 2);
  assert.ok(hat.every(m => m.ok && m.skipped));
  assert.deepEqual(markerWarnings(r), []);
});

test('a failing marker adds exactly one warning naming its id', () => {
  const r = resolveOutfit(withMarkers([
    { id: 'impossible', label: 'Hat under the floor', item: 'hat-witch-classic', rule: 'bottom-below', anchor: 'floor' },
  ]));
  const w = markerWarnings(r);
  assert.equal(w.length, 1);
  assert.match(w[0], /^Silhouette marker "impossible" missing: Hat under the floor \(/);
});

test('other poses produce no marker warnings', () => {
  const r = resolveOutfit(witch, { pose: 'lying-side' });
  assert.deepEqual(markerWarnings(r), []);
  assert.deepEqual(r.markers, []);
});

test('validateOutfitRecord accepts the curated outfits', () => {
  assert.equal(validateCatalogue().valid, true);
  assert.equal(validateOutfitRecord(witch).valid, true);
});

test('validateOutfitRecord rejects bad markers', () => {
  const ok = { id: 'a', label: 'a', item: 'hat-witch-classic', rule: 'top-above', anchor: 'crown' };
  const bad = [
    [{ ...ok, rule: 'nonsense' }],
    [{ ...ok, item: 'not-in-outfit' }],
    [{ ...ok, anchor: 'nowhere' }],
    [{ ...ok, rule: 'wider-than', anchor: undefined, ref: 'knees' }],
    [ok, { ...ok }],
  ];
  for (const markers of bad) {
    const r = validateOutfitRecord(withMarkers(markers));
    assert.equal(r.valid, false, JSON.stringify(markers));
  }
  assert.equal(validateOutfitRecord(withMarkers([ok])).valid, true);
});
