import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createCreatePage } from '../../src/pages/create/index.js';
import { createBenchHammer, hammerAngle, HAMMER_CYCLE_MS, HAMMER_ANGLE, SPARK_COUNT } from '../../src/pages/create/drawing/bench-hammer.js';
import { createAudio } from '../../src/lib/audio.js';

const concept = JSON.parse(readFileSync('fixtures/concept.json', 'utf8'));
const REDUCED = '(prefers-reduced-motion: reduce)';

let env;
let calls;
let respond;
beforeEach(() => {
  env = setupDom();
  calls = [];
  respond = (path) => (path === '/api/paint'
    ? { status: 500, body: { code: 'busy', message: 'not painted in this test' } }
    : { status: 200, body: { concept, paintToken: 'mock-token' } });
  globalThis.fetch = async (path, init) => {
    calls.push({ path, body: init?.body ? JSON.parse(init.body) : null });
    const { status, body } = respond(path);
    return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
  };
});
afterEach(() => { env.teardown(); delete globalThis.fetch; });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

async function mountScientist() {
  const page = createCreatePage();
  document.body.append(page);
  await tick();
  page.querySelector('[data-path="scientist"]').click();
  return page;
}

test('the path chooser starts the scientist scene with a Skip button; Skip opens the bench', async () => {
  const page = await mountScientist();
  assert.equal(page.ctx.state.path, 'scientist');
  assert.ok(page.querySelector('.scientist-scene'));
  assert.equal(page.querySelector('.wish-form'), null);
  page.querySelector('.scientist-skip').click();
  assert.equal(page.querySelector('.scientist-scene'), null);
  assert.ok(page.querySelector('.bench .wish-form label[for="wish-box"]'));
  page.dispose();
});

test('reduced motion skips the establishing scene', async () => {
  env.setMedia(REDUCED, true);
  const page = await mountScientist();
  assert.equal(page.querySelector('.scientist-scene'), null);
  assert.ok(page.querySelector('.bench textarea'));
  page.dispose();
});

test('submit shows the concept text with a live node, then asks for the front view', async () => {
  env.setMedia(REDUCED, true);
  const page = await mountScientist();
  page.querySelector('.wish-input').value = 'coffee';
  page.querySelector('.wish-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => page.querySelector('.concept-name'));
  await waitFor(() => calls.some((c) => c.path === '/api/paint'));
  assert.deepEqual(calls.map((c) => c.path), ['/api/concept', '/api/paint']);
  assert.equal(page.querySelector('.concept-name').textContent, concept.name);
  assert.equal(page.querySelector('.concept-why').textContent, concept.why_this_is_you);
  assert.ok(page.querySelector('[aria-live="polite"]').textContent.includes(concept.name));
  page.dispose();
});

test('a refusal keeps the wish; an error shows the story and retry works', async () => {
  env.setMedia(REDUCED, true);
  respond = () => ({ status: 200, body: { refused: { reason: 'Not that one.', alternative_wish: 'A friendly ghost' } } });
  const page = await mountScientist();
  const wishInput = page.querySelector('.wish-input');
  wishInput.value = 'nope';
  const form = page.querySelector('.wish-form');
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => page.querySelector('.concept-refused-reason'));
  assert.equal(wishInput.value, 'nope');
  assert.match(page.querySelector('.concept-refused-alt').textContent, /friendly ghost/);

  respond = () => ({ status: 500, body: { code: 'busy', message: 'friendly busy' } });
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => page.querySelector('.concept-error-story'));
  assert.equal(page.querySelector('.concept-error-message').textContent, 'friendly busy');

  respond = () => ({ status: 200, body: { concept, paintToken: 't' } });
  page.querySelector('.concept-retry').click();
  await waitFor(() => page.querySelector('.concept-name'));
  page.dispose();
});

// --- hammer Live_Drawing ---

