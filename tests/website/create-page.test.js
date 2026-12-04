import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { createCreatePage } from '../../src/pages/create/index.js';

let env;
let fetchCalls;
beforeEach(() => {
  env = setupDom();
  fetchCalls = 0;
  globalThis.fetch = async () => { fetchCalls += 1; throw new Error('no network in tests'); };
});
afterEach(() => { env.teardown(); delete globalThis.fetch; });

const tick = () => new Promise((r) => setTimeout(r, 0));

async function mount() {
  const page = createCreatePage();
  document.body.append(page);
  await tick();
  return page;
}

test('chooser has two keyboard-reachable buttons and no close button', async () => {
  const page = await mount();
  const buttons = [...page.querySelectorAll('.overlay button')];
  assert.deepEqual(buttons.map((b) => b.dataset.path), ['tailor', 'scientist']);
  assert.equal(page.querySelector('.overlay-close'), null);
  assert.ok(buttons.every((b) => b.tabIndex >= 0 && b.tagName === 'BUTTON'));
  assert.equal(document.activeElement, buttons[0]);
  page.dispose();
});

test('choosing Tailor sets the path and starts the tailor scene', async () => {
  const page = await mount();
  page.querySelector('[data-path="tailor"]').click();
  assert.equal(page.ctx.state.path, 'tailor');
  assert.equal(page.querySelector('.overlay'), null);
  assert.ok(page.querySelector('.tailor-scene'));
  page.dispose();
});

test('choosing Scientist sets the path and starts the scientist scene', async () => {
  const page = await mount();
  page.querySelector('[data-path="scientist"]').click();
  assert.equal(page.ctx.state.path, 'scientist');
  assert.equal(page.querySelector('.overlay'), null);
  assert.ok(page.querySelector('.scientist-scene'));
  page.dispose();
});

test('leaving the page aborts the controller and closes the chooser', async () => {
  const page = await mount();
  const run = page.ctx.newRun();
  assert.equal(run.signal.aborted, false);
  page.dispose();
  assert.equal(run.signal.aborted, true);
  assert.equal(document.querySelector('.overlay'), null);
});

test('disposing before the chooser opens never opens it', async () => {
  const page = createCreatePage();
  document.body.append(page);
  page.dispose();
  await tick();
  assert.equal(document.querySelector('.overlay'), null);
});

test('creating the page makes no network call', async () => {
  const page = await mount();
  assert.equal(fetchCalls, 0);
  page.dispose();
});

test('no file in src/pages/create/ imports or mentions forge', () => {
  const dir = new URL('../../src/pages/create/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /forge/i, f);
    for (const m of src.matchAll(/from\s+'([^']+)'/g)) {
      if (m[1].includes('/ai/')) {
        assert.match(m[1], /ai\/(concept|paint|client)\.js$/, `${f} imports ${m[1]}`);
      }
    }
  }
});

test('router uses the new create module and the legacy file stays on disk', () => {
  const main = readFileSync('src/main.js', 'utf8');
  assert.match(main, /pages\/create\/index\.js/);
  assert.doesNotMatch(main, /pages\/create\.js/);
  assert.match(readFileSync('src/pages/create.js', 'utf8'), /createCreatePage/);
});
