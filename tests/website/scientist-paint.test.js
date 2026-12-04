// Task 12.2: painting, alterations, versions, sides and the Sorry_Moment on the scientist path.
// Mock_Mode only: fetch is stubbed with fixture-shaped responses, canvas and decoding are injected.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createCreatePage } from '../../src/pages/create/index.js';

const concept = JSON.parse(readFileSync('fixtures/concept.json', 'utf8'));
const urlOf = (name) => {
  const buf = readFileSync(`fixtures/view-${name}.jpg`);
  return { dataUrl: `data:image/jpeg;base64,${buf.toString('base64')}`, bytes: buf.length };
};
const IMG = { front: urlOf('front'), right: urlOf('right'), back: urlOf('back'), left: urlOf('left') };
const altered = { ...concept, name: 'Altered Name' };

let env;
let calls;
let paintDelay;
let failing;
let conceptReply;
beforeEach(() => {
  env = setupDom();
  calls = [];
  paintDelay = 0;
  failing = new Set();
  conceptReply = () => ({ status: 200, body: { concept, paintToken: 'mock-token' } });
  globalThis.fetch = async (path, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    let status = 200;
    let out;
    if (path === '/api/paint') {
      await new Promise((r) => setTimeout(r, paintDelay));
      if (failing.has(body.view)) { status = 503; out = { code: 'busy', message: 'friendly busy' }; }
      else out = { view: body.view, dataUrl: IMG[body.view].dataUrl, jpeg: true, bytes: IMG[body.view].bytes };
    } else {
      const reply = conceptReply();
      status = reply.status;
      out = reply.body;
    }
    return { ok: status < 300, status, text: async () => JSON.stringify(out) };
  };
});
afterEach(() => { env.teardown(); delete globalThis.fetch; });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function makeDeps() {
  const ctx = {
    drawn: 0,
    erased: 0,
    drawImage() {},
    clearRect(x, y, w) { if (w === 1) ctx.erased += 1; },
    fillRect() { ctx.drawn += 1; },
    getImageData: (x, y, w, h) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        const v = (i % w) < w / 2 ? 255 : 0;
        data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
      }
      return { data, width: w, height: h };
    },
  };
  let t = 0;
  return {
    ctx,
    deps: {
      drawing: { getContext: () => null, raf: () => 1, caf: () => {} },
      reveal: {
        decode: async () => ({ source: {}, width: 16, height: 16 }),
        getContext: () => ctx,
        raf: (cb) => setTimeout(() => cb(0), 0),
        caf: (id) => clearTimeout(id),
        now: () => { t += 1000; return t; },
      },
    },
  };
}

async function mountScientist(deps) {
  const page = createCreatePage();
  document.body.append(page);
  await tick();
  page.ctx.deps = deps;
  page.querySelector('[data-path="scientist"]').click();
  page.querySelector('.scientist-skip')?.click();
  return page;
}

const submitEvent = () => new window.Event('submit', { bubbles: true, cancelable: true });

async function submitWish(page, wish = 'coffee') {
  page.querySelector('.wish-input').value = wish;
  page.querySelector('.wish-form').dispatchEvent(submitEvent());
  await waitFor(() => page.querySelector('.reveal__colour.is-colour') || page.querySelector('.paint-error-story'));
}

async function alter(page, text = 'taller collar') {
  const before = page.ctx.state.versions.length;
  page.querySelector('.alter-input').value = text;
  page.querySelector('.alter-form').dispatchEvent(submitEvent());
  await waitFor(() => (page.ctx.state.versions.length > before && page.querySelectorAll('.version-btn').length > before) || page.querySelector('.paint-retry'));
}

const slot = (page, view) => page.querySelector(`.turntable-page[data-view="${view}"]`);
const imgSrc = (page, view) => slot(page, view)?.querySelector('img')?.getAttribute('src');

test('the front view shows the hammer drawing while painting, then reveals in hammer mode', async () => {
  paintDelay = 80;
  const { deps, ctx } = makeDeps();
  const page = await mountScientist(deps);
  page.querySelector('.wish-input').value = 'coffee';
  page.querySelector('.wish-form').dispatchEvent(submitEvent());
  await waitFor(() => page.querySelector('.live-drawing--hammer'));
  assert.equal(page.querySelector('.live-drawing--pencil'), null);
  await waitFor(() => page.querySelector('.reveal__colour.is-colour'));
  const paint = calls.filter((c) => c.path === '/api/paint');
  assert.equal(paint.length, 1);
  assert.equal(paint[0].body.view, 'front');
  assert.equal(paint[0].body.paintToken, 'mock-token');
  assert.equal(page.querySelector('.reveal__colour').getAttribute('src'), IMG.front.dataUrl);
  assert.ok(ctx.drawn > 0, 'welds were drawn');
  assert.equal(page.ctx.state.versions.length, 1);
  assert.equal(page.querySelector('.alter-form').hidden, false);
  assert.match(page.querySelector('.alter-label').textContent, /scientist/i);
  page.dispose();
});

