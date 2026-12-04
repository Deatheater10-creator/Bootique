/**
 * Audio_Engine: every sound is synthesised with the Web Audio API, no audio files.
 * Silent until the first pointerdown/keydown, and while muted. Mute state lives in
 * sessionStorage['bootique.muted'] with an in-memory fallback.
 *
 * Extension points: add a voice with `defineVoice(name, build, { motionSensitive })`.
 * `build(ctx, out)` creates nodes connected to `out` and returns { stop() }.
 * Later tasks add creak, pencil, hammer, spark and speak this way.
 */
import { reducedMotion } from './motion.js';

const KEY = 'bootique.muted';
const STING_MAX_GAIN = 0.35;

function defaultStorage() {
  try { return globalThis.sessionStorage ?? null; } catch { return null; }
}

function defaultContextClass() {
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

function noiseBuffer(ctx, seconds) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Built-in voices. */
const clickVoice = (ctx, out) => {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 900;
  gain.gain.setValueAtTime(0.2, t);
  gain.gain.linearRampToValueAtTime(0, t + 0.015);
  osc.connect(gain);
  gain.connect(out);
  osc.start(t);
  osc.stop(t + 0.015);
  return { stop: () => osc.stop() };
};

const stingVoice = (ctx, out) => {
  const t = ctx.currentTime;
  const dur = 0.4;
  const peak = Math.min(0.3, STING_MAX_GAIN);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(Math.min(peak, STING_MAX_GAIN), t);
  gain.gain.linearRampToValueAtTime(0, t + dur);
  gain.connect(out);
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = 70;
  osc.connect(gain);
  osc.start(t);
  osc.stop(t + dur);
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, dur);
  noise.connect(gain);
  noise.start(t);
  noise.stop(t + dur);
  return { stop: () => { osc.stop(); noise.stop(); } };
};

/** Door creak: a slow sawtooth with a wavering pitch. */
const creakVoice = (ctx, out) => {
  const t = ctx.currentTime;
  const dur = 1.2;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.12, t + 0.15);
  gain.gain.linearRampToValueAtTime(0, t + dur);
  gain.connect(out);
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(110, t);
  osc.frequency.linearRampToValueAtTime(180, t + dur * 0.4);
  osc.frequency.linearRampToValueAtTime(95, t + dur);
  osc.connect(gain);
  osc.start(t);
  osc.stop(t + dur);
  return { stop: () => osc.stop() };
};

/** Spring boing: a sine that sweeps up then wobbles down. */
const boingVoice = (ctx, out) => {
  const t = ctx.currentTime;
  const dur = 0.45;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.2, t);
  gain.gain.linearRampToValueAtTime(0, t + dur);
  gain.connect(out);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(200, t);
  osc.frequency.linearRampToValueAtTime(520, t + 0.1);
  osc.frequency.linearRampToValueAtTime(260, t + dur);
  osc.connect(gain);
  osc.start(t);
  osc.stop(t + dur);
  return { stop: () => osc.stop() };
};

/** Pencil scratch: looped noise through a band-pass filter, gated by a fast LFO. Runs until stopped. */
const pencilVoice = (ctx, out) => {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 1);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 3200;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  const lfo = ctx.createOscillator();
  lfo.type = 'square';
  lfo.frequency.value = 7;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.04;
  lfo.connect(lfoGain);
  lfoGain.connect(gain.gain);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  src.start();
  lfo.start();
  return { stop: () => { try { src.stop(); } finally { lfo.stop(); } } };
};

/** One hammer blow: a short noise burst plus a sine falling from 180 Hz to 60 Hz. */
function hammerHit(ctx, out) {
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.18, t);
  gain.gain.linearRampToValueAtTime(0, t + 0.12);
  gain.connect(out);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, t);
  osc.frequency.linearRampToValueAtTime(60, t + 0.12);
  osc.connect(gain);
  osc.start(t);
  osc.stop(t + 0.12);
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, 0.03);
  noise.connect(gain);
  noise.start(t);
  noise.stop(t + 0.03);
}

const HAMMER_CYCLE_MS = 450;

