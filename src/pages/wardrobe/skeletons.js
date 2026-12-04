// Wardrobe skeleton row: seven photo skeletons hanging by the top of the skull from a brass rail.
// Each skeleton is two stacked, identical-size images: the side view (base) and a three-quarter
// "turn" view (on top, opacity 0). The closer the cursor, the more the turn view shows and the
// more the figure turns toward the cursor. It always faces the cursor (mirrored when needed).
// The row scrolls by drag with inertia, arrow keys give a fixed push, and a springStep pendulum
// sways each figure from its hook. Under Reduced_Motion nothing is animated: side image only,
// natively scrollable row. Everything the environment provides is injectable for tests.
import { reducedMotion as realReducedMotion } from '../../lib/motion.js';
import { t } from '../../content/copy.js';
import { springStep } from './spring.js';

export const SKELETON_COUNT = 7;
export const SLOT_WIDTH = 160;     // px reserved per skeleton; the row is wider than the view
export const FRICTION = 0.94;      // inertia: v *= 0.94 every frame
export const REST_SPEED = 0.05;    // px/frame and deg/s below which the loop stops
export const KEY_SCROLL_IMPULSE = 14; // px/frame given by one arrow key press
export const KEY_SWING_IMPULSE = 90;  // deg/s given to every skeleton by one arrow key press
export const POINTER_SWING_GAIN = 6;  // deg/s per px of pointer movement
export const MAX_IMPULSE = 160;       // deg/s, keeps one fast flick from slamming the clamp

export const PROXIMITY_RADIUS = 300;  // px: beyond this the cursor has no effect
export const MAX_TURN_ANGLE = 12;     // deg of rotateY at full closeness
export const BASE_FACING = -1;        // the side photo faces left (-1); mirrored it faces right (1)
export const PROXIMITY_EASE = 0.18;   // fraction of the gap closed per frame
export const PERSPECTIVE = 900;       // px, for rotateY

/** Measured with sharp: both photos are 600x2200 with alpha; the skull's top-centre is at 310, 20. */
export const SKELETON_IMAGE = Object.freeze({
  side: '/assets/wardrobe/skeleton/skeleton-side.webp',
  turn: '/assets/wardrobe/skeleton/skeleton-turn.webp',
  width: 600,
  height: 2200,
  hookX: 310,
  hookY: 20,
});

// Small per-skeleton variations (scale and hang depth), applied through CSS custom properties.
const VARIANTS = [
  { scale: 1.0, drop: 0 },
  { scale: 0.92, drop: 14 },
  { scale: 1.06, drop: 0 },
  { scale: 0.96, drop: 8 },
  { scale: 1.03, drop: 4 },
  { scale: 0.9, drop: 18 },
  { scale: 1.08, drop: 0 },
];

// ── Pure math ────────────────────────────────────────────────────────────────

/** 0..1: 1 at the hook, 0 at `radius` px or further (or for a non-finite distance). */
export function proximity(distance, radius = PROXIMITY_RADIUS) {
  if (!Number.isFinite(distance) || !(radius > 0)) return 0;
  return Math.max(0, Math.min(1, 1 - Math.abs(distance) / radius));
}

/**
 * The scaleX sign that makes a skeleton face the cursor: 1 keeps the photo as shot (facing left,
 * so the cursor is to its left), -1 mirrors it (cursor to its right).
 */
export function facing(skeletonX, cursorX) {
  const toward = cursorX > skeletonX ? 1 : -1; // direction of the cursor
  return toward === BASE_FACING ? 1 : -1;
}

/** rotateY in degrees for a closeness 0..1, never more than MAX_TURN_ANGLE. */
export function turnAngle(closeness, max = MAX_TURN_ANGLE) {
  return Math.max(0, Math.min(1, Number.isFinite(closeness) ? closeness : 0)) * max;
}

/** The one place where sway, mirror and rotateY are combined (applied around the hook). */
export function composeTransform({ sway = 0, mirror = 1, closeness = 0 } = {}) {
  const sign = mirror < 0 ? -1 : 1;
  return `perspective(${PERSPECTIVE}px) rotate(${sway.toFixed(3)}deg) scaleX(${sign}) rotateY(${turnAngle(closeness).toFixed(3)}deg)`;
}

// ── DOM ──────────────────────────────────────────────────────────────────────

