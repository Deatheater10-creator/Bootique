// Display_Case (task 10.1): the back face of the wardrobe board. Candles, arched niches (one
// <button class="niche"> per Showcase_Costume), a credit line and a "Back to the wardrobe" button.
// The Fitting_Mirror (task 10.2) plugs in through `onOpen(entry, nicheEl)`; the default is a no-op.
// Everything the environment provides is injectable for tests.
import { t } from '../../content/copy.js';
import { reducedMotion as realReducedMotion } from '../../lib/motion.js';
import { loadShowcase as realLoadShowcase } from '../../lib/showcase.js';
import { mountLazyVideo as realMountLazyVideo } from '../../lib/lazy-video.js';

export function createDisplayCase(opts = {}) {
  const {
    loadShowcase = realLoadShowcase,
    mountVideo = realMountLazyVideo,
    isReduced = realReducedMotion,
    onOpen = () => {},
    onBack = () => {},
    doc = globalThis.document,
  } = opts;

  const el = doc.createElement('section');
  el.className = 'display-case';

  const heading = doc.createElement('h2');
  heading.className = 'display-case__heading';
  heading.tabIndex = -1;
  heading.textContent = t('wardrobe.case.title');

  const makeCandle = () => {
    const c = doc.createElement('span');
    c.className = 'display-case__candle';
    c.setAttribute('aria-hidden', 'true');
    return c;
  };

  const shelf = doc.createElement('div');
  shelf.className = 'display-case__niches';

  const credit = doc.createElement('p');
  credit.className = 'display-case__credit';
  credit.textContent = t('home.credit');

  const back = doc.createElement('button');
  back.type = 'button';
  back.className = 'display-case__back';
  back.textContent = t('wardrobe.case.back');
  back.addEventListener('click', () => { onBack(); });

  const head = doc.createElement('div');
  head.className = 'display-case__head';
  head.append(makeCandle(), heading, makeCandle());
  el.append(head, shelf, credit, back);

  let disposed = false;
  const cleanups = [];

  function makeNiche(entry) {
    const niche = doc.createElement('button');
    niche.type = 'button';
    niche.className = 'niche';
    niche.dataset.id = entry.id;

    const video = doc.createElement('video');
    video.className = 'niche__video';
    video.setAttribute('aria-hidden', 'true');
    video.tabIndex = -1;

    const name = doc.createElement('span');
    name.className = 'niche__name';
    name.textContent = entry.name;
    const tagline = doc.createElement('span');
    tagline.className = 'niche__tagline';
    tagline.textContent = entry.tagline;

    niche.append(video, name, tagline);
    niche.addEventListener('click', () => { onOpen(entry, niche); });

    try {
      const dispose = mountVideo(video, {
        src: entry.video,
        poster: entry.poster || undefined,
        autoplay: !isReduced(),
        onFail: () => { niche.classList.add('is-failed'); video.hidden = true; },
      });
      if (typeof dispose === 'function') cleanups.push(dispose);
    } catch {
      niche.classList.add('is-failed');
      video.hidden = true;
    }
    return niche;
  }

  // Resolves once the niches are on the page.
  const ready = Promise.resolve()
    .then(() => loadShowcase())
    .then((entries) => {
      if (disposed) return;
      for (const entry of entries) shelf.append(makeNiche(entry));
    });

  return {
    el,
    heading,
    ready,
    focusHeading() { try { heading.focus({ preventScroll: true }); } catch { /* ignore */ } },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const fn of cleanups.splice(0)) { try { fn(); } catch { /* ignore */ } }
    },
  };
}
