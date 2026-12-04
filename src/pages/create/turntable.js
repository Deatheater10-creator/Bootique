/**
 * Turntable: four sketchbook pages (front, right, back, left) turned by drag or Left/Right arrows.
 * A missing view shows a pending page, never an error.
 */
import { t } from '../../content/copy.js';

export const VIEW_NAMES = ['front', 'right', 'back', 'left'];

const finite = (n, fallback = 0) => (typeof n === 'number' && Number.isFinite(n) ? n : fallback);

/** Angle in [0, 360). One element width of drag is one full turn; dragging right increases the angle. */
export function angleFromDrag({ startAngle = 0, dx = 0, width }) {
  if (!(finite(width) > 0)) return ((finite(startAngle) % 360) + 360) % 360;
  const a = finite(startAngle) + (finite(dx) / width) * 360;
  const r = ((a % 360) + 360) % 360;
  return r >= 360 ? 0 : r;
}

/** Nearest view index (0..3) for an angle: 0/90/180/270 map to front/right/back/left. */
export function viewIndex(angle) {
  const a = ((finite(angle) % 360) + 360) % 360;
  return Math.round(a / 90) % 4;
}

const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

/**
 * @param {{ views?: Record<string,string>, onChange?: (index:number)=>void }} [opts]
 *   views: image URLs keyed by front/right/back/left; absent keys render a pending page.
 * @returns {{ el: HTMLElement, setView(index:number): void, setViewImage(name:string, src:string): void,
 *   getIndex(): number, dispose(): void }}
 */
export function createTurntable({ views = {}, onChange } = {}) {
  let index = 0;
  let angle = 0;
  let dragging = false;
  let pointerId = null;
  let startX = 0;
  let startAngle = 0;

  const el = document.createElement('div');
  el.className = 'turntable';
  el.setAttribute('role', 'group');
  el.setAttribute('tabindex', '0');
  el.setAttribute('aria-label', t('turntable.label'));
  el.style.touchAction = 'pan-y';

  const pages = VIEW_NAMES.map((name) => {
    const page = document.createElement('div');
    page.className = 'turntable-page';
    page.dataset.view = name;
    el.append(page);
    return page;
  });

  const status = document.createElement('p');
  status.className = 'visually-hidden';
  status.setAttribute('aria-live', 'polite');
  el.append(status);

  function renderPage(i) {
    const name = VIEW_NAMES[i];
    const page = pages[i];
    page.textContent = '';
    const src = views[name];
    if (typeof src === 'string' && src) {
      page.classList.remove('is-pending');
      const img = document.createElement('img');
      img.src = src;
      img.alt = fill(t('turntable.alt'), { view: t(`turntable.view.${name}`) });
      page.append(img);
    } else {
      page.classList.add('is-pending');
      const p = document.createElement('p');
      p.textContent = t('turntable.pending');
      page.append(p);
    }
  }

  function show(i, announce) {
    index = i;
    pages.forEach((page, k) => {
      const active = k === i;
      page.hidden = !active;
      page.classList.toggle('is-active', active);
      page.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    if (announce) status.textContent = fill(t('turntable.status'), { n: i + 1, total: 4 });
  }

  function setView(i) {
    const n = Number.isInteger(i) ? ((i % 4) + 4) % 4 : 0;
    angle = n * 90;
    const changed = n !== index;
    show(n, true);
    if (changed) onChange?.(n);
  }

  function setViewImage(name, src) {
    const i = VIEW_NAMES.indexOf(name);
    if (i < 0) return;
    views[name] = src;
    renderPage(i);
  }

  const widthOf = () => {
    const w = el.getBoundingClientRect?.().width;
    return w > 0 ? w : el.clientWidth;
  };

  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragging) return;
    dragging = true;
    pointerId = e.pointerId;
    startX = e.clientX;
    startAngle = angle;
    try { el.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
  };
  const onMove = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    angle = angleFromDrag({ startAngle, dx: e.clientX - startX, width: widthOf() });
    const i = viewIndex(angle);
    if (i !== index) {
      show(i, true);
      onChange?.(i);
    }
  };
  const onUp = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    try { el.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    angle = index * 90;
  };
  const onKey = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    setView(index + (e.key === 'ArrowRight' ? 1 : -1));
  };

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('keydown', onKey);

  VIEW_NAMES.forEach((_, i) => renderPage(i));
  show(0, true);

  return {
    el,
    setView,
    setViewImage,
    getIndex: () => index,
    dispose() {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('keydown', onKey);
      dragging = false;
    },
  };
}
