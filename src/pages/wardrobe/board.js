// Wardrobe back board: a two-faced board. The front face is the wardrobe interior; the back face
// holds a plain placeholder until `setBackContent` puts the Display_Case there (task 10.1). `reveal()` turns the board
// 180° in 3D with GSAP (loaded through the injected `loadGsap`); under Reduced_Motion, or when GSAP
// cannot load, the swap is instant.
import { t } from '../../content/copy.js';
import { reducedMotion as realReducedMotion } from '../../lib/motion.js';

async function defaultLoadGsap() {
  const g = await import('gsap');
  return { gsap: g.gsap || g.default };
}

export const TURN_SECONDS = 1.1;

export function createBoard(opts = {}) {
  const {
    loadGsap = defaultLoadGsap,
    isReduced = realReducedMotion,
    doc = globalThis.document,
  } = opts;

  const el = doc.createElement('div');
  el.className = 'wardrobe-board';
  const inner = doc.createElement('div');
  inner.className = 'wardrobe-board__inner';
  const front = doc.createElement('div');
  front.className = 'wardrobe-board__face wardrobe-board__front';
  const back = doc.createElement('div');
  back.className = 'wardrobe-board__face wardrobe-board__back';
  const placeholder = doc.createElement('p');
  placeholder.className = 'wardrobe-board__placeholder';
  placeholder.textContent = t('wardrobe.back.placeholder');
  back.append(placeholder);
  inner.append(front, back);
  el.append(inner);

  let revealed = false;
  let disposed = false;
  let tween = null;
  let token = 0;

  const setFaces = () => {
    front.toggleAttribute('inert', revealed);
    back.toggleAttribute('inert', !revealed);
    front.setAttribute('aria-hidden', String(revealed));
    back.setAttribute('aria-hidden', String(!revealed));
    el.classList.toggle('is-revealed', revealed);
  };
  setFaces();
  back.toggleAttribute('inert', true);

  function turnTo(deg) {
    const mine = ++token;
    if (tween) { try { tween.kill(); } catch { /* ignore */ } tween = null; }
    const instant = () => { inner.style.transform = `rotateY(${deg}deg)`; };
    if (isReduced()) { instant(); return Promise.resolve(); }
    return Promise.resolve()
      .then(() => loadGsap())
      .then((libs) => {
        if (disposed || mine !== token) return;
        if (!libs?.gsap) { instant(); return; }
        tween = libs.gsap.to(inner, { rotateY: deg, duration: TURN_SECONDS, ease: 'power2.inOut' });
      })
      .catch(() => { if (!disposed && mine === token) instant(); });
  }

  return {
    el,
    front,
    back,
    get revealed() { return revealed; },
    /** Replaces the placeholder on the back face (the Display_Case, task 10.1). */
    setBackContent(node) {
      placeholder.remove();
      back.append(node);
    },
    reveal() {
      if (disposed || revealed) return Promise.resolve();
      revealed = true;
      setFaces();
      return turnTo(180);
    },
    hide() {
      if (disposed || !revealed) return Promise.resolve();
      revealed = false;
      setFaces();
      return turnTo(0);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      token++;
      if (tween) { try { tween.kill(); } catch { /* ignore */ } tween = null; }
    },
  };
}
