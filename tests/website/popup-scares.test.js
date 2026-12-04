import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from '../helpers/dom.mjs';
import { createScares, scareMarkup, SCARE_MAX } from '../../src/pages/home/scares.js';

// These tests exercise scares.js directly (kept for the Wardrobe). The pop-up book
// that used to host the scares was removed from Home in task 16.4.

const REDUCE = '(prefers-reduced-motion: reduce)';
let env;
let made;

beforeEach(() => {
  env = setupDom();
  made = [];
});
afterEach(() => {
  for (const s of made) s.dispose();
  env.teardown();
});

function stubGsap() {
  const s = { delayed: [], tweens: [], kills: 0, sets: 0 };
  const gsap = {
    timeline() {
      const tl = {
        fromTo(_t, _a, b) { s.tweens.push(b); return tl; },
        to(_t, b) { s.tweens.push(b); return tl; },
        kill() { s.kills += 1; },
      };
      return tl;
    },
    set() { s.sets += 1; },
    delayedCall(delay, fn) { const d = { delay, fn, killed: false, kill() { d.killed = true; } }; s.delayed.push(d); return d; },
  };
  return { s, gsap };
}

function setup({ muted = false } = {}) {
  const g = stubGsap();
  const sting = { n: 0 };
  const audio = { isMuted: () => muted, play: { sting: () => { sting.n += 1; } } };
  const scare1 = document.createElement('div');
  const scare2 = document.createElement('div');
  scare1.innerHTML = scareMarkup('scare-1');
  scare2.innerHTML = scareMarkup('scare-2');
  document.body.append(scare1, scare2);
  const scares = createScares({ gsap: g.gsap, audio, slots: { scare1, scare2 } });
  made.push(scares);
  return { scares, g, sting, slots: { 'scare-1': scare1, 'scare-2': scare2 } };
}

for (const name of ['scare-1', 'scare-2']) {
  test(`${name}: runs, ends by its limit, removes its class`, () => {
    const { scares, g, sting, slots } = setup();
    const el = slots[name].querySelector('.scare');
    assert.ok(el, 'scare art present');
    assert.ok(!el.classList.contains('is-scaring'));

    assert.equal(scares.run(name), true);
    assert.ok(el.classList.contains('is-scaring'));
    assert.equal(sting.n, 1);

    const stop = g.s.delayed.at(-1);
    assert.ok(stop.delay <= 1.5 && stop.delay === SCARE_MAX[name]);
    const total = g.s.tweens.reduce((sum, v) => sum + v.duration * ((v.repeat || 0) + 1), 0);
    assert.ok(total <= SCARE_MAX[name], `tweens last ${total}s`);
    for (const v of g.s.tweens) assert.ok(!('filter' in v) && !('opacity' in v) && !('autoAlpha' in v));

    stop.fn();
    assert.ok(!el.classList.contains('is-scaring'));
    assert.ok(stop.killed);
    assert.ok(g.s.sets >= 1);
  });
}

test('limits match the approved design (1.2 s and 1.5 s)', () => {
  assert.equal(SCARE_MAX['scare-1'], 1.2);
  assert.equal(SCARE_MAX['scare-2'], 1.5);
});

test('a scare does not restart while it is running', () => {
  const { scares, sting } = setup();
  scares.run('scare-1');
  assert.equal(scares.run('scare-1'), false);
  assert.equal(sting.n, 1);
});

test('no sting when muted, but the scare still runs', () => {
  const { scares, sting, slots } = setup({ muted: true });
  scares.run('scare-1');
  assert.ok(slots['scare-1'].querySelector('.scare').classList.contains('is-scaring'));
  assert.equal(sting.n, 0);
});

test('no scare when reduced motion is on at run time', () => {
  const { scares, sting, slots } = setup();
  env.setMedia(REDUCE, true);
  assert.equal(scares.run('scare-1'), false);
  assert.ok(!slots['scare-1'].querySelector('.scare').classList.contains('is-scaring'));
  assert.equal(sting.n, 0);
});

test('dispose ends a running scare', () => {
  const { scares, slots } = setup();
  scares.run('scare-2');
  const el = slots['scare-2'].querySelector('.scare');
  scares.dispose();
  assert.ok(!el.classList.contains('is-scaring'));
  assert.equal(scares.run('scare-2'), false);
});
