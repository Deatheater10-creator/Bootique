// Task 14.2: reduced-motion and accessibility sweep. One jsdom test per page with matchMedia set
// to "reduce": the final state is shown, no GSAP timeline or context is created, every control is
// reachable, and every button / img / svg has an accessible name or is hidden from assistive tech.
// Mock mode only: fetch is stubbed with fixtures, media play/pause/load are stubbed.
// The Home hero video always plays under reduced motion (owner's decision), so it is not checked.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createHomePage } from '../../src/pages/home.js';
import { createGate, COSTUMES } from '../../src/pages/home/gate.js';
import { createHowItWorks } from '../../src/pages/home/how-it-works.js';
import { createCreatePage } from '../../src/pages/create/index.js';
import { createWardrobePage } from '../../src/pages/wardrobe/index.js';
import { SHOWCASE_IDS } from '../../src/lib/showcase.js';

const REDUCED = '(prefers-reduced-motion: reduce)';
const concept = JSON.parse(readFileSync('fixtures/concept.json', 'utf8'));
const showcaseJson = readFileSync('public/showcase/showcase.json', 'utf8');

let env;
let counts;
let pauseCalls;
let calls;

/** A GSAP stand-in that only counts. Any timeline, context or ScrollTrigger use is a failure. */
function makeGsapStub() {
  const bump = (k) => () => { counts[k] += 1; return { kill() {}, revert() {}, add() {}, to() { return this; }, from() { return this; }, fromTo() { return this; }, set() { return this; } }; };
  const gsap = {
    timeline: bump('timeline'),
    context: bump('context'),
    to: bump('tween'),
    from: bump('tween'),
    fromTo: bump('tween'),
    set: bump('tween'),
    registerPlugin: () => {},
    delayedCall: bump('tween'),
  };
  return { gsap, ScrollTrigger: { create: bump('scrollTrigger'), refresh() {}, getAll: () => [] } };
}
const loadGsap = async () => { counts.loads += 1; return makeGsapStub(); };

beforeEach(() => {
  env = setupDom();
  env.setMedia(REDUCED, true);
  counts = { timeline: 0, context: 0, tween: 0, scrollTrigger: 0, loads: 0 };
  pauseCalls = 0;
  const proto = env.window.HTMLMediaElement.prototype;
  proto.play = function play() { return Promise.resolve(); };
  proto.pause = function pause() { pauseCalls += 1; };
  proto.load = function load() {};
  calls = [];
  globalThis.fetch = async (path, init) => {
    calls.push(path);
    const ok = (body, status = 200) => ({ ok: status < 300, status, text: async () => JSON.stringify(body), json: async () => body });
    if (path === '/showcase/showcase.json') return { ok: true, status: 200, json: async () => JSON.parse(showcaseJson) };
    if (path === '/api/concept') return ok({ concept, paintToken: 'mock-token' });
    if (path === '/api/paint') return ok({ code: 'images_unavailable', message: 'off' }, 503);
    assert.fail(`unexpected fetch ${path} ${init?.body ?? ''}`);
    return null;
  };
});
afterEach(() => { env.teardown(); delete globalThis.fetch; });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const assertNoMotion = () => {
  assert.equal(counts.timeline, 0, 'no GSAP timeline');
  assert.equal(counts.context, 0, 'no gsap.context');
  assert.equal(counts.scrollTrigger, 0, 'no ScrollTrigger');
  assert.equal(counts.tween, 0, 'no tween');
};

/** Accessible-name sweep over a root. */
function sweepNames(root, label) {
  for (const b of root.querySelectorAll('button')) {
    const name = (b.textContent || '').trim() || (b.getAttribute('aria-label') || '').trim();
    assert.ok(name, `${label}: button without text or aria-label: ${b.outerHTML.slice(0, 120)}`);
  }
  for (const img of root.querySelectorAll('img')) {
    if (img.getAttribute('aria-hidden') === 'true' && img.getAttribute('alt') === '') continue; // decorative
    assert.ok(img.hasAttribute('alt') && img.getAttribute('alt').trim(), `${label}: img without alt: ${img.outerHTML.slice(0, 120)}`);
  }
  for (const svg of root.querySelectorAll('svg')) {
    const hidden = svg.closest('[aria-hidden="true"]');
    const labelled = svg.getAttribute('role') === 'img' && (svg.getAttribute('aria-label') || '').trim();
    assert.ok(hidden || labelled, `${label}: svg neither aria-hidden nor role=img+aria-label: ${svg.outerHTML.slice(0, 120)}`);
  }
}

