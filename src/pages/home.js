/**
 * KIROWEEN — Homepage
 * Layout matched to kiroween-home-mockup:
 *
 * 1. Hero       — split: left = smoke + slideshow, right = headline + CTAs
 * 2. Themes     — auto-scroll marquee, each card has upload zone
 * 3. How It Works — left stacked images, right sticky text panel
 * 4. Looks      — alternating editorial image + garment dl pairs
 * 5. CTA        — full-bleed image with upload zone
 * 6. Footer     — "Kiroween 2026 / Built solo, after dark, with Kiro"
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  revealOnScroll,
  revealFromSide,
  bindCostumeCardHover,
  initNavbarScroll,
} from '../animations.js';
import {
  saveImage,
  loadAllImages,
  migrateFromLocalStorage,
} from '../storage/media.js';
import { themes } from '../data/themes.js';
import { curatedOutfits } from '../data/outfits.js';

// ══════════════════════════════════════════════════════════
//  DATA
// ══════════════════════════════════════════════════════════

// Names and categories come from the catalogue (data/outfits.js,
// data/themes.js); only presentation (slot id, tint, accent) lives here.
// Slide ids are also the upload keys, so they stay stable.
const OUTFIT_BY_ID = new Map(curatedOutfits.map(o => [o.id, o]));
const THEME_NAME = new Map(themes.map(t => [t.id, t.name]));
const SLIDES = [
  ['slide-1', 'velvet-countess',       'rgba(78,15,35,0.5)',  '#c9a227'],
  ['slide-2', 'moss-and-moth',         'rgba(20,50,20,0.5)',  '#4a9a5a'],
  ['slide-3', 'ringmaster-after-dark', 'rgba(60,10,5,0.5)',   '#e8621a'],
  ['slide-4', 'night-sorcerer',        'rgba(20,10,60,0.5)',  '#8080e0'],
  ['slide-5', 'last-heir',             'rgba(30,18,5,0.5)',   '#c9a227'],
  ['slide-6', 'cyberpunk-spellcaster', 'rgba(40,0,80,0.5)',   '#c026d3'],
  ['slide-7', 'phantom-sovereign',     'rgba(8,20,50,0.5)',   '#40a0e0'],
].map(([id, outfitId, tint, accent]) => {
  const o = OUTFIT_BY_ID.get(outfitId);
  return { id, name: o?.name || '', theme: THEME_NAME.get(o?.themeId) || o?.concept || '', tint, accent };
});

// Theme cards: the authoritative catalogue, mapped to the card's fields
const THEMES = themes.map(t => ({
  id: t.id, name: t.name, desc: t.tagline, color1: t.identity.from, color2: t.identity.to,
}));

const HOW_STEPS = [
  {
    num:'1', title:'Choose your mood',
    body:'Pick a starting theme or type your own idea. Nothing is off limits.',
  },
  {
    num:'2', title:'Cast your taste',
    body:'Choose colours and fabrics you love, or press Randomize and let the spirits decide.',
  },
  {
    num:'3', title:'Swap any piece',
    body:"Don't like the cape? Tap it and try another. The rest of the outfit adjusts to match.",
  },
  {
    num:'4', title:'Keep it or compare',
    body:'Save the look to your wardrobe, then set two saved outfits side by side and decide which one is more you.',
  },
];

const LOOKS = [
  {
    id:    'velvet-countess',
    name:  'The Velvet Countess',
    desc:  'A floor-length oxblood velvet gown, a high lace collar and a long black cape that sweeps the floor behind you.',
    garments: [
      { type:'Gown',       detail:'Oxblood velvet'  },
      { type:'Cape',       detail:'Black, floor length' },
      { type:'Jewellery',  detail:'Garnet choker'   },
    ],
  },
  {
    id:    'moss-and-moth',
    name:  'Moss and Moth',
    desc:  'Layered green tulle, a worn leather corset and wired fabric wings that pack flat for the walk home.',
    garments: [
      { type:'Skirt',   detail:'Layered tulle'      },
      { type:'Corset',  detail:'Distressed leather' },
      { type:'Wings',   detail:'Wired organza'      },
    ],
  },
  {
    id:    'ringmaster',
    name:  'Ringmaster After Dark',
    desc:  'A red tailcoat, striped trousers and a cracked top hat. The show starts after midnight.',
    garments: [
      { type:'Coat',     detail:'Red tailcoat'  },
      { type:'Trousers', detail:'Cream stripe'  },
      { type:'Hat',      detail:'Aged top hat'  },
    ],
  },
];

// ══════════════════════════════════════════════════════════
//  SHARED UPLOAD HELPERS
// ══════════════════════════════════════════════════════════

/** Render an upload zone with SVG icon */
function uploadZone(key, label, classes = '') {
  return `
<label class="${classes}" data-upload-key="${key}"
       aria-label="Upload photo: ${label}">
  <input type="file" accept="image/*" data-upload-key="${key}"
         aria-label="Choose photo for ${label}"/>
  <svg width="32" height="32" viewBox="0 0 32 32" fill="none"
       xmlns="http://www.w3.org/2000/svg" aria-hidden="true"
       style="opacity:0.45;flex-shrink:0;">
    <rect x="3" y="8" width="26" height="18" rx="2"
          stroke="rgba(180,120,255,0.7)" stroke-width="1.5" stroke-dasharray="4 3"/>
    <circle cx="11" cy="15" r="3" stroke="rgba(180,120,255,0.7)" stroke-width="1.5"/>
    <path d="M 3 22 L 10 14 L 16 20 L 21 13 L 29 22"
          stroke="rgba(180,120,255,0.7)" stroke-width="1.5"
          stroke-linejoin="round" fill="none"/>
    <path d="M 16 3 L 16 10 M 13 6 L 16 3 L 19 6"
          stroke="rgba(180,120,255,0.7)" stroke-width="1.5"
          stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
  <span style="
    font-family:var(--font-body);font-size:var(--text-xs);
    letter-spacing:var(--tracking-wide);color:rgba(160,120,220,0.55);
    pointer-events:none;
  ">${label}</span>
</label>`;
}

