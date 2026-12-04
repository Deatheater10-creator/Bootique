import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { createHomePage } from '../../src/pages/home.js';
import { t } from '../../src/content/copy.js';

const REDUCE = '(prefers-reduced-motion: reduce)';
let env;
let playCalls;
let pauseCalls;

beforeEach(() => {
  env = setupDom();
  mock.timers.enable({ apis: ['setTimeout'] });
  playCalls = 0;
  pauseCalls = 0;
  const proto = env.window.HTMLMediaElement.prototype;
  proto.play = function play() { playCalls += 1; return Promise.reject(new Error('refused')); };
  proto.pause = function pause() { pauseCalls += 1; };
  proto.load = function load() {};
});
afterEach(() => {
  mock.timers.reset();
  env.teardown();
});

function mount() {
  const page = createHomePage();
  document.body.append(page);
  return page;
}

test('hero words equal the original wording and the link goes to #/create', () => {
  const page = mount();
  const text = page.textContent.replace(/\s+/g, ' ');
  assert.equal(t('hero.label'), 'Halloween 2026 Collection');
  assert.equal(t('hero.headline.1'), 'Tonight, you');
  assert.equal(t('hero.headline.2'), 'become');
  assert.equal(t('hero.headline.3'), 'someone else.');
  assert.ok(t('hero.sub').startsWith('Pick a mood, set your taste or leave it to the spirits, and we will conjure'));
  assert.equal(t('hero.cta'), 'Conjure my outfit');
  for (const k of ['hero.label', 'hero.headline.1', 'hero.headline.2', 'hero.headline.3', 'hero.sub']) {
    assert.ok(text.includes(t(k)), k);
  }
  const link = page.querySelector('a.bt-hero-cta');
  assert.equal(link.getAttribute('href'), '#/create');
  assert.equal(link.textContent.trim(), 'Conjure my outfit');
  page.dispose();
});

test('video is a hidden, unfocusable background without a turn control', () => {
  const page = mount();
  const v = page.querySelector('video');
  assert.equal(v.getAttribute('aria-hidden'), 'true');
  assert.equal(v.getAttribute('tabindex'), '-1');
  assert.equal(v.getAttribute('poster'), '/showcase/o-algo.jpg');
  assert.equal(v.getAttribute('preload'), 'auto');
  for (const a of ['muted', 'loop', 'playsinline', 'autoplay']) assert.ok(v.hasAttribute(a), a);
  assert.equal(v.getAttribute('src'), '/showcase/o-algo.mp4');
  assert.equal(page.querySelector('.turn-control, [data-turn-control], [draggable="true"]'), null);
  page.dispose();
});

test('play() is called with and without reduced motion, and a rejection is swallowed', async () => {
  const a = mount();
  assert.equal(playCalls, 1);
  a.dispose();
  env.setMedia(REDUCE, true);
  const b = mount();
  assert.equal(playCalls, 2);
  await Promise.resolve();
  b.dispose();
});

test('a video error shows the dark background', () => {
  const page = mount();
  page.querySelector('video').dispatchEvent(new env.window.Event('error'));
  assert.ok(page.querySelector('.bt-hero').classList.contains('is-dark'));
  page.dispose();
});

test('a failing poster only removes the poster; the video stays and plays', () => {
  const probes = [];
  const realImage = globalThis.Image;
  globalThis.Image = function FakeImage() { probes.push(this); };
  try {
    const page = mount();
    assert.equal(probes.length, 1);
    probes[0].onerror();
    const v = page.querySelector('video');
    assert.ok(v && v.isConnected);
    assert.equal(v.hasAttribute('poster'), false);
    assert.ok(!page.querySelector('.bt-hero').classList.contains('is-dark'));
    assert.equal(playCalls, 1);
    page.dispose();
  } finally {
    globalThis.Image = realImage;
  }
});

