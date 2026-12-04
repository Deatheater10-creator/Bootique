import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import fc from 'fast-check';
import {
  createSkeletons, SKELETON_COUNT, SLOT_WIDTH, FRICTION, KEY_SCROLL_IMPULSE,
  proximity, facing, turnAngle, composeTransform, BASE_FACING,
} from '../../src/pages/wardrobe/skeletons.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => env.teardown());

/** Manual frame driver: nothing runs until the test calls `tick()`. */
function harness({ reduced = false, count } = {}) {
  const frames = new Map();
  let id = 1;
  const cancelled = [];
  const container = document.createElement('div');
  document.body.append(container);
  const sk = createSkeletons(container, {
    raf: (cb) => { frames.set(id, cb); return id++; },
    caf: (i) => { cancelled.push(i); frames.delete(i); },
    reducedMotion: () => reduced,
    count,
  });
  let scroll = 0;
  Object.defineProperty(sk.el, 'scrollLeft', { get: () => scroll, set: (v) => { scroll = v; }, configurable: true });
  const tick = () => {
    const [fid, cb] = [...frames.entries()][0] ?? [];
    if (!cb) return false;
    frames.delete(fid);
    cb(0);
    return true;
  };
  const runToRest = (limit = 5000) => {
    let n = 0;
    while (tick()) { if (++n > limit) throw new Error('loop never stopped'); }
    return n;
  };
  return { sk, frames, cancelled, tick, runToRest, get scroll() { return scroll; } };
}

function pointer(type, props) {
  const e = new window.Event(type, { bubbles: true });
  Object.assign(e, { pointerId: 1, pointerType: 'mouse', clientX: 0, ...props });
  return e;
}
const key = (k) => new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });

test('proximity: 1 at the hook, 0 at the radius and beyond, monotonic', () => {
  assert.equal(proximity(0), 1);
  assert.equal(proximity(300), 0);
  assert.equal(proximity(900), 0);
  assert.equal(proximity(150), 0.5);
  assert.equal(proximity(NaN), 0);
  fc.assert(fc.property(fc.double({ min: 0, max: 1000, noNaN: true }), fc.double({ min: 0, max: 1000, noNaN: true }), (a, b) => {
    const [near, far] = a <= b ? [a, b] : [b, a];
    const pn = proximity(near);
    return pn >= proximity(far) && pn >= 0 && pn <= 1;
  }));
});

test('facing: the side photo faces left, so only a cursor to the right mirrors it', () => {
  assert.equal(BASE_FACING, -1);
  assert.equal(facing(500, 100), 1);   // cursor left of the skeleton: no mirror
  assert.equal(facing(100, 500), -1);  // cursor right of the skeleton: mirrored
  assert.equal(facing(100, 100), 1);
});

test('turnAngle and composeTransform: up to 12 deg, one combined transform', () => {
  assert.equal(turnAngle(0), 0);
  assert.equal(turnAngle(1), 12);
  assert.equal(turnAngle(5), 12);
  assert.equal(turnAngle(-1), 0);
  const tr = composeTransform({ sway: 3, mirror: -1, closeness: 0.5 });
  assert.match(tr, /rotate\(3\.000deg\) scaleX\(-1\) rotateY\(6\.000deg\)/);
});

test('seven photo skeletons: two stacked decorative images each, brass rail, wider than the view', () => {
  const h = harness();
  assert.equal(SKELETON_COUNT, 7);
  assert.equal(h.sk.skeletons.length, 7);
  assert.equal(h.sk.el.querySelectorAll('svg').length, 0);
  const items = [...h.sk.el.querySelectorAll('.wardrobe-skeleton')];
  for (const item of items) {
    const imgs = item.querySelectorAll('img');
    assert.equal(imgs.length, 2);
    assert.equal(imgs[0].getAttribute('src'), '/assets/wardrobe/skeleton/skeleton-side.webp');
    assert.equal(imgs[1].getAttribute('src'), '/assets/wardrobe/skeleton/skeleton-turn.webp');
    for (const img of imgs) {
      assert.equal(img.getAttribute('alt'), '');
      assert.equal(img.getAttribute('aria-hidden'), 'true');
      assert.equal(img.getAttribute('width'), '600');
      assert.equal(img.getAttribute('height'), '2200');
      assert.equal(img.getAttribute('loading'), 'lazy');
      assert.equal(img.draggable, false);
    }
  }
  assert.ok(h.sk.el.querySelector('.wardrobe-skeletons__rail'));
  assert.equal(h.sk.el.querySelectorAll('.wardrobe-skeleton__hook').length, 7);
  assert.equal(parseInt(h.sk.row.style.minWidth, 10), 7 * SLOT_WIDTH);
  const scales = new Set([...h.sk.el.querySelectorAll('.wardrobe-skeleton')].map((s) => s.style.getPropertyValue('--bt-skel-scale')));
  assert.ok(scales.size > 1, 'small variations between skeletons');
});

