import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createWardrobePage } from '../../src/pages/wardrobe/index.js';
import { createHiddenButton, GLOW_DELAY_MS } from '../../src/pages/wardrobe/hidden-button.js';
import { t } from '../../src/content/copy.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => env.teardown());

/** Injected timers: nothing fires until the test calls `advance`. */
function fakeTimers() {
  let now = 0;
  let id = 1;
  const pending = new Map();
  return {
    setTimeoutFn: (fn, ms) => { pending.set(id, { fn, at: now + ms }); return id++; },
    clearTimeoutFn: (i) => { pending.delete(i); },
    advance(ms) {
      now += ms;
      for (const [i, p] of [...pending]) if (p.at <= now) { pending.delete(i); p.fn(); }
    },
    get count() { return pending.size; },
  };
}

function fakeGsap() {
  const calls = [];
  return {
    calls,
    loadGsap: async () => ({ gsap: { to: (target, vars) => { calls.push({ target, vars }); return { kill() {} }; } } }),
  };
}

/** A dust stand-in the test clears by hand. */
function fakeDust() {
  const d = { cleared: false, disposed: false, clear: null };
  d.make = (container, o) => {
    d.clear = () => { d.cleared = true; o.onCleared(); };
    return { get cleared() { return d.cleared; }, dispose() { d.disposed = true; } };
  };
  return d;
}

function page(extra = {}) {
  const timers = fakeTimers();
  const dust = fakeDust();
  const gsap = fakeGsap();
  const audioCalls = [];
  const audio = extra.audio ?? { play: { click: () => audioCalls.push('click'), creak: () => audioCalls.push('creak') } };
  const el = createWardrobePage({
    audio,
    isReduced: () => !!extra.reduced,
    loadGsap: gsap.loadGsap,
    makeDust: extra.reduced ? undefined : dust.make,
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
    makeSkeletons: undefined,
  });
  document.body.append(el);
  return { el, timers, dust, gsap, audioCalls };
}

const knobOf = (el) => el.querySelector('.wardrobe-knob');
const inner = (el) => el.querySelector('.wardrobe-board__inner');

test('the hint appears after the dust clears, after the skeletons', () => {
  const { el, dust } = page();
  assert.ok(el.querySelector('.wardrobe-skeletons'));
  assert.equal(el.querySelector('.wardrobe-hint'), null);
  dust.clear();
  const hint = el.querySelector('.wardrobe-hint');
  assert.ok(hint);
  assert.equal(hint.textContent, t('wardrobe.hint'));
  const front = el.querySelector('.wardrobe-board__front');
  const kids = [...front.children];
  assert.ok(kids.indexOf(el.querySelector('.wardrobe-skeletons')) < kids.indexOf(hint));
});

test('under reduced motion the hint is there at once, with no dust canvas', () => {
  const { el } = page({ reduced: true });
  assert.ok(el.querySelector('.wardrobe-hint'));
  assert.equal(el.querySelector('canvas'), null);
});

test('the knob is a focusable button with an aria-label', () => {
  const { el } = page();
  const knob = knobOf(el);
  assert.equal(knob.tagName, 'BUTTON');
  assert.equal(knob.getAttribute('aria-label'), t('wardrobe.knob.label'));
  assert.ok(knob.getAttribute('aria-label').length > 0);
  knob.focus();
  assert.equal(document.activeElement, knob);
});

test('Enter and Space activate the knob and reveal the back board', async () => {
  for (const k of ['Enter', ' ']) {
    const { el, audioCalls } = page();
    knobOf(el).dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    assert.equal(el.board.revealed, true, `key "${k}"`);
    assert.deepEqual(audioCalls, ['click', 'creak']);
    el.dispose();
    el.remove();
  }
});

test('a click turns the board 180° with GSAP', async () => {
  const { el, gsap } = page();
  knobOf(el).click();
  await waitFor(() => gsap.calls.length === 1);
  assert.equal(gsap.calls[0].vars.rotateY, 180);
  assert.equal(el.querySelector('.wardrobe-board__back').hasAttribute('inert'), false);
  assert.equal(el.querySelector('.wardrobe-board__front').hasAttribute('inert'), true);
});

test('the glow starts at 15 s', () => {
  const { el, timers } = page();
  timers.advance(GLOW_DELAY_MS - 1);
  assert.equal(knobOf(el).classList.contains('is-glowing'), false);
  timers.advance(1);
  assert.equal(knobOf(el).classList.contains('is-glowing'), true);
  assert.equal(knobOf(el).classList.contains('is-static'), false);
});

test('the glow does not start after a press, and the timer is cleared', () => {
  const { el, timers } = page();
  knobOf(el).click();
  assert.equal(timers.count, 0);
  timers.advance(GLOW_DELAY_MS * 2);
  assert.equal(knobOf(el).classList.contains('is-glowing'), false);
});

test('under reduced motion the glow is a static ring', () => {
  const { el, timers } = page({ reduced: true });
  timers.advance(GLOW_DELAY_MS);
  assert.ok(knobOf(el).classList.contains('is-glowing'));
  assert.ok(knobOf(el).classList.contains('is-static'));
});

test('a throwing audio call still reveals the back board', () => {
  const boom = () => { throw new Error('no audio'); };
  const { el } = page({ audio: { play: { click: boom, creak: boom } } });
  knobOf(el).click();
  assert.equal(el.board.revealed, true);
});

test('reduced motion reveals at once, without loading GSAP', async () => {
  let loaded = 0;
  const timers = fakeTimers();
  const el = createWardrobePage({
    audio: { play: {} },
    isReduced: () => true,
    loadGsap: async () => { loaded++; return {}; },
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
  });
  document.body.append(el);
  knobOf(el).click();
  assert.equal(inner(el).style.transform, 'rotateY(180deg)');
  assert.equal(loaded, 0);
});

test('dispose clears the glow timer, the dust and the knob', () => {
  const { el, timers, dust } = page();
  assert.equal(timers.count, 1);
  el.dispose();
  assert.equal(timers.count, 0);
  assert.equal(dust.disposed, true);
  assert.equal(el.querySelector('.wardrobe-skeletons'), null);
  // a late dust callback must not add a hint to a disposed page
  dust.clear();
  assert.equal(el.querySelector('.wardrobe-hint'), null);
});

test('the knob alone: dispose before 15 s means no glow', () => {
  const timers = fakeTimers();
  const knob = createHiddenButton({ setTimeoutFn: timers.setTimeoutFn, clearTimeoutFn: timers.clearTimeoutFn });
  knob.dispose();
  timers.advance(GLOW_DELAY_MS);
  assert.equal(knob.glowing, false);
});

test('wardrobe.css uses --bt-* colours only (no hex)', () => {
  const css = readFileSync(new URL('../../src/styles/wardrobe.css', import.meta.url), 'utf8');
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css), false);
});
