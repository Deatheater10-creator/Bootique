import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom, pointer } from './helpers/dom.mjs';
import { createGarmentPreview } from '../src/components/garment-preview.js';
import { getCuratedOutfit } from '../src/data/catalogue.js';
import { hitTest } from '../src/engine/hit-test.js';

let env, preview;
beforeEach(() => {
  env = setupDom();
  // Map client coordinates to canvas units 1:1 for every element.
  const rect = () => ({ left: 0, top: 0, right: 400, bottom: 600, width: 400, height: 600, x: 0, y: 0 });
  env.window.HTMLElement.prototype.getBoundingClientRect = rect;
  env.window.Element.prototype.getBoundingClientRect = rect;
});
afterEach(() => { preview?.destroy(); preview = null; env.teardown(); });

const make = () => {
  preview = createGarmentPreview(getCuratedOutfit('coven-witch'), { controls: true });
  document.body.append(preview.element);
  return preview;
};
const keydown = (target, key) => target.dispatchEvent(new env.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

function findHit(p) {
  for (let y = 0; y < 600; y += 10) for (let x = 0; x < 400; x += 10) {
    const id = hitTest(p.resolved, x, y);
    if (id) return { id, x, y };
  }
  return null;
}

test('exactly one live region, and no details or zoom aria-live', () => {
  const p = make();
  assert.equal(p.element.querySelectorAll('[aria-live]').length, 1);
  assert.equal(p.element.querySelector('[aria-live]').getAttribute('aria-atomic'), 'true');
});

test('unavailable controls use aria-disabled, never disabled, and stay focusable', () => {
  const p = make();
  assert.equal(p.element.querySelectorAll('[disabled]').length, 0);
  const off = [...p.element.querySelectorAll('[aria-disabled="true"]')];
  assert.ok(off.length > 0);
  const view = off.find(n => n.getAttribute('data-gp-key')?.startsWith('view:'));
  if (view) {
    assert.ok(view.title);
    assert.ok(view.getAttribute('aria-describedby'));
  }
  off[0].focus();
  assert.equal(document.activeElement, off[0]);
});

test('ArrowRight moves focus within the display group', () => {
  const p = make();
  const first = p.element.querySelector('[data-gp-key="mode:composite"]');
  first.focus();
  keydown(first, 'ArrowRight');
  assert.equal(document.activeElement.getAttribute('data-gp-key'), 'mode:layered');
  const tabbable = [...p.element.querySelectorAll('[data-gp-group="display"] button, .gp-group[aria-label="Display"] button')]
    .filter(b => b.tabIndex === 0);
  assert.equal(tabbable.length, 1);
});

test('Escape clears the selection', () => {
  const p = make();
  const hit = findHit(p);
  assert.ok(hit);
  p.select(hit.id);
  assert.equal(p.getState().selected, hit.id);
  keydown(p.element.querySelector('.gp-viewport'), 'Escape');
  assert.equal(p.getState().selected, null);
});

test('a quick tap on a component selects it, and a second tap clears it', () => {
  const p = make();
  const hit = findHit(p);
  assert.ok(hit);
  const vp = p.element.querySelector('.gp-viewport');
  const tap = () => {
    vp.dispatchEvent(pointer('pointerdown', { clientX: hit.x, clientY: hit.y }));
    vp.dispatchEvent(pointer('pointerup', { clientX: hit.x, clientY: hit.y }));
  };
  tap();
  assert.equal(p.getState().selected, hit.id);
  tap();
  assert.equal(p.getState().selected, null);
});

test('destroy leaves the live region silent and removes listeners', () => {
  const p = make();
  const live = p.element.querySelector('[aria-live]');
  p.select(findHit(p).id);
  assert.notEqual(live.textContent, '');
  p.destroy();
  assert.equal(live.textContent, '');
  const vp = p.element.querySelector('.gp-viewport');
  const before = p.getState().selected;
  keydown(vp, '+');
  assert.equal(p.getState().zoom, 1);
  assert.equal(live.textContent, '');
  assert.equal(p.getState().selected, before);
});
