// Reveal: turns the painted front view into line art, draws the ink along the reveal order
// (about 1.6 s, never more than 2.4 s), then fades the colour image in over it.
// Any failure (decode, canvas, getImageData) gives a plain colour fade. Reduced motion shows
// the finished line art with the colour image on top and no animation.
import { toLineArt, revealOrder } from './line-art.js';
import { reducedMotion as defaultReducedMotion } from '../../../lib/motion.js';

export const REVEAL_MS = 1600;
export const REVEAL_MAX_MS = 2400;

export const defaultRaf = (cb) => (typeof globalThis.requestAnimationFrame === 'function'
  ? globalThis.requestAnimationFrame(cb)
  : setTimeout(() => cb(Date.now()), 16));
export const defaultCaf = (id) => (typeof globalThis.cancelAnimationFrame === 'function'
  ? globalThis.cancelAnimationFrame(id)
  : clearTimeout(id));
const defaultNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Browser decoder: resolves { source, width, height }. Rejects when the image cannot be decoded. */
export function decodeImage(dataUrl) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') { reject(new Error('No Image')); return; }
    const img = new Image();
    img.onload = () => resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('decode failed'));
    img.src = dataUrl;
  });
}

/**
 * Rebuild step of an alteration on the scientist path: the reverse of revealImage. The line art
 * of the shown image is drawn in full with the colour on top, then the colour fades out and the
 * welds are undone in the reverse of the reveal order. Reduced motion, decode failures and
 * cancel all end at once. `done` resolves when the stage is empty again (the caller removes `el`).
 * @returns {{ el: HTMLElement, done: Promise<void>, cancel: Function }}
 */
