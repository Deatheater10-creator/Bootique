// Wardrobe Hidden_Button: a real <button> (the "knob") in the top-most inner right-hand corner.
// It glows faintly after 15 s without being pressed (a static ring under Reduced_Motion).
// The press handler runs once per reveal; `reset()` re-arms it. Timers are injectable and cleared
// on press and on dispose.
import { t } from '../../content/copy.js';
import { reducedMotion as realReducedMotion } from '../../lib/motion.js';

export const GLOW_DELAY_MS = 15000;

export function createHiddenButton(opts = {}) {
  const {
    onPress = () => {},
    isReduced = realReducedMotion,
    setTimeoutFn = (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeoutFn = (id) => globalThis.clearTimeout(id),
    delayMs = GLOW_DELAY_MS,
    doc = globalThis.document,
  } = opts;

  const el = doc.createElement('button');
  el.type = 'button';
  el.className = 'wardrobe-knob';
  el.setAttribute('aria-label', t('wardrobe.knob.label'));
  const dot = doc.createElement('span');
  dot.className = 'wardrobe-knob__dot';
  dot.setAttribute('aria-hidden', 'true');
  el.append(dot);

  let timer = null;
  let pressed = false;
  let disposed = false;

  const clearTimer = () => {
    if (timer !== null) { try { clearTimeoutFn(timer); } catch { /* ignore */ } timer = null; }
  };

  function startTimer() {
    clearTimer();
    timer = setTimeoutFn(() => {
      timer = null;
      if (disposed || pressed) return;
      el.classList.add('is-glowing');
      el.classList.toggle('is-static', !!isReduced());
    }, delayMs);
  }

  function press() {
    if (disposed || pressed) return;
    pressed = true;
    clearTimer();
    el.classList.remove('is-glowing', 'is-static');
    try { onPress(); } catch { /* a failing handler must not break the page */ }
  }

  const onClick = () => press();
  const onKeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      press();
    }
  };
  const onKeyup = (e) => { if (e.key === ' ' || e.key === 'Spacebar') e.preventDefault(); };
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);
  el.addEventListener('keyup', onKeyup);

  startTimer();

  return {
    el,
    get glowing() { return el.classList.contains('is-glowing'); },
    get pressed() { return pressed; },
    /** Re-arms the button (for when the board turns back). */
    reset() {
      if (disposed) return;
      pressed = false;
      startTimer();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimer();
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKeydown);
      el.removeEventListener('keyup', onKeyup);
    },
  };
}
