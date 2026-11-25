/**
 * KIROWEEN — Create Page (Stub — Stage 3 & 4)
 */
export function createCreatePage() {
  const el = document.createElement('div');
  el.className = 'page page-create';
  el.innerHTML = `
    <section class="section" style="
      min-height:80vh; display:flex; align-items:center;
      background: linear-gradient(135deg, #100820 0%, #4e0f23 40%, #0a1018 100%);
    ">
      <div class="container text-center">
        <div class="label" style="margin-bottom:var(--space-5);">Coming in Stage 3 &amp; 4</div>
        <h1 style="
          font-family:var(--font-display);
          font-size:clamp(2.5rem,5vw,var(--text-5xl));
          margin-bottom:var(--space-6); color:var(--color-white);
        ">Create Your Costume</h1>
        <p style="
          font-family:var(--font-editorial); font-size:var(--text-lg);
          font-weight:var(--weight-light); color:var(--color-text-secondary);
          max-width:50ch; margin-inline:auto; margin-bottom:var(--space-10);
        ">
          The costume generator, preference system and hybrid layered renderer
          are being built in Stages 3 and 4.
        </p>
        <div style="display:flex;gap:var(--space-4);justify-content:center;flex-wrap:wrap;">
          <a href="#/discover" class="btn btn-primary btn-lg">Explore Themes</a>
          <a href="#/"         class="btn btn-ghost btn-lg">Back to Home</a>
        </div>
      </div>
    </section>`;
  return el;
}
