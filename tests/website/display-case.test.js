import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createDisplayCase } from '../../src/pages/wardrobe/display-case.js';
import { createWardrobePage } from '../../src/pages/wardrobe/index.js';
import { SHOWCASE_IDS, entryFor } from '../../src/lib/showcase.js';
import { mountLazyVideo } from '../../src/lib/lazy-video.js';
import { t } from '../../src/content/copy.js';

let env;
beforeEach(() => {
  env = setupDom();
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
});
afterEach(() => {
  delete globalThis.IntersectionObserver;
  env.teardown();
});

const json = {
  costumes: Object.fromEntries(SHOWCASE_IDS.map((id) => [id, { name: `Name ${id}`, tagline: `Tag ${id}` }])),
};
const loadShowcase = async () => SHOWCASE_IDS.map((id) => entryFor(id, json));

async function makeCase(extra = {}) {
  const dc = createDisplayCase({ loadShowcase, mountVideo: () => () => {}, ...extra });
  document.body.append(dc.el);
  await dc.ready;
  return dc;
}

test('four niche buttons, with names and taglines from entryFor', async () => {
  const dc = await makeCase();
  const niches = [...dc.el.querySelectorAll('button.niche')];
  assert.equal(niches.length, 4);
  niches.forEach((n, i) => {
    const e = entryFor(SHOWCASE_IDS[i], json);
    assert.equal(n.querySelector('.niche__name').textContent, e.name);
    assert.equal(n.querySelector('.niche__tagline').textContent, e.tagline);
  });
});

test('a niche click calls onOpen(entry, nicheEl)', async () => {
  const calls = [];
  const dc = await makeCase({ onOpen: (e, el) => calls.push([e.id, el]) });
  const niche = dc.el.querySelectorAll('.niche')[1];
  niche.click();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], SHOWCASE_IDS[1]);
  assert.equal(calls[0][1], niche);
});

test('a failed video keeps name and tagline and shows no broken image', async () => {
  let failFn;
  const dc = await makeCase({ mountVideo: (_v, o) => { failFn ??= o.onFail; return () => {}; } });
  failFn();
  const niche = dc.el.querySelector('.niche');
  assert.ok(niche.classList.contains('is-failed'));
  assert.equal(niche.querySelector('.niche__video').hidden, true);
  assert.equal(niche.querySelector('.niche__name').textContent, `Name ${SHOWCASE_IDS[0]}`);
  assert.equal(niche.querySelector('.niche__tagline').textContent, `Tag ${SHOWCASE_IDS[0]}`);
  assert.equal(niche.querySelector('img'), null);
  const css = readFileSync('src/styles/wardrobe.css', 'utf8');
  assert.match(css, /\.niche\.is-failed \.niche__video\s*\{\s*display:\s*none/);
});

test('the real lazy video failing on error shows the text, no error UI', async () => {
  const dc = await makeCase({ mountVideo: mountLazyVideo });
  const niche = dc.el.querySelector('.niche');
  niche.querySelector('video').dispatchEvent(new window.Event('error'));
  assert.ok(niche.classList.contains('is-failed'));
  assert.ok(niche.querySelector('.niche__name').textContent.length > 0);
});

test('autoplay is decided by the caller from reduced motion', async () => {
  const seen = [];
  await makeCase({ isReduced: () => true, mountVideo: (_v, o) => { seen.push(o.autoplay); return () => {}; } });
  await makeCase({ isReduced: () => false, mountVideo: (_v, o) => { seen.push(o.autoplay); return () => {}; } });
  assert.deepEqual([...new Set(seen)].sort(), [false, true]);
});

test('flicker rule in the CSS: opacity only, at most 2 changes per second, dim until hover', () => {
  const css = readFileSync('src/styles/wardrobe.css', 'utf8');
  const kf = css.match(/@keyframes candle-flicker\s*\{([\s\S]*?)\n\}/)[1];
  const stops = [...kf.matchAll(/(\d+)%\s*\{([^}]*)\}/g)];
  for (const [, , body] of stops) {
    const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    assert.deepEqual([...new Set(props)], ['opacity']);
  }
  const dur = Number(css.match(/animation:\s*candle-flicker\s+([\d.]+)s/)[1]);
  assert.ok(stops.length / dur <= 2, `${stops.length} changes in ${dur}s`);
  assert.match(css, /\.niche:hover[^{]*\{\s*opacity:\s*1/);
});

test('the credit line is shown under the case', async () => {
  const dc = await makeCase();
  const credit = dc.el.querySelector('.display-case__credit');
  assert.equal(credit.textContent, 'Showcase models made with Tripo Studio');
  assert.equal(credit.textContent, t('home.credit'));
  const kids = [...dc.el.children];
  assert.ok(kids.indexOf(credit) > kids.indexOf(dc.el.querySelector('.display-case__niches')));
});

function wardrobe(reduced) {
  const el = createWardrobePage({
    audio: { play: { click() {}, creak() {} } },
    isReduced: () => reduced,
    loadGsap: async () => ({ gsap: { to: () => ({ kill() {} }) } }),
    makeSkeletons: undefined,
    makeCase: (o) => createDisplayCase({ ...o, loadShowcase, mountVideo: () => () => {} }),
  });
  document.body.append(el);
  return el;
}

test('reduced motion reveals the case at once and focus moves to its heading', async () => {
  const el = wardrobe(true);
  el.querySelector('.wardrobe-knob').click();
  assert.equal(el.querySelector('.wardrobe-board__inner').style.transform, 'rotateY(180deg)');
  assert.equal(el.querySelector('.wardrobe-board__back').hasAttribute('inert'), false);
  const heading = el.querySelector('.display-case__heading');
  assert.equal(document.activeElement, heading);
  await waitFor(() => el.querySelectorAll('.niche').length === 4);
});

test('the back button returns to the wardrobe and focuses the knob', async () => {
  const el = wardrobe(true);
  el.querySelector('.wardrobe-knob').click();
  el.querySelector('.display-case__back').click();
  assert.equal(el.querySelector('.wardrobe-board__inner').style.transform, 'rotateY(0deg)');
  assert.equal(el.querySelector('.wardrobe-board__front').hasAttribute('inert'), false);
  assert.equal(el.querySelector('.wardrobe-board__back').hasAttribute('inert'), true);
  assert.equal(document.activeElement, el.querySelector('.wardrobe-knob'));
  el.dispose();
});
