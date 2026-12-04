import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { setupDom } from '../helpers/dom.mjs';
import { springStep, MAX_ANGLE } from '../../src/pages/wardrobe/spring.js';
import { createDust, AMBIENT_COUNT, CLEAR_MS } from '../../src/pages/wardrobe/dust.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => env.teardown());

const cfg = { target: 0, k: 60, damping: 8, dt: 1 / 60 };

test('spring settles to the target', () => {
  let s = { angle: 20, velocity: 0 };
  for (let i = 0; i < 600; i++) s = springStep(s, cfg);
  assert.ok(Math.abs(s.angle) < 0.1);
  assert.ok(Math.abs(s.velocity) < 0.1);
});

test('spring never exceeds the +-35 degree clamp', () => {
  fc.assert(fc.property(
    fc.double({ min: -200, max: 200, noNaN: true }),
    fc.double({ min: -2000, max: 2000, noNaN: true }),
    fc.double({ min: -90, max: 90, noNaN: true }),
    fc.double({ min: -5000, max: 5000, noNaN: true }),
    (angle, velocity, target, impulse) => {
      let s = { angle, velocity };
      for (let i = 0; i < 20; i++) {
        s = springStep(s, { ...cfg, target }, i === 0 ? impulse : 0);
        if (Math.abs(s.angle) > MAX_ANGLE) return false;
      }
      return true;
    },
  ), { numRuns: 100 });
});

test('a big impulse is held at the clamp', () => {
  const s = springStep({ angle: 34, velocity: 0 }, cfg, 100000);
  assert.equal(s.angle, MAX_ANGLE);
});

function harness({ reduced = false, width = 1024 } = {}) {
  const frames = new Map();
  let id = 1;
  const cancelled = [];
  let t = 0;
  const ctx = new Proxy({}, { get: (target, p) => (p in target ? target[p] : () => {}), set: (target, p, v) => { target[p] = v; return true; } });
  const container = document.createElement('div');
  document.body.append(container);
  const state = { cleared: 0 };
  const dust = createDust(container, {
    raf: (cb) => { frames.set(id, cb); return id++; },
    caf: (i) => { cancelled.push(i); frames.delete(i); },
    now: () => t,
    getContext: () => ctx,
    reducedMotion: () => reduced,
    width,
    height: 700,
    onCleared: () => { state.cleared++; },
  });
  const advance = (ms) => {
    const [fid, cb] = [...frames.entries()][0] ?? [];
    if (!cb) return false;
    frames.delete(fid);
    t += ms;
    cb(t);
    return true;
  };
  return { dust, container, frames, cancelled, state, advance };
}

test('dust starts at about 300 particles and fewer on a narrow screen', () => {
  const wide = harness();
  wide.advance(16);
  assert.ok(wide.dust.count > 200 && wide.dust.count <= 300);
  const narrow = harness({ width: 500 });
  narrow.advance(16);
  assert.ok(narrow.dust.count < wide.dust.count);
});

test('dust clears within 4 s and leaves about 30 ambient particles', () => {
  const h = harness();
  h.advance(0);
  for (let elapsed = 0; elapsed < CLEAR_MS; elapsed += 100) h.advance(100);
  h.advance(100);
  assert.equal(h.dust.count, AMBIENT_COUNT);
  assert.equal(h.dust.cleared, true);
  assert.equal(h.state.cleared, 1);
  h.advance(100);
  assert.equal(h.state.cleared, 1, 'onCleared fires once');
  assert.equal(h.frames.size, 1, 'ambient loop keeps going');
});

test('dispose cancels the frame and removes the canvas', () => {
  const h = harness();
  h.advance(16);
  h.dust.dispose();
  assert.equal(h.cancelled.length, 1);
  assert.equal(h.container.querySelector('canvas'), null);
});

test('reduced motion creates no canvas and no frame loop', () => {
  const h = harness({ reduced: true });
  assert.equal(h.dust.canvas, null);
  assert.equal(h.container.querySelector('canvas'), null);
  assert.equal(h.frames.size, 0);
  assert.equal(h.state.cleared, 1);
  assert.equal(h.dust.count, 0);
});
