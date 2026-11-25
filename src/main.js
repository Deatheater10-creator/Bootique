/**
 * KIROWEEN — Application Entry Point
 */

// ── Styles ──────────────────────────────────────────────────
import './styles/fonts.css';   // self-hosted Eater, Cormorant Garamond, DM Sans
import './styles/global.css';
import './styles/layout.css';
import './styles/animations.css';
import './styles/responsive.css';
import './styles/navbar.css';
import './styles/smoke.css';
import './styles/home.css';
import 'lenis/dist/lenis.css';

// ── Components ───────────────────────────────────────────────
import { createNavbar, setActiveNavLink } from './components/navbar.js';

// ── Pages ────────────────────────────────────────────────────
import { createHomePage }     from './pages/home.js';
import { createDiscoverPage } from './pages/discover.js';
import { createCreatePage }   from './pages/create.js';
import { createWardrobePage } from './pages/wardrobe.js';
import { createAboutPage }    from './pages/about.js';

// ── Animations ───────────────────────────────────────────────
import {
  initLenis,
  destroyLenis,
  initNavbarScroll,
  killPageAnimations,
  scrollToElement,
} from './animations.js';

// ── Route table ──────────────────────────────────────────────
const ROUTES = {
  '/':         { pageId: 'home',     factory: createHomePage },
  '/discover': { pageId: 'discover', factory: createDiscoverPage },
  '/create':   { pageId: 'create',   factory: createCreatePage },
  '/wardrobe': { pageId: 'wardrobe', factory: createWardrobePage },
  '/about':    { pageId: 'about',    factory: createAboutPage },
};

// ── DOM handles ──────────────────────────────────────────────
const header = document.getElementById('site-header');
const main   = document.getElementById('main-content');
const footer = document.getElementById('site-footer');

// ── Bootstrap ────────────────────────────────────────────────
function init() {
  header.appendChild(createNavbar());
  footer.innerHTML = _buildFooter();

  // Start Lenis + GSAP ticker
  initLenis();

  // Navbar scroll-state changes (GSAP ScrollTrigger)
  initNavbarScroll();

  _navigate();
  window.addEventListener('hashchange', _navigate);
}

// ── Router ───────────────────────────────────────────────────
// Hash format: "#/page" or "#/page#section", e.g. "#/#looks" = the Looks
// section of the homepage. A section link on the current page scrolls
// without re-rendering it.
let currentPath = null;

function _parseHash() {
  const raw = (window.location.hash || '#/').replace(/^#/, '') || '/';
  const [pathPart, section = ''] = raw.split('#');
  return { path: pathPart || '/', section };
}

function _scrollToSection(id) {
  const target = id && document.getElementById(id);
  if (!target) return false;
  scrollToElement(target);
  // Move keyboard focus to the section heading without a second jump
  const heading = target.querySelector('h1, h2') || target;
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
  return true;
}

function _navigate() {
  const { path, section } = _parseHash();
  const route = ROUTES[path] || ROUTES['/'];

  // Same page, new section: just scroll
  if (path === currentPath && section) {
    _scrollToSection(section);
    return;
  }

  // Kill previous page's ScrollTriggers before tearing down the DOM
  killPageAnimations();

  main.innerHTML = '';

  const pageEl = route.factory();
  pageEl.classList.add('page-view');
  main.appendChild(pageEl);
  currentPath = path;

  setActiveNavLink(route.pageId);

  window.scrollTo({ top: 0, behavior: 'instant' });

  // Re-init navbar scroll trigger after DOM change
  initNavbarScroll();

  if (section) {
    // Wait for the page to lay out before scrolling to the section
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!_scrollToSection(section)) main.focus();
    }));
  } else {
    main.focus();
  }
}

// Clicking a section link whose hash is already current fires no
// hashchange, so handle that case directly.
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a) return;
  const href = a.getAttribute('href');
  if (href !== window.location.hash || !href.slice(2).includes('#')) return;
  e.preventDefault();
  _scrollToSection(href.split('#')[2]);
});

// ── Footer ───────────────────────────────────────────────────
function _buildFooter() {
  return `
    <footer class="site-footer">
      <div class="container footer-inner">
        <div class="footer-brand-col">
          <span class="footer-brand">Kiroween</span>
          <p class="footer-tagline">Halloween haute couture, engineered in your browser.</p>
        </div>
        <nav aria-label="Footer navigation" class="footer-nav">
          <ul>
            <li><a href="#/about"    class="footer-link">About</a></li>
            <li><a href="#/discover" class="footer-link">Discover</a></li>
            <li><a href="#/create"   class="footer-link">Create</a></li>
            <li><a href="#/wardrobe" class="footer-link">Wardrobe</a></li>
          </ul>
        </nav>
        <p class="footer-copy">© 2026 Kiroween. All costumes are fictional fashion concepts.</p>
      </div>
    </footer>
  `;
}

init();
