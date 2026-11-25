import test from 'node:test';
import assert from 'node:assert/strict';

import { layerMarkup } from '../src/engine/renderer.js';
import { getMaterial } from '../src/data/materials.js';

const D = 'M 10 10 L 30 10 L 30 30 L 10 30 Z';
const render = (material, shapes, rigid = false) => layerMarkup({
  kind: 'svg', itemId: 'x', slot: 'main', band: 'main', cls: 'garment', rigid, z: 1,
  colours: ['#7a1230', '#222222', '#d8c070'], material, shapes, canvas: { width: 100, height: 100 },
}, 'u');
const body = m => m.slice(m.indexOf('</defs>'));

for (const id of ['silk', 'eva-foam', 'metallic']) {
  test(`closure renders flat on ${id}`, () => {
    const mat = getMaterial(id);
    const filled = body(render(mat, [{ d: D, kind: 'closure', fill: 'c3' }], id === 'eva-foam'));
    assert.match(filled, /<path d="M 10 10[^>]*fill="#d8c070"/);
    assert.ok(filled.includes('stroke-opacity="0.7"'));
    const stroked = body(render(mat, [{ d: D, kind: 'closure', stroke: 'c2', width: 1.6 }]));
    assert.match(stroked, /stroke="#222222"[^>]*stroke-width="1.6"[^>]*stroke-linecap="round"/);
    for (const out of [filled, stroked]) {
      assert.ok(!out.includes('url('), 'no gradient or pattern fill');
      assert.ok(!out.includes('clip-path'), 'no edge-depth clip');
      assert.ok(!out.includes('stroke-dasharray'), 'no seam stitching');
    }
  });
}

test('Witch corset, hat, boots and broom templates tag their closures', async () => {
  const { resolveOutfit } = await import('../src/engine/renderer.js');
  const { getCuratedOutfit } = await import('../src/data/catalogue.js');
  const r = resolveOutfit(getCuratedOutfit('coven-witch'));
  const ids = { corset: /^corset/, hat: /^hat-witch/, boots: /^boots/, broom: /^broom/ };
  for (const [name, re] of Object.entries(ids)) {
    const layers = r.layers.filter(l => re.test(l.itemId) && l.shapes);
    assert.ok(layers.length > 0, `${name}: layer found`);
    assert.ok(layers.some(l => l.shapes.flat(Infinity).some(s => s.kind === 'closure')), `${name}: has a closure shape`);
  }
});
