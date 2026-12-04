import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from '../helpers/dom.mjs';
import { showLoading, PARTICLE_COUNT } from '../../src/scenes/loading.js';
import { tList } from '../../src/content/copy.js';

let env;
let container;
beforeEach(() => {
  env = setupDom();
  env.window.HTMLCanvasElement.prototype.getContext = () => null; // keep jsdom quiet
  container = env.document.createElement('div');
  env.document.body.append(container);
});
afterEach(() => {
  mock.timers.reset();
  env.teardown();
});

/** Stub of the parts of three.js the scene uses; records every dispose and draw. */
function makeStubThree(log, { failRenderer = false } = {}) {
  const track = (name) => () => { log.push(name); };
  class WebGLRenderer {
    constructor() {
      if (failRenderer) throw new Error('no webgl');
      this.domElement = env.document.createElement('canvas');
    }
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    render() { log.push('render'); }
    dispose() { log.push('renderer.dispose'); }
    forceContextLoss() { log.push('renderer.forceContextLoss'); }
  }
  class Scene { add(o) { this.child = o; } }
  class PerspectiveCamera {
    constructor() { this.position = { set() {} }; }
    updateProjectionMatrix() {}
  }
  class Float32BufferAttribute { constructor(array, n) { this.array = array; this.itemSize = n; } }
  class BufferGeometry {
    setAttribute(name, attr) { log.push(`geometry.count=${attr.array.length / attr.itemSize}`); }
    dispose() { log.push('geometry.dispose'); }
  }
  class CanvasTexture { dispose() { log.push('texture.dispose'); } }
  class PointsMaterial {
    constructor(o) { this.o = o; log.push(`material.blending=${o.blending}`); }
    dispose() { log.push('material.dispose'); }
  }
  class Points { constructor(g, m) { this.g = g; this.m = m; } }
  void track;
  return { WebGLRenderer, Scene, PerspectiveCamera, Float32BufferAttribute, BufferGeometry,
    CanvasTexture, PointsMaterial, Points, AdditiveBlending: 2 };
}

/** Manual requestAnimationFrame. */
function makeRaf() {
  const q = new Map();
  let id = 0;
  return {
    raf: (fn) => { q.set(++id, fn); return id; },
    caf: (i) => { q.delete(i); },
    pending: () => q.size,
    tick() { const [i, fn] = [...q][0] || []; if (fn) { q.delete(i); fn(); } },
  };
}

const TIPS = ['one', 'two', 'three'];
const tipText = () => container.querySelector('.loading-tip').textContent;

test('tips rotate every 4 s in an aria-live="polite" element', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  const h = showLoading(container, { tips: TIPS, loadThree: () => Promise.reject(new Error('x')) });
  const tip = container.querySelector('.loading-tip');
  assert.equal(tip.getAttribute('aria-live'), 'polite');
  assert.equal(tipText(), 'one');
  mock.timers.tick(3999);
  assert.equal(tipText(), 'one');
  mock.timers.tick(1);
  assert.equal(tipText(), 'two');
  mock.timers.tick(4000);
  assert.equal(tipText(), 'three');
  mock.timers.tick(4000);
  assert.equal(tipText(), 'one');
  await h.ready;
  h.dispose();
});

test('default tips come from loading.tip copy keys', async () => {
  const h = showLoading(container, { loadThree: () => Promise.reject(new Error('x')) });
  assert.ok(tList('loading.tip').length >= 3);
  assert.equal(tipText(), tList('loading.tip')[0]);
  await h.ready;
  h.dispose();
});

test('a failing import still shows tips and no canvas', async () => {
  const h = showLoading(container, { tips: TIPS, loadThree: () => Promise.reject(new Error('offline')) });
  assert.equal(await h.ready, false);
  assert.equal(tipText(), 'one');
  assert.equal(container.querySelector('canvas'), null);
  h.dispose();
});