// ══════════════════════════════════════════════════════════
//  SECTION BUILDERS
// ══════════════════════════════════════════════════════════

// ── Smoke stage ──────────────────────────────────────────
function buildSmoke() {
  const particles = Array.from({length:10}, () => `<div class="smoke-particle"></div>`).join('');
  return `
<div class="smoke-stage" aria-hidden="true">
  <div class="smoke smoke-orb-1"></div>
  <div class="smoke smoke-orb-2"></div>
  <div class="smoke smoke-orb-3"></div>
  <div class="smoke smoke-bg-1"></div>
  <div class="smoke smoke-bg-2"></div>
  <div class="smoke smoke-bg-3"></div>
  <div class="smoke smoke-mid-1"></div>
  <div class="smoke smoke-mid-2"></div>
  <div class="smoke smoke-mid-3"></div>
  <div class="smoke smoke-wisp-1"></div>
  <div class="smoke smoke-wisp-2"></div>
  <div class="smoke smoke-wisp-3"></div>
  <div class="smoke smoke-ground-1"></div>
  <div class="smoke smoke-ground-2"></div>
  ${particles}
</div>`;
}

// ── Hero ─────────────────────────────────────────────────
function buildHero() {
  const slidesHtml = SLIDES.map((s, i) => `
<div class="slide${i === 0 ? ' is-active' : ''}"
     data-slide-id="${s.id}" data-index="${i}"
     role="group" aria-label="Slide ${i+1} of ${SLIDES.length}: ${s.name}">
  <div class="slide-image-container" id="img-container-${s.id}"
       style="position:absolute;inset:0;">
    ${uploadZone(s.id, `Click to upload photo for Slide ${i+1}`, 'slide-dropzone')}
  </div>
  <div class="slide-tint" style="background:${s.tint};"></div>
  <div class="slide-overlay"></div>
</div>`).join('');

  const dots = SLIDES.map((_,i) => `
<button class="slideshow-dot${i===0?' is-active':''}"
        aria-label="Go to slide ${i+1}" data-dot="${i}"></button>`).join('');

  return `
<section class="hero-section" aria-labelledby="hero-heading">

  <!-- BACKGROUND: slideshow fills entire hero -->
  <div class="hero-pane-left">
    <!-- Smoke atmosphere — z-index 2-4 inside pane -->
    ${buildSmoke()}
    <!-- Slideshow images — z-index 2 -->
    <div class="hero-slideshow" style="z-index:2;" aria-live="polite">
      ${slidesHtml}
      <button class="slideshow-arrow slideshow-arrow-prev" aria-label="Previous slide">&#8592;</button>
      <button class="slideshow-arrow slideshow-arrow-next" aria-label="Next slide">&#8594;</button>
    </div>
    <!-- Foreground smoke wisps — z-index 6, above gradient overlay -->
    <div class="smoke-stage" aria-hidden="true" style="z-index:6;pointer-events:none;">
      <div class="smoke smoke-wisp-1" style="opacity:0.45;"></div>
      <div class="smoke smoke-ground-1" style="opacity:0.55;"></div>
    </div>
  </div>

  <!-- FOREGROUND: text content over the slideshow -->
  <div class="hero-pane-right">
    <!-- Collection label -->
    <div class="hero-label" style="
      display:flex;align-items:center;gap:var(--space-4);margin-bottom:var(--space-5);
    ">
      <span style="display:inline-block;width:32px;height:1px;
        background:linear-gradient(90deg,transparent,var(--color-gold));"></span>
      <span style="font-family:var(--font-body);font-size:var(--text-xs);
        font-weight:var(--weight-medium);letter-spacing:var(--tracking-widest);
        text-transform:uppercase;color:rgba(201,162,39,0.85);">
        Halloween 2026 Collection
      </span>
    </div>

    <!-- Headline — large, over the photo -->
    <h1 id="hero-heading" class="hero-headline" style="
      font-family:var(--font-display);font-weight:var(--weight-regular);
      letter-spacing:0;line-height:1.08;
      margin-bottom:var(--space-7);
    ">
      <span class="line-1 brush-glow" style="
        display:block;
        font-size:clamp(2rem,5vw,4.4rem);
        color:var(--color-white);
      ">Tonight, you</span>
      <span class="line-2 brush-glow" style="
        display:block;
        font-size:clamp(2rem,5vw,4.4rem);
        color:var(--color-lavender-pale);
      ">become</span>
      <span class="line-3" style="
        display:block;
        font-size:clamp(2.1rem,5.3vw,4.6rem);
        padding-bottom:0.22em; /* Eater's drips hang low; stop background-clip cutting them */
        background:linear-gradient(135deg,#c9a227,#f0d882,#e2bc4a);
        -webkit-background-clip:text;-webkit-text-fill-color:transparent;
        background-clip:text;
        filter:drop-shadow(0 0 24px rgba(201,162,39,0.5));
      ">someone else.</span>
    </h1>

    <!-- Sub copy -->
    <p class="hero-sub" style="
      font-family:var(--font-editorial);
      font-size:clamp(1rem,1.6vw,var(--text-md));
      font-weight:var(--weight-light);font-style:italic;
      line-height:var(--leading-relaxed);
      color:rgba(240,230,255,0.88);
      max-width:44ch;margin-bottom:var(--space-10);
      text-shadow:0 1px 16px rgba(0,0,0,0.7);
    ">
      Pick a mood, set your taste or leave it to the spirits, and we will conjure
      a full Halloween outfit you can actually wear.
    </p>

    <!-- CTAs -->
    <div class="hero-actions">
      <a href="#/create" class="btn btn-primary btn-lg hero-cta-primary anim-pulse-gold"
         aria-label="Open the costume creator">
        Conjure my outfit
      </a>
      <a href="#/#looks" class="btn hero-cta-secondary btn-lg"
         style="background:rgba(20,10,45,0.55);border:1px solid rgba(255,255,255,0.25);
                color:rgba(240,230,255,0.9);backdrop-filter:blur(10px);">
        Peek at the looks
      </a>
    </div>
  </div>

  <!-- Slide name badge — bottom-right over the photo -->
  <div class="hero-slide-badge" id="hero-slide-badge" aria-live="polite" aria-atomic="true">
    <div class="slide-theme-label" id="badge-theme"
         style="text-align:right;">${SLIDES[0].theme}</div>
    <div class="slide-costume-name" id="badge-name">${SLIDES[0].name}</div>
  </div>

  <!-- Dot navigation — bottom-centre -->
  <div class="slideshow-dots" style="z-index:30;position:absolute;bottom:var(--space-8);
       left:50%;transform:translateX(-50%);"
       role="tablist" aria-label="Slide navigation">
    ${dots}
  </div>

</section>`;
}

