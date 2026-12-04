/**
 * Loading_Scene: a field of drifting light specks (Three.js, loaded lazily on first use)
 * that scatter away from the pointer, with a rotating tip in an aria-live region.
 * If Three.js or WebGL is unavailable the tips still show.
 */
import { tList } from '../content/copy.js';
import { reducedMotion, onMotionChange } from '../lib/motion.js';

export const PARTICLE_COUNT = 600;
export const DEFAULT_INTERVAL_MS = 4000;
const SCATTER_RADIUS = 1.2; // world units
const SCATTER_FORCE = 0.06;
const HALF_HEIGHT = 3;      // world units visible at z = 0 (camera z = 8, fov 41)

const defaultLoadThree = () => import('three');

/** Radial gradient sprite so each speck is a soft glow, not a square. */
function makeSpriteCanvas(doc) {
  const canvas = doc.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  let ctx = null;
  try { ctx = canvas.getContext('2d'); } catch { ctx = null; }
  if (ctx) {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  }
  return canvas;
}

/**
 * @param {HTMLElement} container
 * @param {{ tips?: string[], intervalMs?: number, loadThree?: () => Promise<any>,
 *   setIntervalFn?: Function, clearIntervalFn?: Function,
 *   raf?: Function, caf?: Function }} [opts]
 * @returns {{ dispose: () => void, ready: Promise<boolean>, element: HTMLElement }}
 *   `ready` resolves true when the particle field is running, false when only tips are shown.
 */
