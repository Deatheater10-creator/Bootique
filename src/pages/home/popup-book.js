/**
 * Home pop-up book (task 4.4): the pieces and the static layout.
 *
 * - Pieces follow the approved list in design.md. The Scare slots are filled (scares.js)
 *   only when the timeline exists; the Final slot always holds the link to #/create.
 * - One scrubbed GSAP ScrollTrigger timeline runs inside gsap.context(). Lenis already
 *   drives ScrollTrigger.update (src/animations.js), so there is no scrollerProxy.
 * - Under Reduced_Motion (or if GSAP cannot load) there is no timeline: the section keeps
 *   class `is-static` and every piece is shown unfolded and stacked.
 * - No Three.js here.
 *
 * createPopupBook({ loadShowcaseFn, loadGsap, fetchFn }) -> { el, ready, dispose, slots }
 * The DOM is built synchronously with fallback names; `ready` resolves once the showcase
 * data, the videos and (when motion is allowed) the timeline are set up.
 */

import { t } from '../../content/copy.js';
import { loadShowcase, entryFor, SHOWCASE_IDS } from '../../lib/showcase.js';
import { mountLazyVideo } from '../../lib/lazy-video.js';
import { attachTurnControl } from '../../lib/scrub-video.js';
import { reducedMotion } from '../../lib/motion.js';
import { createScope } from '../../lib/page-scope.js';
import { createScares, scareMarkup } from './scares.js';

