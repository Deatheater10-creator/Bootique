// Focus trap for overlays and the mobile drawer (Req 2.5, 2.6).

export const FOCUSABLE =
  'a[href], button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex="-1"])';

/**
 * Next index when Tab (or Shift+Tab) is pressed. Cyclic.
 * index -1 means nothing is focused yet: Tab gives 0, Shift+Tab gives count-1.
 * Returns -1 when there is nothing to focus.
 */
export function nextFocusIndex(count, index, shift) {
  if (!Number.isInteger(count) || count <= 0) return -1;
  if (!Number.isInteger(index) || index < 0 || index >= count) return shift ? count - 1 : 0;
  return shift ? (index - 1 + count) % count : (index + 1) % count;
}

function isHidden(el) {
  if (el.hidden || el.disabled) return true;
  if (el.closest('[hidden]')) return true;
  if (el.tagName === 'INPUT' && el.type === 'hidden') return true;
  const view = el.ownerDocument.defaultView;
  const style = view && view.getComputedStyle ? view.getComputedStyle(el) : null;
  return !!style && (style.display === 'none' || style.visibility === 'hidden');
}

function focusableIn(container) {
  return [...container.querySelectorAll(FOCUSABLE)].filter((el) => !isHidden(el));
}

/**
 * Keeps keyboard focus inside `container` until the returned `release` is called.
 * Escape calls `onEscape`. Release removes the listener and focuses `returnTo`.
 */
export function trapFocus(container, { onEscape, returnTo } = {}) {
  const doc = container.ownerDocument;
  let released = false;

  const focusFirst = () => {
    const list = focusableIn(container);
    if (list.length) list[0].focus();
    else {
      container.setAttribute('tabindex', '-1');
      container.focus();
    }
  };

  const onKeydown = (e) => {
    if (e.key === 'Escape') {
      if (typeof onEscape === 'function') {
        e.preventDefault();
        onEscape(e);
      }
      return;
    }
    if (e.key !== 'Tab') return;
    const list = focusableIn(container);
    if (!list.length) {
      e.preventDefault();
      container.focus();
      return;
    }
    const at = list.indexOf(doc.activeElement);
    const next = nextFocusIndex(list.length, at, e.shiftKey);
    e.preventDefault();
    list[next].focus();
  };

  doc.addEventListener('keydown', onKeydown);
  focusFirst();

  return function release() {
    if (released) return;
    released = true;
    doc.removeEventListener('keydown', onKeydown);
    if (returnTo && typeof returnTo.focus === 'function') returnTo.focus();
  };
}