export function showLoading(container, opts = {}) {
  const doc = container.ownerDocument || globalThis.document;
  const tips = Array.isArray(opts.tips) ? opts.tips.filter((s) => typeof s === 'string' && s) : tList('loading.tip');
  const intervalMs = Number.isFinite(opts.intervalMs) && opts.intervalMs > 0 ? opts.intervalMs : DEFAULT_INTERVAL_MS;
  const loadThree = opts.loadThree || defaultLoadThree;
  const setIntervalFn = opts.setIntervalFn || ((fn, ms) => globalThis.setInterval(fn, ms));
  const clearIntervalFn = opts.clearIntervalFn || ((id) => globalThis.clearInterval(id));
  const raf = opts.raf || (typeof globalThis.requestAnimationFrame === 'function'
    ? (fn) => globalThis.requestAnimationFrame(fn) : null);
  const caf = opts.caf || (typeof globalThis.cancelAnimationFrame === 'function'
    ? (id) => globalThis.cancelAnimationFrame(id) : () => {});

  const root = doc.createElement('div');
  root.className = 'loading-scene';
  const tipEl = doc.createElement('p');
  tipEl.className = 'loading-tip';
  tipEl.setAttribute('aria-live', 'polite');
  root.append(tipEl);
  container.append(root);

  let disposed = false;
  let tipIndex = 0;
  let intervalId = null;
  let rafId = null;
  const cleanups = [];

  function showTip() {
    tipEl.textContent = tips.length ? tips[tipIndex % tips.length] : '';
    if (!reducedMotion()) {
      tipEl.classList.remove('is-changing');
      void tipEl.offsetWidth; // restart the CSS fade
      tipEl.classList.add('is-changing');
    } else {
      tipEl.classList.remove('is-changing');
    }
  }
  showTip();
  if (tips.length > 1) {
    intervalId = setIntervalFn(() => {
      if (disposed) return;
      tipIndex = (tipIndex + 1) % tips.length;
      showTip();
    }, intervalMs);
  }

  // ── particle field (set up after Three.js has loaded) ──
  let scene = null;
  let state = null; // { renderer, camera, geometry, material, texture, canvas, positions, velocities, attr }
  const pointer = { x: 0, y: 0, active: false };

  function size() {
    const w = Math.max(1, container.clientWidth || 320);
    const h = Math.max(1, container.clientHeight || 180);
    return { w, h };
  }

  function resize() {
    if (!state) return;
    const { w, h } = size();
    state.renderer.setSize(w, h, false);
    state.camera.aspect = w / h;
    state.camera.updateProjectionMatrix();
    state.halfW = HALF_HEIGHT * (w / h);
  }

  function step() {
    const { positions, velocities, attr, halfW } = state;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const k = i * 3;
      if (pointer.active) {
        const dx = positions[k] - pointer.x;
        const dy = positions[k + 1] - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < SCATTER_RADIUS * SCATTER_RADIUS && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = (1 - d / SCATTER_RADIUS) * SCATTER_FORCE;
          velocities[k] += (dx / d) * push;
          velocities[k + 1] += (dy / d) * push;
        }
      }
      positions[k] += velocities[k];
      positions[k + 1] += velocities[k + 1] + 0.004; // slow upward drift
      velocities[k] *= 0.94;
      velocities[k + 1] *= 0.94;
      if (positions[k + 1] > HALF_HEIGHT) positions[k + 1] = -HALF_HEIGHT;
      if (positions[k] > halfW) positions[k] = -halfW;
      else if (positions[k] < -halfW) positions[k] = halfW;
    }
    attr.needsUpdate = true;
  }

  function renderFrame() {
    if (!state || disposed) return;
    state.renderer.render(scene, state.camera);
  }

  function loop() {
    rafId = null;
    if (disposed || !state) return;
    step();
    renderFrame();
    rafId = raf(loop);
  }

  function startLoop() {
    if (disposed || !state || rafId !== null || !raf) return;
    if (reducedMotion()) return;
    if (doc.hidden) return;
    rafId = raf(loop);
  }

  function stopLoop() {
    if (rafId !== null) { caf(rafId); rafId = null; }
  }

  function toWorld(clientX, clientY) {
    const rect = state.canvas.getBoundingClientRect?.() || { left: 0, top: 0, width: 1, height: 1 };
    const w = rect.width || 1;
    const h = rect.height || 1;
    pointer.x = ((clientX - rect.left) / w * 2 - 1) * state.halfW;
    pointer.y = -((clientY - rect.top) / h * 2 - 1) * HALF_HEIGHT;
    pointer.active = true;
  }
  const onPointerMove = (e) => { toWorld(e.clientX, e.clientY); };
  const onTouch = (e) => {
    const touch = e.touches && e.touches[0];
    if (touch) toWorld(touch.clientX, touch.clientY);
  };
  const onLeave = () => { pointer.active = false; };
  const onVisibility = () => { if (doc.hidden) stopLoop(); else startLoop(); };

  const ready = (async () => {
    let THREE;
    try {
      THREE = await loadThree();
    } catch {
      return false; // tips only
    }
    if (disposed) return false;

    let renderer = null;
    let geometry = null;
    let material = null;
    let texture = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
      renderer.setPixelRatio?.(dpr);
      renderer.setClearColor?.(0x000000, 0);

      scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(41, 16 / 9, 0.1, 50);
      camera.position.set(0, 0, 8);

      const positions = new Float32Array(PARTICLE_COUNT * 3);
      const velocities = new Float32Array(PARTICLE_COUNT * 3);
      const halfW0 = HALF_HEIGHT * (16 / 9);
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        positions[i * 3] = (Math.random() * 2 - 1) * halfW0;
        positions[i * 3 + 1] = (Math.random() * 2 - 1) * HALF_HEIGHT;
        positions[i * 3 + 2] = (Math.random() * 2 - 1) * 1.5;
      }
      const attr = new THREE.Float32BufferAttribute(positions, 3);
      geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', attr);

      texture = new THREE.CanvasTexture(makeSpriteCanvas(doc));
      material = new THREE.PointsMaterial({
        map: texture,
        color: 0xf0b44c, // --bt-amber
        size: 0.14,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      scene.add(new THREE.Points(geometry, material));

      const canvas = renderer.domElement;
      canvas.setAttribute?.('aria-hidden', 'true');
      canvas.classList?.add('loading-canvas');
      root.prepend(canvas);

      state = { renderer, camera, geometry, material, texture, canvas, positions, velocities, attr, halfW: halfW0 };
    } catch {
      // WebGL unavailable or a Three.js call failed: free what exists and show tips only.
      try { geometry?.dispose?.(); } catch { /* ignore */ }
      try { material?.dispose?.(); } catch { /* ignore */ }
      try { texture?.dispose?.(); } catch { /* ignore */ }
      try { renderer?.dispose?.(); } catch { /* ignore */ }
      try { renderer?.domElement?.remove?.(); } catch { /* ignore */ }
      state = null;
      scene = null;
      return false;
    }

    resize();
    const addListener = (target, type, fn, options) => {
      target.addEventListener(type, fn, options);
      cleanups.push(() => target.removeEventListener(type, fn, options));
    };
    addListener(container, 'pointermove', onPointerMove);
    addListener(container, 'pointerleave', onLeave);
    addListener(container, 'touchstart', onTouch, { passive: true });
    addListener(container, 'touchmove', onTouch, { passive: true });
    addListener(container, 'touchend', onLeave);
    addListener(doc, 'visibilitychange', onVisibility);
    if (typeof globalThis.ResizeObserver === 'function') {
      const ro = new globalThis.ResizeObserver(() => { resize(); if (reducedMotion()) renderFrame(); });
      ro.observe(container);
      cleanups.push(() => ro.disconnect());
    } else if (globalThis.window?.addEventListener) {
      const w = globalThis.window;
      const onResize = () => { resize(); if (reducedMotion()) renderFrame(); };
      w.addEventListener('resize', onResize);
      cleanups.push(() => w.removeEventListener('resize', onResize));
    }
    cleanups.push(onMotionChange((reduced) => {
      if (reduced) { stopLoop(); renderFrame(); } else startLoop();
    }));

    if (reducedMotion()) renderFrame(); // one still frame
    else {
      if (!raf) renderFrame();
      startLoop();
    }
    return true;
  })();

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (intervalId !== null) { clearIntervalFn(intervalId); intervalId = null; }
    stopLoop();
    for (const fn of cleanups.splice(0)) { try { fn(); } catch { /* ignore */ } }
    if (state) {
      const { renderer, geometry, material, texture, canvas } = state;
      try { geometry.dispose(); } catch { /* ignore */ }
      try { material.dispose(); } catch { /* ignore */ }
      try { texture.dispose(); } catch { /* ignore */ }
      try { renderer.dispose(); } catch { /* ignore */ }
      try { renderer.forceContextLoss?.(); } catch { /* ignore */ }
      try { canvas.remove(); } catch { /* ignore */ }
      state = null;
      scene = null;
    }
    root.remove();
  }

  return { dispose, ready, element: root };
}
