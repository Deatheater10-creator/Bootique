import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../../src/lib/audio.js';

class Utt { constructor(text) { this.text = text; } }

function stubSynth(voices) {
  const s = {
    voices, spoken: [], cancels: 0, handlers: new Set(),
    getVoices: () => s.voices,
    addEventListener: (t, f) => { if (t === 'voiceschanged') s.handlers.add(f); },
    removeEventListener: (t, f) => { s.handlers.delete(f); },
    cancel: () => { s.cancels++; },
    speak: (u) => { s.spoken.push(u); },
  };
  return s;
}

function make(synth, over = {}) {
  const timers = [];
  const a = createAudio({
    storage: null, AudioContextImpl: null, document: null, motion: () => true,
    speech: synth, SpeechSynthesisUtterance: Utt,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
    ...over,
  });
  return { a, timers };
}

const JA = { lang: 'ja-JP', name: 'Kyoko' };
const EN = { lang: 'en-US', name: 'Sam' };

test('speaks once with a Japanese voice, also under reduced motion', async () => {
  const synth = stubSynth([EN, { lang: 'ja', name: 'generic' }, JA]);
  const { a } = make(synth);
  assert.equal(await a.speak('ごめんなさい'), true);
  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.cancels, 1);
  const u = synth.spoken[0];
  assert.equal(u.voice, JA);
  assert.equal(u.lang, 'ja-JP');
  assert.ok(u.pitch > 1);
});

test('waits for voiceschanged, then speaks', async () => {
  const synth = stubSynth([]);
  const { a } = make(synth);
  const p = a.speak('x');
  synth.voices = [JA];
  for (const f of [...synth.handlers]) f();
  assert.equal(await p, true);
  assert.equal(synth.spoken.length, 1);
});

test('no speech without a Japanese voice (timeout fires)', async () => {
  const synth = stubSynth([EN]);
  const { a, timers } = make(synth);
  const p = a.speak('x');
  timers[0]();
  assert.equal(await p, false);
  assert.equal(synth.spoken.length, 0);
});

test('no speech when muted or when speechSynthesis is missing', async () => {
  const synth = stubSynth([JA]);
  const { a } = make(synth);
  a.setMuted(true);
  assert.equal(await a.speak('x'), false);
  assert.equal(synth.spoken.length, 0);
  const none = make(null);
  assert.equal(await none.a.speak('x'), false);
});

test('muting cancels speech in progress', () => {
  const synth = stubSynth([JA]);
  const { a } = make(synth);
  a.setMuted(true);
  assert.equal(synth.cancels, 1);
});

test('a throwing stub does not break the flow', async () => {
  const synth = stubSynth([JA]);
  synth.speak = () => { throw new Error('boom'); };
  synth.cancel = () => { throw new Error('boom'); };
  const { a } = make(synth);
  assert.equal(await a.speak('x'), false);
  assert.doesNotThrow(() => a.setMuted(true));
  const bad = stubSynth([JA]);
  bad.getVoices = () => { throw new Error('boom'); };
  const m = make(bad);
  const p = m.a.speak('x');
  m.timers[0]();
  assert.equal(await p, false);
});
