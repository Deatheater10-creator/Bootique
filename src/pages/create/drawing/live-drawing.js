// Live_Drawing: the hand-drawn sketch shown while the AI paints. Pencil mode only for now
// (hammer mode comes with the scientist path). A generic outline, it does not adapt to the concept.
import { createSketchPencil, createGraphiteDust } from './sketch-pencil.js';
import { reducedMotion as defaultReducedMotion } from '../../../lib/motion.js';
import { audio as defaultAudio } from '../../../lib/audio.js';

export const FIGURE_SIZE = { width: 300, height: 420 };

// Generic costume figure on a mannequin, absolute M/L/C/Z commands only (see samplePath).
export const SILHOUETTE_PATHS = [
  // head
  'M150 22 C162.2 22 172 34.5 172 50 C172 65.5 162.2 78 150 78 C137.8 78 128 65.5 128 50 C128 34.5 137.8 22 150 22 Z',
  // neck
  'M142 77 L142 92 M158 77 L158 92',
  // shoulders
  'M142 92 C120 96 96 100 84 112 M158 92 C180 96 204 100 216 112',
  // torso
  'M100 112 C104 160 108 190 112 215 M200 112 C196 160 192 190 188 215 M112 215 L188 215',
  // outer arms
  'M84 112 C76 160 70 200 66 245 M216 112 C224 160 230 200 234 245',
  // inner arms
  'M100 118 C94 160 90 200 88 245 M200 118 C206 160 210 200 212 245 M66 245 L88 245 M234 245 L212 245',
  // skirt or legs
  'M112 215 C100 290 90 330 84 360 L216 360 C210 330 200 290 188 215',
  // stand
  'M150 360 L150 395 M110 400 L190 400',
];

// Rectangles inside the figure that get hatching.
export const HATCH_REGIONS = [
  { x: 108, y: 120, w: 84, h: 90 },
  { x: 96, y: 225, w: 108, h: 130 },
];

const SVG_NS = 'http://www.w3.org/2000/svg';

function pencilSvg(doc) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 48');
  svg.setAttribute('width', '24');
  svg.setAttribute('height', '48');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', 'live-drawing__pencil');
  const body = doc.createElementNS(SVG_NS, 'path');
  body.setAttribute('d', 'M4 0 L12 0 L12 34 L4 34 Z');
  body.setAttribute('fill', '#c9a24b');
  const tipPath = doc.createElementNS(SVG_NS, 'path');
  tipPath.setAttribute('d', 'M4 34 L12 34 L8 46 Z');
  tipPath.setAttribute('fill', '#e8d5b0');
  const lead = doc.createElementNS(SVG_NS, 'path');
  lead.setAttribute('d', 'M7 43 L9 43 L8 46 Z');
  lead.setAttribute('fill', '#3a3835');
  svg.append(body, tipPath, lead);
  return svg;
}

/**
 * @param {HTMLElement} container element to fill with the drawing
 * @param {object} [deps] injected for tests
 * @param {Function} [deps.raf] requestAnimationFrame
 * @param {Function} [deps.caf] cancelAnimationFrame
 * @param {Function} [deps.reducedMotion] read live
 * @param {{play:{pencilStart:Function,pencilStop:Function}}} [deps.audio]
 * @param {Function} [deps.getContext] (canvas) => 2D context or null
 * @param {number} [deps.seed]
 */
export function createLiveDrawing(container, deps = {}) {
  const doc = container.ownerDocument;
  const raf = deps.raf ?? ((cb) => globalThis.requestAnimationFrame(cb));
  const caf = deps.caf ?? ((id) => globalThis.cancelAnimationFrame(id));
  const isReduced = deps.reducedMotion ?? defaultReducedMotion;
  const sound = deps.audio ?? defaultAudio;
  const getContext = deps.getContext ?? ((canvas) => canvas.getContext?.('2d') ?? null);
  const { width, height } = FIGURE_SIZE;

  const root = doc.createElement('div');
  root.className = 'live-drawing';
  root.setAttribute('aria-hidden', 'true');
  root.style.position = 'relative';
  root.style.aspectRatio = `${width} / ${height}`;

  const makeCanvas = (cls) => {
    const c = doc.createElement('canvas');
    c.width = width;
    c.height = height;
    c.className = cls;
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    return c;
  };
  const sketchCanvas = makeCanvas('live-drawing__sketch');
  const dustCanvas = makeCanvas('live-drawing__dust');
  const pencil = pencilSvg(doc);
  pencil.style.cssText = 'position:absolute;display:none;pointer-events:none;transform:translate(0,-100%)';
  root.append(sketchCanvas, dustCanvas, pencil);
  container.append(root);

  const sketchCtx = getContext(sketchCanvas);
  const dustCtx = getContext(dustCanvas);
  const sketch = createSketchPencil({ paths: SILHOUETTE_PATHS, hatchRegions: deps.outlineOnly ? [] : HATCH_REGIONS, width, height, seed: deps.seed ?? 1 });
  const dust = createGraphiteDust();

  let frame = null;
  let running = false;
  let last = null;
  let drewStatic = false;
  let disposed = false;

  function drawStaticOnce() {
    if (drewStatic || !sketchCtx) return;
    drewStatic = true;
    sketch.drawStatic(sketchCtx, 0.5);
  }

  function hideTip() {
    pencil.style.display = 'none';
    dust.clear();
    dustCtx?.clearRect?.(0, 0, width, height);
  }

  function tick(now) {
    frame = null;
    if (!running) return;
    const dt = last === null ? 16 : Math.min(50, Math.max(0, now - last));
    last = now;
    const tip = sketchCtx ? sketch.step(sketchCtx, dt) : null;
    const drawing = tip && sketch.phase !== 'erase' && sketch.phase !== 'hold';
    dust.update(dt, drawing ? tip : null);
    if (dustCtx) dust.draw(dustCtx, width, height);
    if (tip) {
      pencil.style.display = '';
      pencil.style.left = `${(tip.x / width) * 100}%`;
      pencil.style.top = `${(tip.y / height) * 100}%`;
    } else {
      pencil.style.display = 'none';
    }
    frame = raf(tick);
  }

  if (isReduced()) drawStaticOnce();

  return {
    el: root,
    start() {
      if (running || disposed) return;
      if (isReduced()) { drawStaticOnce(); return; }
      running = true;
      last = null;
      try { sound.play.pencilStart(); } catch { /* sound is optional */ }
      frame = raf(tick);
    },
    stop() {
      if (frame !== null) { caf(frame); frame = null; }
      const wasRunning = running;
      running = false;
      last = null;
      if (wasRunning) {
        try { sound.play.pencilStop(); } catch { /* ignore */ }
        hideTip();
      }
    },
    dispose() {
      if (disposed) return;
      this.stop();
      disposed = true;
      root.remove();
    },
    get running() { return running; },
  };
}
