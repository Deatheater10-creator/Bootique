// Back_Panel checks: cape and coat back panels are opaque (unless sheer), have shoulder
// folds and a hem, and velvet linings are opaque and shaded. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { resolveOutfit, layerMarkup } from '../src/engine/renderer.js';
import { buildTemplate } from '../src/engine/placeholders.js';
import { getCuratedOutfit, getItem } from '../src/data/catalogue.js';
import { getMaterial } from '../src/data/materials.js';

const OUTFITS = ['velvet-countess', 'coven-witch', 'night-sorcerer', 'last-heir'];

/** Back-band layers that belong to a cape or coat. */
function backPanels(outfitId) {
  const r = resolveOutfit(getCuratedOutfit(outfitId));
  return r.layers.filter(l => l.band === 'back' && l.kind === 'svg' && ['cape', 'coat'].includes(getItem(l.itemId)?.type));
}

/** fill-opacity of the base path of every fabric shape in the layer markup. */
const baseOpacities = html => [...html.matchAll(/<path d="[^"]*" fill="[^"]*" fill-opacity="([\d.]+)"/g)].map(m => Number(m[1]));
/** First path after the defs: the back panel's base fill. */
const firstPath = html => html.slice(html.indexOf('</defs>')).match(/<path [^>]*>/)[0];
const firstOpacity = html => Number(firstPath(html).match(/fill-opacity="([\d.]+)"/)?.[1]);

/** The shared check, so a negative test can prove it detects a sub-1 base fill. */
function nonSheerBaseFillsOpaque(html) {
  const ops = baseOpacities(html);
  return ops.length > 0 && ops.every(o => o === 1);
}

test('each outfit has a cape or coat back panel', () => {
  for (const id of OUTFITS) assert.ok(backPanels(id).length > 0, id);
});

test('non-sheer cape and coat back panels have a fully opaque base fill', () => {
  for (const id of OUTFITS) {
    for (const layer of backPanels(id)) {
      assert.notEqual(layer.material.finish, 'sheer', `${id}/${layer.itemId} is not sheer`);
      const html = layerMarkup(layer, `bp-${id}`);
      assert.equal(firstOpacity(html), 1, `${id}/${layer.itemId}: base fill opacity`);
      assert.ok(nonSheerBaseFillsOpaque(html), `${id}/${layer.itemId}: every fabric base fill opacity is 1`);
      // No fabric shape on a back panel sets an explicit opacity below 1
      for (const s of layer.shapes.filter(x => x.fabric)) assert.ok(s.opacity == null || s.opacity >= 1, `${id}/${layer.itemId}: shape opacity`);
    }
  }
});

test('the opacity check detects a sub-1 base fill', () => {
  const [layer] = backPanels('velvet-countess');
  const shapes = layer.shapes.map((s, i) => (i === 0 ? { ...s, opacity: 0.6 } : s));
  assert.equal(nonSheerBaseFillsOpaque(layerMarkup({ ...layer, shapes }, 'neg')), false);
  assert.equal(firstOpacity(layerMarkup({ ...layer, shapes }, 'neg')), 0.6);
});

test('a sheer cape back panel gets opacity 0.72', () => {
  const [{ shapes }] = buildTemplate('cape', { length: 'floor' });
  for (const id of ['tulle', 'chiffon']) {
    const material = getMaterial(id);
    const layer = { itemId: 'x', slot: 'outerwear', band: 'back', cls: '', animation: null, rigid: false, z: 1,
      colours: ['#223344', '#884455'], material, canvas: { width: 400, height: 600 }, kind: 'svg', shapes };
    assert.equal(firstOpacity(layerMarkup(layer, `sheer-${id}`)), 0.72, id);
  }
});

test('every cape back panel has radiating shoulder folds and a hem', () => {
  for (const id of OUTFITS) {
    for (const layer of backPanels(id).filter(l => getItem(l.itemId).type === 'cape')) {
      const folds = layer.shapes.filter(s => s.kind === 'fold');
      const hems = layer.shapes.filter(s => s.kind === 'hem');
      assert.ok(folds.length >= 2, `${id}: at least two folds`);
      // Folds start near the shoulders (y about 155) on both sides of the centre line
      const starts = folds.map(f => f.d.match(/^M\s*([\d.]+)\s+([\d.]+)/).slice(1).map(Number));
      assert.ok(starts.every(([, y]) => Math.abs(y - 155) <= 10), `${id}: folds start at the shoulders`);
      assert.ok(starts.some(([x]) => x < 200) && starts.some(([x]) => x > 200), `${id}: folds on both sides`);
      assert.ok(hems.length >= 1, `${id}: has a hem`);
      assert.ok(hems.every(h => /^M\s*[\d.]+\s+(576|326)/.test(h.d)), `${id}: hem on the lower edge`);
    }
  }
});

test('a velvet back-panel lining is opaque and has pile shading', () => {
  const layer = backPanels('velvet-countess').find(l => l.itemId === 'cape-black-floor');
  assert.equal(layer.material.finish, 'velvet');
  const html = layerMarkup(layer, 'vel');
  const base = firstPath(html);
  assert.equal(firstOpacity(html), 1);
  const gradId = base.match(/fill="url\(#([^)]+)\)"/)?.[1];
  assert.ok(gradId, 'base fill is a gradient');
  assert.match(html, new RegExp(`<linearGradient id="${gradId}"`), 'gradient is defined');
});
