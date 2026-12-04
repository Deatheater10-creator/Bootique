import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { swapPage } from '../../src/lib/page-scope.js';
import { FADE_CLASS, FADE_MS } from '../../src/lib/page-transition.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => { env.teardown(); });

function fakeTimers() {
  let now = 0, id = 0;
  const jobs = new Map();
  return {
    setTimer(fn, ms) { jobs.set(++id, { fn, at: now + ms }); return id; },
    clearTimer(i) { jobs.delete(i); },
    advance(ms) {
      now += ms;
      for (const [i, j] of [...jobs]) if (j.at <= now) { jobs.delete(i); j.fn(); }
    },
    size: () => jobs.size,
  };
}

function page(counter) {
  const el = env.document.createElement('div');
  el.classList.add('page-view');
  el.dispose = () => { counter.n += 1; };
  return el;
}

test('fade class is added, then removed after 300 ms', () => {
  const t = fakeTimers();
  const main = env.document.createElement('main');
  const p = page({ n: 0 });
  swapPage(main, null, p, { ...t, isReduced: () => false });
  assert.equal(FADE_MS, 300);
  assert.ok(p.classList.contains(FADE_CLASS));
  t.advance(299);
  assert.ok(p.classList.contains(FADE_CLASS));
  t.advance(1);
  assert.ok(!p.classList.contains(FADE_CLASS));
});

test('reduced motion adds no class and no timer', () => {
  const t = fakeTimers();
  const main = env.document.createElement('main');
  const p = page({ n: 0 });
  swapPage(main, null, p, { ...t, isReduced: () => true });
  assert.ok(!p.classList.contains(FADE_CLASS));
  assert.equal(t.size(), 0);
});

test('old page is disposed exactly once', () => {
  const t = fakeTimers();
  const main = env.document.createElement('main');
  const c = { n: 0 };
  const a = page(c), b = page({ n: 0 });
  swapPage(main, null, a, { ...t, isReduced: () => false });
  swapPage(main, a, b, { ...t, isReduced: () => false });
  t.advance(1000);
  assert.equal(c.n, 1);
});

test('second navigation during the fade leaves one page and no stuck class', () => {
  const t = fakeTimers();
  const o = { ...t, isReduced: () => false };
  const main = env.document.createElement('main');
  const a = page({ n: 0 }), b = page({ n: 0 }), c = page({ n: 0 });
  swapPage(main, null, a, o);
  t.advance(100);
  swapPage(main, a, b, o);
  t.advance(100);
  swapPage(main, b, c, o);
  assert.equal(main.children.length, 1);
  assert.equal(main.firstElementChild, c);
  assert.ok(!a.classList.contains(FADE_CLASS));
  assert.ok(!b.classList.contains(FADE_CLASS));
  t.advance(300);
  assert.ok(!c.classList.contains(FADE_CLASS));
  assert.equal(t.size(), 0);
});

test('CSS fade is opacity only and disabled under reduced motion', () => {
  const css = readFileSync(new URL('../../src/styles/animations.css', import.meta.url), 'utf8');
  const kf = css.slice(css.indexOf('@keyframes pageFadeIn'), css.indexOf('}', css.indexOf('to ')) + 1);
  assert.ok(!kf.includes('transform'));
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{\s*\.page-view\.page-fading\s*\{\s*animation: none/);
});
