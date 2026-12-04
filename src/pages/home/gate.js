/**
 * Home Gate (task 16.2): a pinned ~400vh section.
 * Night scene with fog and moonlight, an iron gate with the arched title, doors that open
 * (rotateY, creak), a camera push through the gap, then an open paper pop-up book where seven
 * classic costumes spring up one after another (squash, boing launch with overshoot, wobble settle).
 *
 * - One scrubbed GSAP ScrollTrigger timeline inside one gsap.context(). Lenis already drives
 *   ScrollTrigger.update (src/animations.js).
 * - Sounds fire only when scrolling forward past a marker (previous time < marker <= current
 *   time), so scrubbing back and forth does not repeat them. At most one sound per update.
 * - Images come from /assets/popups/{name}.png; an inline SVG replaces any that is missing.
 * - Reduced_Motion (or GSAP failing to load): no timeline, class `is-static`, gate open, book
 *   open, all costumes up with their lines, no sounds.
 * - No Three.js here.
 *
 * createGate({ loadGsap, audio, isReduced }) -> { el, ready, dispose, getTimeline }
 */

import { t } from '../../content/copy.js';
import { reducedMotion } from '../../lib/motion.js';
import { createScope } from '../../lib/page-scope.js';
import { audio as defaultAudio } from '../../lib/audio.js';

/** Approved order. */
export const COSTUMES = ['witch', 'vampire', 'mummy', 'werewolf', 'skeleton', 'monster', 'ghost'];

const IMAGE_BASE = '/assets/popups/';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── Inline SVG fallbacks (paper cut-out look: dark outline, flat fills) ─────

const S = 'stroke="#0d0a10" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

