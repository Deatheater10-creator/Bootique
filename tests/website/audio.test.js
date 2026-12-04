import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../../src/lib/audio.js';

// Minimal fake document: records capture listeners.
function fakeDoc() {
  const map = new Map();
  return {
    map,
    addEventListener(type, fn, cap) { map.set(type, { fn, cap }); },
    removeEventListener(type, fn) { if (map.get(type)?.fn === fn) map.delete(type); },
    fire(type) { map.get(type)?.fn(); },
  };
}

function makeCtx() {
  const log = { oscillators: 0, sources: 0, stops: 0, gains: [] };
  class Ctx {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = 'suspended';
      this.destination = {};
      log.created = (log.created ?? 0) + 1;
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createGain() {
      const g = { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} };
      log.gains.push(g);
      return g;
    }
    createOscillator() {
      log.oscillators++;
      return { type: '', frequency: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, start() {}, stop() { log.stops++; } };
    }
    createBuffer(_c, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() {
      log.sources++;
      return { connect() {}, start() {}, stop() { log.stops++; } };
    }
  }
  return { Ctx, log };
}

function memStorage(initial) {
  const m = new Map(initial ? [['bootique.muted', initial]] : []);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
}

const made = [];
function build(over = {}) {
  const doc = fakeDoc();
  const { Ctx, log } = makeCtx();
  const a = createAudio({
    storage: memStorage(), AudioContextImpl: Ctx, document: doc,
    motion: () => false, speech: null, ...over,
  });
  made.push(a);
  return { a, doc, log };
}
afterEach(() => { while (made.length) made.pop().dispose(); });

test('nothing plays before the first click', () => {
  const { a, log } = build();
  assert.equal(a.play.click(), null);
  assert.equal(log.oscillators, 0);
  assert.equal(log.created, undefined);
});

test('first pointerdown or keydown unlocks and removes the listener', () => {
  const { a, doc, log } = build();
  assert.equal(doc.map.get('pointerdown').cap, true);
  doc.fire('keydown');
  assert.equal(doc.map.size, 0);
  assert.ok(a.play.click());
  assert.equal(log.oscillators, 1);
});

test('muting stops active voices and blocks new ones; unmuting allows them again', () => {
  const { a, doc, log } = build();
  doc.fire('pointerdown');
  a.play.click();
  const stopsBefore = log.stops;
  let cancelled = 0;
  const b = build({ speech: { cancel() { cancelled++; } } });
  b.doc.fire('pointerdown');
  b.a.play.sting();
  b.a.setMuted(true);
  assert.ok(b.log.stops > 0);
  assert.equal(cancelled, 1);
  assert.equal(b.a.play.click(), null);
  assert.equal(b.log.gains[0].gain.value, 0);
  b.a.setMuted(false);
  assert.ok(b.a.play.click());
  assert.equal(b.log.gains[0].gain.value, 1);
  assert.ok(stopsBefore >= 0);
});

test('mute state is stored and restored from storage', () => {
  const storage = memStorage();
  const { a } = build({ storage });
  a.setMuted(true);
  assert.equal(storage.getItem('bootique.muted'), '1');
  const again = build({ storage });
  assert.equal(again.a.isMuted(), true);
  again.a.toggle();
  assert.equal(storage.getItem('bootique.muted'), '0');
});

test('storage that throws means not muted and state stays in memory', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const { a } = build({ storage: bad });
  assert.equal(a.isMuted(), false);
  a.setMuted(true);
  assert.equal(a.isMuted(), true);
});

test('missing AudioContext never throws and plays nothing', () => {
  const { a, doc } = build({ AudioContextImpl: null });
  doc.fire('pointerdown');
  assert.equal(a.play.click(), null);
  assert.equal(a.play.sting(), null);
  a.setMuted(true);
  a.stopAll();
});

test('sting is silent under reduced motion while click plays', () => {
  const { a, doc } = build({ motion: () => true });
  doc.fire('pointerdown');
  assert.equal(a.play.sting(), null);
  assert.ok(a.play.click());
});

test('sting plays when motion is allowed', () => {
  const { a, doc } = build();
  doc.fire('pointerdown');
  assert.ok(a.play.sting());
});

test('onChange fires on change and unsubscribes', () => {
  const { a } = build();
  const seen = [];
  const off = a.onChange((m) => seen.push(m));
  a.setMuted(true);
  a.setMuted(true);
  a.toggle();
  off();
  a.toggle();
  assert.deepEqual(seen, [true, false]);
});

test('dispose removes the unlock listener', () => {
  const { a, doc } = build();
  a.dispose();
  assert.equal(doc.map.size, 0);
});

for (const name of ['creak', 'boing']) {
  test(`${name}: silent before unlock`, () => {
    const { a, log } = build();
    assert.equal(a.play[name](), null);
    assert.equal(log.oscillators, 0);
  });

  test(`${name}: silent when muted`, () => {
    const { a, doc, log } = build();
    doc.fire('pointerdown');
    a.setMuted(true);
    assert.equal(a.play[name](), null);
    assert.equal(log.oscillators, 0);
  });

  test(`${name}: silent without AudioContext`, () => {
    const { a, doc } = build({ AudioContextImpl: null });
    doc.fire('pointerdown');
    assert.equal(a.play[name](), null);
  });

  test(`${name}: silent under reduced motion`, () => {
    const { a, doc, log } = build({ motion: () => true });
    doc.fire('pointerdown');
    assert.equal(a.play[name](), null);
    assert.equal(log.oscillators, 0);
  });

  test(`${name}: plays after unlock`, () => {
    const { a, doc, log } = build();
    doc.fire('pointerdown');
    assert.ok(a.play[name]());
    assert.equal(log.oscillators, 1);
  });
}
