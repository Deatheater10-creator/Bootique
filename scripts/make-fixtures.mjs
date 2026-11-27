// Regenerates the binary mock fixtures in fixtures/ (task 3.1 of the ai-pipeline spec).
//
//   node scripts/make-fixtures.mjs
//
// Output (deterministic, so re-running gives byte-identical files):
//   fixtures/view-front.jpg, view-right.jpg, view-back.jpg, view-left.jpg
//       192x256 (3:4) baseline JPEGs, written by the small encoder below (no image library).
//       Each is a flat-colour mannequin silhouette on a vertical gradient; the number of dark
//       squares in the top-left corner says which view it is (front 1, right 2, back 3, left 4).
//   fixtures/model.glb
//       A small box, built with the existing devDependency @gltf-transform/core.
// fixtures/concept.json is written by hand and is not touched here.
// Nothing here comes from the internet and no keys or user data are used.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
const W = 192;
const H = 256;

// ---- minimal baseline JPEG encoder: 8x8 flat blocks, DC only, 4:4:4 ----

// Standard JPEG luminance DC Huffman table (counts per code length, then symbols).
const DC_COUNTS = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const DC_SYMBOLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
// AC table with two symbols (0x00 = end of block, code "00"; 0x01 unused filler).
const AC_COUNTS = [0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const AC_SYMBOLS = [0x00, 0x01];

function canonicalCodes(counts, symbols) {
  const codes = new Map();
  let code = 0;
  let k = 0;
  for (let len = 1; len <= 16; len++) {
    for (let i = 0; i < counts[len - 1]; i++) codes.set(symbols[k++], { code: code++, len });
    code <<= 1;
  }
  return codes;
}
const DC_CODES = canonicalCodes(DC_COUNTS, DC_SYMBOLS);
const AC_CODES = canonicalCodes(AC_COUNTS, AC_SYMBOLS);

class BitWriter {
  constructor() { this.bytes = []; this.acc = 0; this.n = 0; }
  put(code, len) {
    for (let i = len - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((code >> i) & 1);
      if (++this.n === 8) this.flushByte();
    }
  }
  flushByte() {
    this.bytes.push(this.acc);
    if (this.acc === 0xff) this.bytes.push(0x00); // byte stuffing
    this.acc = 0; this.n = 0;
  }
  finish() {
    while (this.n !== 0) this.put(1, 1); // pad with 1 bits
    return this.bytes;
  }
}

const category = (v) => (v === 0 ? 0 : Math.floor(Math.log2(Math.abs(v))) + 1);

function putDc(bw, diff) {
  const cat = category(diff);
  const { code, len } = DC_CODES.get(cat);
  bw.put(code, len);
  if (cat > 0) bw.put(diff >= 0 ? diff : diff + (1 << cat) - 1, cat);
  const eob = AC_CODES.get(0x00);
  bw.put(eob.code, eob.len);
}

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
function toYCbCr([r, g, b]) {
  return [
    0.299 * r + 0.587 * g + 0.114 * b,
    -0.168736 * r - 0.331264 * g + 0.5 * b + 128,
    0.5 * r - 0.418688 * g - 0.081312 * b + 128,
  ].map(clamp);
}

const seg = (marker, payload) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload];

// colourAt(bx, by) -> [r, g, b] for the 8x8 block at block coords.
function encodeJpeg(colourAt) {
  const bw = new BitWriter();
  const prev = [128, 128, 128]; // DC predictors, stored as sample values
  for (let by = 0; by < H / 8; by++) {
    for (let bx = 0; bx < W / 8; bx++) {
      const ycc = toYCbCr(colourAt(bx, by));
      for (let c = 0; c < 3; c++) {
        // Quantiser is 8 everywhere, so the quantised DC equals (mean sample - 128).
        putDc(bw, ycc[c] - prev[c]);
        prev[c] = ycc[c];
      }
    }
  }
  const data = bw.finish();
  return Buffer.from([
    0xff, 0xd8,
    ...seg(0xdb, [0x00, ...new Array(64).fill(8)]),
    ...seg(0xc0, [8, H >> 8, H & 255, W >> 8, W & 255, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0]),
    ...seg(0xc4, [0x00, ...DC_COUNTS, ...DC_SYMBOLS]),
    ...seg(0xc4, [0x10, ...AC_COUNTS, ...AC_SYMBOLS]),
    ...seg(0xda, [3, 1, 0x00, 2, 0x00, 3, 0x00, 0, 63, 0]),
    ...data,
    0xff, 0xd9,
  ]);
}

const VIEWS = {
  front: [90, 60, 110],
  right: [60, 90, 120],
  back: [110, 70, 60],
  left: [60, 110, 80],
};

function viewColours(base, markers) {
  return (bx, by) => {
    const shade = 0.55 + 0.45 * (by / (H / 8)); // vertical gradient
    let rgb = base.map((v) => v * shade);
    const cx = bx - W / 16;
    // faceless mannequin: head, body, stand
    const head = by >= 4 && by <= 8 && Math.abs(cx) <= 2;
    const body = by >= 9 && by <= 24 && Math.abs(cx) <= 4 + (by > 14 ? (by - 14) / 2 : 0);
    const stand = by >= 25 && by <= 30 && Math.abs(cx) <= 5;
    if (head || body) rgb = [190, 190, 195];
    if (stand) rgb = [70, 70, 75];
    // view markers: dark squares in the top-left corner
    if (by >= 1 && by <= 2 && bx % 3 === 1 && Math.floor(bx / 3) < markers) rgb = [15, 15, 15];
    return rgb;
  };
}

mkdirSync(OUT, { recursive: true });
Object.entries(VIEWS).forEach(([name, base], i) => {
  const jpg = encodeJpeg(viewColours(base, i + 1));
  writeFileSync(join(OUT, `view-${name}.jpg`), jpg);
  console.log(`view-${name}.jpg ${jpg.length} bytes`);
});

// ---- model.glb: one box, one material ----
const doc = new Document();
const buffer = doc.createBuffer();
const s = 0.5;
const positions = new Float32Array([
  -s, -s, -s,  s, -s, -s,  s, s, -s,  -s, s, -s,
  -s, -s, s,   s, -s, s,   s, s, s,   -s, s, s,
]);
const indices = new Uint16Array([
  0, 2, 1, 0, 3, 2,  4, 5, 6, 4, 6, 7,
  0, 1, 5, 0, 5, 4,  3, 6, 2, 3, 7, 6,
  0, 4, 7, 0, 7, 3,  1, 2, 6, 1, 6, 5,
]);
const pos = doc.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer);
const idx = doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer);
const mat = doc.createMaterial('fixture').setBaseColorFactor([0.78, 0.59, 0.29, 1]);
const prim = doc.createPrimitive().setAttribute('POSITION', pos).setIndices(idx).setMaterial(mat);
const mesh = doc.createMesh('box').addPrimitive(prim);
const node = doc.createNode('box').setMesh(mesh);
doc.createScene('scene').addChild(node);
const glb = await new NodeIO().writeBinary(doc);
writeFileSync(join(OUT, 'model.glb'), glb);
console.log(`model.glb ${glb.length} bytes`);
