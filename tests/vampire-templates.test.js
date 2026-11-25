// Vampire templates: standing cape collar and buttoned column gown. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTemplate } from '../src/engine/placeholders.js';
import { layerMarkup } from '../src/engine/renderer.js';
import { getMaterial } from '../src/data/materials.js';

const layerOf = (part, extra = {}) => ({ itemId: 'x', slot: 'outerwear', band: part.band, cls: '', animation: null, rigid: false, z: 1,
  colours: ['#111111', '#aa1133'], material: getMaterial('velvet'), canvas: { width: 400, height: 600 }, kind: 'svg', shapes: part.shapes, ...extra });

test('standing collar adds a velvet back lining above the neck', () => {
  const parts = buildTemplate('cape', { length: 'floor', collar: 'standing' });
  const lining = parts.find(p => p.band === 'back' && p.order === 2);
  assert.ok(lining, 'collar lining part');
  const top = Math.min(...[...lining.shapes[0].d.matchAll(/(?:^|[A-Z])\s*[\d.]+\s+([\d.]+)/g)].map(m => Number(m[1])));
  assert.ok(top < 129, `top ${top} above neck`);
  const html = layerMarkup(layerOf(lining), 'col');
  assert.match(html, /fill-opacity="1"/);
  assert.match(html, /<linearGradient/);
});

test('standing collar front edge has hem and seam', () => {
  const parts = buildTemplate('cape', { collar: 'standing' });
  const front = parts.find(p => p.band === 'outerwear' && p.order === 1);
  const kinds = front.shapes.map(s => s.kind);
  assert.ok(kinds.includes('hem') && kinds.includes('seam'));
});

test('gown-column closures buttons adds closures on the centre line', () => {
  const closures = buildTemplate('gown-column', { closures: 'buttons' })[0].shapes.filter(s => s.kind === 'closure');
  assert.ok(closures.length >= 3);
  // Every button is a small ellipse centred on x = 200 (left edge 200 - r)
  assert.ok(closures.every(s => /^M\s*196\.6\b/.test(s.d)), closures[0].d);
});

test('without params output is unchanged', () => {
  const cape = buildTemplate('cape', { length: 'floor' });
  assert.equal(cape.length, 2);
  assert.equal(buildTemplate('gown-column', {})[0].shapes.some(s => s.kind === 'closure'), false);
});
