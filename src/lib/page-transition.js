import { reducedMotion } from './motion.js';

export const FADE_MS = 300;
export const FADE_CLASS = 'page-fading';

const pending = new WeakMap(); // main -> { page, timer, clear }

/**
 * Fade a freshly mounted page in (opacity only, FADE_MS). Adds FADE_CLASS and
 * removes it after the fade. No class at all under reduced motion.
 * A new call for the same `main` first ends the previous fade.
 */
export function fadeIn(main, page, {
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  isReduced = reducedMotion,
} = {}) {
  cancelFade(main, clearTimer);
  if (!page || isReduced()) return;
  page.classList.add(FADE_CLASS);
  const entry = { page, timer: null };
  entry.timer = setTimer(() => {
    page.classList.remove(FADE_CLASS);
    if (pending.get(main) === entry) pending.delete(main);
  }, FADE_MS);
  pending.set(main, entry);
}

export function cancelFade(main, clearTimer = (id) => clearTimeout(id)) {
  const entry = pending.get(main);
  if (!entry) return;
  clearTimer(entry.timer);
  entry.page.classList.remove(FADE_CLASS);
  pending.delete(main);
}