// ── Themes marquee ────────────────────────────────────────
function buildThemes() {
  // Duplicate cards for seamless loop
  const cardsFwd = THEMES.map(t => _buildThemeMarqueeCard(t)).join('');
  const cardsDup = THEMES.map(t => _buildThemeMarqueeCard(t, true)).join('');

  const customCard = `
<div class="theme-marquee-card theme-card-custom" tabindex="0"
     onclick="window.location.hash='#/create'"
     onkeydown="if(event.key==='Enter'){event.preventDefault();window.location.hash='#/create';}"
     aria-label="Create a custom theme">
  <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true"
       style="opacity:0.45;">
    <circle cx="24" cy="24" r="20" stroke="rgba(180,120,255,0.5)" stroke-width="1.5" stroke-dasharray="5 4"/>
    <path d="M 24 12 L 24 36 M 12 24 L 36 24"
          stroke="rgba(180,120,255,0.6)" stroke-width="2" stroke-linecap="round"/>
  </svg>
  <div class="theme-card-title">Your own idea</div>
  <div class="theme-card-desc">Summon it</div>
</div>`;

  return `
<section class="themes-section" aria-labelledby="themes-heading">
  <div class="themes-intro">
    <h2 id="themes-heading" style="
      font-family:var(--font-display);font-size:clamp(2rem,4vw,var(--text-4xl));
      color:var(--color-white);line-height:var(--leading-tight);margin-bottom:var(--space-5);
    ">Pick a mood, or summon your own</h2>
    <p style="
      font-family:var(--font-editorial);font-size:var(--text-lg);
      font-weight:var(--weight-light);font-style:italic;
      color:var(--color-text-secondary);margin:0;
    ">
      These themes are just a few ghosts to get you started.
      Mix them, twist them, or describe something that has never walked the earth.
      Hover to pause.
    </p>
  </div>

  <div class="themes-marquee-wrapper">
    <div class="themes-marquee-track" id="themes-marquee-track" role="list"
         aria-label="Halloween fashion themes">
      ${cardsFwd}
      ${customCard}
      <!-- Duplicate for seamless loop -->
      ${cardsDup}
      ${customCard.replace('class="theme-marquee-card theme-card-custom"','class="theme-marquee-card theme-card-custom" aria-hidden="true" tabindex="-1"')}
    </div>
  </div>

  <div class="themes-footer-bar">
    <div>
      <div style="font-family:var(--font-body);font-size:var(--text-xs);
        letter-spacing:var(--tracking-widest);text-transform:uppercase;
        color:var(--color-gold);margin-bottom:var(--space-2);">Anything else</div>
      <p style="font-family:var(--font-editorial);font-size:var(--text-md);
        font-weight:var(--weight-light);font-style:italic;
        color:var(--color-text-secondary);margin:0;max-width:48ch;">
        Describe any idea, however strange, and we will stitch it together.
      </p>
    </div>
    <a href="#/create" class="btn btn-secondary">Start from scratch</a>
  </div>
</section>`;
}

