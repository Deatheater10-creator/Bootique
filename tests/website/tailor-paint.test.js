// Task 7.5: painting the front view, reveal, alterations and versions on the tailor path.
// Mock_Mode only: fetch is stubbed with fixture-shaped responses, canvas and decoding are injected.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createCreatePage } from '../../src/pages/create/index.js';

const concept = JSON.parse(readFileSync('fixtures/concept.json', 'utf8'));
const jpg = readFileSync('fixtures/view-front.jpg');
const dataUrl = `data:image/jpeg;base64,${jpg.toString('base64')}`;
const altered = { ...concept, name: 'Altered Name', change_summary: 'taller collar' };
const REDUCED = '(prefers-reduced-motion: reduce)';

let env;
let calls;
let paintReply;
let conceptReply;
beforeEach(() => {
  env = setupDom();
  calls = [];
  paintReply = () => ({ status: 200, body: { view: 'front', dataUrl, jpeg: true, bytes: jpg.length } });
  conceptReply = () => ({ status: 200, body: { concept, paintToken: 'mock-token' } });
  globalThis.fetch = async (path, init) => {
    calls.push({ path, body: init.body ? JSON.parse(init.body) : null });
    const { status, body } = path === '/api/paint' ? paintReply() : conceptReply();
    return { ok: status < 300, status, text: async () => JSON.stringify(body) };
  };
});
afterEach(() => { env.teardown(); delete globalThis.fetch; });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function stubCtx() {
  const ctx = {
    drawn: 0,
    drawImage() {},
    clearRect() {},
    fillRect() { ctx.drawn += 1; },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) { // left half white, right half black: a hard vertical edge
        const v = (i % w) < w / 2 ? 255 : 0;
        data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
      }
      return { data, width: w, height: h };
    },
  };
  return ctx;
}

function makeDeps({ failDecode = false } = {}) {
  const ctx = stubCtx();
  let t = 0;
  const rafCalls = { n: 0 };
  return {
    ctx,
    rafCalls,
    deps: {
      drawing: { getContext: () => null, raf: () => { rafCalls.n += 1; return 1; }, caf: () => {} },
      reveal: {
        decode: async () => { if (failDecode) throw new Error('decode failed'); return { source: {}, width: 16, height: 16 }; },
        getContext: () => ctx,
        raf: (cb) => setTimeout(() => cb(0), 0),
        caf: (id) => clearTimeout(id),
        now: () => { t += 1000; return t; },
      },
    },
  };
}

async function mountTailor(deps) {
  const page = createCreatePage();
  document.body.append(page);
  await tick();
  page.ctx.deps = deps;
  page.querySelector('[data-path="tailor"]').click();
  page.querySelector('.tailor-skip')?.click();
  return page;
}