/** Approved order. `slot` pieces are empty on purpose (task 4.5). */
export const PIECES = [
  { id: 'cover', kind: 'art' },
  { id: 'haunted-house', kind: 'art' },
  { id: 'bat-swarm', kind: 'art' },
  { id: 'doomscroller', kind: 'showcase' },
  { id: 'scare-1', kind: 'slot' },
  { id: 'howliday-spirit', kind: 'showcase' },
  { id: 'moon-and-cat', kind: 'art' },
  { id: 'out-of-office', kind: 'showcase' },
  { id: 'scare-2', kind: 'slot' },
  { id: 'stress-ball', kind: 'showcase' },
  { id: 'pumpkin', kind: 'art' },
  { id: 'final', kind: 'slot' },
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── Art (CSS and inline SVG only, original drawings) ───────────────────────

const ART = {
  cover: () => `
    <div class="popup-cover">
      <svg viewBox="0 0 120 40" aria-hidden="true" focusable="false"><path d="M6 34 Q60 4 114 34" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="60" cy="14" r="3" fill="currentColor"/></svg>
      <h3 class="popup-title">${esc(t('popup.cover.title'))}</h3>
      <p class="popup-sub">${esc(t('popup.cover.sub'))}</p>
    </div>`,
  'haunted-house': () => `
    <svg class="popup-art" viewBox="0 0 200 170" role="img" aria-label="${esc(t('popup.house.label'))}">
      <rect x="40" y="70" width="120" height="85" fill="#6e553a" stroke="#0d0a10" stroke-width="3"/>
      <polygon points="30,72 100,18 170,72" fill="#3a2b3f" stroke="#0d0a10" stroke-width="3"/>
      <rect x="140" y="30" width="14" height="32" fill="#3a2b3f" stroke="#0d0a10" stroke-width="3"/>
      <rect class="house-window" x="62" y="92" width="26" height="30" fill="#f0b44c" stroke="#0d0a10" stroke-width="3"/>
      <rect x="112" y="92" width="26" height="30" fill="#1a1420" stroke="#0d0a10" stroke-width="3"/>
      <path d="M90 155 V128 Q100 116 110 128 V155 Z" fill="#1a1420" stroke="#0d0a10" stroke-width="3"/>
      <path d="M62 107 H88 M75 92 V122" stroke="#0d0a10" stroke-width="2"/>
    </svg>`,
  'bat-swarm': () => {
    const bat = (x, y, s, d) => `<g class="bat" style="--d:${d}s" transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 Q-10 -12 -26 -6 Q-20 0 -22 8 Q-12 2 -6 10 L0 4 L6 10 Q12 2 22 8 Q20 0 26 -6 Q10 -12 0 0 Z" fill="#1a1420" stroke="#d9c9a3" stroke-width="1.2"/></g>`;
    return `
    <svg class="popup-art" viewBox="0 0 220 150" role="img" aria-label="${esc(t('popup.bats.label'))}">
      <path d="M40 0 V40 M110 0 V25 M180 0 V55" stroke="#d9c9a3" stroke-width="1" opacity=".6"/>
      ${bat(40, 52, 1.1, 0.5)}${bat(110, 36, 0.8, 0.7)}${bat(180, 68, 1.3, 0.6)}${bat(75, 112, 0.7, 0.8)}${bat(150, 120, 0.9, 0.55)}
    </svg>`;
  },
  'moon-and-cat': () => `
    <svg class="popup-art" viewBox="0 0 200 170" role="img" aria-label="${esc(t('popup.moon.label'))}">
      <circle class="moon" cx="105" cy="75" r="55" fill="#d9c9a3" stroke="#0d0a10" stroke-width="3"/>
      <circle cx="88" cy="62" r="9" fill="#b8a77f"/><circle cx="125" cy="92" r="12" fill="#b8a77f"/><circle cx="118" cy="50" r="5" fill="#b8a77f"/>
      <path class="cat" d="M45 160 Q40 120 62 112 L58 96 L70 104 Q80 100 90 104 L102 96 L98 112 Q112 124 108 160 Z M108 150 Q140 140 132 118" fill="#0d0a10" stroke="#0d0a10" stroke-width="3" stroke-linejoin="round"/>
    </svg>`,
  pumpkin: () => `
    <svg class="popup-art" viewBox="0 0 200 180" role="img" aria-label="${esc(t('popup.pumpkin.label'))}">
      <rect x="45" y="128" width="110" height="46" fill="#6e553a" stroke="#0d0a10" stroke-width="3"/>
      <path class="spring" d="M100 128 q-22 -6 0 -14 q22 -8 0 -16" fill="none" stroke="#d9c9a3" stroke-width="3"/>
      <g class="pumpkin">
        <ellipse cx="100" cy="68" rx="52" ry="42" fill="#d98a1c" stroke="#0d0a10" stroke-width="3"/>
        <path d="M100 28 q-4 -14 8 -20" fill="none" stroke="#3b5a2a" stroke-width="5" stroke-linecap="round"/>
        <path d="M70 52 l14 14 h-22 z M116 66 l14 -14 l8 14 z" fill="#0d0a10"/>
        <path d="M72 84 Q100 104 128 84 L120 80 L112 90 L100 82 L88 90 L80 80 Z" fill="#0d0a10"/>
      </g>
    </svg>`,
};

// ── Page markup ────────────────────────────────────────────────────────────

function pageHtml(piece, entry) {
  const base = `class="popup-page popup-${piece.kind}" data-piece="${piece.id}"`;
  if (piece.kind === 'slot') {
    return `<div ${base} data-slot="${piece.id}"></div>`;
  }
  let inner;
  if (piece.kind === 'showcase') {
    inner = `
      <div class="popup-media"><video class="popup-video"></video></div>
      <h3 class="popup-name">${esc(entry.name)}</h3>
      <p class="popup-tagline">${esc(entry.tagline)}</p>`;
  } else {
    inner = ART[piece.id]();
  }
  return `
    <div ${base}${piece.kind === 'showcase' ? ` data-costume="${piece.id}"` : ''}>
      <div class="popup-fold">
        <div class="popup-panel paper">${inner}</div>
        <div class="popup-shade" aria-hidden="true"></div>
      </div>
    </div>`;
}

function buildRoot() {
  const fallback = Object.fromEntries(SHOWCASE_IDS.map((id) => [id, entryFor(id, null)]));
  const root = document.createElement('section');
  // Starts static: nothing is hidden until the timeline exists.
  root.className = 'popup-book is-static';
  root.setAttribute('aria-labelledby', 'popup-heading');
  root.style.setProperty('--popup-pages', String(PIECES.length));
  root.innerHTML = `
    <h2 id="popup-heading" class="visually-hidden">${esc(t('popup.heading'))}</h2>
    <div class="popup-stage"><div class="popup-pages">
      ${PIECES.map((p) => pageHtml(p, fallback[p.id])).join('')}
    </div></div>`;
  const finalSlot = root.querySelector('[data-slot="final"]');
  finalSlot.innerHTML = `<a class="popup-final-link" href="#/create">${esc(t('popup.final.cta'))}</a>`;
  return root;
}

async function defaultLoadGsap() {
  const [g, st] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
  const gsap = g.gsap || g.default;
  const ScrollTrigger = st.ScrollTrigger || st.default;
  gsap.registerPlugin(ScrollTrigger); // safe to repeat
  return { gsap, ScrollTrigger };
}

// ── Timeline ───────────────────────────────────────────────────────────────

/** One scrubbed timeline; one time unit per piece. Folds at i, holds, next piece covers it. */
function buildTimeline(gsap, root, onScare) {
  const pages = [...root.querySelectorAll('.popup-page')];
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
  });
  pages.forEach((page, i) => {
    const id = page.dataset.piece;
    tl.addLabel(id, i);
    if (id.startsWith('scare-')) tl.call(() => onScare?.(id), null, i);
    if (page.classList.contains('popup-slot')) {
      tl.set(page, { autoAlpha: 1 }, i);
    } else {
      const fold = page.querySelector('.popup-fold');
      const shade = page.querySelector('.popup-shade');
      tl.set(page, { autoAlpha: 1 }, i);
      tl.fromTo(fold, { rotateX: -88 }, { rotateX: 0, duration: 0.7, ease: 'back.out(1.4)' }, i);
      tl.fromTo(shade, { opacity: 0.6 }, { opacity: 0, duration: 0.7 }, i);
    }
    const prev = pages[i - 1];
    if (prev && !prev.classList.contains('popup-slot')) tl.to(prev, { autoAlpha: 0, duration: 0.2 }, i + 0.7);
    if (prev && prev.classList.contains('popup-slot')) tl.set(prev, { autoAlpha: 0 }, i);
  });
  tl.set(root, {}, pages.length); // total length = one unit per piece
  return tl;
}