/** A control is reachable when it is not hidden or inert and can take focus. */
function assertReachable(el, label) {
  assert.ok(el, `${label}: missing`);
  assert.equal(el.closest('[hidden], [inert]'), null, `${label}: hidden or inert`);
  assert.equal(el.closest('[aria-hidden="true"]'), null, `${label}: aria-hidden`);
  assert.ok(el.tabIndex >= 0, `${label}: not in tab order`);
  el.focus();
  assert.equal(document.activeElement, el, `${label}: cannot take focus`);
}

test('Home under reduced motion: static frames, no timelines, controls reachable, names present', async () => {
  const page = createHomePage({
    makeGate: () => createGate({ loadGsap }),
    makeHow: () => createHowItWorks({ loadGsap }),
  });
  document.body.append(page);
  await tick(20);
  const order = [...page.children].map((c) => c.className.split(' ')[0]);
  assert.equal(order.at(0), 'bt-hero');
  assert.equal(order.at(-1), 'bt-home-footer');
  assert.equal(page.querySelectorAll('.gate-costume').length, COSTUMES.length, 'all seven costumes present');
  assert.ok(page.querySelector('.gate.is-static'), 'gate is static');
  assert.ok(page.querySelectorAll('.gate-costume svg, .gate-costume img').length >= COSTUMES.length, 'costume art is swept');
  assertNoMotion();
  assertReachable(page.querySelector('a.bt-hero-cta'), 'hero link');
  sweepNames(page, 'home');
  page.dispose();
});

for (const path of ['tailor', 'scientist']) {
  test(`Create ${path} under reduced motion: scene skipped, text shown at once, controls reachable, names present`, async () => {
    const page = createCreatePage();
    document.body.append(page);
    await tick();
    page.ctx.deps = { drawing: { getContext: () => null } };
    // path chooser: both buttons are reachable
    const choose = page.querySelector(`[data-path="${path}"]`);
    assertReachable(choose, 'path button');
    assertReachable(page.querySelector('[data-path="tailor"]'), 'tailor button');
    assertReachable(page.querySelector('[data-path="scientist"]'), 'scientist button');
    sweepNames(document.body, `create ${path} chooser`);
    choose.click();
    assert.equal(page.querySelector('.tailor-scene, .scientist-scene'), null, 'no establishing scene');
    const input = page.querySelector('.wish-input');
    assertReachable(input, 'wish box');
    assertReachable(page.querySelector('.wish-form button[type="submit"], .wish-form button:not([type])'), 'submit');
    input.value = 'I run on coffee and never sleep';
    page.querySelector('.wish-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await waitFor(() => page.querySelector('.concept-name'));
    assert.equal(page.querySelector('.concept-why').textContent, concept.why_this_is_you, 'concept text complete at once');
    await waitFor(() => calls.includes('/api/paint'));
    await tick(30);
    assertNoMotion();
    sweepNames(document.body, `create ${path}`);
    page.dispose();
  });
}

test('Wardrobe under reduced motion: hint at once, case revealed, mirror opened, no timelines, names present', async () => {
  const page = createWardrobePage({ loadGsap });
  document.body.append(page);
  assert.ok(page.querySelector('.wardrobe-hint'), 'hint shown at once');
  assert.equal(page.querySelector('canvas'), null, 'no dust canvas');
  sweepNames(page, 'wardrobe front');
  const knob = page.querySelector('.wardrobe-knob');
  assertReachable(knob, 'hidden button');
  knob.click();
  assert.equal(page.board.revealed, true);
  await waitFor(() => page.querySelectorAll('button.niche').length === SHOWCASE_IDS.length);
  const niches = [...page.querySelectorAll('button.niche')];
  niches.forEach((n, i) => assertReachable(n, `niche ${i}`));
  assertReachable(page.querySelector('.display-case__back'), 'back button');
  assert.equal(page.querySelector('.wardrobe-board__front').hasAttribute('inert'), true, 'front face inert once turned');
  niches[0].click();
  const close = await waitFor(() => document.querySelector('.fitting-mirror') && document.querySelector('.overlay-close'));
  assert.equal(document.activeElement, close, 'focus on mirror close button');
  assert.ok(document.querySelector('.fitting-mirror').classList.contains('is-static'));
  sweepNames(document.body, 'wardrobe');
  assertNoMotion();
  close.click();
  assert.equal(document.querySelector('.fitting-mirror'), null);
  page.dispose();
});
