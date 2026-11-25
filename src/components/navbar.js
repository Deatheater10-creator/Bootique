/**
 * KIROWEEN — Navbar Component
 * Responsive navigation with desktop links, mobile drawer,
 * active state tracking, and full keyboard accessibility.
 */

const NAV_LINKS = [
  { id: 'home',     label: 'Home',     href: '#/' },
  { id: 'discover', label: 'Discover', href: '#/discover' },
  { id: 'create',   label: 'Create',   href: '#/create' },
  { id: 'wardrobe', label: 'Wardrobe', href: '#/wardrobe' },
  { id: 'about',    label: 'About',    href: '#/about' },
];

/**
 * Build and return the navbar element.
 * @returns {HTMLElement}
 */
export function createNavbar() {
  const nav = document.createElement('nav');
  nav.className = 'navbar';
  nav.setAttribute('role', 'navigation');
  nav.setAttribute('aria-label', 'Main navigation');

  nav.innerHTML = `
    <div class="navbar-inner container">

      <!-- Brand / Logo -->
      <a href="#/" class="navbar-brand" aria-label="Kiroween — go to homepage">
        <svg class="navbar-brand-logo" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="logo-g" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#c9a227"/>
              <stop offset="100%" stop-color="#f0d882"/>
            </linearGradient>
          </defs>
          <!-- Stylised K letterform -->
          <rect x="8" y="6" width="3.5" height="24" rx="1.5" fill="url(#logo-g)"/>
          <path d="M 11.5 18 L 24 6" stroke="url(#logo-g)" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M 11.5 18 L 24 30" stroke="url(#logo-g)" stroke-width="3.5" stroke-linecap="round"/>
          <!-- Crown accent above -->
          <path d="M 18 3 L 20 7 L 22 4 L 24 7 L 26 3" stroke="#c9a227" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
        </svg>
        <span class="navbar-brand-name">Kiroween</span>
      </a>

      <!-- Desktop navigation links -->
      <ul class="navbar-links nav-desktop" role="list">
        ${NAV_LINKS.map(link => `
          <li>
            <a
              href="${link.href}"
              class="navbar-link nav-link"
              data-page="${link.id}"
              aria-current="false"
            >${link.label}</a>
          </li>
        `).join('')}
      </ul>

      <!-- Desktop CTA -->
      <div class="navbar-actions nav-desktop">
        <a href="#/create" class="btn btn-primary btn-sm" aria-label="Create a costume">
          ✦ Create
        </a>
      </div>

      <!-- Mobile hamburger -->
      <button
        class="nav-hamburger"
        aria-label="Open navigation menu"
        aria-expanded="false"
        aria-controls="mobile-nav"
      >
        <span class="hamburger-bar"></span>
        <span class="hamburger-bar"></span>
        <span class="hamburger-bar"></span>
      </button>
    </div>

    <!-- Mobile nav overlay -->
    <div class="nav-mobile-overlay" id="mobile-nav-overlay" aria-hidden="true"></div>

    <!-- Mobile nav drawer -->
    <div
      class="nav-mobile"
      id="mobile-nav"
      role="dialog"
      aria-label="Navigation menu"
      aria-modal="true"
      aria-hidden="true"
    >
      <div class="nav-mobile-header">
        <span class="navbar-brand-name">Kiroween</span>
        <button
          class="nav-mobile-close"
          aria-label="Close navigation menu"
        >✕</button>
      </div>

      <ul class="nav-mobile-links" role="list">
        ${NAV_LINKS.map(link => `
          <li>
            <a
              href="${link.href}"
              class="nav-mobile-link nav-link"
              data-page="${link.id}"
              aria-current="false"
            >
              <span class="nav-mobile-link-label">${link.label}</span>
            </a>
          </li>
        `).join('')}
      </ul>

      <div class="nav-mobile-footer">
        <a href="#/create" class="btn btn-primary" style="width:100%; justify-content:center;">
          ✦ Start Creating
        </a>
      </div>
    </div>
  `;

  // Wire up mobile menu behaviour after element is in DOM
  requestAnimationFrame(() => _bindNavbarEvents(nav));

  return nav;
}

/**
 * Update active link indicators on all nav links.
 * Called by the router whenever the page changes.
 * @param {string} pageId - e.g. 'home', 'discover'
 */
export function setActiveNavLink(pageId) {
  const allLinks = document.querySelectorAll('[data-page]');
  allLinks.forEach(link => {
    const isActive = link.dataset.page === pageId;
    link.classList.toggle('is-active', isActive);
    link.setAttribute('aria-current', isActive ? 'page' : 'false');
  });
}

// ── Internal helpers ───────────────────────────────────────

function _bindNavbarEvents(nav) {
  const hamburger   = nav.querySelector('.nav-hamburger');
  const mobileNav   = nav.querySelector('#mobile-nav');
  const overlay     = nav.querySelector('#mobile-nav-overlay');
  const closeBtn    = nav.querySelector('.nav-mobile-close');
  const mobileLinks = nav.querySelectorAll('.nav-mobile-link');

  if (!hamburger || !mobileNav || !overlay) return;

  hamburger.addEventListener('click', () => openMobileMenu());
  closeBtn?.addEventListener('click',  () => closeMobileMenu());
  overlay.addEventListener('click',    () => closeMobileMenu());

  // Close on nav-link click
  mobileLinks.forEach(link => {
    link.addEventListener('click', () => closeMobileMenu());
  });

  // Keyboard: Escape closes the drawer
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mobileNav.classList.contains('is-open')) {
      closeMobileMenu();
      hamburger.focus();
    }
  });

  // Focus trap inside mobile drawer
  mobileNav.addEventListener('keydown', _trapFocus);

  function openMobileMenu() {
    mobileNav.classList.add('is-open');
    overlay.classList.add('is-open');
    mobileNav.setAttribute('aria-hidden', 'false');
    overlay.setAttribute('aria-hidden', 'false');
    hamburger.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';

    // Focus first link in drawer
    const firstLink = mobileNav.querySelector('a, button');
    firstLink?.focus();
  }

  function closeMobileMenu() {
    mobileNav.classList.remove('is-open');
    overlay.classList.remove('is-open');
    mobileNav.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('aria-hidden', 'true');
    hamburger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }
}

/**
 * Trap keyboard focus inside the mobile nav drawer.
 * @param {KeyboardEvent} e
 */
function _trapFocus(e) {
  if (e.key !== 'Tab') return;

  const drawer    = e.currentTarget;
  const focusable = Array.from(
    drawer.querySelectorAll('a[href], button, [tabindex]:not([tabindex="-1"])')
  ).filter(el => !el.disabled);

  if (focusable.length === 0) return;

  const first = focusable[0];
  const last  = focusable[focusable.length - 1];

  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
