// Shared visual layer of the Create page: photo backdrop, light, fog and embers.
// Look only: no behaviour of the Create flow depends on it. Motion is off under reduced motion.
import { reducedMotion } from '../../lib/motion.js';

export const BACKDROPS = {
  tailor: '/assets/create/sketchbook.webp',
  scientist: '/assets/create/bench.webp',
};
export const MAX_EMBERS = 30;
const EMBER_COUNT = 24;

function node(tag, className) {
  const n = document.createElement(tag);
  n.className = className;
  return n;
}

function defaultContext(canvas) {
  try { return canvas.getContext('2d'); } catch { return null; }
}

/**
 * Mounts the atmosphere as the first child of `container`.
 * Returns { el, setScene, dispose, emberCount }.
 */
export function createAtmosphere(container, opts = {}) {
  const {
    scene = 'chooser',
    isReduced = reducedMotion,
    raf = (cb) => globalThis.requestAnimationFrame(cb),
    caf = (id) => globalThis.cancelAnimationFrame(id),
    getContext = defaultContext,
  } = opts;

  const reduced = !!isReduced();
  const root = node('div', 'create-atmosphere');
  root.setAttribute('aria-hidden', 'true');
  if (!reduced) root.classList.add('is-animated');

  const backdrop = node('div', 'create-atmosphere-backdrop');
  const layers = ['vignette', 'candle', 'moon', 'fog fog-a', 'fog fog-b'].map((c) => node('div', `create-atmosphere-layer ca-${c}`));
  const canvas = node('canvas', 'create-atmosphere-embers');
  root.append(backdrop, ...layers, canvas);
  container.prepend(root);

  let img = null;
  function setScene(next) {
    root.dataset.scene = next;
    const src = BACKDROPS[next];
    if (!src) {
      if (img) { img.remove(); img = null; }
      return;
    }
    if (!img) {
      img = node('img', 'create-atmosphere-photo');
      img.alt = '';
      img.setAttribute('aria-hidden', 'true');
      img.decoding = 'async';
      backdrop.append(img);
    }
    img.setAttribute('src', src);
  }
  setScene(scene);

  // Embers
  const embers = [];
  let width = 1;
  let height = 1;
  function size() {
    width = canvas.width = Math.max(1, globalThis.innerWidth || 1280);
    height = canvas.height = Math.max(1, globalThis.innerHeight || 720);
  }
  function seed(e, anywhere) {
    e.x = Math.random() * width;
    e.y = anywhere ? Math.random() * height : height + 10;
    e.r = 0.6 + Math.random() * 1.4;
    e.vy = 12 + Math.random() * 28;
    e.drift = Math.random() * Math.PI * 2;
    e.a = 0.35 + Math.random() * 0.6;
  }
  size();
  for (let i = 0; i < Math.min(EMBER_COUNT, MAX_EMBERS); i += 1) {
    const e = {};
    seed(e, true);
    embers.push(e);
  }

  const ctx = getContext(canvas);
  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    for (const e of embers) {
      ctx.globalAlpha = e.a;
      ctx.fillStyle = '#ffb45c';
      ctx.shadowColor = '#ff7a1a';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  let frame = 0;
  let last = 0;
  let disposed = false;
  function tick(now) {
    frame = 0;
    if (disposed) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    for (const e of embers) {
      e.y -= e.vy * dt;
      e.drift += dt;
      e.x += Math.sin(e.drift * 1.3) * 10 * dt;
      e.a = Math.max(0, e.a - 0.03 * dt);
      if (e.y < -10 || e.a <= 0) seed(e, false);
    }
    draw();
    schedule();
  }
  function schedule() {
    if (!frame && !disposed && !document.hidden) frame = raf(tick);
  }
  function stopLoop() {
    if (frame) { caf(frame); frame = 0; }
    last = 0;
  }
  function onVisibility() {
    if (document.hidden) stopLoop();
    else schedule();
  }

  if (reduced) {
    draw(); // one static frame
  } else if (ctx) {
    document.addEventListener('visibilitychange', onVisibility);
    globalThis.addEventListener?.('resize', size);
    schedule();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopLoop();
    document.removeEventListener('visibilitychange', onVisibility);
    globalThis.removeEventListener?.('resize', size);
    root.remove();
  }

  return { el: root, setScene, dispose, emberCount: embers.length };
}
