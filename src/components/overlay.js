// Shared overlay shell: role="dialog", aria-modal, labelled by its heading, focus trap,
// Escape to close, focus returns to the opener (Req 2.5, 2.6).
import { trapFocus } from '../lib/focus-trap.js';
import { t } from '../content/copy.js';

let counter = 0;

/**
 * createOverlay({ title, content, dismissable = true, returnTo, onClose, parent })
 *  - title: heading text (already read from copy by the caller)
 *  - content: Node or array of Nodes placed under the heading
 *  - dismissable: false ignores Escape and shows no close button (path chooser)
 *  - returnTo: element to focus on close (defaults to the focused element at open time)
 * Returns { el, open, close, dispose, isOpen }.
 */
export function createOverlay({
  title = '', content = [], dismissable = true, returnTo = null, onClose, parent,
} = {}) {
  counter += 1;
  const headingId = `overlay-title-${counter}`;
  const el = document.createElement('div');
  el.className = 'overlay';
  el.hidden = true;
  const panel = document.createElement('div');
  panel.className = 'overlay-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', headingId);
  const heading = document.createElement('h2');
  heading.id = headingId;
  heading.className = 'overlay-title';
  heading.textContent = title;
  panel.append(heading);
  for (const node of Array.isArray(content) ? content : [content]) {
    if (node) panel.append(node);
  }
  if (dismissable) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'overlay-close';
    closeBtn.textContent = t('overlay.close');
    closeBtn.addEventListener('click', () => close());
    panel.append(closeBtn);
  }
  el.append(panel);

  let release = null;
  let open_ = false;

  function open() {
    if (open_) return;
    open_ = true;
    const opener = returnTo || (document.activeElement !== document.body ? document.activeElement : null);
    (parent || document.body).append(el);
    el.hidden = false;
    release = trapFocus(panel, {
      onEscape: dismissable ? () => close() : undefined,
      returnTo: opener,
    });
  }

  function close() {
    if (!open_) return;
    open_ = false;
    el.hidden = true;
    const r = release;
    release = null;
    if (r) r();
    el.remove();
    if (typeof onClose === 'function') onClose();
  }

  return { el, panel, open, close, dispose: close, isOpen: () => open_ };
}