function _buildThemeMarqueeCard(t, isDupe = false) {
  const dupeAttr = isDupe ? 'aria-hidden="true" tabindex="-1"' : `tabindex="0"`;
  return `
<article class="theme-marquee-card" role="listitem" ${dupeAttr}
  onclick="window.location.hash='#/create'"
  onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();window.location.hash='#/create';}"
  aria-label="${t.name}: ${t.desc}">
  <div class="theme-card-image-zone">
    <div class="theme-card-img" id="theme-img-${isDupe?'dup-':''}${t.id}"
         style="background:linear-gradient(165deg,${t.color1},${t.color2});"></div>
    ${!isDupe ? uploadZone(`theme-${t.id}`, 'Click to upload', 'theme-card-upload') : ''}
    <div class="theme-card-overlay"></div>
  </div>
  <div class="theme-card-body">
    <div class="theme-card-title">${t.name}</div>
    <p class="theme-card-desc">${t.desc}</p>
  </div>
</article>`;
}

// ── How It Works ──────────────────────────────────────────
function buildHowItWorks() {
  const imageSlots = HOW_STEPS.map((s, i) => `
<div class="how-step-image-slot" data-how-step="${i}">
  <div class="how-step-img" id="how-img-${i}"
       style="background:linear-gradient(160deg,#1a0d2e,#0d1018);"></div>
  ${uploadZone(`how-${i}`, 'Click to upload photo', 'how-step-upload')}
  <div class="how-step-watermark" aria-hidden="true">${String(i+1).padStart(2,'0')}</div>
</div>`).join('');

  const stepItems = HOW_STEPS.map((s, i) => `
<div class="how-step-item${i===0?' is-active':''}" data-how-item="${i}">
  <div class="how-step-num">${s.num}</div>
  <div class="how-step-text">
    <h3>${s.title}</h3>
    <p>${s.body}</p>
  </div>
</div>`).join('');

  return `
<section class="how-section" aria-labelledby="how-heading">
  <div class="how-inner">

    <!-- Left: stacked step images -->
    <div class="how-images-col">
      ${imageSlots}
    </div>

    <!-- Right: sticky text panel -->
    <div class="how-text-col">
      <div>
        <div class="label" style="margin-bottom:var(--space-5);">How the spell works.</div>
        <h2 id="how-heading" style="
          font-family:var(--font-display);
          font-size:clamp(1.8rem,3vw,var(--text-3xl));
          color:var(--color-white);line-height:var(--leading-tight);
          margin-bottom:var(--space-3);
        ">Keep scrolling.</h2>
        <p style="
          font-family:var(--font-editorial);font-size:var(--text-base);
          font-weight:var(--weight-light);font-style:italic;
          color:var(--color-text-muted);margin:0;
        ">Four steps. One full outfit.</p>
      </div>
      <div class="how-steps-list" role="list">
        ${stepItems}
      </div>
    </div>

  </div>
</section>`;
}

