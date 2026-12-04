import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { createGate, COSTUMES, MARKERS } from '../../src/pages/home/gate.js';
import { t } from '../../src/content/copy.js';

const REDUCE = '(prefers-reduced-motion: reduce)';
let env;
let gates;

beforeEach(() => { env = setupDom(); gates = []; });
afterEach(() => { for (const g of gates) g.dispose(); env.teardown(); });

function stubGsap() {
  const calls = { context: 0, revert: 0, timeline: 0, vars: null, labels: [], time: 0 };
  const gsap = {
    context(fn) { calls.context += 1; fn(); return { revert() { calls.revert += 1; } }; },
    timeline(vars) {
      calls.timeline += 1;
      calls.vars = vars;
      const tl = {
        addLabel(n) { calls.labels.push(n); return tl; },
        set() { return tl; }, to() { return tl; }, fromTo() { return tl; }, call() { return tl; },
        time() { return calls.time; },
      };
      return tl;
    },
  };
  return { calls, loadGsap: async () => ({ gsap, ScrollTrigger: {} }) };
}

function stubAudio() {
  const played = [];
  return { played, audio: { play: { creak: () => played.push('creak'), boing: () => played.push('boing') } } };
}

async function mount(opts = {}) {
  const g = stubGsap();
  const a = stubAudio();
  const gate = createGate({ loadGsap: g.loadGsap, audio: a.audio, ...opts });
  document.body.append(gate.el);
  gates.push(gate);
  await gate.ready;
  return { gate, g, a };
}

const advance = (g, to) => { g.calls.time = to; g.calls.vars.onUpdate(); };

test('seven costumes in order, each with its line from copy', async () => {
  const { gate } = await mount();
  const items = [...gate.el.querySelectorAll('[data-costume]')];
  assert.deepEqual(items.map((i) => i.dataset.costume), ['witch', 'vampire', 'mummy', 'werewolf', 'skeleton', 'monster', 'ghost']);
  assert.deepEqual(COSTUMES, items.map((i) => i.dataset.costume));
  for (const i of items) {
    const line = t(`gate.${i.dataset.costume}.line`);
    assert.ok(line);
    assert.equal(i.querySelector('.gate-line').textContent, line);
    assert.equal(i.querySelector('img').alt, t(`gate.${i.dataset.costume}.alt`));
  }
  assert.equal(gate.el.querySelector('.gate-title').textContent, t('brand.name'));
});

test('a missing image falls back to an inline SVG with role img and label', async () => {
  const { gate } = await mount();
  const item = gate.el.querySelector('[data-costume="vampire"]');
  item.querySelector('img').dispatchEvent(new env.window.Event('error'));
  assert.equal(item.querySelector('img'), null);
  const svg = item.querySelector('svg[role="img"]');
  assert.ok(svg);
  assert.equal(svg.getAttribute('aria-label'), t('gate.vampire.alt'));
  assert.ok(gate.el.querySelector('[data-costume="witch"] img')); // others untouched
});

test('with motion: one context, one scrubbed timeline, is-static removed', async () => {
  const { gate, g } = await mount();
  assert.equal(g.calls.context, 1);
  assert.equal(g.calls.timeline, 1);
  assert.ok(g.calls.vars.scrollTrigger.scrub);
  assert.ok(!gate.el.classList.contains('is-static'));
  for (const id of COSTUMES) assert.ok(g.calls.labels.includes(`launch-${id}`));
});

test('sounds fire once per forward crossing, never when scrubbing back', async () => {
  const { g, a } = await mount();
  const creak = MARKERS.find((m) => m.sound === 'creak').at;
  const boing1 = MARKERS.find((m) => m.label === 'launch-witch').at;
  advance(g, creak + 0.1);
  advance(g, creak + 0.2);
  assert.deepEqual(a.played, ['creak']);
  advance(g, 0); // scrub back
  assert.deepEqual(a.played, ['creak']);
  advance(g, boing1 + 0.1);
  assert.deepEqual(a.played, ['creak', 'boing']);
  advance(g, boing1 - 1); // back past the marker: silent
  assert.deepEqual(a.played, ['creak', 'boing']);
  advance(g, boing1 + 0.1); // forward again: plays again
  assert.deepEqual(a.played, ['creak', 'boing', 'boing']);
});

test('a throwing audio call does not break the update', async () => {
  const g = stubGsap();
  const gate = createGate({ loadGsap: g.loadGsap, audio: { play: { creak() { throw new Error('x'); } } } });
  gates.push(gate);
  await gate.ready;
  advance(g, MARKERS[0].at + 0.1);
});

test('reduced motion: no timeline, everything shown, no sounds', async () => {
  env.setMedia(REDUCE, true);
  const { gate, g, a } = await mount();
  assert.equal(g.calls.context, 0);
  assert.equal(g.calls.timeline, 0);
  assert.ok(gate.el.classList.contains('is-static'));
  assert.equal(gate.el.querySelectorAll('.gate-line').length, 7);
  for (const l of gate.el.querySelectorAll('.gate-line')) assert.ok(l.textContent.length > 0);
  assert.deepEqual(a.played, []);
});

test('isReduced can be injected', async () => {
  const { g } = await mount({ isReduced: () => true });
  assert.equal(g.calls.timeline, 0);
});

test('dispose reverts the context once and restores is-static', async () => {
  const { gate, g } = await mount();
  gate.dispose();
  assert.equal(g.calls.revert, 1);
  assert.ok(gate.el.classList.contains('is-static'));
  gate.dispose();
  assert.equal(g.calls.revert, 1);
});

test('dispose before setup finishes creates no timeline', async () => {
  const g = stubGsap();
  const gate = createGate({ loadGsap: g.loadGsap });
  gates.push(gate);
  gate.dispose();
  await gate.ready;
  assert.equal(g.calls.context, 0);
});

test('the module source does not import three', () => {
  const src = readFileSync(new URL('../../src/pages/home/gate.js', import.meta.url), 'utf8');
  assert.ok(!/from\s+['"]three|import\(\s*['"]three|require\(\s*['"]three/.test(src));
});
