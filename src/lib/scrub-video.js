/**
 * Turn_Control: drag or Left/Right arrows scrub a showcase video that holds one 360° turn per loop.
 * Not used for the hero video.
 */
import { reducedMotion } from './motion.js';
import { t } from '../content/copy.js';

const RESUME_DELAY_MS = 1200;

const isPositive = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Positive modulo that never returns `duration`. Returns 0 for a bad duration. */
function wrap(value, duration) {
  if (!isPositive(duration) || !Number.isFinite(value)) return 0;
  const r = ((value % duration) + duration) % duration;
  return r >= duration ? 0 : r;
}

/** One element width of drag is one full loop. Dragging right increases time. */
export function dxToTime({ startTime, dx, width, duration }) {
  if (!isPositive(duration) || !isPositive(width)) return 0;
  const start = Number.isFinite(startTime) ? startTime : 0;
  const move = Number.isFinite(dx) ? dx : 0;
  return wrap(start + (move / width) * duration, duration);
}

/** Moves time by duration / steps in `direction` (1 or -1), with wrap. */
export function stepTime({ time, direction, duration, steps = 12 }) {
  if (!isPositive(duration) || !isPositive(steps)) return 0;
  const base = Number.isFinite(time) ? time : 0;
  const dir = direction < 0 ? -1 : 1;
  return wrap(base + (dir * duration) / steps, duration);
}

function resume(video) {
  try {
    const p = video.play?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch { /* ignore */ }
}

export function attachTurnControl(el, video, { steps = 12, label } = {}) {
  let dragging = false;
  let pointerId = null;
  let startX = 0;
  let startTime = 0;
  let timer = null;
  let loaded = false;

  el.setAttribute('tabindex', '0');
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', label || t('turn.label'));
  const prevTouchAction = el.style.touchAction;
  el.style.touchAction = 'pan-y';

  if (reducedMotion()) {
    try { video.pause?.(); } catch { /* ignore */ }
    try { video.currentTime = 0; } catch { /* ignore */ }
  }

  const clearTimer = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
  };

  const duration = () => video.duration;

  const ensureLoaded = () => {
    if (loaded) return;
    loaded = true;
    if (!isPositive(duration()) && (video.currentSrc || video.getAttribute?.('src'))) {
      try { video.load?.(); } catch { /* ignore */ }
    }
  };

  const widthOf = () => {
    const w = el.getBoundingClientRect?.().width;
    return isPositive(w) ? w : el.clientWidth;
  };

  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragging) return;
    clearTimer();
    ensureLoaded();
    dragging = true;
    pointerId = e.pointerId;
    startX = e.clientX;
    startTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    try { video.pause?.(); } catch { /* ignore */ }
    try { el.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
  };

  const onMove = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    const d = duration();
    if (!isPositive(d)) return;
    video.currentTime = dxToTime({ startTime, dx: e.clientX - startX, width: widthOf(), duration: d });
  };

  const onUp = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    try { el.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    if (!reducedMotion()) resume(video);
  };

  const onKey = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    clearTimer();
    ensureLoaded();
    try { video.pause?.(); } catch { /* ignore */ }
    const d = duration();
    if (isPositive(d)) {
      video.currentTime = stepTime({
        time: video.currentTime,
        direction: e.key === 'ArrowRight' ? 1 : -1,
        duration: d,
        steps,
      });
    }
    timer = setTimeout(() => {
      timer = null;
      if (!reducedMotion()) resume(video);
    }, RESUME_DELAY_MS);
  };

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('keydown', onKey);

  return function dispose() {
    clearTimer();
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onUp);
    el.removeEventListener('keydown', onKey);
    el.style.touchAction = prevTouchAction;
    dragging = false;
  };
}
