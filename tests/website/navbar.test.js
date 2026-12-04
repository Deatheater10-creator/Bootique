import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from '../helpers/dom.mjs';
import { createAudio } from '../../src/lib/audio.js';
import { createMuteToggle } from '../../src/components/mute-toggle.js';
import { createNavbar, setActiveNavLink } from '../../src/components/navbar.js';
import { t } from '../../src/content/copy.js';

let env;
beforeEach(() => { env = setupDom(); });
afterEach(() => { env.teardown(); });

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
}
function makeAudio(storage = memoryStorage()) {
  return createAudio({ storage, AudioContextImpl: null, document: null, speech: null });
}
function press(key, shiftKey = false) {
  const target = document.activeElement || document.body;
  target.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));
}

test('aria-pressed follows the mute state', () => {
  const audio = makeAudio();
  const toggle = createMuteToggle({ audio });
  document.body.append(toggle.el);
  assert.equal(toggle.el.tagName, 'BUTTON');
  assert.equal(toggle.el.getAttribute('aria-pressed'), 'false');
  toggle.el.click();
  assert.equal(audio.isMuted(), true);
  assert.equal(toggle.el.getAttribute('aria-pressed'), 'true');
  toggle.el.click();
  assert.equal(toggle.el.getAttribute('aria-pressed'), 'false');
  assert.equal(toggle.el.textContent, t('mute.label'));
});

test('a toggle created later shows the stored state', () => {
  const storage = memoryStorage();
  makeAudio(storage).setMuted(true);
  const later = createMuteToggle({ audio: makeAudio(storage) });
  assert.equal(later.el.getAttribute('aria-pressed'), 'true');
});

test('two toggles stay in sync, and dispose unsubscribes', () => {
  const audio = makeAudio();
  const a = createMuteToggle({ audio });
  const b = createMuteToggle({ audio });
  a.el.click();
  assert.equal(b.el.getAttribute('aria-pressed'), 'true');
  b.dispose();
  a.el.click();
  assert.equal(a.el.getAttribute('aria-pressed'), 'false');
  assert.equal(b.el.getAttribute('aria-pressed'), 'true'); // no longer updated
});

test('navbar brand is BOOtique and links are exactly Home, Create, Wardrobe from copy', () => {
  const nav = createNavbar({ audio: makeAudio() });
  document.body.append(nav);
  assert.equal(nav.querySelector('.navbar-brand-name').textContent, 'BOOtique');
  assert.equal(t('brand.name'), 'BOOtique');
  assert.ok(!nav.textContent.includes('Kiroween'));
  const links = [...nav.querySelectorAll('.navbar-links a')];
  assert.deepEqual(links.map((a) => a.textContent), [t('nav.home'), t('nav.create'), t('nav.wardrobe')]);
  assert.deepEqual(links.map((a) => a.getAttribute('href')), ['#/', '#/create', '#/wardrobe']);
  assert.deepEqual(links.map((a) => a.textContent), ['Home', 'Create', 'Wardrobe']);
  assert.ok(nav.querySelector('.mute-toggle'));
  assert.equal(nav.querySelector('a[href="#/discover"]'), null);
  assert.equal(nav.querySelector('a[href="#/about"]'), null);
  nav.dispose();
});

test('setActiveNavLink marks the current page', () => {
  const nav = createNavbar({ audio: makeAudio() });
  document.body.append(nav);
  setActiveNavLink('create');
  const active = [...nav.querySelectorAll('.navbar-links a.is-active')];
  assert.equal(active.length, 1);
  assert.equal(active[0].dataset.page, 'create');
  assert.equal(active[0].getAttribute('aria-current'), 'page');
  nav.dispose();
});

test('drawer traps focus, Escape closes it and focus returns to the menu button', () => {
  const nav = createNavbar({ audio: makeAudio() });
  document.body.append(nav);
  const hamburger = nav.querySelector('.nav-hamburger');
  const drawer = nav.querySelector('#mobile-nav');
  hamburger.focus();
  hamburger.click();
  assert.equal(drawer.classList.contains('is-open'), true);
  assert.equal(hamburger.getAttribute('aria-expanded'), 'true');
  assert.ok(drawer.contains(document.activeElement));

  const inside = [...drawer.querySelectorAll('a, button')];
  const last = inside[inside.length - 1];
  last.focus();
  press('Tab');
  assert.equal(document.activeElement, inside[0]); // wraps
  press('Tab', true);
  assert.equal(document.activeElement, last);

  press('Escape');
  assert.equal(drawer.classList.contains('is-open'), false);
  assert.equal(hamburger.getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, hamburger);
  nav.dispose();
});