function buildImage(doc, src, className) {
  const img = doc.createElement('img');
  img.className = className;
  img.src = src;
  img.alt = '';
  img.setAttribute('aria-hidden', 'true');
  img.width = SKELETON_IMAGE.width;
  img.height = SKELETON_IMAGE.height;
  img.setAttribute('loading', 'lazy');
  img.setAttribute('decoding', 'async');
  img.draggable = false;
  return img;
}

/**
 * Mounts the skeleton row in `container` and returns
 * `{ el, row, skeletons, step, dispose, running, scrollVelocity }`.
 * `el` is the focusable, scrollable group. Under Reduced_Motion no listener and no frame loop exist.
 */
export function createSkeletons(container, opts = {}) {
  const {
    raf = (cb) => globalThis.requestAnimationFrame(cb),
    caf = (id) => globalThis.cancelAnimationFrame(id),
    reducedMotion = realReducedMotion,
    count = SKELETON_COUNT,
  } = opts;

  const doc = container.ownerDocument;
  const el = doc.createElement('div');
  el.className = 'wardrobe-skeletons';
  el.setAttribute('role', 'group');
  el.setAttribute('tabindex', '0');
  el.setAttribute('aria-label', t('wardrobe.skeletons.label'));

  const row = doc.createElement('div');
  row.className = 'wardrobe-skeletons__row';
  row.style.minWidth = `${count * SLOT_WIDTH}px`;
  row.style.setProperty('--bt-skel-hook-x', `${(SKELETON_IMAGE.hookX / SKELETON_IMAGE.width * 100).toFixed(3)}%`);
  row.style.setProperty('--bt-skel-hook-y', `${(SKELETON_IMAGE.hookY / SKELETON_IMAGE.height * 100).toFixed(3)}%`);

  const rail = doc.createElement('div');
  rail.className = 'wardrobe-skeletons__rail';
  rail.setAttribute('aria-hidden', 'true');
  row.append(rail);

  const skeletons = [];
  for (let i = 0; i < count; i++) {
    const v = VARIANTS[i % VARIANTS.length];
    const item = doc.createElement('div');
    item.className = 'wardrobe-skeleton';
    item.dataset.index = String(i);
    item.style.setProperty('--bt-skel-scale', String(v.scale));
    item.style.setProperty('--bt-skel-drop', `${v.drop}px`);
    item.style.setProperty('--bt-skel-phase', `${-(i * 1.7).toFixed(2)}s`);

    const hook = doc.createElement('span');
    hook.className = 'wardrobe-skeleton__hook';
    hook.setAttribute('aria-hidden', 'true');

    const figure = doc.createElement('div');   // JS transform: sway + mirror + rotateY
    figure.className = 'wardrobe-skeleton__figure';
    const idle = doc.createElement('div');     // CSS idle pendulum (not under Reduced_Motion)
    idle.className = 'wardrobe-skeleton__idle';
    const side = buildImage(doc, SKELETON_IMAGE.side, 'wardrobe-skeleton__img wardrobe-skeleton__img--side');
    const turn = buildImage(doc, SKELETON_IMAGE.turn, 'wardrobe-skeleton__img wardrobe-skeleton__img--turn');
    if (reducedMotion()) turn.hidden = true;
    idle.append(side, turn);
    figure.append(idle);
    item.append(hook, figure);
    row.append(item);
    skeletons.push({ el: item, figure, turn, angle: 0, velocity: 0, closeness: 0, target: 0, mirror: 1 });
  }
  el.append(row);
  container.append(el);

  let scrollV = 0;       // px per frame
  let frameId = null;
  let disposed = false;
  let dragging = false;
  let dragId = null;
  let lastX = null;
  let cursor = null;     // last pointer position, { x, y }, null when outside the row
  const listeners = [];

  const scrollBy = (dx) => { el.scrollLeft = (Number(el.scrollLeft) || 0) + dx; };

  function applyAll() {
    for (const s of skeletons) {
      s.figure.style.transform = composeTransform({ sway: s.angle, mirror: s.mirror, closeness: s.closeness });
      s.turn.style.opacity = s.closeness.toFixed(3);
    }
  }

  /** Per skeleton: distance from the cursor to the middle of its slot sets the target closeness. */
  function updateTargets() {
    for (const s of skeletons) {
      if (!cursor) { s.target = 0; continue; }
      const r = s.el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      s.target = proximity(Math.hypot(cx - cursor.x, cy - cursor.y));
      if (s.target > 0) s.mirror = facing(cx, cursor.x);
    }
  }

  function isAtRest() {
    if (Math.abs(scrollV) >= REST_SPEED) return false;
    return skeletons.every((s) => Math.abs(s.angle) < REST_SPEED && Math.abs(s.velocity) < REST_SPEED && s.closeness === s.target);
  }

  /** One animation step. Returns true when another frame is needed. */
  function step(dt = 1 / 60) {
    if (Math.abs(scrollV) >= REST_SPEED) {
      scrollBy(scrollV);
      scrollV *= FRICTION;
      if (cursor) updateTargets(); // the row moved under a still cursor
    } else {
      scrollV = 0;
    }
    for (const s of skeletons) {
      const next = springStep(s, { target: 0, dt });
      s.angle = next.angle;
      s.velocity = next.velocity;
      const gap = s.target - s.closeness;
      s.closeness = Math.abs(gap) < 0.003 ? s.target : s.closeness + gap * PROXIMITY_EASE;
    }
    if (isAtRest()) {
      scrollV = 0;
      for (const s of skeletons) { s.angle = 0; s.velocity = 0; }
      applyAll();
      return false;
    }
    applyAll();
    return true;
  }

  function frame() {
    frameId = null;
    if (disposed) return;
    if (step()) frameId = raf(frame);
  }

  function wake() {
    if (disposed || frameId !== null) return;
    frameId = raf(frame);
  }

  function swing(impulseFor) {
    for (let i = 0; i < skeletons.length; i++) {
      const raw = impulseFor(i);
      const impulse = Math.max(-MAX_IMPULSE, Math.min(MAX_IMPULSE, raw));
      const next = springStep(skeletons[i], { target: 0, dt: 0 }, impulse);
      skeletons[i].angle = next.angle;
      skeletons[i].velocity = next.velocity;
    }
  }

  function pointerImpulse(clientX, dx) {
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + (Number(el.scrollLeft) || 0);
    const near = Math.max(0, Math.min(count - 1, Math.floor(x / SLOT_WIDTH)));
    // The closer a skeleton is to the pointer, the harder it is pushed.
    swing((i) => dx * POINTER_SWING_GAIN / (1 + 0.6 * Math.abs(i - near)));
  }

  function on(type, handler) {
    el.addEventListener(type, handler);
    listeners.push([type, handler]);
  }

  if (!reducedMotion()) {
    on('pointerdown', (e) => {
      if (reducedMotion() || e.pointerType === 'touch') return; // touch scrolls natively
      dragging = true;
      dragId = e.pointerId;
      lastX = e.clientX;
      scrollV = 0;
      try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
    });
    on('pointermove', (e) => {
      if (reducedMotion() || e.pointerType === 'touch') return;
      const dx = lastX === null ? 0 : e.clientX - lastX;
      lastX = e.clientX;
      if (dragging && e.pointerId === dragId) {
        scrollBy(-dx);
        scrollV = -dx;
      }
      cursor = { x: e.clientX, y: Number(e.clientY) || 0 };
      updateTargets();
      if (dx !== 0) pointerImpulse(e.clientX, dx);
      wake();
    });
    const release = (e) => {
      if (!dragging || e.pointerId !== dragId) return;
      dragging = false;
      dragId = null;
      try { el.releasePointerCapture?.(e.pointerId); } catch { /* already released */ }
      wake(); // inertia continues from the last drag speed
    };
    on('pointerup', release);
    on('pointercancel', release);
    on('pointerleave', () => {
      if (!dragging) lastX = null;
      cursor = null;
      updateTargets();
      wake();
    });
    on('keydown', (e) => {
      if (reducedMotion()) return; // native scrolling handles the arrows
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      e.preventDefault();
      scrollV += dir * KEY_SCROLL_IMPULSE;
      swing(() => dir * KEY_SWING_IMPULSE);
      wake();
    });
  }

  return {
    el,
    row,
    skeletons,
    step,
    get running() { return frameId !== null; },
    get scrollVelocity() { return scrollV; },
    dispose() {
      disposed = true;
      if (frameId !== null) { try { caf(frameId); } catch { /* ignore */ } frameId = null; }
      for (const [type, handler] of listeners) el.removeEventListener(type, handler);
      listeners.length = 0;
      el.remove();
    },
  };
}
