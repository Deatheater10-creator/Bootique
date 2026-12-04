// Live_Drawing, hammer mode (scientist path): the same figure outline as the pencil mode, but
// built as short straight "welds", one per hammer blow. A hammer sprite swings 35 degrees on a
// 450 ms cycle and about 40 orange sparks fly from each blow. Same injected deps as live-drawing.js.
import { samplePath } from './sketch-pencil.js';
import { FIGURE_SIZE, SILHOUETTE_PATHS } from './live-drawing.js';
import { reducedMotion as defaultReducedMotion } from '../../../lib/motion.js';
import { audio as defaultAudio } from '../../../lib/audio.js';

export const HAMMER_CYCLE_MS = 450;
export const HAMMER_ANGLE = 35;
export const SPARK_COUNT = 40;
const SPARK_LIFE_MS = 350;
const WELD_POINTS = 4; // sample points covered by one blow
const HOLD_BLOWS = 3; // blows to wait once the figure is complete, then start again
const WELD_COLOUR = '#3a3835';
const SPARK_COLOURS = ['#f0b44c', '#ff8a2a', '#ffd27a'];

const SVG_NS = 'http://www.w3.org/2000/svg';

function hammerSvg(doc) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('width', '48');
  svg.setAttribute('height', '48');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', 'live-drawing__hammer');
  const handle = doc.createElementNS(SVG_NS, 'path');
  handle.setAttribute('d', 'M20 18 L26 18 L26 46 L20 46 Z');
  handle.setAttribute('fill', '#8a6b4a');
  const head = doc.createElementNS(SVG_NS, 'path');
  head.setAttribute('d', 'M6 4 L40 4 L40 18 L6 18 Z');
  head.setAttribute('fill', '#6b6f78');
  svg.append(handle, head);
  return svg;
}

/** Hammer angle in degrees at `ms` into the run: 0 at a blow, HAMMER_ANGLE when raised. */
export function hammerAngle(ms) {
  const phase = (ms % HAMMER_CYCLE_MS) / HAMMER_CYCLE_MS;
  return HAMMER_ANGLE * (0.5 + 0.5 * Math.cos(2 * Math.PI * (phase - 0.5) + Math.PI));
}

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

/**
 * @param {HTMLElement} container element to fill with the drawing
 * @param {object} [deps] injected for tests
 * @param {Function} [deps.raf]
 * @param {Function} [deps.caf]
 * @param {Function} [deps.reducedMotion] read live
 * @param {{play:{hammerStart:Function,hammerStop:Function,spark:Function}}} [deps.audio]
 * @param {Function} [deps.getContext] (canvas) => 2D context or null
 * @param {number} [deps.seed]
 */