async function submitWish(page, wish = 'coffee') {
  page.querySelector('.wish-input').value = wish;
  page.querySelector('.wish-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => page.querySelector('.reveal__colour.is-colour') || page.querySelector('.paint-error-story'));
}

async function alter(page, text = 'taller collar') {
  const before = page.ctx.state.versions.length;
  page.querySelector('.alter-input').value = text;
  page.querySelector('.alter-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => (page.ctx.state.versions.length > before && page.querySelectorAll('.version-btn').length > before) || page.querySelector('.paint-retry'));
}

test('the front view appears after the concept, painted with the Paint_Token, with ink revealed', async () => {
  const { deps, ctx } = makeDeps();
  const page = await mountTailor(deps);
  await submitWish(page);
  const paint = calls.filter((c) => c.path === '/api/paint');
  assert.equal(paint.length, 1);
  assert.equal(paint[0].body.view, 'front');
  assert.equal(paint[0].body.paintToken, 'mock-token');
  const img = page.querySelector('.reveal__colour');
  assert.equal(img.getAttribute('src'), dataUrl);
  assert.ok(img.alt.length > 0);
  assert.ok(img.classList.contains('is-colour'));
  assert.ok(ctx.drawn > 0, 'line art ink was drawn');
  assert.equal(page.ctx.state.versions.length, 1);
  assert.equal(page.querySelector('.alter-form').hidden, false);
  page.dispose();
});

test('a decode failure still shows the colour image', async () => {
  const { deps, ctx } = makeDeps({ failDecode: true });
  const page = await mountTailor(deps);
  await submitWish(page);
  const img = page.querySelector('.reveal__colour');
  assert.ok(img && img.classList.contains('is-colour'));
  assert.equal(ctx.drawn, 0);
  page.dispose();
});

test('reduced motion shows line art and colour at once with no pencil animation', async () => {
  env.setMedia(REDUCED, true);
  const { deps, ctx, rafCalls } = makeDeps();
  const page = await mountTailor(deps);
  await submitWish(page);
  assert.ok(ctx.drawn > 0);
  assert.ok(page.querySelector('.reveal__colour').classList.contains('is-colour'));
  assert.equal(rafCalls.n, 0);
  page.dispose();
});

test('an alteration adds a version, keeps the first, and sends frontImage and alteration', async () => {
  const { deps } = makeDeps();
  const page = await mountTailor(deps);
  await submitWish(page);
  conceptReply = () => ({ status: 200, body: { concept: altered, paintToken: 'second-token' } });
  await alter(page, 'taller collar');
  const alt = calls.filter((c) => c.path === '/api/concept').at(-1).body;
  assert.equal(alt.alteration, 'taller collar');
  assert.equal(alt.current.name, concept.name);
  const paint = calls.filter((c) => c.path === '/api/paint').at(-1).body;
  assert.equal(paint.alteration, 'taller collar');
  assert.equal(paint.frontImage, dataUrl);
  assert.equal(paint.paintToken, 'second-token');
  const { versions, current } = page.ctx.state;
  assert.equal(versions.length, 2);
  assert.equal(current, 1);
  assert.equal(versions[0].concept.name, concept.name);
  assert.equal(page.querySelectorAll('.version-btn').length, 2);
  page.dispose();
});

test('selecting a version redraws it without any fetch call', async () => {
  const { deps } = makeDeps();
  const page = await mountTailor(deps);
  await submitWish(page);
  conceptReply = () => ({ status: 200, body: { concept: altered, paintToken: 'second-token' } });
  await alter(page);
  const before = calls.length;
  page.querySelector('.version-btn[data-version="0"]').click();
  await waitFor(() => page.ctx.state.current === 0);
  await tick(20); // settle: no late fetch may start
  assert.equal(calls.length, before);
  assert.equal(page.ctx.state.current, 0);
  assert.equal(page.querySelector('.version-btn[data-version="0"]').getAttribute('aria-pressed'), 'true');
  assert.ok(page.querySelector('.reveal__colour'));
  page.dispose();
});

test('a paint error keeps the live drawing and shows a story message with retry', async () => {
  const { deps } = makeDeps();
  paintReply = () => ({ status: 503, body: { code: 'busy', message: 'friendly busy' } });
  const page = await mountTailor(deps);
  await submitWish(page);
  assert.ok(page.querySelector('.live-drawing'), 'drawing stays on the stage');
  assert.ok(page.querySelector('.paint-error-story').textContent.length > 0);
  assert.equal(page.querySelector('.paint-error-message').textContent, 'friendly busy');
  // retry paints again and succeeds
  paintReply = () => ({ status: 200, body: { view: 'front', dataUrl, jpeg: true, bytes: jpg.length } });
  page.querySelector('.paint-retry').click();
  await waitFor(() => page.querySelector('.reveal__colour') && !page.querySelector('.paint-retry'));
  assert.ok(page.querySelector('.reveal__colour'));
  assert.equal(page.querySelector('.paint-retry'), null);
  page.dispose();
});

test('a failed alteration keeps the painted image and offers retry', async () => {
  const { deps } = makeDeps();
  const page = await mountTailor(deps);
  await submitWish(page);
  paintReply = () => ({ status: 500, body: { code: 'timeout', message: 'too slow' } });
  await alter(page);
  assert.ok(page.querySelector('.reveal__colour'), 'last version still shown');
  assert.ok(page.querySelector('.paint-retry'));
  assert.equal(page.ctx.state.versions.length, 1);
  page.dispose();
});
