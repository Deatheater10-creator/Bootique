/**
 * Home "How it works" (task 16.3): five steps, each a full-viewport frame, pinned and revealed
 * by scroll. Restored from the old Home page (HOW_STEPS / initHowScroll, commit 2c2dd81) and
 * rebuilt for the BOOtique flow: describe, understand, paint, turn and alter, keep.
 *
 * - One scrubbed GSAP ScrollTrigger timeline inside one gsap.context(). Lenis already drives
 *   ScrollTrigger.update (src/animations.js).
 * - Reduced_Motion (or GSAP failing to load): no timeline, class `is-static`, every step shown
 *   as its own full-screen frame.
 * - No Forge in 3D here, and no Three.js.
 *
 * createHowItWorks({ loadGsap, isReduced }) -> { el, ready, dispose, getTimeline }
 */

import { t } from '../../content/copy.js';
import { reducedMotion } from '../../lib/motion.js';
import { createScope } from '../../lib/page-scope.js';

export const STEP_COUNT = 5;
// Real size of public/assets/how/step{1..5}.webp (read with sharp metadata); avoids layout shift.
const IMG_W = 2400;
const IMG_H = 1792;
const STEP_IDS = Array.from({ length: STEP_COUNT }, (_, i) => i + 1);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function buildRoot() {
  const root = document.createElement('section');
  root.className = 'how is-static';
  root.style.setProperty('--how-steps', String(STEP_COUNT));
  root.setAttribute('aria-labelledby', 'how-heading');
  const steps = STEP_IDS.map((n) => `
        <li class="how-step" data-how-step="${n}">
          <span class="how-num" aria-hidden="true">${String(n).padStart(2, '0')}</span>
          <div class="how-photo">
            <img src="/assets/how/step${n}.webp" alt="${esc(t(`how.step.${n}.alt`))}" width="${IMG_W}" height="${IMG_H}" loading="lazy" decoding="async">
          </div>
          <div class="how-text">
            <h3>${esc(t(`how.step.${n}.title`))}</h3>
            <p>${esc(t(`how.step.${n}.body`))}</p>
          </div>
        </li>`).join('');
  root.innerHTML = `
    <div class="how-stage">
      <header class="how-intro">
        <p class="how-label">${esc(t('how.label'))}</p>
        <h2 id="how-heading">${esc(t('how.heading'))}</h2>
        <p class="how-sub">${esc(t('how.sub'))}</p>
      </header>
      <ol class="how-steps">${steps}
      </ol>
    </div>`;
  return root;
}

async function defaultLoadGsap() {
  const [g, st] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
  const gsap = g.gsap || g.default;
  const ScrollTrigger = st.ScrollTrigger || st.default;
  gsap.registerPlugin(ScrollTrigger);
  return { gsap, ScrollTrigger };
}

const STEP = 2; // timeline seconds per step

function buildTimeline(gsap, root) {
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
  });
  STEP_IDS.forEach((n, i) => {
    const step = root.querySelector(`[data-how-step="${n}"]`);
    const num = step.querySelector('.how-num');
    const text = step.querySelector('.how-text');
    const photo = step.querySelector('.how-photo');
    const img = step.querySelector('.how-photo img');
    const at = i * STEP;
    tl.addLabel(`step-${n}`, at);
    if (i === 0) {
      tl.set(step, { autoAlpha: 1 }, 0);
    } else {
      tl.fromTo(step, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, at);
    }
    tl.fromTo(photo, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power1.out' }, at);
    tl.fromTo(img, { yPercent: -5 }, { yPercent: 5, duration: STEP, ease: 'none' }, at);
    tl.fromTo(text, { y: 48, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'power2.out' }, at + 0.2);
    tl.fromTo(num, { scale: 0.8, xPercent: -8 }, { scale: 1, xPercent: 0, duration: STEP, ease: 'none' }, at);
    if (i < STEP_COUNT - 1) {
      tl.to(step, { autoAlpha: 0, duration: 0.5 }, at + STEP - 0.5);
      tl.to(text, { y: -48, duration: 0.5 }, at + STEP - 0.5);
    }
  });
  tl.set(root, {}, STEP * STEP_COUNT);
  return tl;
}

export function createHowItWorks({ loadGsap = defaultLoadGsap, isReduced = reducedMotion } = {}) {
  const scope = createScope();
  const root = buildRoot();
  let disposed = false;
  let timeline = null;

  async function setup() {
    if (isReduced()) return; // static frames, no timeline
    let libs;
    try {
      libs = await loadGsap();
    } catch {
      return; // GSAP unavailable: the static frames stay
    }
    if (disposed || !libs?.gsap) return;
    try {
      const ctx = libs.gsap.context(() => {
        root.classList.remove('is-static');
        timeline = buildTimeline(libs.gsap, root);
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
