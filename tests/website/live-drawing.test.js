import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from '../helpers/dom.mjs';
import { createLiveDrawing, SILHOUETTE_PATHS } from '../../src/pages/create/drawing/live-drawing.js';
import { samplePath, createGraphiteDust } from '../../src/pages/create/drawing/sketch-pencil.js';
import { createAudio } from '../../src/lib/audio.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => env.teardown());

function stubCtx() {
  const calls = { stroke: 0, fillRect: 0, arc: 0, clearRect: 0 };
  const ctx = new Proxy({}, {
    get(target, prop) {
      if (prop === 'calls') return calls;
      if (prop in calls) return () => { calls[prop]++; };
      if (prop in target) return target[prop];
      return () => {};
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  return ctx;
}

function harness({ reduced = false } = {}) {
  const ctxs = new Map();
  const frames = new Map();
  let nextId = 1;
  const cancelled = [];
  const sound = { started: 0, stopped: 0, play: {} };
  sound.play.pencilStart = () => { sound.started++; };
  sound.play.pencilStop = () => { sound.stopped++; };
  const container = document.createElement('div');
  document.body.append(container);
  const drawing = createLiveDrawing(container, {
    raf: (cb) => { const id = nextId++; frames.set(id, cb); return id; },
    caf: (id) => { cancelled.push(id); frames.delete(id); },
    reducedMotion: () => reduced,
    audio: sound,
    getContext: (canvas) => { if (!ctxs.has(canvas)) ctxs.set(canvas, stubCtx()); return ctxs.get(canvas); },
  });
  const sketchCtx = ctxs.get(container.querySelector('.live-drawing__sketch'));
  const run = (ms, n = 1) => {
    for (let k = 0; k < n; k++) {
      const [id, cb] = [...frames.entries()][0] ?? [];
      if (!cb) return;
      frames.delete(id);
      cb((run.t = (run.t ?? 0) + ms));
    }
  };
  return { drawing, sound, sketchCtx, frames, cancelled, container, run };
}

test('SILHOUETTE_PATHS samples into several strokes', () => {
  assert.ok(SILHOUETTE_PATHS.length >= 8);
  for (const d of SILHOUETTE_PATHS) assert.ok(samplePath(d).length >= 1);
});

test('start begins drawing and the pencil sound; the tip follows', () => {
  const h = harness();
  h.drawing.start();
  assert.equal(h.sound.started, 1);
  assert.equal(h.frames.size, 1);
  h.run(100, 3);
  assert.ok(h.sketchCtx.calls.stroke > 0);
  assert.equal(h.container.querySelector('.live-drawing__pencil').style.display, '');
  assert.equal(h.container.querySelector('.live-drawing').getAttribute('aria-hidden'), 'true');
});

test('stop ends drawing and sound and hides the tip', () => {
  const h = harness();
  h.drawing.start();
  h.run(100, 2);
  h.drawing.stop();
  assert.equal(h.sound.stopped, 1);
  assert.equal(h.frames.size, 0);
  assert.equal(h.container.querySelector('.live-drawing__pencil').style.display, 'none');
});

test('the sketch erases slowly and starts again, so it is never cleared fully', () => {
  const h = harness();
  h.drawing.start();
  for (let k = 0; k < 400; k++) h.run(100);
  assert.ok(h.sketchCtx.calls.fillRect >= 4);
  assert.equal(h.sketchCtx.calls.clearRect, 0);
});

test('reduced motion draws once: no loop, no tip, no sound', () => {
  const h = harness({ reduced: true });
  const strokes = h.sketchCtx.calls.stroke;
  assert.ok(strokes > 0);
  h.drawing.start();
  assert.equal(h.frames.size, 0);
  assert.equal(h.sound.started, 0);
  assert.equal(h.sketchCtx.calls.stroke, strokes);
  assert.equal(h.container.querySelector('.live-drawing__pencil').style.display, 'none');
});

test('dispose cancels the pending frame request and removes the element', () => {
  const h = harness();
  h.drawing.start();
  const [id] = [...h.frames.keys()];
  h.drawing.dispose();
  assert.deepEqual(h.cancelled, [id]);
  assert.equal(h.container.querySelector('.live-drawing'), null);
});

test('graphite dust never exceeds 60 particles and fades out', () => {
  const dust = createGraphiteDust();
  for (let k = 0; k < 200; k++) dust.update(16, { x: 10, y: 10 });
  assert.ok(dust.count > 0 && dust.count <= 60);
  dust.update(700, null);
  assert.equal(dust.count, 0);
});

test('pencil voice: no-op before unlock, muted or without AudioContext; plays and stops after unlock', () => {
  const stops = [];
  class Ctx {
    constructor() { this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; this.state = 'running'; }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createBiquadFilter() { return { frequency: {}, Q: {}, connect() {} }; }
    createOscillator() { return { frequency: {}, connect() {}, start() {}, stop() { stops.push('osc'); } }; }
    createBuffer(_c, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() { return { connect() {}, start() {}, stop() { stops.push('src'); } }; }
  }
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const listeners = {};
  const doc = {
    addEventListener(t, f) { listeners[t] = f; },
    removeEventListener() {},
  };
  const mk = (over = {}) => createAudio({ storage, AudioContextImpl: Ctx, document: doc, motion: () => false, speech: null, ...over });

  const a = mk();
  assert.equal(a.play.pencilStart(), null); // before unlock
  a.unlock();
  assert.ok(a.play.pencilStart());
  a.play.pencilStop();
  assert.deepEqual(stops, ['src', 'osc']);
  a.play.pencilStop(); // safe twice
  a.setMuted(true);
  assert.equal(a.play.pencilStart(), null);
  a.dispose();

  const none = mk({ AudioContextImpl: null });
  none.unlock();
  assert.equal(none.play.pencilStart(), null);
  none.play.pencilStop();
  none.dispose();

  const reduced = mk({ motion: () => true, storage: { getItem: () => null, setItem() {} } });
  reduced.unlock();
  assert.equal(reduced.play.pencilStart(), null);
  reduced.dispose();
});
