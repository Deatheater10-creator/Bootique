// Sorry_Moment: shown instead of a real 3D model. The Japanese phrase is always written as text
// and spoken once per browser session. No network call is made here.
import { createOverlay } from '../../components/overlay.js';
import { t } from '../../content/copy.js';
import { audio as defaultAudio } from '../../lib/audio.js';

const FLAG = 'bootique.sorrySpoken';
const sessionMemory = { spoken: false }; // used when sessionStorage throws

function defaultStorage() {
  try { return globalThis.sessionStorage ?? null; } catch { return null; }
}

/**
 * createSorryMoment({ returnTo, onClose, parent, audio, speech, storage, memory })
 * Returns { open, close, isOpen, el }. Closing never touches the costume state.
 */
export function createSorryMoment({
  returnTo = null, onClose, parent, audio = defaultAudio,
  speech, storage, memory = sessionMemory,
} = {}) {
  const store = storage === undefined ? defaultStorage() : storage;

  function alreadySpoken() {
    if (memory.spoken) return true;
    try { return store?.getItem(FLAG) === '1'; } catch { return false; }
  }

  function markSpoken() {
    try {
      if (!store) throw new Error('no storage');
      store.setItem(FLAG, '1');
    } catch {
      memory.spoken = true;
    }
  }

  const body = document.createElement('p');
  body.className = 'sorry-body';
  body.textContent = t('sorry.body');
  const link = document.createElement('a');
  link.className = 'sorry-wardrobe';
  link.href = '#/wardrobe';
  link.setAttribute('role', 'button');
  link.textContent = t('sorry.wardrobe');

  let overlay = null;
  const stopSpeech = () => {
    try { (speech === undefined ? globalThis.speechSynthesis : speech)?.cancel?.(); } catch { /* ignore */ }
  };

  function build() {
    overlay = createOverlay({
      title: t('sorry.title'),
      content: [body, link],
      returnTo,
      parent,
      onClose: () => {
        stopSpeech();
        if (typeof onClose === 'function') onClose();
      },
    });
    link.addEventListener('click', () => overlay.close());
  }

  function open() {
    if (overlay?.isOpen()) return;
    if (!overlay) build();
    overlay.open();
    if (alreadySpoken()) return;
    Promise.resolve()
      .then(() => audio.speak(t('sorry.title')))
      .then((spoken) => { if (spoken === true) markSpoken(); })
      .catch(() => {});
  }

  return {
    open,
    close: () => overlay?.close(),
    isOpen: () => Boolean(overlay?.isOpen()),
    get el() { return overlay?.el ?? null; },
  };
}