// ── Looks ─────────────────────────────────────────────────
function buildLooks() {
  const looksHtml = LOOKS.map((look, i) => {
    const garmentRows = look.garments.map(g => `
<div class="look-garment-row">
  <span class="look-garment-type">${g.type}</span>
  <span class="look-garment-desc">${g.detail}</span>
</div>`).join('');

    return `
<div class="look-item" aria-label="${look.name}">
  <!-- Image zone -->
  <div class="look-image-zone">
    <div class="look-img" id="look-img-${look.id}"
         style="background:linear-gradient(145deg,#1a0d2e,#0d1018);"></div>
    ${uploadZone(`look-${look.id}`, 'Click to upload photo', 'look-upload')}
  </div>

  <!-- Info -->
  <div class="look-info">
    <div class="label" style="margin-bottom:var(--space-4);">Look 0${i+1}</div>
    <h3>${look.name}</h3>
    <p>${look.desc}</p>
    <div class="look-garments" role="list" aria-label="Garments">
      ${garmentRows}
    </div>
    <a href="#/create" class="btn btn-primary" style="align-self:flex-start;">
      Wear this look
    </a>
  </div>
</div>`;
  }).join('');

  return `
<section class="looks-section" id="looks" aria-labelledby="looks-heading">
  <div class="looks-header">
    <h2 id="looks-heading" style="
      font-family:var(--font-display);font-size:clamp(2rem,4vw,var(--text-4xl));
      color:var(--color-white);line-height:var(--leading-tight);
    ">Looks we would haunt a party in</h2>
  </div>
  <div class="looks-list">
    ${looksHtml}
  </div>
</section>`;
}

