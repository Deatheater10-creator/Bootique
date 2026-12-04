// Task 13.2: the Loading_Scene is shown while the concept calls wait, and never with a Live_Drawing.
// Mock_Mode only: fetch is stubbed, the scene is a fake injected through ctx.deps.loading
// (jsdom never loads real three).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createCreatePage } from '../../src/pages/create/index.js';

const concept = JSON.parse(readFileSync('fixtures/concept.json', 'utf8'));
const jpg = readFileSync('fixtures/view-front.jpg');
const dataUrl = `data:image/jpeg;base64,${jpg.toString('base64')}`;

let env;
let conceptGate;   // resolves a { status, body } reply for /api/concept
let paintGate;     // resolves a { status, body } reply for /api/paint
let shown;
let disposed;
let active;
beforeEach(() => {
  env = setupDom();
  shown = 0; disposed = 0; active = 0;
  globalThis.fetch = async (path) => {
    const gate = path === '/api/paint' ? paintGate : conceptGate;
    const { status, body } = await gate();
    return { ok: status < 300, status, text: async () => JSON.stringify(body) };
  };
  conceptGate = async () => ({ status: 200, body: { concept, paintToken: 'mock-token' } });
  paintGate = async () => ({ status: 200, body: { view: 'front', dataUrl, jpeg: true, bytes: jpg.length } });
});
afterEach(() => { env.teardown(); delete globalThis.fetch; });

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const never = () => new Promise(() => {});

function fakeLoading(container) {
  shown += 1; active += 1;
  const node = document.createElement('div');
  node.className = 'fake-loading';
  container.append(node);
  let done = false;
  return { dispose() { if (done) return; done = true; disposed += 1; active -= 1; node.remove(); }, ready: Promise.resolve(false), element: node };
}

function makeDeps() {
  return {
    loading: fakeLoading,
    drawing: { getContext: () => null, raf: () => 1, caf: () => {} },
    reveal: {
      decode: async () => ({ source: {}, width: 16, height: 16 }),
      getContext: () => ({ drawImage() {}, clearRect() {}, fillRect() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) }),
      raf: (cb) => setTimeout(() => cb(0), 0),
      caf: (id) => clearTimeout(id),
      now: (() => { let t = 0; return () => { t += 1000; return t; }; })(),
    },
  };
}

async function mountTailor() {
  const page = createCreatePage();
  document.body.append(page);
  await tick();
  page.ctx.deps = makeDeps();
  page.querySelector('[data-path="tailor"]').click();
  page.querySelector('.tailor-skip')?.click();
  return page;
}

function submit(page, wish = 'coffee') {
  page.querySelector('.wish-input').value = wish;
  page.querySelector('.wish-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

test('the Loading_Scene is shown while createConcept is pending, and the status text stays', async () => {
  conceptGate = never;
  const page = await mountTailor();
  submit(page);
  await waitFor(() => page.querySelector('.loading-box .fake-loading'));
  assert.equal(shown, 1);
  assert.equal(page.querySelector('.loading-box').hidden, false);
  assert.equal(page.querySelector('.wish-status').getAttribute('role'), 'status');
  assert.ok(page.querySelector('.wish-status').textContent.length > 0);
});

test('it is removed when the concept call succeeds', async () => {
  let release;
  conceptGate = () => new Promise((r) => { release = () => r({ status: 200, body: { concept, paintToken: 'mock-token' } }); });
  const page = await mountTailor();
  submit(page);
  await waitFor(() => active === 1);
  release();
  await waitFor(() => page.querySelector('.reveal__colour.is-colour'));
  assert.equal(active, 0);
  assert.equal(disposed, 1);
  assert.equal(page.querySelector('.loading-box .fake-loading'), null);
  assert.equal(page.querySelector('.loading-box').hidden, true);
});

test('it is removed when the concept call fails with an AiError', async () => {
  conceptGate = async () => ({ status: 500, body: { error: { code: 'internal_error', message: 'oops' } } });
  const page = await mountTailor();
  submit(page);
  await waitFor(() => page.querySelector('.concept-result .concept-error, .concept-result [role="alert"], .concept-result button'));
  assert.equal(shown, 1);
  assert.equal(active, 0);
  assert.equal(page.querySelector('.loading-box .fake-loading'), null);
});

test('it is not shown while the Live_Drawing runs (front painting)', async () => {
  paintGate = never;
  const page = await mountTailor();
  submit(page);
  await waitFor(() => page.querySelector('.paint-status')?.textContent);
  await waitFor(() => page.querySelector('.costume-stage').children.length > 0, { message: 'drawing mounted' });
  assert.equal(shown, 1, 'only the concept step showed it');
  assert.equal(active, 0);
  assert.equal(page.querySelector('.loading-box .fake-loading'), null);
});

test('it is shown during the alteration text step and removed before the repaint', async () => {
  const page = await mountTailor();
  submit(page);
  await waitFor(() => page.querySelector('.reveal__colour.is-colour'));
  assert.equal(shown, 1);
  let release;
  conceptGate = () => new Promise((r) => { release = () => r({ status: 200, body: { concept: { ...concept, name: 'Altered' }, paintToken: 'mock-token' } }); });
  paintGate = never;
  page.querySelector('.alter-input').value = 'taller collar';
  page.querySelector('.alter-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => active === 1);
  assert.equal(shown, 2);
  release();
  await waitFor(() => active === 0);
  await tick(20);
  assert.equal(shown, 2, 'not shown again while the repaint drawing runs');
});

test('leaving the page removes a running Loading_Scene', async () => {
  conceptGate = never;
  const page = await mountTailor();
  submit(page);
  await waitFor(() => active === 1);
  page.dispose();
  assert.equal(active, 0);
  assert.equal(disposed, 1);
});

// ── three is only reachable through src/scenes/loading.js ──
function listJs(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listJs(full));
    else if (name.endsWith('.js')) out.push(full);
  }
  return out;
}

test('no module in src/ imports three statically; only src/scenes/loading.js imports it (dynamically)', () => {
  // Nothing is excluded: legacy src/engine, src/data and old pages were checked too and do not import three
  // (dev/ and scripts/ are outside src/ and not scanned; the 3D PoC under dev/ is not part of the site bundle).
  const staticImport = /(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*['"]three(?:\/[^'"]*)?['"]|(?:^|\n)\s*import\s*['"]three(?:\/[^'"]*)?['"]/;
  const dynamicImport = /import\(\s*['"]three(?:\/[^'"]*)?['"]\s*\)/;
  const offenders = [];
  const dynamic = [];
  for (const file of listJs('src')) {
    const code = readFileSync(file, 'utf8');
    if (staticImport.test(code)) offenders.push(file);
    if (dynamicImport.test(code)) dynamic.push(file.replaceAll('\\', '/'));
  }
  assert.deepEqual(offenders, []);
  assert.deepEqual(dynamic, ['src/scenes/loading.js']);
});

test('the workbench reaches loading.js only through a dynamic import', () => {
  const code = readFileSync('src/pages/create/workbench.js', 'utf8');
  assert.ok(/import\(\s*['"]\.\.\/\.\.\/scenes\/loading\.js['"]\s*\)/.test(code));
  assert.ok(!/^\s*import\s[^;]*scenes\/loading\.js/m.test(code));
  for (const file of listJs('src')) {
    if (file.replaceAll('\\', '/') === 'src/scenes/loading.js') continue;
    const src = readFileSync(file, 'utf8');
    assert.ok(!/^\s*import\s[^;\n]*from\s*['"][^'"]*scenes\/loading\.js['"]/m.test(src), `${file} imports loading.js statically`);
  }
});