const SVG_BODY = {
  witch: `
    <path d="M10 128 L112 100" ${S} fill="none" stroke-width="5"/>
    <path d="M104 96 L126 90 L120 112 L104 108 Z" fill="#8a6b4a" ${S}/>
    <path d="M40 120 Q44 80 62 74 Q80 80 84 120 Z" fill="#1a1420" ${S}/>
    <circle cx="62" cy="62" r="16" fill="#7dffb2" ${S}/>
    <path d="M56 70 Q62 76 68 70" fill="none" ${S} stroke-width="2"/>
    <path d="M34 54 H90 L74 50 L66 14 Q60 10 54 14 L50 50 Z" fill="#3a2b3f" ${S}/>
    <path d="M52 44 H72" stroke="#f0b44c" stroke-width="4"/>`,
  vampire: `
    <path d="M60 44 L8 150 H112 Z" fill="#7a1226" ${S}/>
    <path d="M42 46 L20 20 L52 50 Z M78 46 L100 20 L68 50 Z" fill="#1a1420" ${S}/>
    <path d="M44 150 Q60 90 76 150 Z" fill="#0d0a10" ${S}/>
    <ellipse cx="60" cy="48" rx="15" ry="19" fill="#e8e0d0" ${S}/>
    <path d="M45 40 Q60 22 75 40 Q60 34 45 40 Z" fill="#0d0a10" ${S} stroke-width="2"/>
    <path d="M54 58 l2 7 l2 -7 M62 58 l2 7 l2 -7" fill="#fff" stroke="#0d0a10" stroke-width="1.5"/>
    <circle cx="54" cy="46" r="2" fill="#7a1226"/><circle cx="66" cy="46" r="2" fill="#7a1226"/>`,
  mummy: `
    <rect x="34" y="40" width="52" height="108" rx="14" fill="#d9c9a3" ${S}/>
    <path d="M34 62 H86 M34 80 H86 M34 98 H86 M34 116 H86 M34 134 H86" stroke="#8a6b4a" stroke-width="3"/>
    <rect x="38" y="46" width="44" height="20" rx="6" fill="#0d0a10"/>
    <circle cx="50" cy="56" r="4" fill="#f0b44c"/><circle cx="70" cy="56" r="4" fill="#f0b44c"/>
    <path d="M34 90 Q12 90 12 112 M86 90 Q108 90 108 112" fill="none" ${S} stroke-width="7"/>`,
  werewolf: `
    <path d="M22 150 Q26 96 60 90 Q94 96 98 150 Z" fill="#5b4a3a" ${S}/>
    <path d="M30 40 L24 6 L50 28 Z M90 40 L96 6 L70 28 Z" fill="#5b4a3a" ${S}/>
    <path d="M28 44 Q60 14 92 44 Q96 76 60 92 Q24 76 28 44 Z" fill="#6e553a" ${S}/>
    <path d="M44 64 Q60 52 76 64 Q76 84 60 90 Q44 84 44 64 Z" fill="#8a6b4a" ${S} stroke-width="2"/>
    <ellipse cx="60" cy="66" rx="6" ry="4" fill="#0d0a10"/>
    <circle cx="46" cy="48" r="4" fill="#f0b44c"/><circle cx="74" cy="48" r="4" fill="#f0b44c"/>
    <path d="M50 84 l3 9 l3 -9 M64 84 l3 9 l3 -9" fill="#fff" stroke="#0d0a10" stroke-width="1.5"/>`,
  skeleton: `
    <path d="M60 78 V138 M36 92 H84 M38 108 H82 M42 124 H78" stroke="#e8e0d0" stroke-width="6" fill="none" ${S}/>
    <path d="M60 78 V138 M36 92 H84 M38 108 H82 M42 124 H78" stroke="#e8e0d0" stroke-width="4" fill="none"/>
    <path d="M84 92 L108 62" stroke="#e8e0d0" stroke-width="6" ${S}/>
    <ellipse cx="60" cy="40" rx="24" ry="26" fill="#e8e0d0" ${S}/>
    <rect x="46" y="58" width="28" height="14" rx="3" fill="#e8e0d0" ${S}/>
    <ellipse cx="50" cy="40" rx="6" ry="8" fill="#0d0a10"/><ellipse cx="70" cy="40" rx="6" ry="8" fill="#0d0a10"/>
    <path d="M58 52 L60 58 L62 52 Z" fill="#0d0a10"/><path d="M52 64 V72 M60 64 V72 M68 64 V72" stroke="#0d0a10" stroke-width="2"/>`,
  monster: `
    <path d="M24 150 L30 92 H90 L96 150 Z" fill="#2c3a4a" ${S}/>
    <rect x="52" y="82" width="16" height="14" fill="#6f9a5a" ${S}/>
    <rect x="26" y="20" width="68" height="64" rx="8" fill="#7fae66" ${S}/>
    <path d="M26 34 H94 V24 Q60 14 26 24 Z" fill="#1a1420" ${S}/>
    <rect x="14" y="76" width="12" height="8" fill="#8a8f96" ${S} stroke-width="2"/><rect x="94" y="76" width="12" height="8" fill="#8a8f96" ${S} stroke-width="2"/>
    <circle cx="46" cy="52" r="6" fill="#fff" ${S} stroke-width="2"/><circle cx="74" cy="52" r="6" fill="#fff" ${S} stroke-width="2"/>
    <circle cx="46" cy="53" r="2.5" fill="#0d0a10"/><circle cx="74" cy="53" r="2.5" fill="#0d0a10"/>
    <path d="M42 70 H78 M48 66 V74 M56 66 V74 M64 66 V74 M72 66 V74" stroke="#0d0a10" stroke-width="2.5" fill="none"/>
    <path d="M70 26 l6 12 M76 26 l-6 12" stroke="#0d0a10" stroke-width="2"/>`,
  ghost: `
    <path d="M24 148 V62 Q24 14 60 14 Q96 14 96 62 V148 L84 134 L72 148 L60 134 L48 148 L36 134 Z" fill="#f2f0ea" ${S}/>
    <ellipse cx="46" cy="56" rx="7" ry="10" fill="#0d0a10"/><ellipse cx="74" cy="56" rx="7" ry="10" fill="#0d0a10"/>
    <ellipse cx="60" cy="82" rx="8" ry="10" fill="#0d0a10"/>
    <path d="M24 92 Q8 96 10 112 M96 92 Q112 96 110 112" fill="none" ${S} stroke-width="5"/>`,
  gate: `
    <path d="M10 150 V60 Q10 10 60 10 Q110 10 110 60 V150" fill="none" ${S} stroke-width="5"/>
    <path d="M30 150 V40 M45 150 V30 M60 150 V24 M75 150 V30 M90 150 V40" ${S} stroke-width="3" fill="none"/>
    <path d="M10 100 H110" ${S} stroke-width="4"/>`,
};