/** Hammer: a blow now and then one every 450 ms until stopped. */
const hammerVoice = (ctx, out) => {
  hammerHit(ctx, out);
  const id = setInterval(() => { try { hammerHit(ctx, out); } catch { /* ignore */ } }, HAMMER_CYCLE_MS);
  return { stop: () => clearInterval(id) };
};

/** Spark: 40 ms of noise at random gain. */
const sparkVoice = (ctx, out) => {
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.03 + Math.random() * 0.05, t);
  gain.gain.linearRampToValueAtTime(0, t + 0.04);
  gain.connect(out);
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, 0.04);
  noise.connect(gain);
  noise.start(t);
  noise.stop(t + 0.04);
  return { stop: () => noise.stop() };
};

/**
 * @param {object} [deps]
 * @param {Storage|null} [deps.storage]
 * @param {Function|null} [deps.AudioContextImpl]
 * @param {Document|null} [deps.document]
 * @param {Function|{reducedMotion:Function}} [deps.motion]
 * @param {{cancel?:Function}|null} [deps.speech]
 * @param {Function|null} [deps.SpeechSynthesisUtterance]
 * @param {Function} [deps.setTimeout]
 */
export function createAudio(deps = {}) {
  const storage = 'storage' in deps ? deps.storage : defaultStorage();
  const Ctor = 'AudioContextImpl' in deps ? deps.AudioContextImpl : defaultContextClass();
  const doc = 'document' in deps ? deps.document : (globalThis.document ?? null);
  const motion = deps.motion ?? reducedMotion;
  const isReduced = () => {
    try { return Boolean(typeof motion === 'function' ? motion() : motion.reducedMotion()); }
    catch { return false; }
  };
  const getSpeech = () => ('speech' in deps ? deps.speech : globalThis.speechSynthesis) ?? null;

  let muted = false;
  try { muted = storage?.getItem(KEY) === '1'; } catch { muted = false; }

  let ctx = null;
  let master = null;
  let unlocked = false;
  const active = new Set();
  const listeners = new Set();
  const voices = new Map();

  function persist() {
    try { storage?.setItem(KEY, muted ? '1' : '0'); } catch { /* memory only */ }
  }

  function applyMasterGain() {
    try { if (master) master.gain.value = muted ? 0 : 1; } catch { /* ignore */ }
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    removeUnlockListeners();
    if (typeof Ctor !== 'function') return;
    try {
      ctx = new Ctor();
      master = ctx.createGain();
      master.connect(ctx.destination);
      applyMasterGain();
      if (ctx.state === 'suspended') ctx.resume?.()?.catch?.(() => {});
    } catch {
      ctx = null;
      master = null;
    }
  }

  const events = ['pointerdown', 'keydown'];
  function removeUnlockListeners() {
    if (!doc) return;
    for (const type of events) {
      try { doc.removeEventListener(type, unlock, true); } catch { /* ignore */ }
    }
  }
  if (doc && !unlocked) {
    for (const type of events) doc.addEventListener(type, unlock, true);
  }

  function stopAll() {
    for (const handle of [...active]) {
      try { handle.stop?.(); } catch { /* ignore */ }
    }
    active.clear();
  }

  function setMuted(value) {
    const next = Boolean(value);
    const changed = next !== muted;
    muted = next;
    persist();
    applyMasterGain();
    if (muted) {
      stopAll();
      try { getSpeech()?.cancel?.(); } catch { /* ignore */ }
    }
    if (changed) for (const cb of [...listeners]) { try { cb(muted); } catch { /* ignore */ } }
  }

  function defineVoice(name, build, { motionSensitive = false } = {}) {
    voices.set(name, { build, motionSensitive });
  }

  /** Runs a voice if sound is allowed; returns its handle or null. */
  function playVoice(name) {
    const voice = voices.get(name);
    if (!voice || !unlocked || muted || !ctx || !master) return null;
    if (voice.motionSensitive && isReduced()) return null;
    try {
      const handle = voice.build(ctx, master) ?? null;
      if (handle) active.add(handle);
      return handle;
    } catch {
      return null;
    }
  }

  defineVoice('click', clickVoice);
  defineVoice('sting', stingVoice, { motionSensitive: true });

  defineVoice('creak', creakVoice, { motionSensitive: true });
  defineVoice('boing', boingVoice, { motionSensitive: true });

  defineVoice('pencil', pencilVoice, { motionSensitive: true });

  let pencilHandle = null;
  function pencilStart() {
    if (pencilHandle && active.has(pencilHandle)) return pencilHandle;
    pencilHandle = playVoice('pencil');
    return pencilHandle;
  }
  function pencilStop() {
    const handle = pencilHandle;
    pencilHandle = null;
    if (!handle) return;
    active.delete(handle);
    try { handle.stop?.(); } catch { /* ignore */ }
  }

  defineVoice('hammer', hammerVoice, { motionSensitive: true });
  defineVoice('spark', sparkVoice, { motionSensitive: true });

  let hammerHandle = null;
  function hammerStart() {
    if (hammerHandle && active.has(hammerHandle)) return hammerHandle;
    hammerHandle = playVoice('hammer');
    return hammerHandle;
  }
  function hammerStop() {
    const handle = hammerHandle;
    hammerHandle = null;
    if (!handle) return;
    active.delete(handle);
    try { handle.stop?.(); } catch { /* ignore */ }
  }

  const getUtteranceClass = () => ('SpeechSynthesisUtterance' in deps
    ? deps.SpeechSynthesisUtterance : globalThis.SpeechSynthesisUtterance) ?? null;
  const timer = (fn, ms) => ('setTimeout' in deps ? deps.setTimeout : globalThis.setTimeout)(fn, ms);
  const clearTimer = (id) => {
    try { ('clearTimeout' in deps ? deps.clearTimeout : globalThis.clearTimeout)?.(id); } catch { /* ignore */ }
  };

  function pickJapaneseVoice(synth) {
    let list = [];
    try { list = Array.from(synth.getVoices?.() ?? []); } catch { return null; }
    const ja = list.filter((v) => /^ja\b/i.test(String(v?.lang ?? '').replace('_', '-')));
    return ja.find((v) => /^ja-jp$/i.test(String(v.lang).replace('_', '-'))) ?? ja[0] ?? null;
  }

  /** Waits for one `voiceschanged` event or 1 s, whichever comes first. */
  function waitForVoices(synth) {
    return new Promise((resolve) => {
      let done = false;
      let id = null;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimer(id);
        try { synth.removeEventListener?.('voiceschanged', finish); } catch { /* ignore */ }
        resolve();
      };
      try {
        synth.addEventListener?.('voiceschanged', finish);
        id = timer(finish, 1000);
      } catch { finish(); }
    });
  }

  /** Speaks `text` in Japanese. Resolves true only when speak() was actually called. */
  async function speak(text, opts = {}) {
    try {
      const synth = getSpeech();
      const Utterance = getUtteranceClass();
      if (!synth || typeof Utterance !== 'function' || muted || !text) return false;
      let voice = pickJapaneseVoice(synth);
      if (!voice) {
        await waitForVoices(synth);
        if (muted) return false;
        voice = pickJapaneseVoice(synth);
      }
      if (!voice) return false;
      const utterance = new Utterance(String(text));
      utterance.voice = voice;
      utterance.lang = 'ja-JP';
      utterance.pitch = opts.pitch ?? 1.6;
      utterance.rate = opts.rate ?? 1.1;
      utterance.volume = opts.volume ?? 1;
      synth.cancel?.();
      synth.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  const play = {
    pencilStart,
    pencilStop,
    hammerStart,
    hammerStop,
    spark: () => playVoice('spark'),
    click: () => playVoice('click'),
    sting: () => playVoice('sting'),
    creak: () => playVoice('creak'),
    boing: () => playVoice('boing'),
  };

  return {
    unlock,
    isMuted: () => muted,
    setMuted,
    toggle() { setMuted(!muted); return muted; },
    onChange(cb) {
      listeners.add(cb);
      return () => { listeners.delete(cb); };
    },
    stopAll,
    play,
    speak,
    defineVoice,
    /** Voice runner for voices added with defineVoice. */
    playVoice,
    /** Removes the unlock listener and stops everything. */
    dispose() {
      removeUnlockListeners();
      stopAll();
      listeners.clear();
    },
  };
}

export const audio = createAudio();
