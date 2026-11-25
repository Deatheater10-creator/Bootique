// Property 16 (fit and avatar part), design.md: offline fit checker scripts/lib/fit-check.mjs.
// Synthetic bodies are closed boxes; offsets are whole micrometres so the 3 mm boundary is exact.
// **Validates: Requirements 3.1, 3.2, 3.5, 6.3, 6.4, 6.5, 6.9, 8.13**
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { buildField } from '../scripts/lib/clearance.mjs';
import {
  FIT_LIMITS, measureGarment, evaluateGarment, penetrationCheck, landmarkCheck, hemCheck,
  extentChecks, avatarChecks, runFitCheck, passes,
} from '../scripts/lib/fit-check.mjs';
import { FIT_PROFILES, AVATAR_FILE } from '../scripts/lib/fit-profiles.mjs';

const RUNS = { numRuns: 100 };
const um = (n) => n / 1e6;
/** True when the message states `n` µm in millimetres to two decimals (either rounding at a .xx5 tie). */
function statesMm(message, n) {
  const values = [...message.matchAll(/(-?\d+\.\d{2}) mm/g)].map((x) => Number(x[1]));
  return values.some((x) => Math.abs(x - n / 1000) <= 0.005 + 1e-9);
}

/** Closed axis-aligned box mesh centred on the origin. */
function boxMesh([hx, hy, hz]) {
  const positions = new Float64Array([
    -hx, -hy, -hz, hx, -hy, -hz, hx, hy, -hz, -hx, hy, -hz,
    -hx, -hy, hz, hx, -hy, hz, hx, hy, hz, -hx, hy, hz,
  ]);
  const indices = new Uint32Array([
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4,
    3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
  ]);
  return { positions, indices };
}

// A garment vertex on a face interior, moved along the face normal by `offset` µm (negative = inside).
// u, v keep it at least half a half-extent from every edge, far more than the 10 mm offsets.
const vertexArb = fc.record({
  axis: fc.integer({ min: 0, max: 2 }),
  sign: fc.constantFrom(-1, 1),
  u: fc.double({ min: -0.5, max: 0.5, noNaN: true }),
  v: fc.double({ min: -0.5, max: 0.5, noNaN: true }),
  offset: fc.oneof(fc.integer({ min: -10000, max: 10000 }), fc.constantFrom(-3000, -3001, -2999, 3000, 2999)),
});
const halfArb = fc.tuple(...[0, 1, 2].map(() => fc.integer({ min: 100, max: 300 }).map((n) => n / 1000)));

function place(h, { axis, sign, u, v, offset }) {
  const p = [0, 0, 0];
  const [b, c] = [0, 1, 2].filter((a) => a !== axis);
  p[axis] = sign * (h[axis] + um(offset));
  p[b] = u * h[b];
  p[c] = v * h[c];
  return p;
}
function garmentOf(points) {
  // Float64 so the boundary cases stay exact; float32 GLB data would shift them by ~0.02 µm.
  return [{ node: 'g', positions: Float64Array.from(points.flat()), indices: new Uint32Array(0) }];
}
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('Property 16: penetration verdict matches the deepest generated offset; exactly 3 mm passes', () => {
  fc.assert(fc.property(halfArb, fc.array(vertexArb, { minLength: 1, maxLength: 12 }), (h, verts) => {
    const body = buildField([boxMesh(h)], 0.05);
    const m = measureGarment(garmentOf(verts.map((v) => place(h, v))), body, { id: 'synthetic' });
    const deepest = Math.max(0, ...verts.map((v) => -v.offset)); // µm
    assert.ok(near(m.maxPenetration, um(deepest)), `measured ${m.maxPenetration} expected ${um(deepest)}`);
    const [c] = evaluateGarment(m, { id: 'synthetic' });
    assert.equal(c.id, 'penetration');
    assert.equal(c.pass, deepest <= 3000);
    assert.ok(statesMm(c.message, deepest), c.message);
  }), RUNS);
});

test('Property 16: PoC cape rule passes iff every vertex below the contact region clears by 3 mm', () => {
  fc.assert(fc.property(halfArb, fc.array(vertexArb, { minLength: 1, maxLength: 12 }), fc.double({ min: -1, max: 1, noNaN: true }), (h, verts, k) => {
    const profile = { id: 'cape', rule: 'poc-cape-clearance', contactRegion: { minY: k * h[1] } };
    const points = verts.map((v) => place(h, v));
    const m = measureGarment(garmentOf(points), buildField([boxMesh(h)], 0.05), profile);
    const below = verts.filter((_, i) => points[i][1] < profile.contactRegion.minY);
    const expected = below.every((v) => v.offset >= 3000);
    const checks = evaluateGarment(m, profile);
    const clearance = checks.find((c) => c.id === 'clearance');
    assert.equal(clearance.pass, expected, `${clearance.message} (${below.length} below the contact region)`);
    assert.equal(clearance.gating, true);
    assert.equal(checks.find((c) => c.id === 'penetration').gating, false); // 6.9: replaces criterion 3
    if (below.length) {
      const min = Math.min(...below.map((v) => v.offset));
      assert.ok(statesMm(clearance.message, min), clearance.message);
    }
  }), RUNS);
});

