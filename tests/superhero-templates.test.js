// Superhero templates: panelled bodysuit with belt, chest emblem. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTemplate } from '../src/engine/placeholders.js';
import { layerMarkup } from '../src/engine/renderer.js';
import { getMaterial } from '../src/data/materials.js';
import { pathBounds, unionBounds } from '../src/engine/geometry.js';
import { bodyOf } from '../src/engine/mannequin.js';

const shapesOf = parts => parts.flatMap(p => p.shapes);

test('hero bodysuit has panel seams, a hemmed belt and a buckle closure', () => {
  const shapes = shapesOf(buildTemplate('bodysuit', { seams: 'hero', belt: true }));
  assert.ok(shapes.filter(s => s.kind === 'seam').length >= 4);
  assert.ok(shapes.some(s => s.kind === 'hem'));
  assert.ok(shapes.some(s => s.kind === 'closure'));
});

test('bodysuit without params has no closures, hems or hero seams', () => {
  const shapes = shapesOf(buildTemplate('bodysuit', {}));
  assert.equal(shapes.some(s => s.kind === 'closure' || s.kind === 'hem' || s.kind === 'seam'), false);
  assert.equal(JSON.stringify(buildTemplate('bodysuit')), JSON.stringify(buildTemplate('bodysuit', { seams: 'panel', belt: false })));
});

test('emblem is centred on the bust, inside the torso, opaque and outlined', () => {
  const parts = buildTemplate('emblem', { shape: 'star' });
  assert.equal(parts.length, 1);
  assert.equal(parts[0].band, 'overlay');
  const shapes = parts[0].shapes;
  const b = unionBounds(shapes.map(s => pathBounds(s.d)));
  assert.ok(Math.abs((b.minX + b.maxX) / 2 - 200) <= 2);
  assert.ok(Math.abs((b.minY + b.maxY) / 2 - 196) <= 2);
  const t = pathBounds(bodyOf('standing-front').torso);
  assert.ok(b.minX >= t.minX + 7 && b.maxX <= t.maxX - 7);
  assert.ok(shapes.some(s => s.stroke));
  assert.ok(shapes.some(s => s.kind === 'hem'));
  const layer = { itemId: 'x', slot: 'overlay', band: 'overlay', cls: '', animation: null, rigid: false, z: 1,
    colours: ['#d4a017', '#b31217'], material: getMaterial('metallic'), canvas: { width: 400, height: 600 }, kind: 'svg', shapes };
  assert.match(layerMarkup(layer, 'em'), /fill-opacity="1"/);
});
