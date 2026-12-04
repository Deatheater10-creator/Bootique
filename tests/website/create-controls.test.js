import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { wipeIn, WIPE_CLASS, WIPE_MS } from '../../src/pages/create/step-wipe.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => env.teardown());

const css = readFileSync(new URL('../../src/styles/create-controls.css', import.meta.url), 'utf8');

function fakeTimers() {
  const list = [];
  return {
    list,
    setTimer: (fn, ms) => { list.push({ fn, ms, cleared: false }); return list.length - 1; },
    clearTimer: (id) => { if (list[id]) list[id].cleared = true; },
    fire: () => list.forEach((t) => { if (!t.cleared) { t.cleared = true; t.fn(); } }),
  };
}

test('wipeIn adds its class, content is present at once, class is removed after about 700 ms', () => {
  const host = document.createElement('div');
  const child = document.createElement('p');
  host.append(child);
  const timers = fakeTimers();
  wipeIn(host, { isReduced: () => false, ...timers });
  assert.ok(host.classList.contains(WIPE_CLASS));
  assert.equal(host.firstChild, child);
  assert.equal(timers.list.length, 1);
  assert.equal(timers.list[0].ms, WIPE_MS);
  assert.ok(WIPE_MS >= 600 && WIPE_MS <= 800);
  timers.fire();
  assert.equal(host.classList.contains(WIPE_CLASS), false);
});

test('wipeIn also ends on animationend and can be cancelled', () => {
  const host = document.createElement('div');
  const timers = fakeTimers();
  wipeIn(host, { isReduced: () => false, ...timers });
  host.dispatchEvent(new window.Event('animationend'));
  assert.equal(host.classList.contains(WIPE_CLASS), false);
  assert.equal(timers.list[0].cleared, true);
  const cancel = wipeIn(host, { isReduced: () => false, ...fakeTimers() });
  cancel();
  assert.equal(host.classList.contains(WIPE_CLASS), false);
});

test('wipeIn does nothing under reduced motion', () => {
  const host = document.createElement('div');
  const timers = fakeTimers();
  wipeIn(host, { isReduced: () => true, ...timers });
  assert.equal(host.classList.contains(WIPE_CLASS), false);
  assert.equal(timers.list.length, 0);
});

test('text fields are smoked glass with a candle caret and focus glow', () => {
  assert.match(css, /\.wish-input[\s\S]*?backdrop-filter:\s*blur\(/);
  assert.match(css, /-webkit-backdrop-filter:\s*blur\(/);
  assert.match(css, /caret-color:\s*var\(--cc-candle\)/);
  assert.match(css, /:focus\s*\{[^}]*outline:[^}]*box-shadow:/);
  assert.match(css, /::placeholder\s*\{[^}]*animation:\s*cc-breathe/);
});

test('buttons have gradients, inset shadows, hover and active rules', () => {
  assert.match(css, /\.version-btn[\s\S]*?background:[\s\S]*?linear-gradient/);
  assert.match(css, /radial-gradient\(ellipse at 50% 55%/);
  assert.match(css, /box-shadow:[^;]*inset /);
  assert.match(css, /:not\(:disabled\):hover/);
  assert.match(css, /:not\(:disabled\):active[\s\S]*?translateY\(2px\)/);
  assert.match(css, /:disabled\s*\{/);
  assert.match(css, /button, a\[role='button'\]\):focus-visible/);
});

test('reduced-motion block turns off the placeholder breathing and the wipe', () => {
  const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(block, /::placeholder[\s\S]*?animation:\s*none/);
  assert.match(block, /\.step-wipe\s*\{[^}]*animation:\s*none/);
  assert.match(block, /mask-image:\s*none/);
});

test('the wipe uses a noise mask with a webkit prefix and is imported by main.js', () => {
  assert.match(css, /feTurbulence/);
  assert.match(css, /-webkit-mask-image:/);
  const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
  assert.equal(main.split("'./styles/create-controls.css'").length - 1, 1);
});
