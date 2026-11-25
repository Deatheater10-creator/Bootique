// Unit and property tests for the dev-only PoC overlay and preset view helpers (dev/lib/poc-view.js, task 1.5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PRESET_VIEWS, PRESET_ORDER, PRESET_DURATION_MS, normalizeAngle, shortestDelta, lerpAngleShortest,
  easeInOutCubic, createFrameCounter, formatHeap, formatCount,
} from '../dev/lib/poc-view.js';

const TAU = Math.PI * 2;
const angle = fc.double({ min: -20, max: 20, noNaN: true });

test('preset table matches design.md: azimuths in [0, 2π), polar π/2, ≤ 500 ms', () => {
  assert.deepEqual(PRESET_ORDER, ['front', 'back', 'left', 'right', 'three-quarter']);
  assert.deepEqual(Object.keys(PRESET_VIEWS).sort(), [...PRESET_ORDER].sort());
  const expected = { front: 0, right: Math.PI / 2, back: Math.PI, left: (3 * Math.PI) / 2, 'three-quarter': Math.PI / 4 };
  for (const [name, az] of Object.entries(expected)) {
    assert.equal(PRESET_VIEWS[name].azimuth, az, name);
    assert.equal(PRESET_VIEWS[name].polar, Math.PI / 2, name);
    assert.ok(PRESET_VIEWS[name].azimuth >= 0 && PRESET_VIEWS[name].azimuth < TAU, name);
  }
  assert.ok(PRESET_DURATION_MS > 0 && PRESET_DURATION_MS <= 500);
});

test('normalizeAngle maps into [0, 2π)', () => {
  assert.equal(normalizeAngle(0), 0);
  assert.equal(normalizeAngle(TAU), 0);
  assert.ok(Math.abs(normalizeAngle(-Math.PI / 2) - (3 * Math.PI) / 2) < 1e-12);
  fc.assert(fc.property(angle, (a) => { const n = normalizeAngle(a); return n >= 0 && n < TAU; }));
});

test('shortest-path interpolation: exact target at t=1, never the long way', () => {
  // From front (0) to left (3π/2) goes -π/2, not +3π/2.
  assert.ok(Math.abs(shortestDelta(0, (3 * Math.PI) / 2) + Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(lerpAngleShortest(0, (3 * Math.PI) / 2, 0.5) - (7 * Math.PI) / 4) < 1e-12);
  // **Validates: Requirements 9.9** (Property 11: preset views reached along the shortest path)
  fc.assert(fc.property(angle, angle, fc.double({ min: 0, max: 1, noNaN: true }), (from, to, t) => {
    const d = shortestDelta(from, to);
    if (!(d > -Math.PI - 1e-12 && d <= Math.PI + 1e-12)) return false;
    if (lerpAngleShortest(from, to, 1) !== normalizeAngle(to)) return false;
    if (lerpAngleShortest(from, to, 0) !== normalizeAngle(from)) return false;
    // Angular distance travelled from the start never exceeds |d| (no long way round).
    const travelled = Math.abs(shortestDelta(from, lerpAngleShortest(from, to, t)));
    return travelled <= Math.abs(d) * t + 1e-9;
  }));
});

test('easeInOutCubic is clamped, 0 at 0, 1 at 1, monotonic', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(easeInOutCubic(-1), 0);
  assert.equal(easeInOutCubic(2), 1);
  for (let x = 0; x < 1; x += 0.01) assert.ok(easeInOutCubic(x + 0.01) >= easeInOutCubic(x));
});

test('frame counter counts only frames in the last window and is 0 when idle', () => {
  const c = createFrameCounter(1000);
  assert.equal(c.rate(0), 0);
  for (let t = 0; t < 1000; t += 100) c.tick(t); // 10 frames at 0..900 ms
  assert.equal(c.count(950), 10);
  assert.equal(c.rate(950), 10);
  assert.equal(c.count(1050), 9); // frame at 0 left the window
  assert.equal(c.rate(5000), 0); // idle: nothing rendered for over a second
});

test('formatHeap returns MB, or "n/a" when performance.memory is missing', () => {
  assert.equal(formatHeap(undefined), 'n/a');
  assert.equal(formatHeap(null), 'n/a');
  assert.equal(formatHeap({}), 'n/a');
  assert.equal(formatHeap({ usedJSHeapSize: Number.NaN }), 'n/a');
  assert.equal(formatHeap({ usedJSHeapSize: 52428800 }), '50.0 MB');
  assert.equal(formatCount(25628), '25,628');
  assert.equal(formatCount(undefined), 'n/a');
});