test('a failing WebGL renderer shows tips only and frees what it made', async () => {
  const log = [];
  const h = showLoading(container, { tips: TIPS, loadThree: async () => makeStubThree(log, { failRenderer: true }) });
  assert.equal(await h.ready, false);
  assert.equal(tipText(), 'one');
  assert.equal(container.querySelector('canvas'), null);
  h.dispose();
});

test('builds 600 additive points, draws frames, and pauses when the tab is hidden', async () => {
  const log = [];
  const r = makeRaf();
  const h = showLoading(container, { tips: TIPS, raf: r.raf, caf: r.caf, loadThree: async () => makeStubThree(log) });
  assert.equal(await h.ready, true);
  assert.equal(PARTICLE_COUNT, 600);
  assert.ok(log.includes('geometry.count=600'));
  assert.ok(log.includes('material.blending=2'));
  assert.ok(container.querySelector('canvas'));
  assert.equal(r.pending(), 1);
  r.tick();
  assert.ok(log.includes('render'));
  assert.equal(r.pending(), 1);

  Object.defineProperty(env.document, 'hidden', { value: true, configurable: true });
  env.document.dispatchEvent(new env.window.Event('visibilitychange'));
  assert.equal(r.pending(), 0);
  Object.defineProperty(env.document, 'hidden', { value: false, configurable: true });
  env.document.dispatchEvent(new env.window.Event('visibilitychange'));
  assert.equal(r.pending(), 1);
  h.dispose();
});

test('dispose clears the interval, stops rAF and disposes everything', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  const log = [];
  const r = makeRaf();
  const h = showLoading(container, { tips: TIPS, raf: r.raf, caf: r.caf, loadThree: async () => makeStubThree(log) });
  await h.ready;
  h.dispose();

  for (const name of ['geometry.dispose', 'material.dispose', 'texture.dispose',
    'renderer.dispose', 'renderer.forceContextLoss']) {
    assert.ok(log.includes(name), `${name} was called`);
  }
  assert.equal(r.pending(), 0);
  assert.equal(container.querySelector('canvas'), null);
  assert.equal(container.querySelector('.loading-scene'), null);

  const before = log.length;
  mock.timers.tick(20000); // interval is cleared: nothing changes
  assert.equal(log.length, before);
  h.dispose(); // idempotent
  assert.equal(log.filter((x) => x === 'renderer.dispose').length, 1);
});

test('dispose before three.js has loaded builds nothing', async () => {
  const log = [];
  const h = showLoading(container, { tips: TIPS, loadThree: async () => makeStubThree(log) });
  h.dispose();
  assert.equal(await h.ready, false);
  assert.equal(container.querySelector('canvas'), null);
  assert.ok(!log.includes('geometry.count=600'));
});

test('a second call after dispose creates a fresh working scene', async () => {
  const log = [];
  const r = makeRaf();
  const opts = { tips: TIPS, raf: r.raf, caf: r.caf, loadThree: async () => makeStubThree(log) };
  const a = showLoading(container, opts);
  await a.ready;
  a.dispose();
  const b = showLoading(container, opts);
  assert.equal(await b.ready, true);
  assert.equal(container.querySelectorAll('canvas').length, 1);
  assert.equal(container.querySelectorAll('.loading-scene').length, 1);
  assert.equal(tipText(), 'one');
  assert.equal(log.filter((x) => x === 'geometry.count=600').length, 2);
  b.dispose();
});

test('reduced motion draws one frame, runs no rAF, and changes tips without a transition', async () => {
  env.setMedia('(prefers-reduced-motion: reduce)', true);
  mock.timers.enable({ apis: ['setInterval'] });
  const log = [];
  const r = makeRaf();
  const h = showLoading(container, { tips: TIPS, raf: r.raf, caf: r.caf, loadThree: async () => makeStubThree(log) });
  await h.ready;
  assert.equal(log.filter((x) => x === 'render').length, 1);
  assert.equal(r.pending(), 0);
  const tip = container.querySelector('.loading-tip');
  assert.ok(!tip.classList.contains('is-changing'));
  mock.timers.tick(4000);
  assert.equal(tipText(), 'two');
  assert.ok(!tip.classList.contains('is-changing'));
  h.dispose();
});
