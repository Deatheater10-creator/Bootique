// Fitting_Mirror (task 10.2): full-screen overlay styled as a tall arched mirror. It shows the
// costume video with the Turn_Control, the name and tagline, and a close button. Focus goes to the
// close button, Escape closes, focus returns to the niche that opened it.
// Everything the environment provides is injectable for tests.
import { createOverlay as realCreateOverlay } from '../../components/overlay.js';
import { attachTurnControl as realAttachTurnControl } from '../../lib/scrub-video.js';
import { mountLazyVideo as realMountLazyVideo } from '../../lib/lazy-video.js';
import { reducedMotion as realReducedMotion } from '../../lib/motion.js';

export function createFittingMirror(opts = {}) {
  const {
    createOverlay = realCreateOverlay,
    attachTurn = realAttachTurnControl,
    mountVideo = realMountLazyVideo,
    isReduced = realReducedMotion,
  } = opts;

  let current = null; // { overlay, cleanups }

  function closeCurrent() {
    const c = current;
    if (!c) return;
    current = null;
    c.overlay.close();
  }

  function open(entry, nicheEl) {
    closeCurrent();
    const reduced = !!isReduced();
    const cleanups = [];

    const frame = document.createElement('div');
    frame.className = 'fitting-mirror';
    if (reduced) frame.classList.add('is-static');

    const stage = document.createElement('div');
    stage.className = 'fitting-mirror__stage';
    const video = document.createElement('video');
    video.className = 'fitting-mirror__video';
    video.setAttribute('aria-hidden', 'true');
    video.tabIndex = -1;
    stage.append(video);

    const tagline = document.createElement('p');
    tagline.className = 'fitting-mirror__tagline';
    tagline.textContent = entry?.tagline || '';

    frame.append(stage, tagline);

    try {
      const d = mountVideo(video, {
        src: entry?.video,
        poster: entry?.poster || undefined,
        autoplay: !reduced,
        onFail: () => { frame.classList.add('is-failed'); video.hidden = true; },
      });
      if (typeof d === 'function') cleanups.push(d);
    } catch {
      frame.classList.add('is-failed');
      video.hidden = true;
    }
    try {
      const d = attachTurn(stage, video);
      if (typeof d === 'function') cleanups.push(d);
    } catch { /* the video still plays without the control */ }

    const overlay = createOverlay({
      title: entry?.name || '',
      content: frame,
      returnTo: nicheEl || null,
      onClose() {
        for (const fn of cleanups.splice(0).reverse()) { try { fn(); } catch { /* ignore */ } }
        if (current && current.overlay === overlay) current = null;
      },
    });
    overlay.el.classList.add('overlay--mirror');
    current = { overlay };
    overlay.open();
    // The trap focuses the first focusable element (the turn control); the close button comes first.
    overlay.panel.querySelector('.overlay-close')?.focus();
    return overlay;
  }

  return { open, close: closeCurrent, dispose: closeCurrent, isOpen: () => !!current };
}
