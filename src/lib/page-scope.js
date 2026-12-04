import { fadeIn, cancelFade } from './page-transition.js';

/**
 * Per-page cleanup registry. dispose() runs each cleanup once, newest first,
 * and keeps going if one of them throws.
 */
export function createScope() {
  let cleanups = [];
  return {
    add(disposeFn) {
      if (typeof disposeFn === 'function') cleanups.push(disposeFn);
    },
    dispose() {
      const list = cleanups.reverse();
      cleanups = [];
      for (const fn of list) {
        try { fn(); } catch { /* one failing cleanup must not block the rest */ }
      }
    },
  };
}

/**
 * Replace the page in `main`. The old page's dispose() runs while it is still
 * mounted; errors are swallowed. The new page fades in (300 ms, opacity only,
 * none under reduced motion). Returns the new page.
 * `options` (timers, isReduced) are for tests.
 */
export function swapPage(main, oldPage, newPage, options) {
  cancelFade(main, options?.clearTimer);
  try { oldPage?.dispose?.(); } catch { /* a failing dispose must not block navigation */ }
  main.innerHTML = '';
  main.appendChild(newPage);
  fadeIn(main, newPage, options);
  return newPage;
}
