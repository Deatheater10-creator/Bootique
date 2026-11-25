/**
 * KIROWEEN — Discover Page (stub; full page in a later stage)
 * Category names come from the authoritative catalogue (data/themes.js).
 */
import { themes } from '../data/themes.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function createDiscoverPage() {
  const names = themes.map(t => esc(t.name));
  const list = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const el = document.createElement('div');
  el.className = 'page page-discover';
  el.innerHTML = `
    <section class="section" style="
      min-height:80vh; display:flex; align-items:center;
      background: linear-gradient(135deg, #0a0414 0%, #1a0d2e 50%, #0a1018 100%);
    ">
      <div class="container text-center">
        <div class="label" style="margin-bottom:var(--space-5);">Coming in Stage 2</div>
        <h1 style="
          font-family:var(--font-display);
          font-size:clamp(2.5rem,5vw,var(--text-5xl));
          margin-bottom:var(--space-6); color:var(--color-white);
        ">Discover Themes</h1>
        <p style="
          font-family:var(--font-editorial); font-size:var(--text-lg);
          font-weight:var(--weight-light); color:var(--color-text-secondary);
          max-width:50ch; margin-inline:auto; margin-bottom:var(--space-10);
        ">
          Start from ${themes.length} classic costume categories (${list}),
          or describe something entirely your own.
        </p>
        <a href="#/create" class="btn btn-primary btn-lg">Start Creating Now</a>
      </div>
    </section>`;
  return el;
}
