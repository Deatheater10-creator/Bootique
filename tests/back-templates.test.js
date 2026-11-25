import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTemplate } from '../src/engine/placeholders.js';
import { BANDS } from '../src/engine/renderer.js';
import { mirrorPath } from '../src/engine/mannequin.js';
import { pathBounds } from '../src/engine/geometry.js';

// back template → [front template, front params, back params]
const PAIRS = {
  'mannequin-back':   ['mannequin', {}, {}],
  'gown-column-back': ['gown-column', { closures: 'buttons' }, { slit: true }],
  'cape-back':        ['cape', { length: 'floor', collar: 'standing' }, { length: 'floor', collar: 'standing' }],
  'heels-back':       ['heels', {}, {}],
  'gloves-back':      ['gloves', { length: 'wrist' }, { length: 'wrist' }],
  'choker-back':      ['choker', {}, {}],
};

const shapesOf = parts => parts.flatMap(p => p.shapes);
const pathsOf = parts => shapesOf(parts).map(s => s.d).filter(Boolean);
const safeMirror = d => { try { return mirrorPath(d); } catch { return null; } };

for (const [id, [front, frontParams, backParams]] of Object.entries(PAIRS)) {
  test(`${id} builds with valid bands and shapes`, () => {
    const parts = buildTemplate(id, backParams);
    assert.ok(Array.isArray(parts) && parts.length);
    for (const p of parts) {
      assert.ok(BANDS.includes(p.band), p.band);
      assert.ok(typeof p.order === 'number');
      assert.ok(p.shapes.length);
    }
  });

  test(`${id} is drawn separately from ${front}`, () => {
    const frontPaths = new Set(pathsOf(buildTemplate(front, frontParams)).flatMap(d => [d, safeMirror(d)]).filter(Boolean));
    const paths = pathsOf(buildTemplate(id, backParams));
    const shared = paths.filter(d => frontPaths.has(d));
    assert.deepEqual(shared, [], 'no path equals a front path or its mirror');
    assert.ok(shared.length < paths.length / 2);
  });

  test(`${id} fabric shapes stay on the 400 x 600 canvas`, () => {
    for (const s of shapesOf(buildTemplate(id, backParams)).filter(s => s.fabric)) {
      const b = pathBounds(s.d);
      assert.ok(b.minX >= 0 && b.maxX <= 400 && b.minY >= 0 && b.maxY <= 600, s.d);
    }
  });
}

const kinds = id => new Set(shapesOf(buildTemplate(id, id === 'cape-back' ? { collar: 'standing' } : {})).map(s => s.kind).filter(Boolean));

test('cape-back has folds, a centre seam and a hem, and its collar rises in front of the head', () => {
  for (const k of ['fold', 'seam', 'hem']) assert.ok(kinds('cape-back').has(k), k);
  const parts = buildTemplate('cape-back', { collar: 'standing' });
  assert.ok(parts.every(p => p.band === 'outerwear'));
  assert.ok(parts.length === 2 && parts[1].order > parts[0].order);
  assert.equal(buildTemplate('cape-back', {}).length, 1);
});

test('gown-column-back has seams, folds and a hem, and no buttons', () => {
  for (const k of ['seam', 'fold', 'hem']) assert.ok(kinds('gown-column-back').has(k), k);
  assert.ok(!kinds('gown-column-back').has('closure'));
});

test('choker-back has a hook-and-eye closure', () => {
  assert.ok(kinds('choker-back').has('closure'));
});
