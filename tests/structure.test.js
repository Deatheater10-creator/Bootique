import test from 'node:test';
import assert from 'node:assert/strict';

import * as renderer from '../src/engine/renderer.js';
import { resolveOutfit, layerMarkup, BANDS } from '../src/engine/renderer.js';
import { TEMPLATES, buildTemplate } from '../src/engine/placeholders.js';
import { curatedOutfits } from '../src/data/outfits.js';
import { getCuratedOutfit } from '../src/data/catalogue.js';
import { getPoseSet } from '../src/data/poses.js';
import { flatten, matrixOf, applyMatrix } from '../src/engine/geometry.js';

const rook = getCuratedOutfit('sacrificed-rook');
const STATES = [
  { state: 'in-play', pose: 'standing-front' },
  { state: 'sacrificed', pose: 'lying-side' },
];
const layersOf = (r, id) => r.layers.filter(l => l.itemId === id);
const zOf = (r, id) => layersOf(r, id).map(l => l.z);

/** Pose-space bounds of a layer's measurable fill shapes. */
function boundsOf(layers) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const l of layers) {
    const m = matrixOf(l.transform);
    for (const s of l.shapes || []) {
      if (!s || s.text || s.kind || s.stroke || typeof s.d !== 'string') continue;
      if (s.opacity != null && s.opacity < 0.5) continue;
      for (const c of flatten(s.d)) for (const p of c) {
        const [x, y] = applyMatrix(m, p);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  }
  return { minX, minY, maxX, maxY };
}

for (const { state, pose } of STATES) {
  test(`sacrificed-rook ${state} renders with zero warnings`, () => {
    const r = resolveOutfit(rook, { state });
    assert.equal(r.pose, pose);
    assert.deepEqual(r.warnings, []);
  });

  test(`rook tower sits in the structure band between bodysuit and headpiece (${state})`, () => {
    const r = resolveOutfit(rook, { state });
    const tower = layersOf(r, 'tower-rook');
    assert.ok(tower.length > 0);
    assert.ok(tower.every(l => l.band === 'structure'));
    const suitTop = Math.max(...zOf(r, 'bodysuit-phantom'));
    const headBottom = Math.min(...zOf(r, 'headpiece-rook'));
    assert.ok(Math.min(...zOf(r, 'tower-rook')) > suitTop, 'tower above bodysuit');
    assert.ok(Math.max(...zOf(r, 'tower-rook')) < headBottom, 'tower below headpiece');
  });

  test(`rigid layers carry data-rigid and no fold markup or animation (${state})`, () => {
    const r = resolveOutfit(rook, { state });
    for (const id of ['tower-rook', 'headpiece-rook']) {
      for (const l of layersOf(r, id)) {
        assert.equal(l.rigid, true);
        assert.equal(l.animation, null);
        const html = layerMarkup(l, 'u');
        assert.ok(html.includes('data-rigid="true"'));
        assert.ok(html.includes('data-animation=""'));
        assert.ok(!(l.shapes || []).some(s => s.kind === 'fold'), 'no fold shapes');
      }
    }
  });

  test(`headpiece sits on the crown anchor (${state})`, () => {
    const r = resolveOutfit(rook, { state });
    const crown = getPoseSet(pose).anchors.crown;
    const b = boundsOf(layersOf(r, 'headpiece-rook'));
    const near = (v, lo, hi) => v >= lo - 6 && v <= hi + 6;
    assert.ok(near(crown.x, b.minX, b.maxX) && near(crown.y, b.minY, b.maxY),
      `crown ${crown.x},${crown.y} vs ${JSON.stringify(b)}`);
  });

  test(`tower covers the neck anchor to below the knee anchor (${state})`, () => {
    const r = resolveOutfit(rook, { state });
    const a = getPoseSet(pose).anchors;
    const b = boundsOf(layersOf(r, 'tower-rook'));
    if (pose === 'standing-front') {
      assert.ok(b.minY <= a.neck.y, `top ${b.minY} <= neck ${a.neck.y}`);
      assert.ok(b.maxY > a.knee.y, `bottom ${b.maxY} > knee ${a.knee.y}`);
    } else {
      // Lying with head on the left: the body runs along x
      assert.ok(b.minX <= a.neck.x, `start ${b.minX} <= neck ${a.neck.x}`);
      assert.ok(b.maxX > a.knee.x, `end ${b.maxX} > knee ${a.knee.x}`);
    }
  });
}

test('a new structure template needs no renderer export change', () => {
  const before = Object.keys(renderer).sort();
  for (const name of ['resolveOutfit', 'renderOutfitMarkup', 'layerMarkup', 'describeOutfit', 'renderOutfit', 'BANDS', 'RENDER_MODES']) {
    assert.ok(before.includes(name), `${name} exported`);
  }
  TEMPLATES['test-obelisk'] = () => [{ band: 'structure', order: 0, shapes: [{ d: 'M 150 100 L 250 100 L 250 400 L 150 400 Z', fill: 'c1' }] }];
  try {
    const parts = buildTemplate('test-obelisk');
    assert.equal(parts[0].band, 'structure');
    const html = layerMarkup({
      kind: 'svg', itemId: 'obelisk', slot: 'structure', band: 'structure', cls: 'structure', rigid: true, z: 5,
      colours: ['#ccc'], material: { id: 'matte', finish: 'matte', drape: 'soft', thickness: 0.3 },
      shapes: parts[0].shapes, canvas: { width: 400, height: 600 },
    }, 'u');
    assert.ok(html.includes('data-band="structure"') && html.includes('data-rigid="true"'));
    assert.deepEqual(Object.keys(renderer).sort(), before);
  } finally {
    delete TEMPLATES['test-obelisk'];
  }
});

test('footwear is behind a gown and in front of tucked-in legwear', () => {
  const countess = resolveOutfit(getCuratedOutfit('velvet-countess'));
  const gownZ = Math.min(...zOf(countess, 'gown-velvet-ball'));
  const shoeZ = Math.max(...zOf(countess, 'heels-satin'));
  assert.ok(shoeZ < gownZ, `footwear ${shoeZ} behind gown ${gownZ}`);

  // bodysuit-phantom is footwearOver: its legs are tucked into the boots
  const r = resolveOutfit(rook);
  assert.ok(Math.min(...zOf(r, 'boots-heeled-black')) > Math.max(...zOf(r, 'bodysuit-phantom')));
});

test('layers sort by BANDS index in every curated outfit and state', () => {
  for (const o of curatedOutfits) {
    const states = [undefined, ...(o.states || []).map(s => s.id)];
    for (const state of states) {
      const r = resolveOutfit(o, { state });
      const idx = r.layers.map(l => BANDS.indexOf(l.band));
      assert.ok(idx.every(i => i >= 0), `${o.id}/${state}: known bands`);
      for (let i = 1; i < idx.length; i++) {
        assert.ok(idx[i] >= idx[i - 1], `${o.id}/${state}: band order at ${i}`);
        assert.ok(r.layers[i].z > r.layers[i - 1].z);
      }
    }
  }
});