// ── CTA ───────────────────────────────────────────────────
function buildCTA() {
  return `
<section class="cta-section" aria-labelledby="cta-heading">
  <!-- Background image zone -->
  <div class="cta-bg" id="cta-bg"
       style="background:linear-gradient(135deg,#2e0b18,#4e0f23,#1a0820);"></div>
  <!-- Upload zone for background -->
  ${uploadZone('cta-bg', 'Click to upload CTA background photo', 'cta-upload')}
  <div class="cta-overlay"></div>

  <!-- Smoke on CTA too -->
  <div class="smoke-stage" aria-hidden="true" style="opacity:0.5;z-index:2;">
    <div class="smoke smoke-bg-1" style="--smoke-opacity:0.3;"></div>
    <div class="smoke smoke-ground-1" style="--smoke-opacity:0.4;"></div>
  </div>

  <div class="cta-content">
    <h2 id="cta-heading">Your costume is<br/>clawing its way out.</h2>
    <a href="#/create" class="btn btn-warm btn-xl" aria-label="Open the costume creator">
      Start conjuring
    </a>
  </div>
</section>`;
}

// ── Footer ────────────────────────────────────────────────
function buildHomeFooter() {
  return `
<footer class="home-footer" role="contentinfo">
  <span style="
    font-family:var(--font-display);font-size:var(--text-base);
    font-weight:var(--weight-bold);
    background:var(--gradient-gold);
    -webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;
  ">Kiroween 2026</span>
  <span style="
    font-family:var(--font-editorial);font-size:var(--text-sm);
    font-style:italic;color:var(--color-text-muted);
  ">Built solo, after dark, with Kiro</span>
</footer>`;
}

// ══════════════════════════════════════════════════════════
//  CONTROLLERS
// ══════════════════════════════════════════════════════════

// ── Slideshow ─────────────────────────────────────────────
// `el` is the slideshow container (slides, arrows, keyboard, swipe).
// `root` is the whole hero: the dots and badge sit outside the container
// so they can float over the full-bleed background.
function initSlideshow(el, root = el) {
  const slides   = Array.from(el.querySelectorAll('.slide'));
  const dots     = Array.from(root.querySelectorAll('.slideshow-dot'));
  const prevBtn  = el.querySelector('.slideshow-arrow-prev');
  const nextBtn  = el.querySelector('.slideshow-arrow-next');
  const badgeTheme = root.querySelector('#badge-theme');
  const badgeName  = root.querySelector('#badge-name');
  const REDUCED  = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current    = 0;
  let timer      = null;
  if (!slides.length) return;

  function goTo(idx) {
    slides[current].classList.remove('is-active');
    dots[current]?.classList.remove('is-active');
    current = (idx + slides.length) % slides.length;
    slides[current].classList.add('is-active');
    dots[current]?.classList.add('is-active');
    if (badgeTheme) badgeTheme.textContent = SLIDES[current].theme;
    if (badgeName)  badgeName.textContent  = SLIDES[current].name;
  }

  function startAuto() {
    if (REDUCED) return;
    clearInterval(timer);
    timer = setInterval(() => goTo(current + 1), 6000);
  }

  prevBtn?.addEventListener('click', () => { goTo(current - 1); startAuto(); });
  nextBtn?.addEventListener('click', () => { goTo(current + 1); startAuto(); });
  dots.forEach((d, i) => d.addEventListener('click', () => { goTo(i); startAuto(); }));

  el.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft')  { goTo(current - 1); startAuto(); }
    if (e.key === 'ArrowRight') { goTo(current + 1); startAuto(); }
  });

  let tx = 0;
  el.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive:true });
  el.addEventListener('touchend',   e => {
    const dx = e.changedTouches[0].clientX - tx;
    if (Math.abs(dx) > 50) { dx < 0 ? goTo(current+1) : goTo(current-1); startAuto(); }
  }, { passive:true });

  startAuto();
}

