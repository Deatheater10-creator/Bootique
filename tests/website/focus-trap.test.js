import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from '../helpers/dom.mjs';
import { nextFocusIndex, trapFocus } from '../../src/lib/focus-trap.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => { env.teardown(); });

function setup(inner) {
  document.body.innerHTML = `<button id="opener">open</button><div id="box">${inner}</div>`;
  return { box: document.getElementById('box'), opener: document.getElementById('opener') };
}
function press(key, shiftKey = false) {
  const target = document.activeElement || document.body;
  const ev = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
  target.dispatchEvent(ev);
  return ev;
}

test('nextFocusIndex cycles and handles nothing focused', () => {
  assert.equal(nextFocusIndex(3, 0, false), 1);
  assert.equal(nextFocusIndex(3, 2, false), 0);
  assert.equal(nextFocusIndex(3, 0, true), 2);
  assert.equal(nextFocusIndex(3, -1, false), 0);
  assert.equal(nextFocusIndex(3, -1, true), 2);
  assert.equal(nextFocusIndex(0, -1, false), -1);
});

test('focus moves in, Tab and Shift+Tab cycle', () => {
  const { box } = setup('<button id="a">a</button><button id="b" disabled>b</button><a id="c" href="#x">c</a><input id="d" type="hidden"><button id="e" hidden>e</button>');
  trapFocus(box, {});
  assert.equal(document.activeElement.id, 'a');
  press('Tab');
  assert.equal(document.activeElement.id, 'c');
  press('Tab');
  assert.equal(document.activeElement.id, 'a');
  press('Tab', true);
  assert.equal(document.activeElement.id, 'c');
});

test('focus outside the container is pulled back on Tab', () => {
  const { box, opener } = setup('<button id="a">a</button><button id="b">b</button>');
  trapFocus(box, {});
  opener.focus();
  press('Tab');
  assert.equal(document.activeElement.id, 'a');
});

test('Escape calls onEscape', () => {
  const { box } = setup('<button>a</button>');
  let n = 0;
  trapFocus(box, { onEscape: () => { n++; } });
  press('Escape');
  assert.equal(n, 1);
});

test('release returns focus to returnTo and removes the listener', () => {
  const { box, opener } = setup('<button id="a">a</button><button id="b">b</button>');
  let esc = 0;
  const release = trapFocus(box, { onEscape: () => { esc++; }, returnTo: opener });
  release();
  assert.equal(document.activeElement, opener);
  press('Escape');
  press('Tab');
  assert.equal(esc, 0);
  assert.equal(document.activeElement, opener);
  release();
});

test('container without focusable children gets tabindex -1 and focus', () => {
  const { box } = setup('<p>text</p>');
  const release = trapFocus(box, {});
  assert.equal(box.getAttribute('tabindex'), '-1');
  assert.equal(document.activeElement, box);
  const ev = press('Tab');
  assert.equal(ev.defaultPrevented, true);
  assert.equal(document.activeElement, box);
  release();
});
