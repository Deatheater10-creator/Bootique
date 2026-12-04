import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from '../helpers/dom.mjs';
import { mountLazyVideo } from '../../src/lib/lazy-video.js';

let env;
let observers;
let probes;

class FakeIO {
  constructor(cb, opts) { this.cb = cb; this.opts = opts || {}; this.disconnected = false; observers.push(this); }
  observe(el) { this.el = el; }
  disconnect() { this.disconnected = true; }
  fire(isIntersecting, ratio = isIntersecting ? 1 : 0) {
    this.cb([{ isIntersecting, intersectionRatio: ratio, target: this.el }]);
  }
}
class FakeImage {
  constructor() { probes.push(this); }
  set src(v) { this._src = v; }
}

beforeEach(() => {
  env = setupDom();
  observers = [];
  probes = [];
  globalThis.IntersectionObserver = FakeIO;
  globalThis.Image = FakeImage;
});
afterEach(() => {
  delete globalThis.IntersectionObserver;
  delete globalThis.Image;
  env.teardown();
});

function makeVideo(playImpl) {
  document.body.innerHTML = '<div id="wrap"><video id="v"></video></div>';
  const v = document.getElementById('v');
  v.calls = { play: 0, pause: 0, load: 0 };
  v.play = () => { v.calls.play++; return playImpl ? playImpl() : Promise.resolve(); };
  v.pause = () => { v.calls.pause++; };
  v.load = () => { v.calls.load++; };
  return v;
}
const near = () => observers.find((o) => o.opts.rootMargin === '100% 0px');
const half = () => observers.find((o) => o.opts.rootMargin !== '100% 0px');
const tick = () => new Promise((r) => setTimeout(r, 0));

test('sets the required attributes and no src before intersection', () => {
  const v = makeVideo();
  mountLazyVideo(v, { src: '/a.mp4', poster: '/a.jpg' });
  assert.equal(v.getAttribute('preload'), 'none');
  assert.ok(v.muted && v.loop && v.playsInline);
  assert.equal(v.getAttribute('poster'), '/a.jpg');
  assert.equal(v.hasAttribute('src'), false);
  assert.equal(near().opts.rootMargin, '100% 0px');
});

test('src is set and load() called once, only on intersection', () => {
  const v = makeVideo();
  mountLazyVideo(v, { src: '/a.mp4', poster: '/a.jpg' });
  near().fire(false);
  assert.equal(v.hasAttribute('src'), false);
  near().fire(true);
  near().fire(true);
  assert.equal(v.getAttribute('src'), '/a.mp4');
  assert.equal(v.calls.load, 1);
});

test('plays at 0.5 or more and pauses below', () => {
  const v = makeVideo();
  mountLazyVideo(v, { src: '/a.mp4', poster: '/a.jpg' });
  half().fire(true, 0.3);
  assert.equal(v.calls.play, 0);
  assert.equal(v.calls.pause, 1);
  half().fire(true, 0.5);
  assert.equal(v.calls.play, 1);
  half().fire(false, 0);
  assert.equal(v.calls.pause, 2);
});

test('autoplay false never plays and has no play observer', () => {
  const v = makeVideo();
  mountLazyVideo(v, { src: '/a.mp4', poster: '/a.jpg', autoplay: false });
  assert.equal(observers.length, 1);
  near().fire(true);
  assert.equal(v.calls.play, 0);
  assert.equal(v.getAttribute('src'), '/a.mp4');
});

test('missing poster shows the dark placeholder', () => {
  const v = makeVideo();
  mountLazyVideo(v, { src: '/a.mp4' });
  assert.equal(v.hasAttribute('poster'), false);
  assert.equal(document.querySelectorAll('.video-placeholder').length, 1);
  assert.equal(document.querySelector('.video-placeholder').previousElementSibling, v);
});

test('poster load error removes the poster and shows the placeholder', () => {
  const v = makeVideo();
  mountLazyVideo(v, { src: '/a.mp4', poster: '/missing.jpg' });
  assert.equal(document.querySelector('.video-placeholder'), null);
  probes[0].onerror();
  assert.equal(v.hasAttribute('poster'), false);
  assert.equal(document.querySelectorAll('.video-placeholder').length, 1);
});

test('video error falls back and calls onFail', () => {
  const v = makeVideo();
  let fails = 0;
  mountLazyVideo(v, { src: '/a.mp4', onFail: () => fails++ });
  v.dispatchEvent(new Event('error'));
  assert.equal(fails, 1);
  assert.equal(document.querySelectorAll('.video-placeholder').length, 1);
  v.dispatchEvent(new Event('error'));
  assert.equal(fails, 1);
});

test('video error with a working poster keeps the poster and adds no placeholder', () => {
  const v = makeVideo();
  let fails = 0;
  mountLazyVideo(v, { src: '/a.mp4', poster: '/a.jpg', onFail: () => fails++ });
  v.dispatchEvent(new Event('error'));
  assert.equal(fails, 1);
  assert.equal(v.getAttribute('poster'), '/a.jpg');
  assert.equal(document.querySelector('.video-placeholder'), null);
});

test('a rejected play() is swallowed and falls back', async () => {
  const v = makeVideo(() => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })));
  let fails = 0;
  mountLazyVideo(v, { src: '/a.mp4', onFail: () => fails++ });
  half().fire(true, 1);
  await tick();
  assert.equal(fails, 1);
  assert.equal(document.querySelectorAll('.video-placeholder').length, 1);
});

test('no IntersectionObserver loads at once', () => {
  delete globalThis.IntersectionObserver;
  const v = makeVideo();
  mountLazyVideo(v, { src: '/a.mp4', poster: '/a.jpg', autoplay: false });
  assert.equal(v.getAttribute('src'), '/a.mp4');
  assert.equal(v.calls.load, 1);
});

test('dispose disconnects, pauses, clears src and calls load()', () => {
  const v = makeVideo();
  const dispose = mountLazyVideo(v, { src: '/a.mp4' });
  near().fire(true);
  const loadsBefore = v.calls.load;
  dispose();
  assert.ok(observers.every((o) => o.disconnected));
  assert.ok(v.calls.pause >= 1);
  assert.equal(v.hasAttribute('src'), false);
  assert.equal(v.calls.load, loadsBefore + 1);
  assert.equal(document.querySelector('.video-placeholder'), null);
  dispose();
  assert.equal(v.calls.load, loadsBefore + 1);
});
