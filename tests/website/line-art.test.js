import test from 'node:test';
import assert from 'node:assert/strict';
import { toLineArt, revealOrder } from '../../src/pages/create/drawing/line-art.js';

function image(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = fn(x, y);
      const p = (y * w + x) * 4;
      data[p] = data[p + 1] = data[p + 2] = v;
      data[p + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

const W = 96, H = 128;
const edgeImg = image(W, H, (x) => (x < W / 2 ? 20 : 235));
const flatImg = image(W, H, () => 128);

test('output has width*height values, all 0 or 255', () => {
  const m = toLineArt(edgeImg);
  assert.equal(m.length, W * H);
  assert.ok(m.every((v) => v === 0 || v === 255));
});

test('a flat image gives no ink', () => {
  assert.equal(toLineArt(flatImg).some((v) => v === 255), false);
});

test('a hard edge gives ink near the edge and none on the border', () => {
  const m = toLineArt(edgeImg);
  let ink = 0;
  for (let i = 0; i < m.length; i++) if (m[i] === 255) ink++;
  assert.ok(ink > 0);
  assert.equal(m[(H >> 1) * W + W / 2], 255);
  for (let x = 0; x < W; x++) assert.equal(m[x], 0);
});

test('tiny images do not throw and give zeros', () => {
  const m = toLineArt(image(2, 2, () => 0));
  assert.deepEqual([...m], [0, 0, 0, 0]);
});

for (const mode of ['pencil', 'hammer']) {
  test(`${mode}: order is each ink index once, deterministic per seed`, () => {
    const mask = toLineArt(edgeImg);
    const ink = [];
    mask.forEach((v, i) => v === 255 && ink.push(i));
    const a = revealOrder(mask, W, H, mode, 7);
    const b = revealOrder(mask, W, H, mode, 7);
    assert.deepEqual([...a], [...b]);
    assert.equal(a.length, ink.length);
    assert.deepEqual([...a].sort((p, q) => p - q), ink);
  });
}

test('empty mask gives empty order', () => {
  assert.equal(revealOrder(new Uint8ClampedArray(16), 4, 4, 'hammer', 1).length, 0);
  assert.equal(revealOrder(new Uint8ClampedArray(16), 4, 4, 'pencil', 1).length, 0);
});
