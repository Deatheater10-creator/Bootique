// Task 8.2: "Paint 360°" on the tailor path: sides fill a Turntable, one failure does not stop the rest.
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
let delays;
let failing;
let conceptReply;
beforeEach(() => {
  env = setupDom();
  calls = [];
  delays = {};
  failing = new Set();
  conceptReply = () => ({ concept, paintToken: 'mock-token' });
  globalThis.fetch = async (path, init) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    let status = 200;
    let out;
    if (path === '/api/paint') {
      await new Promise((r) => setTimeout(r, delays[body.view] ?? 0));
      if (failing.has(body.view)) { status = 500; out = { code: 'timeout', message: 'too slow' }; }
      else out = { view: body.view, dataUrl: IMG[body.view].dataUrl, jpeg: true, bytes: IMG[body.view].bytes };
    } else out = conceptReply();
    return { ok: status < 300, status, text: async () => JSON.stringify(out) };
  };
});
afterEach(() => { env.teardown(); delete globalThis.fetch; });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function makeDeps() {
  const ctx = { drawImage() {}, clearRect() {}, fillRect() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) };
  return {
    drawing: { getContext: () => null, raf: () => 1, caf: () => {} },
    reveal: {
      decode: async () => ({ source: {}, width: 16, height: 16 }),
      getContext: () => ctx,
      raf: (cb) => setTimeout(() => cb(0), 0),
      caf: (id) => clearTimeout(id),
      now: (() => { let t = 0; return () => { t += 1000; return t; }; })(),
    },
  };
}

async function mountWithFront() {
  const page = createCreatePage();
  document.body.append(page);
  await tick();
  page.ctx.deps = makeDeps();
  page.querySelector('[data-path="tailor"]').click();
  page.querySelector('.tailor-skip')?.click();
  page.querySelector('.wish-input').value = 'coffee';
  page.querySelector('.wish-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => !page.querySelector('.sides-paint').hidden);
  return page;
}

const slot = (page, view) => page.querySelector(`.turntable-page[data-view="${view}"]`);
const imgSrc = (page, view) => slot(page, view)?.querySelector('img')?.getAttribute('src');
const allArrived = (page) => ['front', 'right', 'back', 'left'].every((v) => imgSrc(page, v) === IMG[v].dataUrl);

test('the Paint 360° button is shown once the front exists', async () => {
  const page = createCreatePage();
  document.body.append(page);
  await tick();
  page.querySelector('[data-path="tailor"]').click();
  page.querySelector('.tailor-skip')?.click();
  assert.equal(page.querySelector('.sides-paint').hidden, true);
  page.dispose();
  const painted = await mountWithFront();
  assert.equal(painted.querySelector('.sides-paint').hidden, false);
  painted.dispose();
});

test('views arrive in any order and fill the right slots, with a drawing in the pending ones', async () => {
  const page = await mountWithFront();
  delays = { right: 600, back: 5, left: 300 }; // wide gaps so the pending checks cannot race
  page.querySelector('.sides-paint').click();
  await waitFor(() => imgSrc(page, 'back') === IMG.back.dataUrl);
  assert.equal(imgSrc(page, 'back'), IMG.back.dataUrl);
  assert.ok(slot(page, 'right').classList.contains('is-pending'));
  assert.ok(slot(page, 'right').querySelector('.live-drawing'), 'pending slot shows the Live_Drawing');
  assert.equal(slot(page, 'left').querySelector('img'), null);
  await waitFor(() => allArrived(page) && !page.querySelector('.live-drawing'));
  assert.equal(imgSrc(page, 'front'), IMG.front.dataUrl);
  assert.equal(imgSrc(page, 'right'), IMG.right.dataUrl);
  assert.equal(imgSrc(page, 'left'), IMG.left.dataUrl);
  assert.equal(page.querySelector('.live-drawing'), null);
  const paints = calls.filter((c) => c.path === '/api/paint' && c.body.view !== 'front');
  assert.equal(paints.length, 3);
  assert.ok(paints.every((c) => c.body.paintToken === 'mock-token' && c.body.frontImage === IMG.front.dataUrl));
  page.dispose();
});

test('one failed view leaves the others working and retry fills it with the same token', async () => {
  const page = await mountWithFront();
  failing.add('right');
  page.querySelector('.sides-paint').click();
  await waitFor(() => imgSrc(page, 'back') && imgSrc(page, 'left') && slot(page, 'right').querySelector('.side-retry'));
  assert.equal(imgSrc(page, 'back'), IMG.back.dataUrl);
  assert.equal(imgSrc(page, 'left'), IMG.left.dataUrl);
  const retry = slot(page, 'right').querySelector('.side-retry');
  assert.ok(retry, 'failed view has a retry button');
  assert.equal(slot(page, 'right').querySelector('.live-drawing'), null);
  failing.clear();
  const before = calls.length;
  retry.click();
  await waitFor(() => imgSrc(page, 'right') === IMG.right.dataUrl && !slot(page, 'right').querySelector('.side-retry'));
  const added = calls.slice(before);
  assert.equal(added.length, 1);
  assert.equal(added[0].body.view, 'right');
  assert.equal(added[0].body.paintToken, 'mock-token');
  assert.equal(imgSrc(page, 'right'), IMG.right.dataUrl);
  assert.equal(slot(page, 'right').querySelector('.side-retry'), null);
  assert.equal(imgSrc(page, 'back'), IMG.back.dataUrl);
  page.dispose();
});

test('the Turntable moves through all four views by keyboard', async () => {
  const page = await mountWithFront();
  page.querySelector('.sides-paint').click();
  await waitFor(() => allArrived(page));
  const tt = page.querySelector('.turntable');
  const active = () => tt.querySelector('.turntable-page.is-active').dataset.view;
  assert.equal(active(), 'front');
  const seen = [];
  for (let i = 0; i < 4; i++) {
    tt.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    seen.push(active());
  }
  assert.deepEqual(seen, ['right', 'back', 'left', 'front']);
  page.dispose();
});

test('sides belong to a version: switching versions shows them without an AI call', async () => {
  const page = await mountWithFront();
  page.querySelector('.sides-paint').click();
  await waitFor(() => allArrived(page));
  conceptReply = () => ({ concept: altered, paintToken: 'second-token' });
  page.querySelector('.alter-input').value = 'taller collar';
  page.querySelector('.alter-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => page.ctx.state.versions.length === 2 && !page.querySelector('.sides-paint').hidden && !page.querySelector('.turntable'));
  assert.equal(page.ctx.state.versions.length, 2);
  assert.equal(page.querySelector('.turntable'), null, 'new version has no sides yet');
  assert.equal(page.querySelector('.sides-paint').hidden, false);
  const before = calls.length;
  page.querySelector('.version-btn[data-version="0"]').click();
  await waitFor(() => imgSrc(page, 'right') === IMG.right.dataUrl && page.querySelector('.sides-paint').hidden);
  await tick(20); // settle: no late fetch may start
  assert.equal(calls.length, before);
  assert.equal(imgSrc(page, 'right'), IMG.right.dataUrl);
  assert.equal(imgSrc(page, 'left'), IMG.left.dataUrl);
  assert.equal(page.querySelector('.sides-paint').hidden, true);
  page.dispose();
});
