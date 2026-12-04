/**
 * Pop-up book Scares (task 4.5). Two short paper moments from design.md:
 *   scare-1 Peek-a-boo: a paper ghost springs up from the fold and sways (max 1.2 s)
 *   scare-2 Spider drop: a paper spider drops on a thread, then climbs back (max 1.5 s)
 *
 * Rules: transforms only (no brightness or full-screen flash), never locks scrolling
 * (pointer-events none, no overflow change), hard stop with gsap.delayedCall, and nothing
 * runs under Reduced_Motion. The sting plays only when the audio engine is not muted.
 *
 * createScares({ gsap, audio, isReduced, slots }) -> { run, end, isRunning, dispose }
 */

import { t } from '../../content/copy.js';
import { reducedMotion } from '../../lib/motion.js';
import { audio as defaultAudio } from '../../lib/audio.js';

export const SCARE_MAX = { 'scare-1': 1.2, 'scare-2': 1.5 };
const ACTIVE = 'is-scaring';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Markup for one scare (SVG, original drawing). Hidden by CSS until `is-scaring`. */
export function scareMarkup(name) {
  if (name === 'scare-1') {
    return `
    <div class="scare scare-ghost" data-scare="scare-1">
      <svg class="scare-figure" viewBox="0 0 120 150" role="img" aria-label="${esc(t('popup.scare1.label'))}">
        <path d="M14 140 V60 Q14 14 60 14 Q106 14 106 60 V140 L90 126 L75 140 L60 126 L45 140 L30 126 Z" fill="#d9c9a3" stroke="#0d0a10" stroke-width="3" stroke-linejoin="round"/>
        <ellipse cx="44" cy="62" rx="8" ry="11" fill="#0d0a10"/><ellipse cx="76" cy="62" rx="8" ry="11" fill="#0d0a10"/>
        <ellipse cx="60" cy="92" rx="8" ry="10" fill="#0d0a10"/>
      </svg>
    </div>`;
  }
  return `
    <div class="scare scare-spider" data-scare="scare-2">
      <svg class="scare-figure" viewBox="0 0 120 400" role="img" aria-label="${esc(t('popup.scare2.label'))}">
        <path d="M60 0 V300" stroke="#d9c9a3" stroke-width="2"/>
        <g stroke="#0d0a10" stroke-width="4" stroke-linecap="round" fill="none">
          <path d="M40 320 Q20 300 8 320 M40 332 Q16 330 6 350 M80 320 Q100 300 112 320 M80 332 Q104 330 114 350"/>
        </g>
        <ellipse cx="60" cy="330" rx="26" ry="30" fill="#1a1420" stroke="#0d0a10" stroke-width="3"/>
        <circle cx="60" cy="300" r="14" fill="#1a1420" stroke="#0d0a10" stroke-width="3"/>
        <circle cx="54" cy="297" r="3" fill="#7dffb2"/><circle cx="66" cy="297" r="3" fill="#7dffb2"/>
      </svg>
    </div>`;
}

export function createScares({
  gsap,
  audio = defaultAudio,
  isReduced = reducedMotion,
  slots = {},
} = {}) {
  const slotFor = { 'scare-1': slots.scare1, 'scare-2': slots.scare2 };
  const running = new Map(); // name -> { tl, stop, el }
  let disposed = false;

  function build(name, fig) {
    const tl = gsap.timeline();
    if (name === 'scare-1') {
      // 0.3 up + 0.6 sway + 0.2 down = 1.1 s
      tl.fromTo(fig, { yPercent: 110, rotation: 0 }, { yPercent: 0, duration: 0.3, ease: 'back.out(2)' });
      tl.to(fig, { rotation: 7, duration: 0.15, repeat: 3, yoyo: true, ease: 'sine.inOut' });
      tl.to(fig, { yPercent: 110, duration: 0.2, ease: 'power2.in' });
    } else {
      // 0.6 drop + 0.3 hold + 0.5 climb = 1.4 s
      tl.fromTo(fig, { yPercent: -100 }, { yPercent: 0, duration: 0.6, ease: 'power2.in' });
      tl.to(fig, { yPercent: 0, duration: 0.3 });
      tl.to(fig, { yPercent: -100, duration: 0.5, ease: 'power1.out' });
    }
    return tl;
  }

  function end(name) {
    const r = running.get(name);
    if (!r) return;
    running.delete(name);
    try { r.tl?.kill?.(); } catch { /* ignore */ }
    try { r.stop?.kill?.(); } catch { /* ignore */ }
    try { gsap.set(r.fig, { clearProps: 'all' }); } catch { /* ignore */ }
    r.el.classList.remove(ACTIVE);
  }

  function run(name) {
    if (disposed || !(name in SCARE_MAX) || running.has(name)) return false;
    if (isReduced()) return false;
    const el = slotFor[name]?.querySelector('.scare');
    const fig = el?.querySelector('.scare-figure');
    if (!el || !fig) return false;
    el.classList.add(ACTIVE);
    const entry = { el, fig, tl: null, stop: null };
    running.set(name, entry);
    try { entry.tl = build(name, fig); } catch { end(name); return false; }
    // Hard stop: whatever the tweens do, the scare is over by its limit.
    entry.stop = gsap.delayedCall(SCARE_MAX[name], () => end(name));
    try { if (!audio.isMuted()) audio.play.sting(); } catch { /* sound is optional */ }
    return true;
  }

  return {
    run,
    end,
    isRunning: (name) => running.has(name),
    dispose() {
      disposed = true;
      for (const name of [...running.keys()]) end(name);
    },
  };
}
