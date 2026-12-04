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
import './styles/world.css';  // BOOtique palette, paper texture, vignette
import './styles/home-hero.css'; // BOOtique Home hero and footer line
import './styles/gate.css';   // BOOtique Home gate
import './styles/how.css';    // BOOtique Home how it works
import './styles/overlay.css'; // BOOtique shared overlay
import './styles/tailor.css';   // BOOtique tailor scene and sketchbook
import './styles/scientist.css'; // BOOtique scientist scene and bench
import './styles/wardrobe.css'; // BOOtique wardrobe skeletons
import './styles/loading.css'; // BOOtique Loading_Scene
import './styles/a11y.css';   // focus ring, .visually-hidden, reduced motion
import 'lenis/dist/lenis.css';

// ── Components ───────────────────────────────────────────────
import { createNavbar, setActiveNavLink } from './components/navbar.js';
import { swapPage } from './lib/page-scope.js';
import { t } from './content/copy.js';

// ── Pages ────────────────────────────────────────────────────
import { createHomePage }     from './pages/home.js';
import { createDiscoverPage } from './pages/discover.js';
import { createCreatePage }   from './pages/create/index.js';
import { createWardrobePage } from './pages/wardrobe/index.js';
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
  '/':         { pageId: 'home',     factory: createHomePage,     titleKey: '' },
  '/discover': { pageId: 'discover', factory: createDiscoverPage, titleKey: 'title.discover' },
  '/create':   { pageId: 'create',   factory: createCreatePage,   titleKey: 'nav.create' },
  '/wardrobe': { pageId: 'wardrobe', factory: createWardrobePage, titleKey: 'nav.wardrobe' },
  '/about':    { pageId: 'about',    factory: createAboutPage,    titleKey: 'title.about' },
};

/** "BOOtique" on the home page, "<page> · BOOtique" elsewhere. */
function _pageTitle(route) {
  const brand = t('brand.name');
  const page = route.titleKey ? t(route.titleKey) : '';
  return page ? `${page} · ${brand}` : brand;
}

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
let currentPage = null;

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

  const pageEl = route.factory();
  pageEl.classList.add('page-view');
  currentPage = swapPage(main, currentPage, pageEl);
  currentPath = path;

  setActiveNavLink(route.pageId);
  document.title = _pageTitle(route);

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
          <span class="footer-brand">${t('brand.name')}</span>
          <p class="footer-tagline">${t('footer.tagline')}</p>
        </div>
        <nav aria-label="${t('footer.nav')}" class="footer-nav">
          <ul>
            <li><a href="#/about"    class="footer-link">About</a></li>
            <li><a href="#/discover" class="footer-link">Discover</a></li>
            <li><a href="#/create"   class="footer-link">Create</a></li>
            <li><a href="#/wardrobe" class="footer-link">Wardrobe</a></li>
          </ul>
        </nav>
        <p class="footer-copy">© 2026 ${t('brand.name')}. ${t('footer.copy')}</p>
      </div>
    </footer>
  `;
}

init();
