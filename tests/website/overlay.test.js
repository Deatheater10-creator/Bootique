import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { createOverlay } from '../../src/components/overlay.js';
import { storyMessage, storyKey } from '../../src/lib/errors-story.js';
import { AiError } from '../../src/ai/client.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => { env.teardown(); });

function press(key, shiftKey = false) {
  const target = document.activeElement || document.body;
  const ev = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
  target.dispatchEvent(ev);
}

function makeButtons() {
  const a = document.createElement('button');
  a.type = 'button';
  a.id = 'a';
  a.textContent = 'a';
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'b';
  b.textContent = 'b';
  return [a, b];
}

test('overlay has dialog semantics and moves focus in', () => {
  document.body.innerHTML = '<button id="opener">open</button>';
  const opener = document.getElementById('opener');
  opener.focus();
  const ov = createOverlay({ title: 'Heading', content: makeButtons() });
  ov.open();
  const dlg = document.querySelector('[role="dialog"]');
  assert.equal(dlg.getAttribute('aria-modal'), 'true');
  const label = document.getElementById(dlg.getAttribute('aria-labelledby'));
  assert.equal(label.textContent, 'Heading');
  assert.equal(document.activeElement.id, 'a');
});

test('Tab cycles inside the overlay', () => {
  const ov = createOverlay({ title: 'T', content: makeButtons() });
  ov.open();
  // buttons: a, b, close
  press('Tab');
  assert.equal(document.activeElement.id, 'b');
  press('Tab');
  assert.equal(document.activeElement.className, 'overlay-close');
  press('Tab');
  assert.equal(document.activeElement.id, 'a');
  press('Tab', true);
  assert.equal(document.activeElement.className, 'overlay-close');
});

test('Escape closes and focus returns to the opener', () => {
  document.body.innerHTML = '<button id="opener">open</button>';
  const opener = document.getElementById('opener');
  opener.focus();
  let closed = 0;
  const ov = createOverlay({ title: 'T', content: makeButtons(), onClose: () => { closed += 1; } });
  ov.open();
  press('Escape');
  assert.equal(ov.isOpen(), false);
  assert.equal(closed, 1);
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, opener);
});

test('non-dismissable overlay ignores Escape and has no close button', () => {
  const ov = createOverlay({ title: 'T', content: makeButtons(), dismissable: false });
  ov.open();
  press('Escape');
  assert.equal(ov.isOpen(), true);
  assert.equal(document.querySelector('.overlay-close'), null);
  ov.dispose();
  assert.equal(ov.isOpen(), false);
});

test('storyMessage gives text for every known code and nothing for aborted', () => {
  const codes = ['bad_request', 'invalid_token', 'limit_reached', 'busy', 'timeout', 'refused',
    'missing_env', 'store_unavailable', 'internal_error', 'images_unavailable', 'network',
    'conversion_failed'];
  for (const code of codes) {
    assert.notEqual(storyMessage(new AiError(code, 'x')), '', code);
  }
  assert.equal(storyMessage(new AiError('aborted', 'x')), '');
  assert.equal(storyKey('limit_reached'), 'err.story.limit');
});

test('unknown or missing code gives the generic story text', () => {
  const generic = storyMessage({ code: 'something_new' });
  assert.notEqual(generic, '');
  assert.equal(storyMessage(null), generic);
  assert.equal(storyMessage({ code: '__proto__' }), generic);
});

test('overlay.css exists and is imported once in main.js', () => {
  const main = readFileSync('src/main.js', 'utf8');
  assert.equal(main.split('./styles/overlay.css').length - 1, 1);
  assert.match(readFileSync('src/styles/overlay.css', 'utf8'), /\.overlay/);
});