export function eraseImage(container, { dataUrl, mode = 'hammer', seed = 1 }, deps = {}) {
  const doc = container.ownerDocument;
  const decode = deps.decode ?? decodeImage;
  const createCanvas = deps.createCanvas ?? (() => doc.createElement('canvas'));
  const getContext = deps.getContext ?? ((c) => c.getContext?.('2d') ?? null);
  const raf = deps.raf ?? defaultRaf;
  const caf = deps.caf ?? defaultCaf;
  const now = deps.now ?? defaultNow;
  const isReduced = deps.reducedMotion ?? defaultReducedMotion;

  const reduced = isReduced();
  const root = doc.createElement('div');
  root.className = 'reveal reveal--erase';
  root.setAttribute('aria-hidden', 'true');
  root.style.position = 'relative';
  const canvas = createCanvas();
  canvas.className = 'reveal__lines';
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  const img = doc.createElement('img');
  img.className = 'reveal__colour is-colour';
  img.alt = '';
  img.src = dataUrl;
  img.style.cssText = 'display:block;width:100%;height:auto;opacity:1;transition:opacity 0.6s ease';
  root.append(canvas, img);
  container.append(root);

  let cancelled = false;
  let frame = null;
  let finish = () => {};
  const done = new Promise((resolve) => { finish = resolve; });

  async function run() {
    if (reduced) { finish(); return; }
    let ctx; let order; let w; let h;
    try {
      const decoded = await decode(dataUrl);
      if (cancelled) { finish(); return; }
      w = decoded.width;
      h = decoded.height;
      canvas.width = w;
      canvas.height = h;
      ctx = getContext(canvas);
      if (!ctx) throw new Error('No canvas context');
      ctx.drawImage(decoded.source, 0, 0, w, h);
      const mask = toLineArt(ctx.getImageData(0, 0, w, h));
      order = revealOrder(mask, w, h, mode, seed);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#2b2824';
      for (let k = 0; k < order.length; k++) ctx.fillRect(order[k] % w, Math.floor(order[k] / w), 1, 1);
    } catch {
      finish();
      return;
    }
    img.style.opacity = '0';
    const start = now();
    let left = order.length;
    const tick = () => {
      frame = null;
      if (cancelled) { finish(); return; }
      const p = Math.min(1, (now() - start) / REVEAL_MS);
      const to = p >= 1 ? 0 : Math.floor(order.length * (1 - p));
      for (let k = left - 1; k >= to; k--) ctx.clearRect(order[k] % w, Math.floor(order[k] / w), 1, 1);
      left = to;
      if (p >= 1) { finish(); return; }
      frame = raf(tick);
    };
    frame = raf(tick);
  }
  run();

  return {
    el: root,
    done,
    cancel() {
      cancelled = true;
      if (frame !== null) { caf(frame); frame = null; }
      finish();
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{ dataUrl: string, alt: string, mode?: 'pencil'|'hammer', seed?: number, instant?: boolean }} opts
 * @param {object} [deps] injected for tests: decode, createCanvas, getContext, raf, caf, now, reducedMotion
 * @returns {{ el: HTMLElement, done: Promise<void>, cancel: Function, readonly fallback: boolean }}
 */
export function revealImage(container, { dataUrl, alt, mode = 'pencil', seed = 1, instant = false }, deps = {}) {
  const doc = container.ownerDocument;
  const decode = deps.decode ?? decodeImage;
  const createCanvas = deps.createCanvas ?? (() => doc.createElement('canvas'));
  const getContext = deps.getContext ?? ((c) => c.getContext?.('2d') ?? null);
  const raf = deps.raf ?? defaultRaf;
  const caf = deps.caf ?? defaultCaf;
  const now = deps.now ?? defaultNow;
  const isReduced = deps.reducedMotion ?? defaultReducedMotion;

  const reduced = isReduced();
  const root = doc.createElement('div');
  root.className = 'reveal';
  root.style.position = 'relative';
  const canvas = createCanvas();
  canvas.className = 'reveal__lines';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  const img = doc.createElement('img');
  img.className = 'reveal__colour';
  img.alt = alt;
  img.src = dataUrl;
  img.style.cssText = `display:block;width:100%;height:auto;opacity:0;transition:${reduced || instant ? 'none' : 'opacity 0.6s ease'}`;
  root.append(canvas, img);
  container.append(root);

  let fallback = false;
  let cancelled = false;
  let frame = null;
  let finish = () => {};
  const done = new Promise((resolve) => { finish = resolve; });

  const showColour = () => {
    img.style.opacity = '1';
    img.classList.add('is-colour');
  };
  const end = () => { showColour(); finish(); };

  async function run() {
    if (instant) { end(); return; }
    let ctx; let order; let w; let h;
    try {
      const decoded = await decode(dataUrl);
      if (cancelled) { finish(); return; }
      w = decoded.width;
      h = decoded.height;
      canvas.width = w;
      canvas.height = h;
      ctx = getContext(canvas);
      if (!ctx) throw new Error('No canvas context');
      ctx.drawImage(decoded.source, 0, 0, w, h);
      const mask = toLineArt(ctx.getImageData(0, 0, w, h));
      order = revealOrder(mask, w, h, mode, seed);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#2b2824';
    } catch {
      fallback = true;
      end();
      return;
    }
    const drawRange = (from, to) => {
      for (let k = from; k < to; k++) {
        const idx = order[k];
        ctx.fillRect(idx % w, Math.floor(idx / w), 1, 1);
      }
    };
    if (reduced) { drawRange(0, order.length); end(); return; }
    const duration = Math.min(REVEAL_MAX_MS, REVEAL_MS);
    const start = now();
    let drawn = 0;
    const tick = () => {
      frame = null;
      if (cancelled) { finish(); return; }
      const p = Math.min(1, (now() - start) / duration);
      const upto = p >= 1 ? order.length : Math.ceil(order.length * p);
      drawRange(drawn, upto);
      drawn = upto;
      if (p >= 1) { end(); return; }
      frame = raf(tick);
    };
    frame = raf(tick);
  }
  run();

  return {
    el: root,
    done,
    get fallback() { return fallback; },
    cancel() {
      cancelled = true;
      if (frame !== null) { caf(frame); frame = null; }
      showColour();
      finish();
    },
  };
}