function svgArt(id, label) {
  const view = id === 'gate' ? '0 0 120 160' : '0 0 130 160';
  return `<svg class="gate-svg" viewBox="${view}" role="img" aria-label="${esc(label)}" focusable="false">${SVG_BODY[id]}</svg>`;
}

/** An <img> that swaps itself for the SVG if the file is missing or fails. */
function art(id) {
  const holder = document.createElement('div');
  holder.className = 'gate-art';
  const label = t(`gate.${id}.alt`);
  const img = document.createElement('img');
  img.className = 'gate-img';
  img.alt = label;
  img.decoding = 'async';
  img.draggable = false;
  img.addEventListener('error', () => {
    holder.innerHTML = svgArt(id, label);
    holder.classList.add('is-svg');
  }, { once: true });
  img.src = `${IMAGE_BASE}${id}.png`;
  holder.append(img);
  return holder;
}

// ── Markup ───────────────────────────────────────────────────────────────────

function buildRoot() {
  const root = document.createElement('section');
  root.className = 'gate is-static';
  root.setAttribute('aria-labelledby', 'gate-heading');
  root.innerHTML = `
    <h2 id="gate-heading" class="visually-hidden">${esc(t('gate.heading'))}</h2>
    <div class="gate-stage">
      <div class="gate-night" aria-hidden="true"></div>
      <div class="gate-moon" aria-hidden="true"></div>
      <div class="gate-scene">
        <p class="gate-title" aria-hidden="true"><span>${esc(t('brand.name'))}</span></p>
        <div class="gate-doors">
          <div class="gate-door gate-door-left"></div>
          <div class="gate-door gate-door-right"></div>
        </div>
      </div>
      <div class="gate-fog gate-fog-a" aria-hidden="true"></div>
      <div class="gate-fog gate-fog-b" aria-hidden="true"></div>
      <p class="gate-hint">${esc(t('gate.hint'))}</p>
      <div class="gate-book">
        <div class="gate-page">
          <ul class="gate-costumes"></ul>
        </div>
        <div class="gate-swoop" aria-hidden="true"></div>
      </div>
    </div>`;

  // Iron gate art on each door, with the image-or-SVG fallback.
  const gateArt = art('gate');
  gateArt.classList.add('gate-art-gate');
  root.querySelector('.gate-doors').prepend(gateArt);
  // Doors are decorative bars; the image carries the alt text.
  const list = root.querySelector('.gate-costumes');
  for (const id of COSTUMES) {
    const li = document.createElement('li');
    li.className = `gate-costume gate-costume-${id}`;
    li.dataset.costume = id;
    li.innerHTML = `
      <div class="gate-pop">
        <div class="gate-crease" aria-hidden="true"></div>
        <div class="gate-fold"></div>
        <div class="gate-cast" aria-hidden="true"></div>
      </div>
      <p class="gate-line">${esc(t(`gate.${id}.line`))}</p>`;
    li.querySelector('.gate-fold').append(art(id));
    list.append(li);
  }
  // The witch swoops across on a second, decorative copy of her art.
  const swoop = root.querySelector('.gate-swoop');
  swoop.innerHTML = svgArt('witch', '').replace('role="img" aria-label=""', 'aria-hidden="true"');
  return root;
}

async function defaultLoadGsap() {
  const [g, st] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
  const gsap = g.gsap || g.default;
  const ScrollTrigger = st.ScrollTrigger || st.default;
  gsap.registerPlugin(ScrollTrigger);
  return { gsap, ScrollTrigger };
}

// ── Timeline ─────────────────────────────────────────────────────────────────

const T_DOORS = 0.6;
const T_PUSH = 3.2;
const T_BOOK = 4.2;
const T_FIRST = 6;
const STEP = 2;
const TOTAL = T_FIRST + STEP * COSTUMES.length + 1;

/** Markers that make a sound when crossed going forward. */
export const MARKERS = [
  { label: 'doors', at: T_DOORS + 0.3, sound: 'creak' },
  ...COSTUMES.map((id, i) => ({ label: `launch-${id}`, at: T_FIRST + i * STEP + 0.3, sound: 'boing' })),
];