test('Property 16: mesh extent passes iff every axis is at least 0.001 m', () => {
  const extentArb = fc.tuple(...[0, 1, 2].map(() => fc.oneof(fc.integer({ min: 0, max: 3000 }), fc.constantFrom(999, 1000, 1001))));
  const originArb = fc.tuple(...[0, 1, 2].map(() => fc.integer({ min: -1000, max: 1000 }).map((n) => n / 1000)));
  fc.assert(fc.property(extentArb, originArb, (e, o) => {
    const positions = [o, o.map((x, a) => x + um(e[a]))].flat();
    const m = measureGarment([{ node: 'g', positions: Float64Array.from(positions), indices: new Uint32Array(0) }], { signed: () => ({ d: 1 }) }, { id: 's' });
    const [c] = extentChecks(m.meshExtents, FIT_LIMITS.minExtent);
    assert.equal(c.pass, e.every((x) => x >= 1000), c.message);
  }), RUNS);
});

test('Property 16: avatar passes iff triangles and bones are in range, required bones exist and clips are exactly stand + lying', () => {
  const names = ['head', 'spine', 'handL', 'handR', ...Array.from({ length: 45 }, (_, i) => `bone${i}`)];
  const arb = fc.record({
    triangles: fc.oneof(fc.integer({ min: 8000, max: 24000 }), fc.constantFrom(11999, 12000, 20000, 20001)),
    bones: fc.uniqueArray(fc.constantFrom(...names), { minLength: 20, maxLength: 45 }),
    clips: fc.oneof(fc.shuffledSubarray(['stand', 'lying', 'walk']), fc.constant(['lying', 'stand']), fc.constant(['stand', 'stand'])),
  });
  fc.assert(fc.property(arb, ({ triangles, bones, clips }) => {
    const checks = avatarChecks({ triangles, bones, clips });
    const byId = Object.fromEntries(checks.map((c) => [c.id, c.pass]));
    assert.equal(byId['avatar:triangles'], triangles >= 12000 && triangles <= 20000);
    assert.equal(byId['avatar:bones'], bones.length >= 25 && bones.length <= 40);
    assert.equal(byId['avatar:requiredBones'], ['head', 'spine', 'handL', 'handR'].every((b) => bones.includes(b)));
    assert.equal(byId['avatar:clips'], clips.length === 2 && clips.includes('stand') && clips.includes('lying'));
    assert.equal(passes(checks), Object.values(byId).every(Boolean));
  }), RUNS);
});

test('Property 16: landmark and hem verdicts follow their tolerances and state the distance in mm', () => {
  const n = fc.integer({ min: 0, max: 40000 });
  fc.assert(fc.property(n, n, fc.constantFrom('neckline', 'shoulderL', 'waist', 'hips'), (d, tol, name) => {
    const c = landmarkCheck(name, um(d), um(tol));
    assert.equal(c.pass, d <= tol);
    assert.ok(c.message.includes(name) && statesMm(c.message, d), c.message);
    assert.equal(landmarkCheck(name, um(tol), um(tol)).pass, true); // exactly at tolerance passes
  }), RUNS);
  fc.assert(fc.property(n, n, n, n, (a, b, target, tol) => {
    const [low, high] = a <= b ? [a, b] : [b, a];
    const c = hemCheck(um(low), um(high), um(target), um(tol));
    const dist = Math.max(Math.abs(low - target), Math.abs(high - target));
    assert.equal(c.pass, dist <= tol);
    assert.ok(statesMm(c.message, dist), c.message);
  }), RUNS);
});

test('penetration examples: 3 mm passes, 3.001 mm fails with the depth in mm', () => {
  assert.equal(penetrationCheck(0.003).pass, true);
  const f = penetrationCheck(0.003001);
  assert.equal(f.pass, false);
  assert.match(f.message, /3\.00 mm, more than 3\.00 mm/);
  assert.equal(landmarkCheck('waist', null, 0.01).pass, false);
});

test('real avatar and PoC cape pass the fit check', async () => {
  const r = await runFitCheck(FIT_PROFILES, AVATAR_FILE);
  for (const c of r.avatar.checks) assert.ok(c.pass, c.message);
  const [cape] = r.garments;
  assert.equal(cape.id, 'cape-black-floor');
  for (const c of cape.checks) assert.ok(c.pass, c.message);
  assert.deepEqual(cape.measurements.landmarks.map((l) => l.name), ['neckline', 'shoulderL', 'shoulderR']);
  assert.ok(cape.measurements.landmarks.every((l) => l.vertices > 0));
  assert.ok(cape.measurements.minOutsideContact >= 0.003);
  assert.equal(r.pass, true);
});
