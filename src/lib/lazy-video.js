/**
 * Lazy, viewport-driven video (Req 11.1-11.3, 2.10, 5.3, 5.10).
 *
 * mountLazyVideo(videoEl, { src, poster, onFail, autoplay = true }) returns dispose().
 *
 * - `autoplay`: callers decide. Pass `autoplay: !reducedMotion()` (src/lib/motion.js) so
 *   that under Reduced_Motion the video loads but never plays by itself. This module does
 *   not read the media query on its own.
 * - Posters are optional `.jpg` files supplied by the owner. A missing poster or a poster
 *   that fails to load leaves a dark `.video-placeholder` next to the video. Nothing here
 *   ever shows an error to the visitor; failures only call `onFail`.
 */

const NEAR = { rootMargin: '100% 0px' }; // one viewport above and below
const HALF = { threshold: [0, 0.5] };

export function mountLazyVideo(videoEl, { src, poster, onFail, autoplay = true } = {}) {
  let disposed = false;
  let loaded = false;
  let failed = false;
  let placeholder = null;
  let loadObserver = null;
  let playObserver = null;
  let probe = null;

  videoEl.preload = 'none';
  videoEl.setAttribute('preload', 'none');
  videoEl.muted = true;
  videoEl.setAttribute('muted', '');
  videoEl.loop = true;
  videoEl.setAttribute('loop', '');
  videoEl.playsInline = true;
  videoEl.setAttribute('playsinline', '');

  function showPlaceholder() {
    if (placeholder || disposed) return;
    placeholder = videoEl.ownerDocument.createElement('div');
    placeholder.className = 'video-placeholder';
    placeholder.setAttribute('aria-hidden', 'true');
    videoEl.insertAdjacentElement?.('afterend', placeholder);
  }

  function hidePlaceholder() {
    placeholder?.remove();
    placeholder = null;
  }

  function fail() {
    if (failed || disposed) return;
    failed = true;
    // The poster (if it works) is already on the video; otherwise the placeholder shows.
    if (!videoEl.getAttribute('poster')) showPlaceholder();
    try { onFail?.(); } catch { /* a failing callback never breaks the page */ }
  }

  function dropPoster() {
    videoEl.removeAttribute('poster');
    showPlaceholder();
  }

  function startLoad() {
    if (loaded || disposed || !src) return;
    loaded = true;
    videoEl.src = src;
    try { videoEl.load(); } catch { /* not fatal */ }
    loadObserver?.disconnect();
  }

  function tryPlay() {
    if (disposed || failed || !autoplay) return;
    startLoad();
    let result;
    try { result = videoEl.play(); } catch (err) { result = Promise.reject(err); }
    result?.catch?.((err) => {
      if (err?.name === 'AbortError') return; // interrupted by pause() or load(): normal
      fail();
    });
  }

  function onVideoError() { fail(); }
  function onPlaying() { if (videoEl.getAttribute('poster') || placeholder) hidePlaceholder(); }

  // Poster: use it only when it exists and loads.
  if (poster) {
    videoEl.setAttribute('poster', poster);
    if (typeof Image === 'function') {
      probe = new Image();
      probe.onerror = () => { if (!disposed) dropPoster(); };
      probe.src = poster;
    }
  } else {
    showPlaceholder();
  }

  videoEl.addEventListener('error', onVideoError);
  videoEl.addEventListener('playing', onPlaying);

  if (typeof IntersectionObserver !== 'function') {
    // No observer support: load at once (and play if allowed).
    startLoad();
    if (autoplay) tryPlay();
  } else {
    loadObserver = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) startLoad();
    }, NEAR);
    loadObserver.observe(videoEl);

    if (autoplay) {
      playObserver = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio >= 0.5) tryPlay();
          else { try { videoEl.pause(); } catch { /* ignore */ } }
        }
      }, HALF);
      playObserver.observe(videoEl);
    }
  }

  return function dispose() {
    if (disposed) return;
    disposed = true;
    loadObserver?.disconnect();
    playObserver?.disconnect();
    videoEl.removeEventListener('error', onVideoError);
    videoEl.removeEventListener('playing', onPlaying);
    if (probe) { probe.onerror = null; probe = null; }
    try { videoEl.pause(); } catch { /* ignore */ }
    videoEl.removeAttribute('src');
    try { videoEl.load(); } catch { /* ignore */ }
    hidePlaceholder();
  };
}
