// Smoke / ink-bleed wipe between Create steps. Look only: the new content is already in the
// DOM when this runs; the class below only animates a CSS mask over it (create-controls.css).
import { reducedMotion } from '../../lib/motion.js';

export const WIPE_MS = 700;
export const WIPE_CLASS = 'step-wipe';

/**
 * wipeIn(el, { isReduced, setTimer, clearTimer, ms }) adds `step-wipe` to `el` and removes it on
 * animationend or after `ms`, whichever comes first. Does nothing under reduced motion.
 * Returns a cancel function (removes the class at once).
 */
export function wipeIn(el, {
  isReduced = reducedMotion,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  ms = WIPE_MS,
} = {}) {
  if (!el || !el.classList || isReduced()) return () => {};
  // Restart the animation when the same element is wiped twice in a row.
  el.classList.remove(WIPE_CLASS);
  let done = false;
  let timer = null;
  const finish = () => {
    if (done) return;
    done = true;
    if (timer !== null) clearTimer(timer);
    el.removeEventListener?.('animationend', onEnd);
    el.classList.remove(WIPE_CLASS);
  };
  function onEnd(e) {
    if (e.target === el) finish();
  }
  el.addEventListener?.('animationend', onEnd);
  el.classList.add(WIPE_CLASS);
  timer = setTimer(finish, ms);
  return finish;
}
