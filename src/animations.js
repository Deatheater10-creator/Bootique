/**
 * KIROWEEN — Animation System
 * GSAP + Lenis integration.
 *
 * Architecture:
 * - Lenis provides smooth scroll inertia (GSAP ticker-driven, not autoRaf)
 * - GSAP ScrollTrigger handles all scroll-based entrance reveals
 * - CSS handles looping fabric effects and UI micro-interactions
 * - prefers-reduced-motion: Lenis respects it natively; GSAP kills are guarded
 *
 * Note: Lenis has not been benchmarked against native scrolling yet.
 * It can be disabled by setting LENIS_ENABLED = false below.
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

// ── Feature flag ────────────────────────────────────────────
const LENIS_ENABLED = true;
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Lenis instance (module-level, destroyed on page change) ─
let lenis = null;

// ────────────────────────────────────────────────────────────
//  LENIS SETUP
// ────────────────────────────────────────────────────────────
export function initLenis() {
  if (!LENIS_ENABLED || REDUCED_MOTION) return;

  lenis = new Lenis({
    lerp:               0.08,   // conservative — feels smooth without sluggishness
    smoothWheel:        true,
    syncTouch:          false,  // native touch on mobile; avoids iOS inertia fighting
    respectReducedMotion: true, // Lenis's own guard (redundant with our check but belt+braces)
  });

  // Sync Lenis scroll position → GSAP ScrollTrigger
  lenis.on('scroll', ScrollTrigger.update);

  // Drive Lenis from GSAP's ticker (single rAF loop)
  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });

  // Prevent GSAP lag-smoothing from introducing artificial delays
  gsap.ticker.lagSmoothing(0);
}

export function destroyLenis() {
  if (!lenis) return;
  lenis.destroy();
  lenis = null;
  gsap.ticker.lagSmoothing(1); // restore GSAP default
}

/**
 * Scroll to an element, clearing the sticky navbar.
 * Uses Lenis when it is running so the two don't fight; otherwise native.
 */
