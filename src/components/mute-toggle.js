/**
 * Mute_Toggle: a real button, aria-pressed="true" while sound is muted.
 * Subscribes to the Audio_Engine so several toggles on one page stay in sync.
 * Req 3.3, 3.6.
 */
import { audio as defaultAudio } from '../lib/audio.js';
import { t } from '../content/copy.js';

/**
 * @param {object} [opts]
 * @param {typeof defaultAudio} [opts.audio]
 * @returns {{ el: HTMLButtonElement, dispose: () => void }}
 */
export function createMuteToggle({ audio = defaultAudio } = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'mute-toggle';

  const render = (muted) => {
    el.setAttribute('aria-pressed', muted ? 'true' : 'false');
    el.classList.toggle('is-muted', muted);
  };

  el.textContent = t('mute.label');
  render(audio.isMuted());

  const onClick = () => { audio.toggle(); };
  el.addEventListener('click', onClick);
  const unsubscribe = audio.onChange(render);

  let disposed = false;
  return {
    el,
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      el.removeEventListener('click', onClick);
    },
  };
}