// ── Public ─────────────────────────────────────────────────────────────────

export function createPopupBook({
  loadShowcaseFn = loadShowcase,
  loadGsap = defaultLoadGsap,
  fetchFn,
  audio,
} = {}) {
  const scope = createScope();
  const root = buildRoot();
  let disposed = false;
  let timeline = null;
  let scares = null;

  const slots = {
    scare1: root.querySelector('[data-slot="scare-1"]'),
    scare2: root.querySelector('[data-slot="scare-2"]'),
    final: root.querySelector('[data-slot="final"]'),
  };

  async function setup() {
    let entries;
    try {
      entries = await (fetchFn ? loadShowcaseFn(fetchFn) : loadShowcaseFn());
    } catch {
      entries = null;
    }
    if (disposed) return;
    const byId = Object.fromEntries((Array.isArray(entries) ? entries : []).map((e) => [e.id, e]));
    const reduce = reducedMotion();

    for (const id of SHOWCASE_IDS) {
      const card = root.querySelector(`[data-costume="${id}"]`);
      if (!card) continue;
      const entry = byId[id] || entryFor(id, null);
      card.querySelector('.popup-name').textContent = entry.name;
      card.querySelector('.popup-tagline').textContent = entry.tagline;
      const media = card.querySelector('.popup-media');
      const video = card.querySelector('video');
      video.setAttribute('aria-hidden', 'true');
      scope.add(mountLazyVideo(video, {
        src: entry.video,
        poster: entry.poster || undefined,
        autoplay: !reduce,
        onFail: () => card.classList.add('is-failed'),
      }));
      scope.add(attachTurnControl(media, video));
    }

    if (reduce) return; // static layout, no timeline

    let libs;
    try {
      libs = await loadGsap();
    } catch {
      return; // GSAP unavailable: the static layout stays (Req 2.10)
    }
    if (disposed || !libs?.gsap) return;
    try {
      const ctx = libs.gsap.context(() => {
        root.classList.remove('is-static');
        // Scare art exists only while the timeline does; the static layout never shows it.
        slots.scare1.innerHTML = scareMarkup('scare-1');
        slots.scare2.innerHTML = scareMarkup('scare-2');
        scares = createScares({ gsap: libs.gsap, slots, ...(audio ? { audio } : {}) });
        timeline = buildTimeline(libs.gsap, root, (name) => scares.run(name));
      }, root);
      scope.add(() => { scares?.dispose(); try { ctx.revert(); } finally { root.classList.add('is-static'); } });
    } catch {
      root.classList.add('is-static');
    }
  }

  const ready = setup().catch(() => {});

  function dispose() {
    if (disposed) return;
    disposed = true;
    scope.dispose();
  }

  return { el: root, ready, dispose, slots, getTimeline: () => timeline };
}