// ── Image upload (all zones) ──────────────────────────────
// Uploads are stored as Blobs in IndexedDB (src/storage/media.js) and shown
// via object URLs. Object URLs from the previous render are revoked here.
const liveUrls = new Map();

function showImage(key, blob, el) {
  const old = liveUrls.get(key);
  if (old) URL.revokeObjectURL(old);
  const url = URL.createObjectURL(blob);
  liveUrls.set(key, url);
  _applyUpload(key, url, el);
}

async function initUploads(el) {
  liveUrls.forEach(u => URL.revokeObjectURL(u));
  liveUrls.clear();

  const zones   = Array.from(el.querySelectorAll('label[data-upload-key]'));
  const known   = new Set(zones.map(z => z.dataset.uploadKey));
  const touched = new Set(); // uploaded during this visit; don't overwrite on restore

  const handleFile = (key, file) => {
    if (!file || !file.type.startsWith('image/')) return;
    touched.add(key);
    showImage(key, file, el);   // show right away, even if saving fails
    saveImage(key, file);
  };

  zones.forEach(zone => {
    const key   = zone.dataset.uploadKey;
    const input = zone.querySelector('input[type="file"]');
    if (!input) return;

    input.addEventListener('change', e => handleFile(key, e.target.files[0]));

    zone.addEventListener('dragover',  e => { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', ()  => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      handleFile(key, e.dataTransfer.files[0]);
    });
  });

  // Move any images saved by older builds, then restore saved images.
  await migrateFromLocalStorage(k => SLIDES.some(s => s.id === k));
  const saved = await loadAllImages();
  saved.forEach((blob, key) => {
    if (known.has(key) && !touched.has(key)) showImage(key, blob, el);
  });
}

function _applyUpload(key, dataUrl, el) {
  // Slideshow slides
  const container = el.querySelector(`#img-container-${key}`);
  if (container) {
    const zone = container.querySelector('[data-upload-key]');
    if (zone) zone.remove();
    let img = container.querySelector('.slide-image');
    if (!img) { img = document.createElement('div'); img.className = 'slide-image'; container.prepend(img); }
    img.style.backgroundImage = `url(${dataUrl})`;
    return;
  }

  // Theme cards (set both original and duplicate)
  el.querySelectorAll(`[id^="theme-img-"][id$="${key.replace('theme-','')}"],[id="theme-img-dup-${key.replace('theme-','')}"]`).forEach(img => {
    img.style.backgroundImage = `url(${dataUrl})`;
  });
  // Also remove the upload zone inside that card
  el.querySelectorAll(`[data-upload-key="${key}"]`).forEach(z => z.remove());

  // How it works steps
  const howImg = el.querySelector(`#how-img-${key.replace('how-','')}`);
  if (howImg) {
    howImg.style.backgroundImage = `url(${dataUrl})`;
    el.querySelectorAll(`[data-upload-key="${key}"]`).forEach(z => z.remove());
    return;
  }

  // Looks
  const lookImg = el.querySelector(`#look-img-${key.replace('look-','')}`);
  if (lookImg) {
    lookImg.style.backgroundImage = `url(${dataUrl})`;
    el.querySelectorAll(`[data-upload-key="${key}"]`).forEach(z => z.remove());
    return;
  }

  // CTA bg
  if (key === 'cta-bg') {
    const bg = el.querySelector('#cta-bg');
    if (bg) bg.style.backgroundImage = `url(${dataUrl})`;
    el.querySelectorAll('[data-upload-key="cta-bg"]').forEach(z => z.remove());
  }
}

