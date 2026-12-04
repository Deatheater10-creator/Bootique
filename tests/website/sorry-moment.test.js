// Task 11.2: Sorry_Moment overlay. Speech, audio and storage are stubs; fetch is stubbed.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createSorryMoment } from '../../src/pages/create/sorry-moment.js';
import { createCreatePage } from '../../src/pages/create/index.js';
import { t } from '../../src/content/copy.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => { env.teardown(); delete globalThis.fetch; });

function memStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    data,
  };
}

/** audio stub: speak resolves `result` (true = spoken). */
function stubAudio(result = true) {
  const spoken = [];
  return { spoken, speak: async (text) => { spoken.push(text); return result; } };
}

function make({ audio = stubAudio(), storage = memStorage(), memory = { spoken: false }, ...rest } = {}) {
  const cancels = { n: 0 };
  const speech = { cancel: () => { cancels.n += 1; } };
  const opener = document.createElement('button');
  document.body.append(opener);
  opener.focus();
  const sorry = createSorryMoment({ audio, storage, speech, memory, returnTo: opener, ...rest });
  return { sorry, audio, storage, memory, cancels, opener };
}

test('the Japanese text and the written body are shown with and without voices', async () => {
  for (const result of [true, false]) {
    const { sorry, audio } = make({ audio: stubAudio(result) });
    sorry.open();
    await waitFor(() => audio.spoken.length === 1);
    assert.equal(document.querySelector('.overlay-title').textContent, 'ごめんなさい！');
    assert.equal(document.querySelector('.sorry-body').textContent, t('sorry.body'));
    assert.equal(document.querySelector('.sorry-wardrobe').getAttribute('href'), '#/wardrobe');
    sorry.close();
  }
});

test('spoken on the first opening, text only on the second in the same session', async () => {
  const { sorry, audio, storage } = make();
  sorry.open();
  await waitFor(() => storage.data['bootique.sorrySpoken'] === '1');
  sorry.close();
  sorry.open();
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(audio.spoken, ['ごめんなさい！']);
  assert.ok(document.querySelector('.overlay-title'));
  sorry.close();
});

test('a muted first opening leaves the flag unset and says nothing', async () => {
  const { sorry, audio, storage, memory } = make({ audio: stubAudio(false) });
  sorry.open();
  await waitFor(() => audio.spoken.length === 1);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(storage.data['bootique.sorrySpoken'], undefined);
  assert.equal(memory.spoken, false);
  sorry.close();
});

test('a storage error falls back to the in-memory flag', async () => {
  const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  const { sorry, audio, memory } = make({ storage: broken });
  sorry.open();
  await waitFor(() => memory.spoken === true);
  sorry.close();
  sorry.open();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(audio.spoken.length, 1);
  sorry.close();
});

test('focus moves in, Escape closes, focus returns and speech is cancelled', async () => {
  const { sorry, opener, cancels } = make();
  sorry.open();
  assert.ok(document.querySelector('.overlay-panel').contains(document.activeElement));
  document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(sorry.isOpen(), false);
  assert.equal(document.activeElement, opener);
  assert.ok(cancels.n >= 1);
});

test('the wardrobe link and the close button are keyboard reachable', () => {
  const { sorry } = make();
  sorry.open();
  const focusable = [...document.querySelectorAll('.overlay-panel a[href], .overlay-panel button')];
  assert.equal(focusable.length, 2);
  assert.ok(focusable.every((n) => n.tabIndex >= 0));
  sorry.close();
});

// --- integration with the Create page -------------------------------------------------------

const concept = JSON.parse(readFileSync('fixtures/concept.json', 'utf8'));
const img = (n) => {
  const buf = readFileSync(`fixtures/view-${n}.jpg`);
  return { dataUrl: `data:image/jpeg;base64,${buf.toString('base64')}`, bytes: buf.length };
};

test('the 3D and Done buttons open the Sorry_Moment, keep the state and make no forge request', async () => {
  const paths = [];
  globalThis.fetch = async (path, init) => {
    paths.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    const out = path === '/api/paint'
      ? { view: body.view, ...img('front'), jpeg: true }
      : { concept, paintToken: 'mock-token' };
    return { ok: true, status: 200, text: async () => JSON.stringify(out) };
  };
  const audio = stubAudio(false);
  const page = createCreatePage();
  document.body.append(page);
  await new Promise((r) => setTimeout(r, 0));
  const ctx2d = { drawImage() {}, clearRect() {}, fillRect() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) };
  page.ctx.deps = {
    drawing: { getContext: () => null, raf: () => 1, caf: () => {} },
    reveal: {
      decode: async () => ({ source: {}, width: 16, height: 16 }),
      getContext: () => ctx2d,
      raf: (cb) => setTimeout(() => cb(0), 0),
      caf: (id) => clearTimeout(id),
      now: (() => { let n = 0; return () => { n += 1000; return n; }; })(),
    },
    sorry: { audio, storage: memStorage(), speech: { cancel() {} }, memory: { spoken: false } },
  };
  page.querySelector('[data-path="tailor"]').click();
  page.querySelector('.tailor-skip')?.click();
  assert.equal(page.querySelector('.finish-box').hidden, true);
  page.querySelector('.wish-input').value = 'coffee';
  page.querySelector('.wish-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => !page.querySelector('.finish-box').hidden);

  const before = { versions: page.ctx.state.versions.length, current: page.ctx.state.current };
  for (const sel of ['.make3d-btn', '.done-btn']) {
    page.querySelector(sel).click();
    assert.ok(document.querySelector('.sorry-body'), `${sel} opens the overlay`);
    document.querySelector('.overlay-close').click();
    assert.equal(document.querySelector('.sorry-body'), null);
  }
  assert.deepEqual({ versions: page.ctx.state.versions.length, current: page.ctx.state.current }, before);
  assert.ok(page.querySelector('.costume-stage img'), 'costume still shown');
  assert.ok(!paths.some((p) => /forge/i.test(p)), 'no forge request');
  page.dispose();
});
