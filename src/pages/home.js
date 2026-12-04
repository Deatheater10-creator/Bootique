/**
 * BOOtique Home page: Hero, Gate, How it works, footer.
 *
 * The Hero video is a background only: no Turn_Control, not focusable, hidden
 * from screen readers. It plays for every visitor, including under reduced
 * motion (owner's decision); the Flash_Warning is the safeguard.
 * The Hero is the exception to lazy loading: it starts at once.
 */

import { t } from '../content/copy.js';
import { createScope } from '../lib/page-scope.js';
import { reducedMotion } from '../lib/motion.js';
import { createGate } from './home/gate.js';
import { createHowItWorks } from './home/how-it-works.js';

const VIDEO_SRC = '/showcase/o-algo.mp4';
const POSTER_SRC = '/showcase/o-algo.jpg';
const WARNING_MS = 5000;
const FADE_MS = 400;

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function buildHero() {
  return `
<section class="bt-hero" aria-labelledby="hero-heading">
  <video class="bt-hero-video" muted loop playsinline autoplay preload="auto"
         poster="${POSTER_SRC}" aria-hidden="true" tabindex="-1"></video>
  <div class="bt-hero-overlay" aria-hidden="true"></div>
  <p class="bt-flash-warning" role="status">${esc(t('hero.flashWarning'))}</p>
  <div class="bt-hero-content">
    <p class="bt-hero-label">${esc(t('hero.label'))}</p>
    <h1 id="hero-heading" class="bt-hero-headline">
      <span class="line-1">${esc(t('hero.headline.1'))}</span>
      <span class="line-2">${esc(t('hero.headline.2'))}</span>
      <span class="line-3">${esc(t('hero.headline.3'))}</span>
    </h1>
    <p class="bt-hero-sub">${esc(t('hero.sub'))}</p>
    <a href="#/create" class="btn btn-primary btn-lg bt-hero-cta">${esc(t('hero.cta'))}</a>
  </div>
</section>`;
}

function buildFooter() {
  return `
<footer class="bt-home-footer">
  <span class="bt-home-footer-brand">${esc(t('brand.name'))}</span>
  <span class="bt-home-footer-credit">${esc(t('home.credit'))}</span>
</footer>`;
}

function startVideo(el, scope) {
  const hero = el.querySelector('.bt-hero');
  const video = el.querySelector('.bt-hero-video');
  video.muted = true; // the attribute alone is not enough for autoplay in some browsers

  const showDark = () => hero.classList.add('is-dark');
  const onError = () => showDark();
  video.addEventListener('error', onError);
  video.setAttribute('src', VIDEO_SRC);

  // A video element has no poster error event, so probe the poster with an image.
  if (typeof Image === 'function') {
    const probe = new Image();
    probe.onerror = () => { video.removeAttribute('poster'); };
    probe.src = POSTER_SRC;
    scope.add(() => { probe.onerror = null; });
  }

  try {
    const p = video.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch { /* autoplay refused: the poster or dark background stays */ }

  scope.add(() => {
    video.removeEventListener('error', onError);
    try { video.pause?.(); } catch { /* ignore */ }
    video.removeAttribute('src');
    try { video.load?.(); } catch { /* ignore */ }
  });
}

function startFlashWarning(el, scope) {
  const warning = el.querySelector('.bt-flash-warning');
  let timer = null;
  let fadeTimer = null;
  let done = false;

  const onClick = () => hide();
  function hide() {
    if (done) return;
    done = true;
    clearTimeout(timer);
    document.removeEventListener('click', onClick);
    if (reducedMotion()) { warning.remove(); return; }
    warning.classList.add('is-fading');
    fadeTimer = setTimeout(() => warning.remove(), FADE_MS);
  }

  timer = setTimeout(hide, WARNING_MS);
  document.addEventListener('click', onClick);
  scope.add(() => {
    done = true;
    clearTimeout(timer);
    clearTimeout(fadeTimer);
    document.removeEventListener('click', onClick);
  });
}

export function createHomePage({ makeGate = createGate, makeHow = createHowItWorks } = {}) {
  const scope = createScope();
  const el = document.createElement('div');
  el.className = 'page page-home';
  el.innerHTML = buildHero() + buildFooter();

  const footer = el.querySelector('.bt-home-footer');
  const gate = makeGate();
  const how = makeHow();
  footer.before(gate.el, how.el);
  scope.add(gate.dispose);
  scope.add(how.dispose);

  startVideo(el, scope);
  startFlashWarning(el, scope);

  el.dispose = () => scope.dispose();
  return el;
}