function buildTimeline(gsap, root, onSound) {
  const q = (s) => root.querySelector(s);
  let prev = 0;
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
    onUpdate: () => {
      const now = tl.time();
      // Forward crossings only; a fast jump plays just the last marker passed.
      const crossed = MARKERS.filter((m) => prev < m.at && m.at <= now);
      prev = now;
      if (crossed.length) onSound(crossed[crossed.length - 1].sound);
    },
  });

  // Doors creak open, fog parts, camera pushes through.
  tl.addLabel('doors', T_DOORS);
  tl.fromTo(q('.gate-door-left'), { rotateY: 0 }, { rotateY: -105, duration: 2.4, ease: 'power1.inOut' }, T_DOORS);
  tl.fromTo(q('.gate-door-right'), { rotateY: 0 }, { rotateY: 105, duration: 2.4, ease: 'power1.inOut' }, T_DOORS);
  tl.to(q('.gate-hint'), { autoAlpha: 0, duration: 0.4 }, 0.1);
  tl.addLabel('push', T_PUSH);
  tl.fromTo(q('.gate-scene'), { scale: 1 }, { scale: 2.6, duration: 1.8, ease: 'power2.in' }, T_PUSH);
  tl.to(q('.gate-fog-a'), { xPercent: -70, autoAlpha: 0, duration: 1.8 }, T_PUSH);
  tl.to(q('.gate-fog-b'), { xPercent: 70, autoAlpha: 0, duration: 1.8 }, T_PUSH);
  tl.to(q('.gate-scene'), { autoAlpha: 0, duration: 0.6 }, T_PUSH + 1.6);
  tl.addLabel('book', T_BOOK);
  tl.fromTo(q('.gate-book'), { autoAlpha: 0, scale: 0.85 }, { autoAlpha: 1, scale: 1, duration: 1.6 }, T_BOOK);

  // Costumes, one after another.
  COSTUMES.forEach((id, i) => {
    const p = T_FIRST + i * STEP;
    const pop = q(`.gate-costume-${id} .gate-pop`);
    const line = q(`.gate-costume-${id} .gate-line`);
    tl.addLabel(`launch-${id}`, p + 0.3);
    // Spring coil squash
    tl.fromTo(pop, { autoAlpha: 0, scaleY: 0.1, scaleX: 1, y: 40 },
      { autoAlpha: 1, scaleY: 0.6, scaleX: 1.2, y: 10, duration: 0.3, ease: 'power1.in' }, p);
    // Boing launch with overshoot
    tl.to(pop, { scaleY: 1.18, scaleX: 0.92, y: -28, duration: 0.35, ease: 'power3.out' }, p + 0.3);
    // Wobble settle
    tl.to(pop, { scaleY: 1, scaleX: 1, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.35)' }, p + 0.65);
    tl.fromTo(line, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.4 }, p + 0.9);
    if (id === 'witch') {
      tl.fromTo(q('.gate-swoop'), { autoAlpha: 1, x: '-60vw', y: '-8vh', rotate: -14 },
        { x: '60vw', y: '-24vh', rotate: 8, duration: 1.4, ease: 'power1.inOut' }, p + 1.1);
      tl.set(q('.gate-swoop'), { autoAlpha: 0 }, p + 2.5);
    }
  });
  tl.set(root, {}, TOTAL);
  return tl;
}

// ── Public ───────────────────────────────────────────────────────────────────

export function createGate({
  loadGsap = defaultLoadGsap,
  audio = defaultAudio,
  isReduced = reducedMotion,
} = {}) {
  const scope = createScope();
  const root = buildRoot();
  let disposed = false;
  let timeline = null;

  async function setup() {
    if (isReduced()) return; // static frame, no timeline, no sounds
    let libs;
    try {
      libs = await loadGsap();
    } catch {
      return; // GSAP unavailable: the static frame stays
    }
    if (disposed || !libs?.gsap) return;
    try {
      const ctx = libs.gsap.context(() => {
        root.classList.remove('is-static');
        timeline = buildTimeline(libs.gsap, root, (sound) => {
          try { audio?.play?.[sound]?.(); } catch { /* sound must never break the scroll */ }
        });
      }, root);
      scope.add(() => { try { ctx.revert(); } finally { root.classList.add('is-static'); } });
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

  return { el: root, ready, dispose, getTimeline: () => timeline };
}
