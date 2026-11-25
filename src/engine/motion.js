/**
 * KIROWEEN — Lightweight costume motion (GSAP)
 *
 * Small looping transforms on existing layers, driven by each item's
 * `animation` value:
 *   sway     skirts, sleeves, veils: a slight rotation about the waist or
 *            crown anchor
 *   flow     capes, coat tails, wings: a slightly larger rotation plus lift
 *            about the neck or bust anchor
 *   shimmer  satin, sequins, metal: a gentle brightness pulse (opacity)
 * Rigid layers (data-rigid="true": structures, props, crowns, masks) never
 * move. Motion is skipped entirely under prefers-reduced-motion and paused
 * while the stage is off-screen. No simulation, no per-frame JS work.
 *
 * The selected component moves a little more than the rest (FR-06).
 */

import gsap from 'gsap';

const AMPLITUDE = { sway: 0.55, flow: 0.9 };
const SELECTED_BOOST = 2.2;

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

function getMediaQuery(mediaQuery) {
  if (mediaQuery) return mediaQuery;
  try {
    return typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia(REDUCED_QUERY) : null;
  } catch { return null; }
}

/**
 * Start motion on a rendered costume stage.
 * Reduced motion: `opts.reduced` (boolean) is honoured as a fixed value. Otherwise the
 * `prefers-reduced-motion` media query is followed live (`opts.mediaQuery` is a test seam):
 * tweens stop and rest values are restored when it turns on, and restart when it turns off.
 * Only transform properties and opacity are animated.
 * @param {HTMLElement} stage element returned by renderOutfit
 * @param {{ reduced?: boolean, selected?: string|null, mediaQuery?: object }} [opts]
 * @returns {{ setSelected: (id: string|null) => void, destroy: () => void, readonly active: boolean }}
 */
export function applyCostumeMotion(stage, { reduced, selected = null, mediaQuery } = {}) {
  const noop = { setSelected() {}, destroy() {}, active: false };
  if (!stage) return noop;

  const layers = [...stage.querySelectorAll('.costume-layer:not([data-rigid="true"])')]
    .filter(el => ['sway', 'flow', 'shimmer'].includes(el.dataset.animation));
  if (!layers.length) return noop;

  const fixed = typeof reduced === 'boolean';
  const mql = fixed ? null : getMediaQuery(mediaQuery);
  let isReduced = fixed ? reduced : Boolean(mql?.matches);

  let tweens = [];
  let current = selected;
  let visible = true;
  let destroyed = false;

  function stop() {
    tweens.forEach(t => t.kill());
    tweens = [];
    gsap.set(layers, { clearProps: 'transform,opacity' });
  }

  function start() {
    tweens.forEach(t => t.kill());
    tweens = layers.map((el, i) => {
      const kind = el.dataset.animation;
      const boost = el.dataset.item === current ? SELECTED_BOOST : 1;
      const duration = 2.4 + ((i * 0.37) % 1.2);
      if (kind === 'shimmer') {
        return gsap.fromTo(el, { opacity: 1 }, { opacity: 0.88, duration: duration * 0.8, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      }
      const amp = AMPLITUDE[kind] * boost;
      const origin = el.style.transformOrigin || '50% 30%';
      return gsap.fromTo(el,
        { rotation: -amp, y: 0, transformOrigin: origin },
        { rotation: amp, y: kind === 'flow' ? -1.2 * boost : 0, duration, yoyo: true, repeat: -1, ease: 'sine.inOut', transformOrigin: origin });
    });
    if (!visible) tweens.forEach(t => t.pause());
  }

  if (!isReduced) start();

  // Follow preference changes without a reload
  const onChange = (e) => {
    if (destroyed) return;
    const next = typeof e?.matches === 'boolean' ? e.matches : Boolean(mql?.matches);
    if (next === isReduced) return;
    isReduced = next;
    if (isReduced) stop(); else start();
  };
  let unsubscribe = () => {};
  if (mql) {
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      unsubscribe = () => mql.removeEventListener?.('change', onChange);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(onChange);
      unsubscribe = () => mql.removeListener?.(onChange);
    }
  }

  // Pause while off-screen so hidden previews cost nothing
  let observer = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(entries => {
      visible = entries.some(e => e.isIntersecting);
      tweens.forEach(t => (visible ? t.resume() : t.pause()));
    });
    observer.observe(stage);
  }

  return {
    get active() { return !destroyed && tweens.length > 0; },
    setSelected(id) { if (id !== current) { current = id; if (!isReduced && !destroyed) start(); } },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribe();
      observer?.disconnect();
      stop();
    },
  };
}