test('Flash_Warning shows first, then fades after 5 s', () => {
  const page = mount();
  const w = page.querySelector('.bt-flash-warning');
  assert.equal(w.getAttribute('role'), 'status');
  assert.equal(w.textContent, t('hero.flashWarning'));
  mock.timers.tick(4999);
  assert.ok(page.querySelector('.bt-flash-warning'));
  assert.ok(!w.classList.contains('is-fading'));
  mock.timers.tick(1);
  assert.ok(w.classList.contains('is-fading'));
  mock.timers.tick(400);
  assert.equal(page.querySelector('.bt-flash-warning'), null);
  page.dispose();
});

test('Flash_Warning fades on the first click', () => {
  const page = mount();
  const w = page.querySelector('.bt-flash-warning');
  document.body.click();
  assert.ok(w.classList.contains('is-fading'));
  mock.timers.tick(400);
  assert.equal(page.querySelector('.bt-flash-warning'), null);
  page.dispose();
});

test('under reduced motion the Flash_Warning is removed without a fade class', () => {
  env.setMedia(REDUCE, true);
  const page = mount();
  const w = page.querySelector('.bt-flash-warning');
  assert.ok(w);
  document.body.click();
  assert.equal(page.querySelector('.bt-flash-warning'), null);
  assert.ok(!w.classList.contains('is-fading'));
  page.dispose();

  const again = mount();
  const w2 = again.querySelector('.bt-flash-warning');
  mock.timers.tick(5000);
  assert.equal(again.querySelector('.bt-flash-warning'), null);
  assert.ok(!w2.classList.contains('is-fading'));
  again.dispose();
});

test('footer shows the brand and the Tripo credit', () => {
  const page = mount();
  const f = page.querySelector('footer');
  assert.ok(f.textContent.includes('BOOtique'));
  assert.ok(f.textContent.includes('Showcase models made with Tripo Studio'));
  page.dispose();
});

test('dispose pauses the video, removes src and clears the timer and listener', () => {
  const page = mount();
  const v = page.querySelector('video');
  const w = page.querySelector('.bt-flash-warning');
  page.dispose();
  assert.ok(pauseCalls >= 1);
  assert.equal(v.hasAttribute('src'), false);
  document.body.click();
  mock.timers.tick(10000);
  assert.ok(!w.classList.contains('is-fading'));
  assert.ok(w.isConnected);
});

test('sections are in order: hero, gate, how it works, footer', () => {
  const page = mount();
  const kids = [...page.children];
  assert.deepEqual(kids.map((k) => k.tagName), ['SECTION', 'SECTION', 'SECTION', 'FOOTER']);
  assert.ok(kids[0].classList.contains('bt-hero'));
  assert.ok(kids[1].classList.contains('gate'));
  assert.ok(kids[2].classList.contains('how'));
  assert.ok(kids[3].classList.contains('bt-home-footer'));
  page.dispose();
});

test('no pop-up book, showcase cards or scares on Home', () => {
  const page = mount();
  assert.equal(page.querySelector('.popup-book, .popup-page, .scare, .showcase-card, [data-showcase]'), null);
  page.dispose();
});

test('dispose disposes the gate and how it works', () => {
  let gateDisposed = 0;
  let howDisposed = 0;
  const stub = (cls, fn) => () => {
    const el = document.createElement('section');
    el.className = cls;
    return { el, dispose: fn };
  };
  const page = createHomePage({
    makeGate: stub('gate', () => { gateDisposed += 1; }),
    makeHow: stub('how', () => { howDisposed += 1; }),
  });
  document.body.append(page);
  page.dispose();
  assert.equal(gateDisposed, 1);
  assert.equal(howDisposed, 1);
});

test('home.js does not import the pop-up book', () => {
  const src = readFileSync(new URL('../../src/pages/home.js', import.meta.url), 'utf8');
  assert.ok(!/popup-book/.test(src));
});

test('the module source does not import three', () => {
  const src = readFileSync(new URL('../../src/pages/home.js', import.meta.url), 'utf8');
  assert.ok(!/from\s+['"]three|import\(\s*['"]three|require\(\s*['"]three/.test(src));
});
