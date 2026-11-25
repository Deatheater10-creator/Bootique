/**
 * KIROWEEN — About Page
 */
export function createAboutPage() {
  const el = document.createElement('div');
  el.className = 'page page-about';
  el.innerHTML = `
    <!-- Hero -->
    <section class="section" style="
      padding-block: var(--space-32);
      background: linear-gradient(145deg, #080414 0%, #0a0a18 40%, #100820 100%);
      text-align: center;
    ">
      <div class="container container-md">
        <h1 style="
          font-family: var(--font-display);
          font-size: clamp(2.5rem, 5vw, var(--text-5xl));
          line-height: var(--leading-tight);
          color: var(--color-white);
          margin-bottom: var(--space-6);
        ">About Kiroween</h1>
        <p style="
          font-family: var(--font-editorial);
          font-size: var(--text-xl);
          font-weight: var(--weight-light);
          font-style: italic;
          color: var(--color-text-secondary);
          max-width: 55ch; margin-inline: auto;
        ">
          A Halloween haute-couture experience. Engineered entirely in your browser.
        </p>
      </div>
    </section>

    <!-- What it is -->
    <section class="section" style="
      background: linear-gradient(160deg, #0a0a18 0%, #100820 100%);
    ">
      <div class="container">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-16);align-items:start;">
          <div>
            <div class="label" style="margin-bottom:var(--space-5);">The Experience</div>
            <h2 style="
              font-family: var(--font-editorial);
              font-size: clamp(2rem,4vw,var(--text-4xl));
              font-weight: var(--weight-medium);
              line-height: var(--leading-snug);
              margin-bottom: var(--space-6);
            ">More than a costume picker</h2>
            <p style="font-family:var(--font-editorial);font-weight:var(--weight-light);
              font-size:var(--text-md);line-height:var(--leading-relaxed);margin-bottom:var(--space-4);">
              Kiroween combines a structured outfit generation engine with a hybrid visual
              rendering system. Each costume assembles from layered garment assets —
              individually animated with fabric sway, cape flow and metallic shimmer effects.
            </p>
            <p style="font-family:var(--font-editorial);font-weight:var(--weight-light);
              font-size:var(--text-md);line-height:var(--leading-relaxed);color:var(--color-text-muted);">
              Ten classic costume categories to start from, but no limit to what you can ask for.
              A local garment catalogue. A compatibility engine that validates every
              combination. All stored privately in your browser — no account, no cloud, no subscription.
            </p>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-4);">
            ${[
              { label:'Ten Costume Categories',   detail:'Witch to Pumpkin as starting points, plus original concepts of your own.' },
              { label:'Meaningful Customization', detail:'Colour, style, complexity and garment preferences.' },
              { label:'Layered Costume Previews', detail:'Hybrid rendering: six animated garment layers per costume.' },
              { label:'Personal Wardrobe',        detail:'Save, compare and revisit designs across sessions.' },
              { label:'Private by Default',       detail:'All data stays in your browser. Nothing is transmitted externally.' },
              { label:'Zero Dependencies',        detail:'Runs offline after first load. No paid APIs or services.' },
            ].map(f => `
              <div style="
                padding: var(--space-4) var(--space-5);
                border-left: 2px solid var(--color-border);
                transition: border-color var(--duration-normal) var(--ease-out);
              " onmouseenter="this.style.borderColor='var(--color-gold)'"
                 onmouseleave="this.style.borderColor='var(--color-border)'">
                <div style="font-family:var(--font-body);font-size:var(--text-sm);
                  font-weight:var(--weight-medium);color:var(--color-white);
                  margin-bottom:var(--space-1);">${f.label}</div>
                <div style="font-family:var(--font-editorial);font-size:var(--text-sm);
                  font-weight:var(--weight-light);color:var(--color-text-muted);">${f.detail}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </section>

    <!-- Technical notes -->
    <section class="section-sm" style="background:rgba(8,4,18,0.8);border-top:1px solid var(--color-border-subtle);">
      <div class="container container-md text-center">
        <div class="divider" style="margin-bottom:var(--space-8);"></div>
        <p style="
          font-family:var(--font-body); font-size:var(--text-sm);
          color:var(--color-text-muted); max-width:72ch; margin-inline:auto;
          line-height:var(--leading-relaxed);
        ">
          Built with HTML5, CSS3 and vanilla JavaScript ES modules, bundled with Vite.
          Animations via GSAP 3.15 and Lenis 1.3 smooth scroll.
          Persistence via IndexedDB (uploaded images) and LocalStorage (preferences).
        </p>
      </div>
    </section>

    <!-- CTA -->
    <section class="section text-center" style="
      background: var(--gradient-climax); padding-block: var(--space-24);
    ">
      <div class="container container-sm">
        <h2 style="
          font-family:var(--font-display); font-size:clamp(2rem,4vw,var(--text-4xl));
          color:var(--color-champagne); margin-bottom:var(--space-5);
        ">Ready to design?</h2>
        <p style="
          font-family:var(--font-editorial); font-size:var(--text-lg);
          font-weight:var(--weight-light); font-style:italic;
          color:rgba(245,230,176,0.7); margin-bottom:var(--space-8);
        ">Choose a theme. Build your costume. Make it yours.</p>
        <a href="#/create" class="btn btn-warm btn-xl">Begin Designing</a>
      </div>
    </section>`;
  return el;
}