// ── How It Works scroll watcher ───────────────────────────
function initHowScroll(el) {
  const REDUCED   = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const slots     = Array.from(el.querySelectorAll('.how-step-image-slot'));
  const items     = Array.from(el.querySelectorAll('.how-step-item'));
  if (!slots.length || !items.length) return;

  if (REDUCED) {
    items.forEach(item => { item.style.opacity = '1'; item.style.transform = 'none'; });
    return;
  }

  const observers = slots.map((slot, i) => {
    const obs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          items.forEach((item, j) => item.classList.toggle('is-active', j === i));
        }
      });
    }, { threshold: 0.5 });
    obs.observe(slot);
    return obs;
  });

  // Clean up when page navigates away
  el._howObservers = observers;
}

// ── GSAP scroll reveals ───────────────────────────────────
function wireAnimations(el) {
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Hero entrance
  if (!REDUCED) {
    gsap.timeline({ defaults: { ease:'power3.out' } })
      .from('.hero-label',            { opacity:0, y:18, duration:0.6 }, 0.3)
      .from('.hero-headline .line-1', { opacity:0, y:50, duration:0.85}, 0.5)
      .from('.hero-headline .line-2', { opacity:0, y:50, duration:0.85}, 0.65)
      .from('.hero-headline .line-3', { opacity:0, y:50, duration:0.85}, 0.8)
      .from('.hero-sub',              { opacity:0, y:24, duration:0.65}, 0.95)
      .from('.hero-cta-primary',      { opacity:0, y:16, duration:0.5 }, 1.1)
      .from('.hero-cta-secondary',    { opacity:0, y:16, duration:0.5 }, 1.2);
  } else {
    gsap.set(['.hero-label','.hero-headline','.hero-sub','.hero-cta-primary','.hero-cta-secondary'], { opacity:1,y:0 });
  }

  initNavbarScroll();

  // Themes section
  revealOnScroll('.themes-section', '.themes-intro', { y:30, duration:0.7, start:'top 85%' });

  // Looks
  el.querySelectorAll('.look-item').forEach((item, i) => {
    const dir = i % 2 === 0 ? 'left' : 'right';
    revealFromSide(item, item.querySelector('.look-image-zone'), dir, { start:'top 82%' });
    revealOnScroll(item, item.querySelector('.look-info'), { y:30, start:'top 80%' });
  });

  // CTA
  revealOnScroll('.cta-section', '.cta-content', { y:40, duration:0.8, start:'top 75%' });
}

// ══════════════════════════════════════════════════════════
//  PAGE FACTORY
// ══════════════════════════════════════════════════════════
export function createHomePage() {
  const el = document.createElement('div');
  el.className = 'page page-home';

  el.innerHTML =
    buildHero()     +
    buildThemes()   +
    buildHowItWorks() +
    buildLooks()    +
    buildCTA()      +
    buildHomeFooter();

  requestAnimationFrame(() => requestAnimationFrame(() => {
    // Slideshow — container for slides/arrows, whole hero for dots/badge
    const slideshow = el.querySelector('.hero-slideshow');
    if (slideshow) initSlideshow(slideshow, el.querySelector('.hero-section'));

    // All image uploads
    initUploads(el);

    // How It Works scroll watcher
    initHowScroll(el);

    // GSAP
    wireAnimations(el);
  }));

  return el;
}
