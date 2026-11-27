import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateConcept } from '../../api/_lib/schema.js';

const file = (name) => fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url));

test('concept.json is a valid, non-refused Concept', () => {
  const obj = JSON.parse(readFileSync(file('concept.json'), 'utf8'));
  const r = validateConcept(obj);
  assert.equal(r.valid, true, r.errors && r.errors.join('; '));
  assert.equal(obj.refused, null);
  assert.equal(obj.change_summary, null);
});

// Walk the JPEG segments and return the ones we care about.
function parseJpeg(buf) {
  assert.deepEqual([...buf.subarray(0, 3)], [0xff, 0xd8, 0xff], 'SOI');
  assert.deepEqual([...buf.subarray(-2)], [0xff, 0xd9], 'EOI');
  const found = {};
  let p = 2;
  while (p < buf.length) {
    assert.equal(buf[p], 0xff);
    const m = buf[p + 1];
    const len = buf.readUInt16BE(p + 2);
    if (m === 0xc0) found.sof0 = { height: buf.readUInt16BE(p + 5), width: buf.readUInt16BE(p + 7) };
    if (m === 0xda) { found.sos = true; break; }
    p += 2 + len;
  }
  return found;
}

for (const view of ['front', 'right', 'back', 'left']) {
  test(`view-${view}.jpg is a small, well-formed 3:4 JPEG`, () => {
    const name = `view-${view}.jpg`;
    const buf = readFileSync(file(name));
    assert.ok(statSync(file(name)).size <= 1024 * 1024);
    const info = parseJpeg(buf);
    assert.ok(info.sos, 'SOS marker');
    assert.equal(info.sof0.width * 4, info.sof0.height * 3);
  });
}

test('the four view images differ from each other', () => {
  const set = new Set(['front', 'right', 'back', 'left'].map((v) => readFileSync(file(`view-${v}.jpg`)).toString('base64')));
  assert.equal(set.size, 4);
});

test('model.glb has glTF magic, version 2 and a matching declared length', () => {
  const buf = readFileSync(file('model.glb'));
  assert.equal(buf.readUInt32LE(0), 0x46546c67);
  assert.equal(buf.readUInt32LE(4), 2);
  assert.equal(buf.readUInt32LE(8), buf.length);
  assert.ok(buf.length < 20 * 1024);
});
