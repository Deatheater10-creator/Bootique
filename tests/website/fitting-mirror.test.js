import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { waitFor } from '../helpers/wait-for.mjs';
import { createFittingMirror } from '../../src/pages/wardrobe/fitting-mirror.js';
import { createWardrobePage } from '../../src/pages/wardrobe/index.js';
import { SHOWCASE_IDS, entryFor } from '../../src/lib/showcase.js';

const REDUCE = '(prefers-reduced-motion: reduce)';
let env;
let log;
let savedProto;

beforeEach(() => {
  env = setupDom();
  const proto = env.window.HTMLMediaElement.prototype;
  savedProto = { play: proto.play, pause: proto.pause, load: proto.load };
  log = { plays: 0, pauses: 0 };
  proto.play = function play() { log.plays += 1; return Promise.resolve(); };
  proto.pause = function pause() { log.pauses += 1; };
  proto.load = function load() {};
});
afterEach(() => {
  Object.assign(env.window.HTMLMediaElement.prototype, savedProto);
  env.teardown();
});

const json = {
  costumes: Object.fromEntries(SHOWCASE_IDS.map((id) => [id, { name: `Name ${id}`, tagline: `Tag ${id}` }])),
};
const entry = entryFor(SHOWCASE_IDS[0], json);

// Replaces the lazy loader: gives the video a duration and a plain currentTime.
function fakeMount(video) {
  Object.defineProperty(video, 'duration', { value: 12, configurable: true });
  Object.defineProperty(video, 'currentTime', { value: 5, writable: true, configurable: true });
  return () => {};
}

function makeNiche() {
  const niche = document.createElement('button');
  niche.className = 'niche';
  document.body.append(niche);
  niche.focus();
  return niche;
}

const key = (k, init = {}) => document.dispatchEvent(
  new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }),
);

test('opens from a niche with video, name, tagline and a close button focused', () => {
  const niche = makeNiche();
  const mirror = createFittingMirror({ mountVideo: fakeMount });
  mirror.open(entry, niche);
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.equal(dialog.querySelector('.overlay-title').textContent, entry.name);
  assert.equal(dialog.querySelector('.fitting-mirror__tagline').textContent, entry.tagline);
  assert.ok(dialog.querySelector('video'));
  assert.equal(dialog.querySelector('.fitting-mirror__stage').getAttribute('role'), 'group');
  assert.equal(document.activeElement, dialog.querySelector('.overlay-close'));
  mirror.dispose();
});

test('Tab stays inside the dialog and Escape closes it, returning focus to the niche', () => {
  const niche = makeNiche();
  const mirror = createFittingMirror({ mountVideo: fakeMount });
  mirror.open(entry, niche);
  const dialog = document.querySelector('[role="dialog"]');
  for (let i = 0; i < 5; i += 1) {
    key('Tab');
    assert.ok(dialog.contains(document.activeElement));
  }
  key('Tab', { shiftKey: true });
  assert.ok(dialog.contains(document.activeElement));
  key('Escape');
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, niche);
  assert.equal(mirror.isOpen(), false);
});

test('close button closes, returns focus, and leaves the Display_Case unchanged', async () => {
  const win = createWardrobePage({
    loadShowcase: async () => SHOWCASE_IDS.map((id) => entryFor(id, json)),
    mountVideo: fakeMount,
    isReduced: () => true,
  });
  document.body.append(win);
  win.knob.el.click();
  await waitFor(() => document.querySelectorAll('.niche').length === 4);
  const before = document.querySelector('.display-case').outerHTML;
  const niche = document.querySelectorAll('.niche')[2];
  niche.focus();
  niche.click();
  await waitFor(() => document.querySelector('[role="dialog"]'));
  document.querySelector('.overlay-close').click();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, niche);
  assert.equal(document.querySelector('.display-case').outerHTML, before);
  win.dispose();
});

test('disposing the page closes an open mirror', async () => {
  const page = createWardrobePage({
    loadShowcase: async () => SHOWCASE_IDS.map((id) => entryFor(id, json)),
    mountVideo: fakeMount,
    isReduced: () => true,
  });
  document.body.append(page);
  page.knob.el.click();
  await waitFor(() => document.querySelectorAll('.niche').length === 4);
  document.querySelector('.niche').click();
  await waitFor(() => document.querySelector('[role="dialog"]'));
  page.dispose();
  assert.equal(document.querySelector('[role="dialog"]'), null);
});

test('reduced motion: video stays paused at frame 0 and the turn control still scrubs', () => {
  env.setMedia(REDUCE, true);
  const niche = makeNiche();
  let video;
  const mirror = createFittingMirror({ mountVideo: (v, o) => { video = v; assert.equal(o.autoplay, false); return fakeMount(v); } });
  mirror.open(entry, niche);
  const stage = document.querySelector('.fitting-mirror__stage');
  // attachTurnControl ran after mountVideo and reset the frame
  assert.equal(video.currentTime, 0);
  assert.equal(log.plays, 0);
  assert.ok(log.pauses >= 1);
  stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  assert.equal(video.currentTime, 1); // 12 s / 12 steps
  assert.equal(log.plays, 0);
  assert.ok(document.querySelector('.fitting-mirror').classList.contains('is-static'));
  mirror.dispose();
});

test('mirror styles use --bt-* variables and no hex colours', () => {
  const css = readFileSync('src/styles/wardrobe.css', 'utf8');
  const part = css.slice(css.indexOf('Fitting_Mirror (task 10.2)'));
  assert.ok(part.length > 50);
  assert.doesNotMatch(part, /#[0-9a-fA-F]{3,8}\b/);
  assert.match(part, /var\(--bt-/);
});
