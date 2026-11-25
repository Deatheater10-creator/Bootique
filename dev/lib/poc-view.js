// Development-only helpers for the PoC overlay and preset views (task 1.5). Not part of the app bundle.
// Free of DOM and WebGL so they can run under Node tests.

const TAU = Math.PI * 2;

/**
 * Preset views (design.md "Preset view table", requirement 9.9). Azimuth is three.js
 * Spherical.theta: measured around +Y starting at +Z (the avatar faces +Z), increasing towards +X.
 * "left"/"right" name where the camera stands as seen by a viewer who starts at the front:
 * "right" moves the camera to the viewer's right (+X), "left" to the viewer's left (-X).
 */
export const PRESET_VIEWS = Object.freeze({
  front: Object.freeze({ azimuth: 0, polar: Math.PI / 2 }),
  right: Object.freeze({ azimuth: Math.PI / 2, polar: Math.PI / 2 }),
  back: Object.freeze({ azimuth: Math.PI, polar: Math.PI / 2 }),
  left: Object.freeze({ azimuth: (3 * Math.PI) / 2, polar: Math.PI / 2 }),
  'three-quarter': Object.freeze({ azimuth: Math.PI / 4, polar: Math.PI / 2 }),
});

export const PRESET_ORDER = Object.freeze(['front', 'back', 'left', 'right', 'three-quarter']);

/** Transition length for preset views; requirement 9.9 allows at most 500 ms. */
// 300 ms leaves room for one slow frame (the last frame lands on the first rAF after the deadline).
export const PRESET_DURATION_MS = 300;

/** Normalise an angle in radians to [0, 2π). */
export function normalizeAngle(a) {
  const r = a % TAU;
  const n = r < 0 ? r + TAU : r;
  return n >= TAU ? 0 : n; // guards -tiny % TAU + TAU rounding to TAU
}

/** Signed shortest rotation from `from` to `to`, in (-π, π]. */
export function shortestDelta(from, to) {
  let d = normalizeAngle(to) - normalizeAngle(from);
  if (d > Math.PI) d -= TAU;
  else if (d <= -Math.PI) d += TAU;
  return d;
}

/**
 * Azimuth at progress t in [0, 1] along the shortest path. Returns the normalised target exactly
 * at t >= 1 and the normalised start at t <= 0.
 */
export function lerpAngleShortest(from, to, t) {
  if (t >= 1) return normalizeAngle(to);
  if (t <= 0) return normalizeAngle(from);
  return normalizeAngle(from + shortestDelta(from, to) * t);
}

export const lerp = (a, b, t) => (t >= 1 ? b : t <= 0 ? a : a + (b - a) * t);

/** Cubic ease-in-out on [0, 1], clamped. */
export function easeInOutCubic(t) {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

/**
 * Counts rendered frames inside a sliding time window (default 1000 ms). With on-demand rendering
 * the rate is 0 while idle, which is the honest value.
 */
export function createFrameCounter(windowMs = 1000) {
  const stamps = [];
  const prune = (now) => { while (stamps.length && stamps[0] <= now - windowMs) stamps.shift(); };
  return {
    tick(now) { stamps.push(now); prune(now); },
    /** Frames per second over the window ending at `now`. */
    rate(now) { prune(now); return (stamps.length * 1000) / windowMs; },
    count(now) { prune(now); return stamps.length; },
  };
}

/** "123.4 MB" from performance.memory, or "n/a" when the API is missing or unusable. */
export function formatHeap(memory) {
  const used = memory?.usedJSHeapSize;
  if (typeof used !== 'number' || !Number.isFinite(used) || used < 0) return 'n/a';
  return `${(used / (1024 * 1024)).toFixed(1)} MB`;
}

/** Integer with thin grouping for the overlay, "n/a" for missing values. */
export function formatCount(n) {
  return typeof n === 'number' && Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : 'n/a';
}
