// Path chooser: a non-dismissable overlay with two real buttons (Tailor, Scientist).
import { createOverlay } from '../../components/overlay.js';
import { t } from '../../content/copy.js';

export const PATHS = ['tailor', 'scientist'];

/**
 * createPathChooser({ onChoose, parent, returnTo }) -> overlay handle ({ open, close, dispose, ... }).
 * onChoose(path) runs after the overlay closes, with 'tailor' or 'scientist'.
 */
export function createPathChooser({ onChoose, parent, returnTo } = {}) {
  let overlay = null;
  const buttons = PATHS.map((path) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `path-choice path-choice-${path}`;
    b.dataset.path = path;
    b.textContent = t(`create.chooser.${path}`);
    b.addEventListener('click', () => {
      overlay.close();
      if (typeof onChoose === 'function') onChoose(path);
    });
    return b;
  });
  overlay = createOverlay({
    title: t('create.chooser.title'),
    content: buttons,
    dismissable: false,
    parent,
    returnTo,
  });
  return overlay;
}