test('an alteration rebuilds the costume, adds a version and keeps the first', async () => {
  const { deps, ctx } = makeDeps();
  const page = await mountScientist(deps);
  await submitWish(page);
  conceptReply = () => ({ status: 200, body: { concept: altered, paintToken: 'second-token' } });
  await alter(page);
  assert.ok(ctx.erased > 0, 'the old welds were undone before the redraw');
  const paint = calls.filter((c) => c.path === '/api/paint').at(-1).body;
  assert.equal(paint.alteration, 'taller collar');
  assert.equal(paint.frontImage, IMG.front.dataUrl);
  assert.equal(paint.paintToken, 'second-token');
  const { versions, current } = page.ctx.state;
  assert.equal(versions.length, 2);
  assert.equal(current, 1);
  assert.equal(versions[0].concept.name, concept.name);
  assert.equal(page.querySelectorAll('.version-btn').length, 2);
  assert.equal(page.querySelector('.reveal--erase'), null, 'the rebuild layer is gone');
  const before = calls.length;
  page.querySelector('.version-btn[data-version="0"]').click();
  await waitFor(() => page.ctx.state.current === 0);
  await tick(20);
  assert.equal(calls.length, before, 'selecting a version makes no request');
  page.dispose();
});

test('reduced motion rebuilds without an erase animation', async () => {
  env.setMedia('(prefers-reduced-motion: reduce)', true);
  const { deps, ctx } = makeDeps();
  const page = await mountScientist(deps);
  await submitWish(page);
  conceptReply = () => ({ status: 200, body: { concept: altered, paintToken: 'second-token' } });
  await alter(page);
  assert.equal(ctx.erased, 0);
  assert.equal(page.ctx.state.versions.length, 2);
  page.dispose();
});

test('sides fill bench plates and the Turntable turns with the arrow keys', async () => {
  const { deps } = makeDeps();
  const page = await mountScientist(deps);
  await submitWish(page);
  await waitFor(() => !page.querySelector('.sides-paint').hidden);
  page.querySelector('.sides-paint').click();
  await waitFor(() => ['front', 'right', 'back', 'left'].every((v) => imgSrc(page, v) === IMG[v].dataUrl));
  assert.ok(page.querySelector('.turntable.bench-plates'));
  assert.equal(page.querySelector('.turntable-page .live-drawing'), null);
  assert.equal(calls.filter((c) => c.path === '/api/paint' && c.body.view !== 'front').length, 3);
  const tt = page.querySelector('.turntable');
  tt.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  assert.equal(tt.querySelector('.turntable-page.is-active').dataset.view, 'right');
  page.dispose();
});

test('a failed side shows a retry and the others still arrive', async () => {
  const { deps } = makeDeps();
  const page = await mountScientist(deps);
  await submitWish(page);
  await waitFor(() => !page.querySelector('.sides-paint').hidden);
  failing.add('back');
  page.querySelector('.sides-paint').click();
  await waitFor(() => imgSrc(page, 'right') && imgSrc(page, 'left') && slot(page, 'back').querySelector('.side-retry'));
  failing.clear();
  slot(page, 'back').querySelector('.side-retry').click();
  await waitFor(() => imgSrc(page, 'back') === IMG.back.dataUrl);
  page.dispose();
});

test('a refusal keeps the wish and paints nothing', async () => {
  conceptReply = () => ({ status: 200, body: { refused: { reason: 'Not that one.', alternative_wish: 'A friendly ghost' } } });
  const { deps } = makeDeps();
  const page = await mountScientist(deps);
  page.querySelector('.wish-input').value = 'nope';
  page.querySelector('.wish-form').dispatchEvent(submitEvent());
  await waitFor(() => page.querySelector('.concept-refused-reason'));
  assert.equal(page.querySelector('.wish-input').value, 'nope');
  assert.match(page.querySelector('.concept-refused-title').textContent, /scientist/i);
  assert.equal(calls.some((c) => c.path === '/api/paint'), false);
  page.dispose();
});

test('an AiError while painting shows the story with retry, then retry paints', async () => {
  failing.add('front');
  const { deps } = makeDeps();
  const page = await mountScientist(deps);
  await submitWish(page);
  assert.ok(page.querySelector('.paint-error-story').textContent.length > 0);
  assert.equal(page.querySelector('.paint-error-message').textContent, 'friendly busy');
  failing.clear();
  page.querySelector('.paint-retry').click();
  await waitFor(() => page.querySelector('.reveal__colour.is-colour') && !page.querySelector('.paint-retry'));
  page.dispose();
});

test('an AiError on the concept shows the story with retry', async () => {
  conceptReply = () => ({ status: 500, body: { code: 'busy', message: 'friendly busy' } });
  const { deps } = makeDeps();
  const page = await mountScientist(deps);
  page.querySelector('.wish-input').value = 'coffee';
  page.querySelector('.wish-form').dispatchEvent(submitEvent());
  await waitFor(() => page.querySelector('.concept-error-story'));
  assert.ok(page.querySelector('.concept-retry'));
  assert.equal(calls.some((c) => c.path === '/api/paint'), false);
  page.dispose();
});

test('Make it 3D and Done open the Sorry_Moment from the scientist path', async () => {
  const { deps } = makeDeps();
  const page = await mountScientist(deps);
  await submitWish(page);
  assert.equal(page.querySelector('.finish-box').hidden, false);
  const before = calls.length;
  for (const sel of ['.make3d-btn', '.done-btn']) {
    page.querySelector(sel).click();
    assert.ok(document.querySelector('.sorry-body'), `${sel} opens the overlay`);
    document.querySelector('.overlay-close').click();
    assert.equal(document.querySelector('.sorry-body'), null);
  }
  assert.equal(calls.length, before, 'no request is made');
  page.dispose();
});

test('no file under src/pages/create mentions the old 3D word or a "coming soon" note', async () => {
  const { readdirSync, statSync } = await import('node:fs');
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = `${dir}/${name}`;
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.js')) files.push(p);
    }
  };
  walk('src/pages/create');
  assert.ok(files.length > 5);
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /forge/i, f);
    assert.doesNotMatch(text, /coming soon/i, f);
  }
});