export function createBenchHammer(container, deps = {}) {
  const doc = container.ownerDocument;
  const raf = deps.raf ?? ((cb) => globalThis.requestAnimationFrame(cb));
  const caf = deps.caf ?? ((id) => globalThis.cancelAnimationFrame(id));
  const isReduced = deps.reducedMotion ?? defaultReducedMotion;
  const sound = deps.audio ?? defaultAudio;
  const getContext = deps.getContext ?? ((canvas) => canvas.getContext?.('2d') ?? null);
  const random = rng(deps.seed ?? 1);
  const { width, height } = FIGURE_SIZE;

  const root = doc.createElement('div');
  root.className = 'live-drawing live-drawing--hammer';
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
  const weldCanvas = makeCanvas('live-drawing__welds');
  const sparkCanvas = makeCanvas('live-drawing__sparks');
  const hammer = hammerSvg(doc);
  hammer.style.cssText = 'position:absolute;display:none;pointer-events:none;transform-origin:23px 46px';
  root.append(weldCanvas, sparkCanvas, hammer);
  container.append(root);

  const weldCtx = getContext(weldCanvas);
  const sparkCtx = getContext(sparkCanvas);
  const strokes = SILHOUETTE_PATHS.flatMap((d) => samplePath(d, 6));

  let frame = null;
  let running = false;
  let disposed = false;
  let last = null;
  let elapsed = 0;
  let blows = 0;
  let strokeIndex = 0;
  let pointIndex = 0;
  let holding = 0;
  let sparks = [];
  let drewStatic = false;

  function drawSegment(a, b) {
    if (!weldCtx) return;
    weldCtx.strokeStyle = WELD_COLOUR;
    weldCtx.lineWidth = 2;
    weldCtx.lineCap = 'round';
    weldCtx.beginPath();
    weldCtx.moveTo(a[0], a[1]);
    weldCtx.lineTo(b[0], b[1]);
    weldCtx.stroke();
  }

  /** Draws the next weld and returns its end point, or null while holding a finished figure. */
  function weldStep() {
    if (strokeIndex >= strokes.length) {
      holding += 1;
      if (holding > HOLD_BLOWS) {
        weldCtx?.clearRect?.(0, 0, width, height);
        strokeIndex = 0;
        pointIndex = 0;
        holding = 0;
      }
      return null;
    }
    const pts = strokes[strokeIndex];
    const from = pts[pointIndex];
    pointIndex = Math.min(pts.length - 1, pointIndex + WELD_POINTS);
    const to = pts[pointIndex];
    drawSegment(from, to);
    if (pointIndex >= pts.length - 1) { strokeIndex += 1; pointIndex = 0; }
    return { x: to[0], y: to[1] };
  }

  function spawnSparks(x, y) {
    for (let i = 0; i < SPARK_COUNT; i++) {
      const angle = -Math.PI * random();
      const speed = 0.05 + random() * 0.12; // px per ms
      sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: SPARK_LIFE_MS * (0.5 + random() * 0.5), age: 0,
        colour: SPARK_COLOURS[Math.floor(random() * SPARK_COLOURS.length)],
      });
    }
    if (sparks.length > SPARK_COUNT) sparks = sparks.slice(-SPARK_COUNT);
  }

  function updateSparks(dt) {
    for (const s of sparks) {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 0.0004 * dt;
    }
    sparks = sparks.filter((s) => s.age < s.life);
    if (!sparkCtx) return;
    sparkCtx.clearRect?.(0, 0, width, height);
    for (const s of sparks) {
      sparkCtx.globalAlpha = 1 - s.age / s.life;
      sparkCtx.fillStyle = s.colour;
      sparkCtx.beginPath();
      sparkCtx.arc(s.x, s.y, 1.6, 0, Math.PI * 2);
      sparkCtx.fill();
    }
    sparkCtx.globalAlpha = 1;
  }

  function placeHammer(point, ms) {
    hammer.style.display = '';
    hammer.style.left = `${(point.x / width) * 100}%`;
    hammer.style.top = `${(point.y / height) * 100}%`;
    hammer.style.transform = `translate(-50%, -100%) rotate(${-hammerAngle(ms).toFixed(2)}deg)`;
  }

  let strikePoint = { x: width / 2, y: height / 2 };

  function tick(now) {
    frame = null;
    if (!running) return;
    const dt = last === null ? 16 : Math.min(50, Math.max(0, now - last));
    last = now;
    elapsed += dt;
    // a blow lands each time the hammer passes the bottom of its swing (half a cycle in)
    const due = Math.floor((elapsed + HAMMER_CYCLE_MS / 2) / HAMMER_CYCLE_MS);
    while (blows < due) {
      blows += 1;
      const point = weldStep();
      if (point) {
        strikePoint = point;
        spawnSparks(point.x, point.y);
        try { sound.play.spark(); } catch { /* sound is optional */ }
      }
    }
    updateSparks(dt);
    placeHammer(strikePoint, elapsed);
    frame = raf(tick);
  }

  function drawStaticOnce() {
    if (drewStatic) return;
    drewStatic = true;
    const half = Math.ceil(strokes.length / 2);
    for (let i = 0; i < half; i++) {
      const pts = strokes[i];
      for (let j = 0; j + 1 < pts.length; j += 1) drawSegment(pts[j], pts[j + 1]);
    }
  }

  function clearSparks() {
    sparks = [];
    sparkCtx?.clearRect?.(0, 0, width, height);
  }

  if (isReduced()) drawStaticOnce();

  return {
    el: root,
    start() {
      if (running || disposed) return;
      if (isReduced()) { drawStaticOnce(); return; }
      running = true;
      last = null;
      try { sound.play.hammerStart(); } catch { /* sound is optional */ }
      frame = raf(tick);
    },
    stop() {
      if (frame !== null) { caf(frame); frame = null; }
      const wasRunning = running;
      running = false;
      last = null;
      if (wasRunning) {
        try { sound.play.hammerStop(); } catch { /* ignore */ }
        hammer.style.display = 'none';
        clearSparks();
      }
    },
    dispose() {
      if (disposed) return;
      this.stop();
      disposed = true;
      root.remove();
    },
    get running() { return running; },
    get sparkCount() { return sparks.length; },
  };
}