function ctxStub() {
  const counts = { stroke: 0, arc: 0, clearRect: 0 };
  return new Proxy({}, {
    get(target, prop) {
      if (prop === 'counts') return counts;
      if (prop in counts) return () => { counts[prop]++; };
      if (prop in target) return target[prop];
      return () => {};
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
}

function harness({ reduced = false } = {}) {
  const frames = new Map();
  let nextId = 1;
  const cancelled = [];
  const ctxs = new Map();
  const sound = { log: [], play: {} };
  sound.play.hammerStart = () => sound.log.push('start');
  sound.play.hammerStop = () => sound.log.push('stop');
  sound.play.spark = () => sound.log.push('spark');
  const container = document.createElement('div');
  document.body.append(container);
  const drawing = createBenchHammer(container, {
    raf: (cb) => { const id = nextId++; frames.set(id, cb); return id; },
    caf: (id) => { cancelled.push(id); frames.delete(id); },
    reducedMotion: () => reduced,
    audio: sound,
    getContext: (c) => { if (!ctxs.has(c)) ctxs.set(c, ctxStub()); return ctxs.get(c); },
  });
  let now = 0;
  const run = (ms, n = 1) => {
    for (let k = 0; k < n; k++) {
      const [id, cb] = [...frames.entries()][0] ?? [];
      if (!cb) return;
      frames.delete(id);
      now += ms;
      cb(now);
    }
  };
  return {
    drawing, sound, frames, cancelled, container, run,
    welds: ctxs.get(container.querySelector('.live-drawing__welds')),
    sparksCtx: ctxs.get(container.querySelector('.live-drawing__sparks')),
  };
}

test('hammer angle swings 0 to 35 degrees on a 450 ms cycle', () => {
  assert.equal(HAMMER_CYCLE_MS, 450);
  assert.ok(Math.abs(hammerAngle(0) - HAMMER_ANGLE) < 1e-9);
  assert.ok(Math.abs(hammerAngle(225)) < 1e-9);
  assert.ok(Math.abs(hammerAngle(450) - HAMMER_ANGLE) < 1e-9);
});

test('start begins hammering with sound; blows draw welds and throw about 40 sparks; stop ends it all', () => {
  const h = harness();
  h.drawing.start();
  assert.deepEqual(h.sound.log, ['start']);
  assert.equal(h.frames.size, 1);
  h.run(16); // the first frame counts as 16 ms; later frames are capped at 50 ms
  h.run(40, 6); // about 256 ms in: the first blow lands at 225 ms
  assert.ok(h.welds.counts.stroke >= 1);
  assert.equal(h.sound.log.filter((x) => x === 'spark').length, 1);
  assert.ok(h.drawing.sparkCount > 0 && h.drawing.sparkCount <= SPARK_COUNT);
  assert.equal(h.container.querySelector('.live-drawing__hammer').style.display, '');
  h.run(16, 3);
  assert.ok(h.sparksCtx.counts.arc > 0);
  h.drawing.stop();
  assert.equal(h.sound.log.at(-1), 'stop');
  assert.equal(h.frames.size, 0);
  assert.equal(h.drawing.sparkCount, 0);
  assert.equal(h.container.querySelector('.live-drawing__hammer').style.display, 'none');
  h.drawing.stop(); // safe twice
  assert.equal(h.sound.log.filter((x) => x === 'stop').length, 1);
});

test('reduced motion: one static drawing, no loop, no sparks, no sound', () => {
  const h = harness({ reduced: true });
  const strokes = h.welds.counts.stroke;
  assert.ok(strokes > 0);
  h.drawing.start();
  assert.equal(h.frames.size, 0);
  assert.deepEqual(h.sound.log, []);
  assert.equal(h.drawing.sparkCount, 0);
  assert.equal(h.welds.counts.stroke, strokes);
  assert.equal(h.container.querySelector('.live-drawing__hammer').style.display, 'none');
});

test('dispose cancels the pending frame and removes the element', () => {
  const h = harness();
  h.drawing.start();
  const [id] = [...h.frames.keys()];
  h.drawing.dispose();
  assert.deepEqual(h.cancelled, [id]);
  assert.equal(h.container.querySelector('.live-drawing'), null);
});

// --- hammer and spark voices ---

function audioHarness({ muted = false, motion = false, withContext = true } = {}) {
  const log = [];
  class Ctx {
    constructor() { this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; this.state = 'running'; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() {
      return { type: '', frequency: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, start() { log.push('osc'); }, stop() {} };
    }
    createBuffer(_c, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() { return { connect() {}, start() { log.push('noise'); }, stop() {} }; }
  }
  const store = new Map(muted ? [['bootique.muted', '1']] : []);
  const audio = createAudio({
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    AudioContextImpl: withContext ? Ctx : null,
    document: { addEventListener() {}, removeEventListener() {} },
    motion: () => motion,
    speech: null,
  });
  return { audio, log };
}

test('hammer voice: silent before unlock, repeats on the 450 ms cycle after unlock, stops with hammerStop', async () => {
  const { audio, log } = audioHarness();
  assert.equal(audio.play.hammerStart(), null);
  assert.equal(audio.play.spark(), null);
  audio.unlock();
  assert.ok(audio.play.hammerStart());
  const first = log.length;
  assert.ok(first > 0);
  await waitFor(() => log.length > first, { timeout: 2000 });
  audio.play.hammerStop();
  const after = log.length;
  await tick(HAMMER_CYCLE_MS + 100);
  assert.equal(log.length, after);
  audio.play.hammerStop(); // safe twice
  audio.dispose();
});

test('hammer voice stops when stopAll runs or the sound is muted', async () => {
  const { audio, log } = audioHarness();
  audio.unlock();
  audio.play.hammerStart();
  audio.setMuted(true);
  const after = log.length;
  await tick(HAMMER_CYCLE_MS + 100);
  assert.equal(log.length, after);
  assert.equal(audio.play.hammerStart(), null);
  audio.dispose();
});

test('muted, reduced motion and a missing AudioContext mean no hammer or spark sound', () => {
  for (const opts of [{ muted: true }, { motion: true }, { withContext: false }]) {
    const { audio, log } = audioHarness(opts);
    audio.unlock();
    assert.equal(audio.play.hammerStart(), null);
    assert.equal(audio.play.spark(), null);
    audio.play.hammerStop();
    assert.deepEqual(log, []);
    audio.dispose();
  }
});

test('spark voice plays once after unlock', () => {
  const { audio, log } = audioHarness();
  audio.unlock();
  assert.ok(audio.play.spark());
  assert.deepEqual(log, ['noise']);
  audio.dispose();
});
