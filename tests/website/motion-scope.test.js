import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from '../helpers/dom.mjs';
import { reducedMotion, onMotionChange } from '../../src/lib/motion.js';
import { readFileSync } from 'node:fs';
import { createScope, swapPage } from '../../src/lib/page-scope.js';

const Q = '(prefers-reduced-motion: reduce)';
let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => { env.teardown(); });

test('reducedMotion reads matchMedia at call time', () => {
  assert.equal(reducedMotion(), false);
  env.setMedia(Q, true);
  assert.equal(reducedMotion(), true);
  env.setMedia(Q, false);
  assert.equal(reducedMotion(), false);
});

test('reducedMotion is false when matchMedia is missing', () => {
  delete globalThis.matchMedia;
  assert.equal(reducedMotion(), false);
  assert.equal(typeof onMotionChange(() => {}), 'function');
});

test('onMotionChange notifies and unsubscribes', () => {
  const seen = [];
  const off = onMotionChange((v) => seen.push(v));
  env.setMedia(Q, true);
  off();
  env.setMedia(Q, false);
  assert.deepEqual(seen, [true]);
  assert.equal(env.listenerCount(Q), 0);
});

test('scope runs cleanups once, in reverse, and survives a throw', () => {
  const order = [];
  const scope = createScope();
  scope.add(() => order.push('a'));
  scope.add(() => { throw new Error('boom'); });
  scope.add(() => order.push('c'));
  scope.dispose();
  scope.dispose();
  assert.deepEqual(order, ['c', 'a']);
});

test('swapPage disposes the old page while mounted, then holds only the new page', () => {
  const main = env.document.createElement('main');
  const old = env.document.createElement('div');
  const next = env.document.createElement('div');
  main.appendChild(old);
  let calls = 0;
  let mounted = null;
  old.dispose = () => { calls += 1; mounted = main.contains(old); };
  const result = swapPage(main, old, next);
  assert.equal(calls, 1);
  assert.equal(mounted, true);
  assert.equal(result, next);
  assert.equal(main.children.length, 1);
  assert.equal(main.firstElementChild, next);
});

test('swapPage still swaps when dispose throws', () => {
  const main = env.document.createElement('main');
  const old = env.document.createElement('div');
  const next = env.document.createElement('div');
  main.appendChild(old);
  old.dispose = () => { throw new Error('boom'); };
  assert.equal(swapPage(main, old, next), next);
  assert.equal(main.firstElementChild, next);
  assert.equal(main.children.length, 1);
});

test('swapPage works without an old page', () => {
  const main = env.document.createElement('main');
  const next = env.document.createElement('div');
  assert.equal(swapPage(main, null, next), next);
  assert.equal(main.firstElementChild, next);
});

test('main.js router uses swapPage (static check)', () => {
  const src = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
  assert.match(src, /import\s*\{[^}]*\bswapPage\b[^}]*\}\s*from\s*'\.\/lib\/page-scope\.js'/);
  const fn = src.slice(src.indexOf('function _navigate'));
  assert.ok(fn.includes('swapPage(main, currentPage, pageEl)'));
});
