import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { createAtmosphere, MAX_EMBERS } from '../../src/pages/create/atmosphere.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => env.teardown());

function fakeLoop() {
  const calls = { raf: 0, caf: [] };
  return {
    calls,
    raf: () => { calls.raf += 1; return calls.raf; },
    caf: (id) => { calls.caf.push(id); },
    getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }),
  };
}

function mount(scene, isReduced = () => false) {
  const host = document.createElement('div');
  document.body.append(host);
  const loop = fakeLoop();
  const atm = createAtmosphere(host, { scene, isReduced, ...loop });
  return { host, atm, loop };
}

test('each path gets its own backdrop and the chooser gets none', () => {
  const t = mount('tailor');
  assert.equal(t.atm.el.querySelector('img').getAttribute('src'), '/assets/create/sketchbook.webp');
  t.atm.setScene('scientist');
  assert.equal(t.atm.el.querySelector('img').getAttribute('src'), '/assets/create/bench.webp');
  const c = mount('chooser');
  assert.equal(c.atm.el.querySelector('img'), null);
  t.atm.setScene('chooser');
  assert.equal(t.atm.el.querySelector('img'), null);
});

test('ember count is at most 30', () => {
  const { atm } = mount('tailor');
  assert.ok(atm.emberCount > 0 && atm.emberCount <= MAX_EMBERS);
});

test('reduced motion starts no loop and adds no animation class', () => {
  const { atm, loop } = mount('tailor', () => true);
  assert.equal(loop.calls.raf, 0);
  assert.equal(atm.el.classList.contains('is-animated'), false);
});

test('normal motion starts the loop; dispose cancels the frame and removes nodes', () => {
  const { host, atm, loop } = mount('scientist');
  assert.ok(loop.calls.raf >= 1);
  assert.ok(atm.el.classList.contains('is-animated'));
  atm.dispose();
  assert.ok(loop.calls.caf.length >= 1);
  assert.equal(host.querySelector('.create-atmosphere'), null);
});

test('CSS turns the animations off under prefers-reduced-motion', () => {
  const css = readFileSync('src/styles/create-atmosphere.css', 'utf8');
  const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  for (const sel of ['.create-atmosphere-photo', '.ca-candle', '.ca-fog-a', '.ca-fog-b']) {
    assert.ok(block.includes(sel), sel);
  }
  assert.match(block, /animation:\s*none/);
});

test('the display font package is imported and its licence ships', () => {
  const main = readFileSync('src/main.js', 'utf8');
  assert.match(main, /@fontsource\/im-fell-english\/latin-400\.css/);
  assert.match(readFileSync('public/licenses/LICENSE-im-fell-english.txt', 'utf8'), /Open Font License/);
});
