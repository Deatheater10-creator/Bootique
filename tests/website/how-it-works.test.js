import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { createHowItWorks, STEP_COUNT } from '../../src/pages/home/how-it-works.js';
import { t } from '../../src/content/copy.js';

let env;
let items;
beforeEach(() => { env = setupDom(); items = []; });
afterEach(() => { for (const h of items) h.dispose(); env.teardown(); });

function stubGsap() {
  const calls = { context: 0, revert: 0, timeline: 0, labels: [] };
  const gsap = {
    context(fn) { calls.context += 1; fn(); return { revert() { calls.revert += 1; } }; },
    timeline() {
      calls.timeline += 1;
      const tl = {
        addLabel(n) { calls.labels.push(n); return tl; },
        set() { return tl; }, to() { return tl; }, fromTo() { return tl; },
      };
      return tl;
    },
  };
  return { calls, loadGsap: async () => ({ gsap, ScrollTrigger: {} }) };
}

async function mount(opts = {}) {
  const g = stubGsap();
  const how = createHowItWorks({ loadGsap: g.loadGsap, ...opts });
  document.body.append(how.el);
  items.push(how);
  await how.ready;
  return { how, g };
}

test('steps render from copy, in order', async () => {
  const { how } = await mount({ isReduced: () => false });
  const steps = [...how.el.querySelectorAll('.how-step')];
  assert.equal(steps.length, STEP_COUNT);
  steps.forEach((s, i) => {
    assert.equal(s.querySelector('h3').textContent, t(`how.step.${i + 1}.title`));
    assert.equal(s.querySelector('p').textContent, t(`how.step.${i + 1}.body`));
    assert.ok(t(`how.step.${i + 1}.title`).length > 0);
  });
  assert.equal(how.el.querySelector('h2').textContent, t('how.heading'));
});

test('with motion: one context, one timeline, one label per step, not static', async () => {
  const { how, g } = await mount({ isReduced: () => false });
  assert.equal(g.calls.context, 1);
  assert.equal(g.calls.timeline, 1);
  assert.equal(g.calls.labels.length, STEP_COUNT);
  assert.equal(how.el.classList.contains('is-static'), false);
});

test('reduced motion: no timeline, all steps shown statically', async () => {
  const { how, g } = await mount({ isReduced: () => true });
  assert.equal(g.calls.context, 0);
  assert.equal(g.calls.timeline, 0);
  assert.equal(how.getTimeline(), null);
  assert.ok(how.el.classList.contains('is-static'));
  assert.equal(how.el.querySelectorAll('.how-step').length, STEP_COUNT);
});

test('each step has its photo with src, alt and size attributes', async () => {
  const { how } = await mount({ isReduced: () => true });
  const steps = [...how.el.querySelectorAll('.how-step')];
  steps.forEach((s, i) => {
    const img = s.querySelector('img');
    assert.ok(img, `step ${i + 1} has an img`);
    assert.equal(img.getAttribute('src'), `/assets/how/step${i + 1}.webp`);
    assert.ok(img.getAttribute('alt').trim().length > 0);
    assert.equal(img.getAttribute('alt'), t(`how.step.${i + 1}.alt`));
    assert.equal(img.getAttribute('loading'), 'lazy');
    assert.equal(img.getAttribute('decoding'), 'async');
    assert.ok(Number(img.getAttribute('width')) > 0 && Number(img.getAttribute('height')) > 0);
  });
});

test('step 5 uses the owner wording', async () => {
  const { how } = await mount({ isReduced: () => true });
  const s5 = how.el.querySelector('[data-how-step="5"]');
  assert.equal(s5.querySelector('h3').textContent, 'Keep it');
  assert.equal(s5.querySelector('p').textContent, 'Every costume we make joins the wardrobe, ready to try on again.');
});

test('GSAP failing to load keeps the static frames', async () => {
  const { how } = await mount({ isReduced: () => false, loadGsap: async () => { throw new Error('x'); } });
  assert.ok(how.el.classList.contains('is-static'));
  assert.equal(how.el.querySelectorAll('.how-step').length, STEP_COUNT);
});

test('dispose reverts the context', async () => {
  const { how, g } = await mount({ isReduced: () => false });
  how.dispose();
  how.dispose();
  assert.equal(g.calls.revert, 1);
  assert.ok(how.el.classList.contains('is-static'));
});

test('module source has no three import and no forge wording', () => {
  const src = readFileSync(new URL('../../src/pages/home/how-it-works.js', import.meta.url), 'utf8');
  assert.equal(/from\s+['"]three|import\(\s*['"]three/.test(src), false);
  for (let n = 1; n <= STEP_COUNT; n++) {
    assert.equal(/forge|3d/i.test(t(`how.step.${n}.title`) + t(`how.step.${n}.body`)), false);
  }
});
