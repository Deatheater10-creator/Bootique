// Helpers shared by the tailor and scientist scenes: element factory, typewriter text, and
// the concept, refusal and error blocks of the wish step.
import { t } from '../../content/copy.js';
import { storyMessage } from '../../lib/errors-story.js';
import { reducedMotion } from '../../lib/motion.js';

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Writes `text` into `el` a few characters at a time. The full text goes at once into a
 * visually hidden aria-live node, so screen readers never hear the typing.
 * Returns a cancel function. Under reduced motion the text is shown at once.
 */
export function typeText(node, text, { group = 2, interval = 35, live = null, instant = reducedMotion() } = {}) {
  const full = String(text ?? '');
  if (live) live.textContent = full;
  node.textContent = '';
  if (instant || full.length === 0) {
    node.textContent = full;
    return () => {};
  }
  let shown = 0;
  const step = Math.max(group, Math.ceil(full.length / (2000 / interval))); // at most about 2 s
  const timer = setInterval(() => {
    shown = Math.min(full.length, shown + step);
    node.textContent = full.slice(0, shown);
    if (shown >= full.length) clearInterval(timer);
  }, interval);
  return () => {
    clearInterval(timer);
    node.textContent = full;
  };
}

/** Appends name, tagline and "why" to `result`, typed. Returns a cancel function. */
export function renderConcept(result, live, concept) {
  const name = el('h2', 'concept-name');
  const tagline = el('p', 'concept-tagline');
  const whyHead = el('h3', 'concept-why-head', t('tailor.why'));
  const why = el('p', 'concept-why');
  result.append(name, tagline, whyHead, why);
  live.textContent = [concept.name, concept.tagline, concept.why_this_is_you].filter(Boolean).join('. ');
  const cancels = [
    typeText(name, concept.name),
    typeText(tagline, concept.tagline),
    typeText(why, concept.why_this_is_you),
  ];
  return () => cancels.forEach((c) => c());
}

/** Refusal: reason and alternative wish as text; `onUse(alt)` is called by the "use" button. */
export function renderRefusal(result, refused, { titleKey, onUse }) {
  const box = el('div', 'concept-refused');
  box.append(el('h2', 'concept-refused-title', t(titleKey)));
  box.append(el('p', 'concept-refused-reason', String(refused.reason ?? '')));
  const alt = String(refused.alternative_wish ?? '');
  if (alt) {
    box.append(el('p', 'concept-refused-alt', `${t('tailor.refused.alt')} ${alt}`));
    const use = el('button', 'concept-use-alt', t('tailor.refused.use'));
    use.type = 'button';
    use.addEventListener('click', () => onUse(alt));
    box.append(use);
  }
  result.append(box);
}

/** Error: story text, the helper's friendly message and a retry button. Nothing for `aborted`. */
export function renderConceptError(result, err, onRetry) {
  const story = storyMessage(err);
  if (story === '') return;
  const box = el('div', 'concept-error');
  box.setAttribute('role', 'alert');
  box.append(el('p', 'concept-error-story', story));
  const friendly = typeof err?.message === 'string' ? err.message : '';
  if (friendly) box.append(el('p', 'concept-error-message', friendly));
  const retry = el('button', 'concept-retry', t('tailor.retry'));
  retry.type = 'button';
  retry.addEventListener('click', onRetry);
  box.append(retry);
  result.append(box);
}
