/**
 * KIROWEEN — Wardrobe Page (Stub — Stage 5)
 */
export function createWardrobePage() {
  const el = document.createElement('div');
  el.className = 'page page-wardrobe';
  el.innerHTML = `
    <section class="section" style="
      min-height:80vh; display:flex; align-items:center;
      background: linear-gradient(135deg, #0a0a18 0%, #100820 50%, #0a1018 100%);
    ">
      <div class="container text-center">
        <div class="label" style="margin-bottom:var(--space-5);">Coming in Stage 5</div>
        <h1 style="
          font-family:var(--font-display);
          font-size:clamp(2.5rem,5vw,var(--text-5xl));
          margin-bottom:var(--space-6); color:var(--color-white);
        ">Your Wardrobe</h1>
        <p style="
          font-family:var(--font-editorial); font-size:var(--text-lg);
          font-weight:var(--weight-light); color:var(--color-text-secondary);
          max-width:50ch; margin-inline:auto; margin-bottom:var(--space-10);
        ">
          Save and revisit your costume designs. Compare outfits side by side.
          All stored privately in your browser — no account required.
        </p>
        <div class="card" style="
          max-width:420px; margin-inline:auto;
          background:rgba(16,8,32,0.6);
          border:2px dashed var(--color-border);
          padding:var(--space-12);
        ">
          <svg viewBox="0 0 64 64" style="width:64px;height:64px;margin-inline:auto;margin-bottom:var(--space-4);" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <rect x="10" y="18" width="44" height="36" rx="4" stroke="rgba(201,162,39,0.4)" stroke-width="2"/>
            <path d="M 22 18 L 22 12 Q 22 8 32 8 Q 42 8 42 12 L 42 18" stroke="rgba(201,162,39,0.4)" stroke-width="2" fill="none"/>
            <line x1="32" y1="30" x2="32" y2="42" stroke="rgba(201,162,39,0.5)" stroke-width="2" stroke-linecap="round"/>
            <line x1="26" y1="36" x2="38" y2="36" stroke="rgba(201,162,39,0.5)" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <h3 style="font-family:var(--font-editorial);font-size:var(--text-xl);
            font-weight:var(--weight-medium);margin-bottom:var(--space-3);">No outfits saved yet</h3>
          <p style="font-family:var(--font-editorial);font-size:var(--text-sm);
            color:var(--color-text-muted);margin-bottom:var(--space-6);">
            Generate a costume to start building your wardrobe.
          </p>
          <a href="#/create" class="btn btn-primary">Create an Outfit</a>
        </div>
      </div>
    </section>`;
  return el;
}
