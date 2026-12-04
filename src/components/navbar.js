/**
 * BOOtique — Navbar Component
 * Brand, links Home / Create / Wardrobe, Mute_Toggle, and a mobile drawer
 * with a focus trap. All wording comes from src/content/copy.js.
 * Discover and About keep their routes but are not linked here.
 */
import { t } from '../content/copy.js';
import { trapFocus } from '../lib/focus-trap.js';
import { createMuteToggle } from './mute-toggle.js';

const NAV_LINKS = [
  { id: 'home',     key: 'nav.home',     href: '#/' },
  { id: 'create',   key: 'nav.create',   href: '#/create' },
  { id: 'wardrobe', key: 'nav.wardrobe', href: '#/wardrobe' },
];

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/**
 * Build and return the navbar element. The element has a `dispose()` method
 * that releases the drawer trap and the Mute_Toggle subscription.
 * @param {object} [opts]
 * @param {object} [opts.audio] Audio_Engine override (tests).
 * @returns {HTMLElement}
 */
export function createNavbar({ audio } = {}) {
  const nav = document.createElement('nav');
  nav.className = 'navbar';
  nav.setAttribute('aria-label', t('nav.label'));

  const brand = esc(t('brand.name'));

  nav.innerHTML = `
    <div class="navbar-inner container">
      <a href="#/" class="navbar-brand" aria-label="${esc(t('nav.homeLink'))}">
        <span class="navbar-brand-name">${brand}</span>
      </a>

      <ul class="navbar-links nav-desktop">
        ${NAV_LINKS.map((link) => `
          <li>
            <a href="${link.href}" class="navbar-link nav-link" data-page="${link.id}" aria-current="false">${esc(t(link.key))}</a>
          </li>
        `).join('')}
      </ul>

      <div class="navbar-actions">
        <span class="mute-slot"></span>
        <button type="button" class="nav-hamburger" aria-label="${esc(t('nav.menuOpen'))}"
                aria-expanded="false" aria-controls="mobile-nav">
          <span class="hamburger-bar"></span>
          <span class="hamburger-bar"></span>
          <span class="hamburger-bar"></span>
        </button>
      </div>
    </div>

    <div class="nav-mobile-overlay" id="mobile-nav-overlay" aria-hidden="true"></div>

    <div class="nav-mobile" id="mobile-nav" role="dialog" aria-label="${esc(t('nav.drawerLabel'))}"
         aria-modal="true" aria-hidden="true">
      <div class="nav-mobile-header">
        <span class="navbar-brand-name">${brand}</span>
        <button type="button" class="nav-mobile-close" aria-label="${esc(t('nav.menuClose'))}">✕</button>
      </div>
      <ul class="nav-mobile-links">
        ${NAV_LINKS.map((link) => `
          <li>
            <a href="${link.href}" class="nav-mobile-link nav-link" data-page="${link.id}" aria-current="false">
              <span class="nav-mobile-link-label">${esc(t(link.key))}</span>
            </a>
          </li>
        `).join('')}
      </ul>
    </div>
  `;

  const toggle = createMuteToggle(audio ? { audio } : undefined);
  nav.querySelector('.mute-slot').replaceWith(toggle.el);

  const releaseDrawer = bindDrawer(nav);
  nav.dispose = () => {
    releaseDrawer();
    toggle.dispose();
  };

  return nav;
}

/**
 * Update active link indicators on all nav links.
 * Called by the router whenever the page changes.
 * @param {string} pageId - e.g. 'home', 'create'
 */
export function setActiveNavLink(pageId) {
  document.querySelectorAll('[data-page]').forEach((link) => {
    const isActive = link.dataset.page === pageId;
    link.classList.toggle('is-active', isActive);
    link.setAttribute('aria-current', isActive ? 'page' : 'false');
  });
}

// ── Internal helpers ───────────────────────────────────────

/** Wires the mobile drawer. Returns a function that closes it and releases the trap. */
function bindDrawer(nav) {
  const hamburger = nav.querySelector('.nav-hamburger');
  const drawer = nav.querySelector('#mobile-nav');
  const overlay = nav.querySelector('#mobile-nav-overlay');
  const closeBtn = nav.querySelector('.nav-mobile-close');
  let release = null;

  function open() {
    if (release) return;
    drawer.classList.add('is-open');
    overlay.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    overlay.setAttribute('aria-hidden', 'false');
    hamburger.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    release = trapFocus(drawer, { onEscape: close, returnTo: hamburger });
  }

  function close() {
    if (!release) return;
    const r = release;
    release = null;
    drawer.classList.remove('is-open');
    overlay.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('aria-hidden', 'true');
    hamburger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    r(); // removes the key listener and returns focus to the menu button
  }

  hamburger.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', close);
  drawer.querySelectorAll('.nav-mobile-link').forEach((a) => a.addEventListener('click', close));

  return close;
}
