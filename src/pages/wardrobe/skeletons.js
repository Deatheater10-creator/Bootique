// Wardrobe skeleton row: seven SVG skeletons hanging from a rail. They swing with pointer
// movement (springStep), the row scrolls by drag with inertia, and arrow keys give a fixed push.
// Under Reduced_Motion nothing is animated and the row is a plain, natively scrollable box.
// Everything the environment provides is injectable for tests.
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

const SVG_NS = 'http://www.w3.org/2000/svg';
const SYMBOL_ID = 'bt-skeleton';

// Small per-skeleton variations (scale and pose), applied through CSS custom properties.
const VARIANTS = [
  { scale: 1.0, armL: 0, armR: 0, tilt: 0, drop: 0 },
  { scale: 0.92, armL: -12, armR: 8, tilt: -4, drop: 14 },
  { scale: 1.06, armL: 10, armR: -10, tilt: 3, drop: 0 },
  { scale: 0.96, armL: 18, armR: 18, tilt: 0, drop: 8 },
  { scale: 1.03, armL: -16, armR: -6, tilt: 6, drop: 4 },
  { scale: 0.9, armL: 6, armR: 14, tilt: -6, drop: 18 },
  { scale: 1.08, armL: -8, armR: 4, tilt: 2, drop: 0 },
];

function svgEl(doc, name, attrs = {}) {
  const el = doc.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** The one reusable skeleton drawing (skull, rib cage, arms, legs). */
function buildDefs(doc, idPrefix) {
  const svg = svgEl(doc, 'svg', { class: 'wardrobe-skeletons__defs', 'aria-hidden': 'true', focusable: 'false', width: 0, height: 0 });
  const symbol = svgEl(doc, 'symbol', { id: `${idPrefix}${SYMBOL_ID}`, viewBox: '0 0 60 160' });
  symbol.append(
    svgEl(doc, 'g', { class: 'bt-skel-skull' }),
    svgEl(doc, 'path', { class: 'bt-skel-spine', d: 'M30 30 V96' }),
    svgEl(doc, 'path', { class: 'bt-skel-ribs', d: 'M30 40 Q16 42 15 52 M30 40 Q44 42 45 52 M30 52 Q17 54 17 63 M30 52 Q43 54 43 63 M30 64 Q19 66 19 74 M30 64 Q41 66 41 74' }),
    svgEl(doc, 'g', { class: 'bt-skel-arm bt-skel-arm--l' }),
    svgEl(doc, 'g', { class: 'bt-skel-arm bt-skel-arm--r' }),
    svgEl(doc, 'path', { class: 'bt-skel-pelvis', d: 'M20 96 Q30 108 40 96 Z' }),
    svgEl(doc, 'path', { class: 'bt-skel-legs', d: 'M25 102 L21 150 M35 102 L39 150' }),
  );
  const [skull, , , armL, armR] = symbol.children;
  skull.append(
    svgEl(doc, 'circle', { cx: 30, cy: 17, r: 10 }),
    svgEl(doc, 'path', { d: 'M24 27 H36 V30 H24 Z' }),
    svgEl(doc, 'circle', { cx: 26.5, cy: 16, r: 2.2, class: 'bt-skel-eye' }),
    svgEl(doc, 'circle', { cx: 33.5, cy: 16, r: 2.2, class: 'bt-skel-eye' }),
  );
  armL.append(svgEl(doc, 'path', { d: 'M17 40 L9 84' }));
  armR.append(svgEl(doc, 'path', { d: 'M43 40 L51 84' }));
  const defs = svgEl(doc, 'defs');
  defs.append(symbol);
  svg.append(defs);
  return svg;
}

function buildHanger(doc) {
  const svg = svgEl(doc, 'svg', { class: 'wardrobe-skeleton__hanger', viewBox: '0 0 60 24', 'aria-hidden': 'true', focusable: 'false' });
  svg.append(
    svgEl(doc, 'path', { d: 'M30 0 V8 M30 8 Q24 8 24 13 M30 8 L6 22 H54 Z' }),
  );
  return svg;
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
    idPrefix = '',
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
    item.style.setProperty('--bt-skel-arm-l', `${v.armL}deg`);
    item.style.setProperty('--bt-skel-arm-r', `${v.armR}deg`);
    item.style.setProperty('--bt-skel-tilt', `${v.tilt}deg`);
    item.style.setProperty('--bt-skel-drop', `${v.drop}px`);
    const body = svgEl(doc, 'svg', { class: 'wardrobe-skeleton__body', viewBox: '0 0 60 160', 'aria-hidden': 'true', focusable: 'false' });
    body.append(svgEl(doc, 'use', { href: `#${idPrefix}${SYMBOL_ID}` }));
    item.append(buildHanger(doc), body);
    row.append(item);
    skeletons.push({ el: item, angle: 0, velocity: 0 });
  }
  el.append(buildDefs(doc, idPrefix), row);
  container.append(el);

  let scrollV = 0;       // px per frame
  let frameId = null;
  let disposed = false;
  let dragging = false;
  let dragId = null;
  let lastX = null;
  const listeners = [];

  const scrollBy = (dx) => { el.scrollLeft = (Number(el.scrollLeft) || 0) + dx; };

  function applyAngles() {
    for (const s of skeletons) s.el.style.transform = `rotate(${s.angle.toFixed(3)}deg)`;
  }

  function isAtRest() {
    if (Math.abs(scrollV) >= REST_SPEED) return false;
    return skeletons.every((s) => Math.abs(s.angle) < REST_SPEED && Math.abs(s.velocity) < REST_SPEED);
  }

  /** One animation step. Returns true when another frame is needed. */
  function step(dt = 1 / 60) {
    if (Math.abs(scrollV) >= REST_SPEED) {
      scrollBy(scrollV);
      scrollV *= FRICTION;
    } else {
      scrollV = 0;
    }
    for (const s of skeletons) {
      const next = springStep(s, { target: 0, dt });
      s.angle = next.angle;
      s.velocity = next.velocity;
    }
    if (isAtRest()) {
      scrollV = 0;
      for (const s of skeletons) { s.angle = 0; s.velocity = 0; }
      applyAngles();
      return false;
    }
    applyAngles();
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
      if (dx !== 0) { pointerImpulse(e.clientX, dx); wake(); }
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
    on('pointerleave', () => { if (!dragging) lastX = null; });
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
