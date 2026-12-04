import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom, pointer } from '../helpers/dom.mjs';
import { angleFromDrag, viewIndex, createTurntable } from '../../src/pages/create/turntable.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => { env.teardown(); });

const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const active = (tt) => tt.el.querySelector('.turntable-page.is-active').dataset.view;

test('angleFromDrag wraps into [0, 360) in both directions', () => {
  for (const dx of [-1000, -200, -1, 0, 1, 100, 200, 1234]) {
    const a = angleFromDrag({ startAngle: 90, dx, width: 200 });
    assert.ok(a >= 0 && a < 360, `dx ${dx} -> ${a}`);
  }
  assert.equal(angleFromDrag({ startAngle: 0, dx: 200, width: 200 }), 0);
  assert.equal(angleFromDrag({ startAngle: 0, dx: 50, width: 200 }), 90);
  assert.equal(angleFromDrag({ startAngle: 0, dx: -50, width: 200 }), 270);
  assert.equal(angleFromDrag({ startAngle: 30, dx: 10, width: 0 }), 30);
});

test('viewIndex maps 0/90/180/270 to front/right/back/left and wraps', () => {
  assert.deepEqual([0, 90, 180, 270].map(viewIndex), [0, 1, 2, 3]);
  assert.equal(viewIndex(359), 0);
  assert.equal(viewIndex(44), 0);
  assert.equal(viewIndex(46), 1);
  assert.equal(viewIndex(-90), 3);
});

test('DOM has accessibility attributes and four pages with a live status', () => {
  const tt = createTurntable({ views: { front: 'f.jpg', right: 'r.jpg', back: 'b.jpg', left: 'l.jpg' } });
  assert.equal(tt.el.getAttribute('role'), 'group');
  assert.equal(tt.el.getAttribute('tabindex'), '0');
  assert.ok(tt.el.getAttribute('aria-label'));
  assert.equal(tt.el.querySelectorAll('.turntable-page').length, 4);
  assert.equal(tt.el.querySelectorAll('img').length, 4);
  assert.ok(tt.el.querySelector('[aria-live="polite"]').textContent.includes('1'));
  tt.dispose();
});

test('arrow keys step one view per press with wrap-around', () => {
  const seen = [];
  const tt = createTurntable({ onChange: (i) => seen.push(i) });
  document.body.append(tt.el);
  key(tt.el, 'ArrowRight');
  assert.equal(active(tt), 'right');
  key(tt.el, 'ArrowRight');
  assert.equal(active(tt), 'back');
  key(tt.el, 'ArrowLeft');
  key(tt.el, 'ArrowLeft');
  key(tt.el, 'ArrowLeft');
  assert.equal(active(tt), 'left');
  assert.deepEqual(seen, [1, 2, 1, 0, 3]);
  assert.ok(tt.el.querySelector('[aria-live]').textContent.includes('4'));
  tt.dispose();
});

test('pointer drag turns to the matching view', () => {
  const tt = createTurntable();
  document.body.append(tt.el);
  tt.el.getBoundingClientRect = () => ({ width: 200, height: 100, left: 0, top: 0 });
  tt.el.dispatchEvent(pointer('pointerdown', { clientX: 0 }));
  tt.el.dispatchEvent(pointer('pointermove', { clientX: 100 }));
  assert.equal(active(tt), 'back');
  tt.el.dispatchEvent(pointer('pointerup', { clientX: 100 }));
  key(tt.el, 'ArrowRight');
  assert.equal(active(tt), 'left');
  tt.dispose();
});

test('a missing view shows a pending page, and setViewImage fills it', () => {
  const tt = createTurntable({ views: { front: 'f.jpg' } });
  const right = tt.el.querySelector('[data-view="right"]');
  assert.ok(right.classList.contains('is-pending'));
  assert.equal(right.querySelector('img'), null);
  assert.ok(right.textContent.length > 0);
  tt.setViewImage('right', 'r.jpg');
  assert.equal(right.classList.contains('is-pending'), false);
  assert.ok(right.querySelector('img').alt.length > 0);
  tt.dispose();
});

test('dispose stops responding to input', () => {
  const tt = createTurntable();
  tt.dispose();
  key(tt.el, 'ArrowRight');
  assert.equal(tt.getIndex(), 0);
});
