import { JSDOM } from 'jsdom';

/**
 * Creates a jsdom window and exposes document/window/CSS/etc. as globals.
 * `matchMedia` is a controllable stub: use `setMedia(query, matches)` to change a query.
 */
export function setupDom(html = '<!doctype html><html><body></body></html>') {
  const dom = new JSDOM(html, { pretendToBeVisual: true, url: 'http://localhost/' });
  const { window } = dom;

  const media = new Map();
  const listeners = new Map();
  window.matchMedia = (query) => {
    const mql = {
      media: query,
      get matches() { return media.get(query) ?? false; },
      addEventListener(type, fn) {
        if (type !== 'change') return;
        if (!listeners.has(query)) listeners.set(query, new Set());
        listeners.get(query).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(query)?.delete(fn); },
      addListener(fn) { this.addEventListener('change', fn); },
      removeListener(fn) { this.removeEventListener('change', fn); },
    };
    return mql;
  };
  const setMedia = (query, matches) => {
    media.set(query, matches);
    for (const fn of [...(listeners.get(query) || [])]) fn({ matches, media: query });
  };
  const listenerCount = (query) => listeners.get(query)?.size ?? 0;

  if (!window.CSS) window.CSS = {};
  if (!window.CSS.escape) window.CSS.escape = (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`);
  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  }

  const names = ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event',
    'KeyboardEvent', 'MouseEvent', 'CSS', 'IntersectionObserver', 'matchMedia', 'getComputedStyle'];
  for (const n of names) {
    const value = n === 'window' ? window : window[n];
    if (value === undefined) continue;
    Object.defineProperty(globalThis, n, {
      value: typeof value === 'function' && n === 'matchMedia' ? value.bind(window) : value,
      configurable: true, writable: true,
    });
  }

  const teardown = () => {
    for (const n of names) delete globalThis[n];
    window.close();
  };
  return { dom, window, document: window.document, setMedia, listenerCount, teardown };
}

/** Builds a pointer event; falls back to MouseEvent plus pointer fields when PointerEvent is missing. */
export function pointer(type, init = {}) {
  const { pointerId = 1, pointerType = 'touch', isPrimary = true, ...rest } = init;
  const win = globalThis.window;
  const opts = { bubbles: true, cancelable: true, ...rest };
  let ev;
  if (typeof win.PointerEvent === 'function') {
    ev = new win.PointerEvent(type, { ...opts, pointerId, pointerType, isPrimary });
  } else {
    ev = new win.MouseEvent(type, opts);
    Object.defineProperties(ev, {
      pointerId: { value: pointerId },
      pointerType: { value: pointerType },
      isPrimary: { value: isPrimary },
    });
  }
  return ev;
}