test('a near cursor fades the turn image in and mirrors skeletons right of it; leaving fades it out', () => {
  const h = harness({ count: 2 });
  const [a, b] = h.sk.skeletons;
  a.el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 160, height: 300 });   // centre x 80
  b.el.getBoundingClientRect = () => ({ left: 700, top: 0, width: 160, height: 300 }); // far away
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 20, clientY: 150 }));
  h.runToRest();
  assert.ok(Number(a.turn.style.opacity) > 0.5, 'near skeleton shows the turn image');
  assert.equal(Number(b.turn.style.opacity), 0, 'far skeleton does not');
  assert.equal(a.mirror, 1, 'cursor to its left: base facing');
  assert.match(a.figure.style.transform, /rotateY\([1-9]/);
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 140, clientY: 150 }));
  h.runToRest();
  assert.equal(a.mirror, -1, 'cursor to its right: mirrored');
  assert.match(a.figure.style.transform, /scaleX\(-1\)/);
  h.sk.el.dispatchEvent(new window.Event('pointerleave'));
  h.runToRest();
  assert.equal(Number(a.turn.style.opacity), 0);
});

test('the group is focusable with a label from copy', () => {
  const h = harness();
  assert.equal(h.sk.el.getAttribute('tabindex'), '0');
  assert.equal(h.sk.el.getAttribute('role'), 'group');
  assert.ok(h.sk.el.getAttribute('aria-label').length > 0);
});

test('pointer movement changes the angle of the skeletons', () => {
  const h = harness();
  assert.ok(h.sk.skeletons.every((s) => s.angle === 0));
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 100 }));
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 140 }));
  assert.ok(h.sk.skeletons.some((s) => s.velocity !== 0 || s.angle !== 0));
  assert.equal(h.frames.size, 1, 'one frame requested');
  h.tick();
  assert.ok(h.sk.skeletons.some((s) => Math.abs(s.angle) > 0));
});

test('drag scrolls the row, and inertia keeps scrolling after release with v *= 0.94', () => {
  const h = harness();
  h.sk.el.dispatchEvent(pointer('pointerdown', { clientX: 300 }));
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 280 }));
  assert.equal(h.scroll, 20);
  assert.equal(h.sk.scrollVelocity, 20);
  h.sk.el.dispatchEvent(pointer('pointerup', { clientX: 280 }));
  const before = h.scroll;
  h.tick();
  assert.equal(h.scroll, before + 20);
  assert.ok(Math.abs(h.sk.scrollVelocity - 20 * FRICTION) < 1e-9);
});

test('the loop stops by itself once everything is at rest', () => {
  const h = harness();
  h.sk.el.dispatchEvent(pointer('pointerdown', { clientX: 300 }));
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 250 }));
  h.sk.el.dispatchEvent(pointer('pointerup', { clientX: 250 }));
  const frames = h.runToRest();
  assert.ok(frames > 1);
  assert.equal(h.frames.size, 0, 'no frame left scheduled');
  assert.equal(h.sk.running, false);
  assert.equal(h.sk.scrollVelocity, 0);
  assert.ok(h.sk.skeletons.every((s) => s.angle === 0 && s.velocity === 0));
});

test('arrow keys on the focused row apply a fixed impulse', () => {
  const h = harness();
  const right = key('ArrowRight');
  h.sk.el.dispatchEvent(right);
  assert.equal(right.defaultPrevented, true);
  assert.equal(h.sk.scrollVelocity, KEY_SCROLL_IMPULSE);
  h.tick();
  assert.equal(h.scroll, KEY_SCROLL_IMPULSE);
  h.runToRest();
  const afterRight = h.scroll;
  assert.ok(afterRight > KEY_SCROLL_IMPULSE);
  const left = key('ArrowLeft');
  h.sk.el.dispatchEvent(left);
  assert.equal(h.sk.scrollVelocity, -KEY_SCROLL_IMPULSE);
  h.runToRest();
  assert.ok(h.scroll < afterRight);
  const other = key('a');
  h.sk.el.dispatchEvent(other);
  assert.equal(other.defaultPrevented, false);
});

test('reduced motion adds no listeners and no animation loop, and leaves arrows native', () => {
  const h = harness({ reduced: true });
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 100 }));
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 160 }));
  const k = key('ArrowRight');
  h.sk.el.dispatchEvent(k);
  assert.equal(k.defaultPrevented, false, 'native scrolling handles the arrow');
  assert.equal(h.frames.size, 0);
  assert.equal(h.sk.running, false);
  assert.ok(h.sk.skeletons.every((s) => s.angle === 0));
  assert.equal(h.scroll, 0);
  assert.ok(h.sk.skeletons.every((s) => s.turn.hidden && s.figure.style.transform === ''), 'side image only, no transform');
  assert.equal(h.sk.el.getAttribute('tabindex'), '0');
});

test('dispose cancels the frame, removes listeners and the element', () => {
  const h = harness();
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 100 }));
  h.sk.el.dispatchEvent(pointer('pointermove', { clientX: 150 }));
  assert.equal(h.frames.size, 1);
  const el = h.sk.el;
  h.sk.dispose();
  assert.equal(h.cancelled.length, 1);
  assert.equal(el.isConnected, false);
  el.dispatchEvent(key('ArrowRight'));
  assert.equal(h.frames.size, 0);
});

test('wardrobe.css exists, is imported once, and uses the --bt-* palette', () => {
  const main = readFileSync('src/main.js', 'utf8');
  assert.equal(main.split('./styles/wardrobe.css').length - 1, 1);
  const css = readFileSync('src/styles/wardrobe.css', 'utf8');
  assert.match(css, /var\(--bt-/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'colours come from the palette variables');
  assert.match(css, /brightness\(0\.85\) sepia\(0\.15\)/);
  assert.match(css, /interior\.webp/);
});
