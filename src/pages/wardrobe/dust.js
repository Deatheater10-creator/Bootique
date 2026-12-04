// Wardrobe dust: a canvas 2D burst of particles that clears within 4 s and leaves a few
// ambient ones drifting. Everything the environment provides is injectable for tests.
import { reducedMotion as realReducedMotion } from '../../lib/motion.js';

export const CLEAR_MS = 4000;
export const AMBIENT_COUNT = 30;
export const FULL_COUNT = 300;
export const SMALL_COUNT = 120;
export const SMALL_WIDTH = 600;

function rng(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function particleCount(width) {
  return width < SMALL_WIDTH ? SMALL_COUNT : FULL_COUNT;
}

/**
 * Mounts the dust canvas in `container` and returns `{ canvas, dispose, count, cleared }`.
 * Under Reduced_Motion nothing is created and no frame is requested (`canvas` is null).
 * `onCleared` runs once when the burst is gone (also at once under Reduced_Motion).
 */
export function createDust(container, opts = {}) {
  const {
    raf = (cb) => globalThis.requestAnimationFrame(cb),
    caf = (id) => globalThis.cancelAnimationFrame(id),
    now = () => globalThis.performance.now(),
    getContext = (canvas) => canvas.getContext('2d'),
    reducedMotion = realReducedMotion,
    width = globalThis.innerWidth || 1024,
    height = globalThis.innerHeight || 700,
    seed = 3,
    onCleared = () => {},
  } = opts;

  let cleared = false;
  let disposed = false;
  const finish = () => {
    if (cleared) return;
    cleared = true;
    try { onCleared(); } catch { /* a hint callback must not break the loop */ }
  };

  if (reducedMotion()) {
    finish();
    return { canvas: null, dispose() { disposed = true; }, get count() { return 0; }, get cleared() { return cleared; } };
  }

  const canvas = container.ownerDocument.createElement('canvas');
  canvas.className = 'wardrobe-dust';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = width;
  canvas.height = height;
  container.append(canvas);
  const ctx = getContext(canvas);

  const rand = rng(seed);
  const total = particleCount(width);
  let particles = Array.from({ length: total }, (_, i) => ({
    x: rand() * width,
    y: rand() * height,
    vx: (rand() - 0.5) * 30,
    vy: -5 + rand() * 25,
    r: 0.6 + rand() * 1.6,
    ambient: i < AMBIENT_COUNT,
    life: 800 + rand() * (CLEAR_MS - 800), // non-ambient particles are gone by CLEAR_MS
  }));

  let startedAt = null;
  let last = null;
  let frameId = null;

  function frame(t) {
    frameId = null;
    if (disposed) return;
    const time = Number.isFinite(t) ? t : now();
    if (startedAt === null) { startedAt = time; last = time; }
    const elapsed = time - startedAt;
    const dt = Math.max(0, time - last);
    last = time;

    if (elapsed >= CLEAR_MS) {
      particles = particles.filter((p) => p.ambient);
      finish();
    } else {
      particles = particles.filter((p) => p.ambient || elapsed < p.life);
    }
    for (const p of particles) {
      p.x = (p.x + (p.vx * dt) / 1000 + width) % width;
      p.y = (p.y + (p.vy * dt) / 1000 + height) % height;
    }

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#d8ccb4';
      for (const p of particles) {
        const alpha = p.ambient ? 0.25 : 0.55 * Math.max(0, 1 - elapsed / p.life);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    frameId = raf(frame);
  }
  frameId = raf(frame);

  return {
    canvas,
    get count() { return particles.length; },
    get cleared() { return cleared; },
    dispose() {
      disposed = true;
      if (frameId !== null) { try { caf(frameId); } catch { /* ignore */ } frameId = null; }
      canvas.remove();
    },
  };
}
