import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createCreatePage } from '../../src/pages/create/index.js';
import { createAudio } from '../../src/lib/audio.js';
import { storyMessage } from '../../src/lib/errors-story.js';

const concept = JSON.parse(readFileSync('fixtures/concept.json', 'utf8'));
const REDUCED = '(prefers-reduced-motion: reduce)';

let env;
let calls;
let respond;
beforeEach(() => {
  env = setupDom();
  calls = [];
  respond = () => ({ status: 200, body: { concept, paintToken: 'mock-token' } });
  globalThis.fetch = async (path, init) => {
    if (path === '/api/paint') { // painting is covered in tailor-paint.test.js
      return { ok: false, status: 503, text: async () => JSON.stringify({ code: 'images_unavailable', message: 'off' }) };
    }
    calls.push({ path, body: init.body ? JSON.parse(init.body) : null });
    const { status, body } = respond();
    return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
  };
});
afterEach(() => { env.teardown(); delete globalThis.fetch; });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

async function mountTailor() {
  const page = createCreatePage();
  document.body.append(page);
  await tick();
  page.ctx.deps = { drawing: { getContext: () => null } };
  page.querySelector('[data-path="tailor"]').click();
  return page;
}

async function submit(page, wish) {
  page.querySelector('.wish-input').value = wish;
  page.querySelector('.wish-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => page.querySelector('.concept-name, .concept-refused-reason, .concept-error'));
}

test('the establishing scene shows first, with a Skip button, and Skip opens the sketchbook', async () => {
  const page = await mountTailor();
  assert.ok(page.querySelector('.tailor-scene'));
  assert.equal(page.querySelector('.wish-form'), null);
  page.querySelector('.tailor-skip').click();
  assert.equal(page.querySelector('.tailor-scene'), null);
  assert.ok(page.querySelector('.wish-form label[for="wish-box"]'));
  page.dispose();
});

test('reduced motion skips the establishing scene', async () => {
  env.setMedia(REDUCED, true);
  const page = await mountTailor();
  assert.equal(page.querySelector('.tailor-scene'), null);
  assert.ok(page.querySelector('textarea'));
  page.dispose();
});

test('submit shows name, tagline and why text from the concept, with a live node', async () => {
  env.setMedia(REDUCED, true);
  const page = await mountTailor();
  await submit(page, 'I run on coffee and never sleep');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/api/concept');
  assert.equal(calls[0].body.wish, 'I run on coffee and never sleep');
  assert.equal(page.querySelector('.concept-name').textContent, concept.name);
  assert.equal(page.querySelector('.concept-tagline').textContent, concept.tagline);
  assert.equal(page.querySelector('.concept-why').textContent, concept.why_this_is_you);
  const live = page.querySelector('[aria-live="polite"]');
  assert.ok(live.textContent.includes(concept.name));
  assert.equal(page.ctx.state.paintToken, 'mock-token');
  page.dispose();
});

test('typing without reduced motion finishes and the live node has the full text at once', async () => {
  const page = await mountTailor();
  page.querySelector('.tailor-skip').click();
  await submit(page, 'coffee');
  assert.ok(page.querySelector('[aria-live="polite"]').textContent.includes(concept.why_this_is_you));
  await waitFor(() => page.querySelector('.concept-why')?.textContent === concept.why_this_is_you, { timeout: 5000 });
  assert.equal(page.querySelector('.concept-why').textContent, concept.why_this_is_you);
  page.dispose();
});

test('a refusal shows reason and alternative and keeps the wish in the box', async () => {
  env.setMedia(REDUCED, true);
  respond = () => ({ status: 200, body: { refused: { reason: 'We do not sew that.', alternative_wish: 'A friendly ghost' } } });
  const page = await mountTailor();
  await submit(page, 'something not allowed');
  assert.match(page.querySelector('.concept-refused-reason').textContent, /do not sew/);
  assert.match(page.querySelector('.concept-refused-alt').textContent, /A friendly ghost/);
  assert.equal(page.querySelector('.wish-input').value, 'something not allowed');
  assert.equal(page.querySelector('.concept-name'), null);
  page.dispose();
});

for (const code of ['limit_reached', 'timeout', 'busy', 'images_unavailable', 'network', 'internal_error']) {
  test(`error code ${code} shows a story message, the friendly message and a retry`, async () => {
    env.setMedia(REDUCED, true);
    respond = () => ({ status: 500, body: { code, message: `friendly ${code}` } });
    const page = await mountTailor();
    await submit(page, 'a wish');
    const story = storyMessage({ code });
    assert.ok(story.length > 0);
    assert.equal(page.querySelector('.concept-error-story').textContent, story);
    assert.equal(page.querySelector('.concept-error-message').textContent, `friendly ${code}`);
    assert.ok(page.querySelector('.concept-retry'));
    assert.equal(page.querySelector('.wish-input').value, 'a wish');
    // retry runs the request again
    respond = () => ({ status: 200, body: { concept, paintToken: 't' } });
    page.querySelector('.concept-retry').click();
    await waitFor(() => page.querySelector('.concept-name'));
    assert.equal(calls.length, 2);
    assert.equal(page.querySelector('.concept-name').textContent, concept.name);
    page.dispose();
  });
}

test('leaving the page during the wait shows nothing', async () => {
  env.setMedia(REDUCED, true);
  const page = await mountTailor();
  page.querySelector('.wish-input').value = 'a wish';
  page.querySelector('.wish-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  page.dispose();
  await tick(20);
  assert.equal(page.querySelector('.concept-error'), null);
  assert.equal(page.querySelector('.concept-name'), null);
});

test('creak is a no-op when muted', () => {
  let made = 0;
  class Ctx { constructor() { made += 1; } }
  const store = new Map([['bootique.muted', '1']]);
  const a = createAudio({
    AudioContextImpl: Ctx,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  });
  a.setMuted(true);
  a.play.creak();
  assert.equal(made, 0);
  a.dispose();
});
