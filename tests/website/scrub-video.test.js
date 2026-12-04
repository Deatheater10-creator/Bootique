import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom, pointer } from '../helpers/dom.mjs';
import { dxToTime, stepTime, attachTurnControl } from '../../src/lib/scrub-video.js';

const REDUCE = '(prefers-reduced-motion: reduce)';
let env;

beforeEach(() => {
  env = setupDom();
  mock.timers.enable({ apis: ['setTimeout'] });
});
afterEach(() => {
  mock.timers.reset();
  env.teardown();
});

function setup({ duration = 12, reduce = false, rejectPlay = false } = {}) {
  if (reduce) env.setMedia(REDUCE, true);
  const el = document.createElement('div');
  document.body.append(el);
  el.getBoundingClientRect = () => ({ width: 200, height: 100, left: 0, top: 0 });
  const video = {
    currentTime: 5, duration, plays: 0, pauses: 0, loads: 0,
    play() { this.plays++; return rejectPlay ? Promise.reject(new Error('blocked')) : Promise.resolve(); },
    pause() { this.pauses++; },
    load() { this.loads++; },
  };
  const dispose = attachTurnControl(el, video, { steps: 12 });
  return { el, video, dispose };
}

const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

test('dxToTime stays in [0, duration), wraps, and is monotonic in dx', () => {
  for (const dx of [-1000, -200, -1, 0, 1, 50, 199.99, 200, 1234]) {
    const t = dxToTime({ startTime: 3, dx, width: 200, duration: 12 });
    assert.ok(t >= 0 && t < 12, `dx ${dx} -> ${t}`);
  }
  assert.equal(dxToTime({ startTime: 0, dx: 200, width: 200, duration: 12 }), 0);
  assert.equal(dxToTime({ startTime: 0, dx: -1e-12, width: 200, duration: 12 }) < 12, true);
  let prev = -1;
  for (let dx = 0; dx < 200; dx += 10) {
    const t = dxToTime({ startTime: 0, dx, width: 200, duration: 12 });
    assert.ok(t > prev);
    prev = t;
  }
  assert.equal(dxToTime({ startTime: 0, dx: 100, width: 200, duration: 12 }), 6);
});

test('dxToTime returns 0 for a bad duration or width', () => {
  for (const bad of [0, -1, NaN, Infinity, undefined]) {
    assert.equal(dxToTime({ startTime: 1, dx: 5, width: 100, duration: bad }), 0);
    assert.equal(dxToTime({ startTime: 1, dx: 5, width: bad, duration: 10 }), 0);
  }
});

test('stepTime: 12 right presses return to start and visit 12 distinct times; left undoes right', () => {
  let time = 2;
  for (let i = 0; i < 12; i++) time = stepTime({ time, direction: 1, duration: 12 });
  assert.ok(Math.abs(time - 2) < 1e-9);
  const times = new Set();
  let x = 0;
  for (let i = 0; i < 12; i++) { times.add(Math.round(x * 1e6)); x = stepTime({ time: x, direction: 1, duration: 12 }); }
  assert.equal(times.size, 12);
  assert.ok(Math.abs(stepTime({ time: stepTime({ time: 4, direction: 1, duration: 12 }), direction: -1, duration: 12 }) - 4) < 1e-9);
  assert.equal(stepTime({ time: 0, direction: -1, duration: 12 }), 11);
});

test('attach sets accessibility attributes and touch-action', () => {
  const { el } = setup();
  assert.equal(el.getAttribute('tabindex'), '0');
  assert.equal(el.getAttribute('role'), 'group');
  assert.ok(el.getAttribute('aria-label').length > 0);
  assert.equal(el.style.touchAction, 'pan-y');
});

test('drag changes currentTime (right increases) and release resumes play', () => {
  const { el, video } = setup();
  el.dispatchEvent(pointer('pointerdown', { clientX: 100 }));
  assert.equal(video.pauses, 1);
  el.dispatchEvent(pointer('pointermove', { clientX: 150 }));
  assert.equal(video.currentTime, 5 + 3);
  el.dispatchEvent(pointer('pointermove', { clientX: 0 }));
  assert.equal(video.currentTime, 5 - 6 + 12);
  el.dispatchEvent(pointer('pointerup', { clientX: 0 }));
  assert.equal(video.plays, 1);
});

test('pointercancel resumes play and a rejected play is swallowed', async () => {
  const { el, video } = setup({ rejectPlay: true });
  el.dispatchEvent(pointer('pointerdown', { clientX: 10 }));
  el.dispatchEvent(pointer('pointercancel', { clientX: 10 }));
  await Promise.resolve();
  assert.equal(video.plays, 1);
});

test('arrow keys step, and play resumes 1.2 s after the last key', () => {
  const { el, video } = setup();
  key(el, 'ArrowRight');
  assert.equal(video.currentTime, 6);
  mock.timers.tick(1000);
  key(el, 'ArrowLeft');
  assert.equal(video.currentTime, 5);
  mock.timers.tick(1100);
  assert.equal(video.plays, 0);
  mock.timers.tick(100);
  assert.equal(video.plays, 1);
  key(el, 'a');
  assert.equal(video.currentTime, 5);
});

test('reduced motion: starts paused at frame 0, never calls play, stays scrubbable', () => {
  const { el, video } = setup({ reduce: true });
  assert.equal(video.currentTime, 0);
  assert.ok(video.pauses >= 1);
  key(el, 'ArrowRight');
  assert.equal(video.currentTime, 1);
  mock.timers.tick(5000);
  el.dispatchEvent(pointer('pointerdown', { clientX: 0 }));
  el.dispatchEvent(pointer('pointermove', { clientX: 100 }));
  assert.equal(video.currentTime, 7);
  el.dispatchEvent(pointer('pointerup', { clientX: 100 }));
  assert.equal(video.plays, 0);
});

test('video without duration: no NaN, no throw', () => {
  const { el, video } = setup({ duration: NaN });
  video.currentTime = 0;
  el.dispatchEvent(pointer('pointerdown', { clientX: 0 }));
  el.dispatchEvent(pointer('pointermove', { clientX: 50 }));
  el.dispatchEvent(pointer('pointerup', { clientX: 50 }));
  key(el, 'ArrowRight');
  assert.equal(video.currentTime, 0);
  assert.ok(!Number.isNaN(video.currentTime));
});

test('dispose removes listeners and the resume timer', () => {
  const { el, video, dispose } = setup();
  key(el, 'ArrowRight');
  dispose();
  mock.timers.tick(5000);
  assert.equal(video.plays, 0);
  const t = video.currentTime;
  key(el, 'ArrowRight');
  el.dispatchEvent(pointer('pointerdown', { clientX: 0 }));
  el.dispatchEvent(pointer('pointermove', { clientX: 100 }));
  assert.equal(video.currentTime, t);
  assert.equal(video.pauses, 1);
});