export function scrollToElement(el, offset = 76) {
  if (!el) return;
  // Layout position (offsetTop chain), not getBoundingClientRect: a freshly
  // rendered page is still sliding in via a CSS transform, which would skew it.
  let pageTop = 0;
  for (let n = el; n; n = n.offsetParent) pageTop += n.offsetTop;
  const top = Math.max(0, pageTop - offset);
  if (lenis) {
    // A new page may have just rendered; refresh Lenis's cached page height
    // first, or it clamps the target to the previous page's length.
    lenis.resize();
    lenis.scrollTo(top);
  } else {
    window.scrollTo({ top, behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
  }
}

// ────────────────────────────────────────────────────────────
//  NAVBAR SCROLL STATE
// ────────────────────────────────────────────────────────────
export function initNavbarScroll() {
  const navbar = document.querySelector('.navbar');
  if (!navbar) return;

  ScrollTrigger.create({
    start:   'top -60px',
    end:     'max',
    onEnter: ()  => navbar.classList.add('is-scrolled'),
    onLeaveBack: () => navbar.classList.remove('is-scrolled'),
  });
}

// ────────────────────────────────────────────────────────────
//  HERO ENTRANCE — Sequential timeline
// ────────────────────────────────────────────────────────────
export function animateHeroEntrance() {
  if (REDUCED_MOTION) {
    // Make all elements visible immediately
    gsap.set('.hero-animate', { opacity: 1, y: 0, x: 0 });
    return;
  }

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

  // Staggered label
  tl.from('.hero-label', { opacity: 0, y: 20, duration: 0.6 }, 0.1)

  // Headline lines — each word group drops in
    .from('.hero-headline .line-1', { opacity: 0, y: 60, duration: 0.9 }, 0.3)
    .from('.hero-headline .line-2', { opacity: 0, y: 60, duration: 0.9 }, 0.5)
    .from('.hero-headline .line-3', { opacity: 0, y: 60, duration: 0.9 }, 0.65)

  // Sub copy
    .from('.hero-sub',     { opacity: 0, y: 30, duration: 0.7 }, 0.85)

  // CTAs staggered
    .from('.hero-cta-primary',   { opacity: 0, y: 20, duration: 0.5 }, 1.0)
    .from('.hero-cta-secondary', { opacity: 0, y: 20, duration: 0.5 }, 1.12)

  // Stats row
    .from('.hero-stat', { opacity: 0, y: 16, stagger: 0.12, duration: 0.5 }, 1.2)

  // Silhouette SVG — rises from below with a slight scale
    .from('.hero-silhouette', { opacity: 0, y: 80, scale: 0.92, duration: 1.1, ease: 'power2.out' }, 0.2);

  return tl;
}

// ────────────────────────────────────────────────────────────
//  SCROLL REVEALS — Generic, called per section
// ────────────────────────────────────────────────────────────

/**
 * Reveal a group of elements when their section enters the viewport.
 * @param {string} trigger - CSS selector for the scroll trigger element
 * @param {string} targets - CSS selector for elements to animate
 * @param {object} opts - optional overrides
 */
export function revealOnScroll(trigger, targets, opts = {}) {
  if (REDUCED_MOTION) {
    gsap.set(targets, { opacity: 1, y: 0, x: 0 });
    return;
  }

  const defaults = {
    opacity: 0,
    y:       48,
    duration: 0.75,
    stagger:  0.1,
    ease:    'power2.out',
  };

  gsap.from(targets, {
    ...defaults,
    ...opts,
    scrollTrigger: {
      trigger,
      start:  opts.start || 'top 82%',
      once:   true,
    },
  });
}

/**
 * Horizontal reveal — slides in from left or right
 */
export function revealFromSide(trigger, targets, direction = 'left', opts = {}) {
  if (REDUCED_MOTION) { gsap.set(targets, { opacity: 1, x: 0 }); return; }
  const x = direction === 'left' ? -60 : 60;
  gsap.from(targets, {
    opacity: 0, x,
    duration: 0.85,
    stagger:  0.12,
    ease:    'power2.out',
    ...opts,
    scrollTrigger: { trigger, start: opts.start || 'top 80%', once: true },
  });
}

/**
 * Animate a number counter — used in hero stats and process section
 */
export function animateCounter(el, endValue, suffix = '') {
  if (REDUCED_MOTION || !el) return;
  const obj = { value: 0 };
  gsap.to(obj, {
    value:    endValue,
    duration: 1.6,
    ease:     'power1.inOut',
    scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    onUpdate: () => {
      el.textContent = Math.round(obj.value) + suffix;
    },
  });
}

// ────────────────────────────────────────────────────────────
//  COSTUME CARD HOVER — GSAP quickTo for smooth layer animation
// ────────────────────────────────────────────────────────────

/**
 * Attach GSAP quickTo hover animation to a costume card's SVG layers.
 * Each layer has a data-layer-depth attribute (0–1) for parallax offset.
 * @param {HTMLElement} card
 */
export function bindCostumeCardHover(card) {
  if (REDUCED_MOTION) return;

  const layers = card.querySelectorAll('[data-layer-depth]');
  if (!layers.length) return;

  // Create quickTo setters — these pre-compile the tween for performance
  const setters = Array.from(layers).map(layer => {
    const depth = parseFloat(layer.dataset.layerDepth) || 0;
    return {
      el:    layer,
      depth,
      yTo:   gsap.quickTo(layer, 'y',      { duration: 0.4, ease: 'power2.out' }),
      rotTo: gsap.quickTo(layer, 'rotation',{ duration: 0.5, ease: 'power2.out' }),
    };
  });

  card.addEventListener('mouseenter', () => {
    setters.forEach(({ yTo, rotTo, depth }) => {
      yTo(-6 * depth);
      rotTo(depth * -1.5);
    });
  });

  card.addEventListener('mouseleave', () => {
    setters.forEach(({ yTo, rotTo }) => {
      yTo(0);
      rotTo(0);
    });
  });
}

// ────────────────────────────────────────────────────────────
//  THEME CARD PARALLAX (horizontal strip, scroll-driven)
// ────────────────────────────────────────────────────────────
export function initThemeParallax() {
  if (REDUCED_MOTION) return;

  const strip = document.querySelector('.theme-strip');
  if (!strip) return;

  const cards = strip.querySelectorAll('.theme-card');

  cards.forEach((card, i) => {
    const depth = (i % 3 === 0) ? 0.6 : (i % 3 === 1) ? 1 : 0.4;
    gsap.from(card, {
      y: 40 * depth,
      opacity: 0,
      duration: 0.65,
      delay:    i * 0.07,
      ease:     'power2.out',
      scrollTrigger: {
        trigger: strip,
        start:   'top 85%',
        once:    true,
      },
    });
  });
}

// ────────────────────────────────────────────────────────────
//  SECTION BACKGROUND PARALLAX (subtle depth for bg layers)
// ────────────────────────────────────────────────────────────
export function initBgParallax(selector, speed = 0.15) {
  if (REDUCED_MOTION) return;

  document.querySelectorAll(selector).forEach(el => {
    gsap.to(el, {
      yPercent: -100 * speed,
      ease:     'none',
      scrollTrigger: {
        trigger: el.closest('section') || el,
        start:   'top bottom',
        end:     'bottom top',
        scrub:   true,
      },
    });
  });
}

// ────────────────────────────────────────────────────────────
//  CLEANUP — call when navigating away from a page
// ────────────────────────────────────────────────────────────
export function killPageAnimations() {
  ScrollTrigger.getAll().forEach(st => st.kill());
}
