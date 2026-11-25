import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import gsap from 'gsap';
import { setupDom } from './helpers/dom.mjs';
import { applyCostumeMotion } from '../src/engine/motion.js';

const Q = '(prefers-reduced-motion: reduce)';
let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => { env.teardown(); });

function stage() {
  const s = document.createElement('div');
  s.innerHTML = '<div class="costume-layer" data-item="a" data-animation="sway"></div>' +
    '<div class="costume-layer" data-item="b" data-animation="shimmer"></div>' +
    '<div class="costume-layer" data-item="c" data-animation="flow" data-rigid="true"></div>';
  return s;
}
const tweened = (s) => [...s.querySelectorAll('.costume-layer')].flatMap(el => gsap.getTweensOf(el));

test('reduced preference at start starts no tweens', () => {
  env.setMedia(Q, true);
  const s = stage();
  const m = applyCostumeMotion(s);
  assert.equal(m.active, false);
  assert.equal(tweened(s).length, 0);
  m.destroy();
});

test('preference changes start and stop tweens live', () => {
  env.setMedia(Q, true);
  const s = stage();
  const m = applyCostumeMotion(s);
  env.setMedia(Q, false);
  assert.equal(m.active, true);
  assert.equal(tweened(s).length, 2);
  env.setMedia(Q, true);
  assert.equal(m.active, false);
  assert.equal(tweened(s).length, 0);
  m.destroy();
});

test('destroy removes the listener and is idempotent', () => {
  const m = applyCostumeMotion(stage());
  assert.equal(env.listenerCount(Q), 1);
  m.destroy();
  assert.equal(env.listenerCount(Q), 0);
  assert.doesNotThrow(() => m.destroy());
  env.setMedia(Q, false);
  assert.equal(m.active, false);
});

test('missing matchMedia does not throw and animates', () => {
  delete globalThis.matchMedia;
  const s = stage();
  let m;
  assert.doesNotThrow(() => { m = applyCostumeMotion(s); });
  assert.equal(m.active, true);
  m.destroy();
});

test('opts.reduced=true is fixed and does not subscribe', () => {
  const s = stage();
  const m = applyCostumeMotion(s, { reduced: true });
  assert.equal(m.active, false);
  assert.equal(env.listenerCount(Q), 0);
  env.setMedia(Q, false);
  assert.equal(tweened(s).length, 0);
  m.destroy();
});
