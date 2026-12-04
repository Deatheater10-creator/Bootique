// Pure helpers for scripts/layout-check.mjs. They judge plain measurement data collected in the
// page, so they can be unit tested without a browser.
//
// An item is { d, tag, l, t, r, b, ig, text, inFit, inScope, hit, hitD }:
//   ig       '' or the reason the element is ignored for the overflow check
//   text     true when the element owns visible text
//   inFit    true when the element is inside a section whose text must fit on one screen
//   inScope  true when the element takes part in the "hidden behind another layer" check
//   hit      what elementFromPoint finds at the centre: 'self' (the element or a descendant),
//            'ancestor', 'other', 'offscreen' (centre outside the viewport), 'none' or 'skip'

const TOL = 1;

/** True when the page is wider than the window. */
export function hasPageOverflow({ scrollWidth, innerWidth }) {
  return scrollWidth > innerWidth;
}

function sticksOut(item, vw) {
  return item.r > vw + TOL || item.l < -TOL;
}

/** Elements that stick out of the window sideways. Ignored elements are returned separately. */
export function findOverflowX(items, vw) {
  const offenders = [];
  const ignored = [];
  for (const it of items) {
    if (!sticksOut(it, vw)) continue;
    (it.ig ? ignored : offenders).push(it);
  }
  return { offenders, ignored };
}

/** Elements whose centre is covered by another element (navbar, overlay, other fixed layer). */
export function findCovered(items) {
  return items.filter((it) => it.inScope && it.hit === 'other');
}

/** Text that does not fit between the navbar and the bottom of the window. */
export function findFitProblems(items, { navBottom, vw, vh }) {
  return items.filter((it) => it.inFit && it.text
    && (it.t < navBottom - TOL || it.b > vh + TOL || sticksOut(it, vw)));
}

/** Scrollers = { d, oy, sh, ch }: elements with overflow-y auto/scroll that really scroll. */
export function findInnerScroll(scrollers) {
  return scrollers.filter((s) => (s.oy === 'auto' || s.oy === 'scroll') && s.sh > s.ch + TOL);
}

/** Counts the ignored items by reason (for the report). */
export function countIgnored(items) {
  const out = {};
  for (const it of items) out[it.ig] = (out[it.ig] || 0) + 1;
  return out;
}

/** Judges one measured state. Returns pass flags and the detail lines. */
export function judgeState(m) {
  const over = findOverflowX(m.items, m.vw);
  const pageOver = hasPageOverflow({ scrollWidth: m.scrollWidth, innerWidth: m.vw });
  const covered = findCovered(m.items);
  const fit = findFitProblems(m.items, { navBottom: m.navBottom, vw: m.vw, vh: m.vh });
  const scroll = findInnerScroll(m.scrollers);
  const line = (it) => `${it.d} [l${it.l} t${it.t} r${it.r} b${it.b}]`;
  return {
    a: !pageOver && over.offenders.length === 0,
    b: covered.length === 0,
    c: fit.length === 0 && scroll.length === 0,
    ignored: over.ignored,
    details: [
      ...(pageOver ? [`(a) page scrollWidth ${m.scrollWidth} > innerWidth ${m.vw}`] : []),
      ...over.offenders.map((it) => `(a) sticks out: ${line(it)}`),
      ...covered.map((it) => `(b) covered by ${it.hitD}: ${line(it)}`),
      ...fit.map((it) => `(c) does not fit: ${line(it)}`),
      ...scroll.map((s) => `(c) inner scroll: ${s.d} scrollHeight ${s.sh} > clientHeight ${s.ch}`),
    ],
  };
}

/** Runs inside the page (stringified and sent through Runtime.evaluate). Plain data out. */
export function collectLayout(opts) {
  const { scopeSel, fitSel } = opts;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const header = document.getElementById('site-header');
  const navBottom = header ? Math.round(header.getBoundingClientRect().bottom) : 0;
  const scopeRoots = scopeSel ? [...document.querySelectorAll(scopeSel)] : [];
  const fitRoots = fitSel ? [...document.querySelectorAll(fitSel)] : [];

  const desc = (e) => {
    if (!e) return 'null';
    let s = e.tagName.toLowerCase();
    if (e.id) s += `#${e.id}`;
    const cls = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    if (cls.length) s += `.${cls.join('.')}`;
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    if (own) s += ` "${own.slice(0, 24)}"`;
    return s;
  };
  const isVisible = (e) => {
    try {
      return e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true });
    } catch {
      const cs = getComputedStyle(e);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01;
    }
  };
  const ignoreReason = (e) => {
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 1) {
        return `inside horizontal scroller (${desc(n).split(' ')[0]})`;
      }
      if (n.getAttribute('aria-hidden') === 'true') return `aria-hidden decoration (${desc(n).split(' ')[0]})`;
    }
    return '';
  };

  const TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT',
    'LABEL', 'LI', 'IMG', 'VIDEO', 'FIGCAPTION', 'SPAN']);
  const items = [];
  for (const e of document.body.querySelectorAll('*')) {
    if (e.closest('svg') || !TAGS.has(e.tagName)) continue;
    const ownText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (e.tagName === 'SPAN' && !ownText) continue;
    const rect = e.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1 || !isVisible(e)) continue;
    const l = Math.round(rect.left); const r = Math.round(rect.right);
    const t = Math.round(rect.top); const b = Math.round(rect.bottom);
    const inScope = !scopeSel || scopeRoots.some((s) => s.contains(e));
    // The display font (Eater) has a content box much taller than its ink, so the arched title
    // is judged on screenshots instead of its box.
    const inFit = fitRoots.some((s) => s.contains(e)) && !e.closest('.gate-title');
    const pe = getComputedStyle(e).pointerEvents;
    let hit = 'skip';
    let hitD = '';
    if (pe !== 'none') {
      const cx = (rect.left + rect.right) / 2;
      const cy = (rect.top + rect.bottom) / 2;
      if (cx < 0 || cx >= vw || cy < 0 || cy >= vh) hit = 'offscreen';
      else {
        const h = document.elementFromPoint(cx, cy);
        hit = !h ? 'none' : e.contains(h) ? 'self' : h.contains(e) ? 'ancestor' : 'other';
        if (hit === 'other') hitD = desc(h);
      }
    }
    items.push({ d: desc(e), tag: e.tagName, l, t, r, b, ig: ignoreReason(e), text: ownText, inFit, inScope, hit, hitD });
  }

  const scrollers = [];
  for (const e of document.body.querySelectorAll('*')) {
    if (e.closest('svg')) continue;
    const cs = getComputedStyle(e);
    if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0) {
      scrollers.push({ d: desc(e), oy: cs.overflowY, sh: e.scrollHeight, ch: e.clientHeight });
    }
  }
  const de = document.documentElement;
  return {
    vw, vh, navBottom,
    scrollWidth: de.scrollWidth,
    pageScrollable: de.scrollHeight > vh + 1,
    items, scrollers,
  };
}
