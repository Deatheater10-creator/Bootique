// Tailor path: establishing scene (CSS/SVG shop), then the sketchbook with the Wish_Box.
// Task 6.3 covers the wish and the concept. Painting starts in task 7.
import { t } from '../../content/copy.js';
import { reducedMotion } from '../../lib/motion.js';
import { audio } from '../../lib/audio.js';
import { createLiveDrawing } from './drawing/live-drawing.js';
import { el, typeText } from './concept-ui.js';
import { buildWorkbench } from './workbench.js';
import { wipeIn } from './step-wipe.js';

export const SCENE_MS = 6000;

export { typeText };

const SVG_NS = 'http://www.w3.org/2000/svg';

function buildShop() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'tailor-shop-art');
  svg.setAttribute('viewBox', '0 0 320 180');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `
    <rect width="320" height="180" fill="#0d0a10"/>
    <rect class="tailor-window" x="120" y="24" width="80" height="60" fill="#f0b44c"/>
    <path d="M20 60h70M230 60h70M20 100h70M230 100h70" stroke="#8a6b4a" stroke-width="4"/>
    <g fill="#8a6b4a"><ellipse cx="60" cy="130" rx="14" ry="26"/><ellipse cx="260" cy="130" rx="14" ry="26"/>
    <rect x="58" y="150" width="4" height="26"/><rect x="258" y="150" width="4" height="26"/></g>
    <rect x="140" y="140" width="40" height="30" fill="#d9c9a3"/>`;
  return svg;
}

function startDust(canvas, scope) {
  const ctx2d = canvas.getContext?.('2d');
  if (!ctx2d || typeof requestAnimationFrame !== 'function') return;
  const w = canvas.width;
  const h = canvas.height;
  const motes = Array.from({ length: 30 }, () => ({
    x: Math.random() * w, y: Math.random() * h, r: 0.5 + Math.random() * 1.5, v: 0.1 + Math.random() * 0.3,
  }));
  let frame = 0;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    ctx2d.clearRect(0, 0, w, h);
    ctx2d.fillStyle = 'rgba(217, 201, 163, 0.5)';
    for (const m of motes) {
      m.y = (m.y + m.v) % h;
      ctx2d.beginPath();
      ctx2d.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx2d.fill();
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  scope.add(() => {
    stopped = true;
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
  });
}

/** Starts the tailor scene. ctx = { state, stage, scope, newRun, ai }. */
export function startTailorScene(ctx) {
  const { stage, scope } = ctx;
  stage.replaceChildren();
  let timers = [];
  let sceneDone = false;
  let sketchbook = null;
  const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
  scope.add(() => {
    for (const id of timers) clearTimeout(id);
    timers = [];
  });

  function showSketchbook() {
    if (sketchbook) return;
    sceneDone = true;
    stage.replaceChildren();
    sketchbook = buildSketchbook();
    stage.append(sketchbook.root);
    scope.add(wipeIn(sketchbook.root));
    sketchbook.textarea.focus();
  }

  function buildSketchbook() {
    return buildWorkbench(ctx, {
      mode: 'pencil',
      makeDrawing: createLiveDrawing,
      copyPrefix: 'tailor',
      rootClass: 'sketchbook paper',
      formClass: 'wish-form',
    });
  }


  // Reduced motion skips the establishing scene.
  if (reducedMotion()) {
    showSketchbook();
    return { skip: showSketchbook };
  }

  const scene = el('section', 'tailor-scene');
  scene.setAttribute('role', 'img');
  scene.setAttribute('aria-label', t('tailor.scene.label'));
  scene.append(buildShop());
  const dust = document.createElement('canvas');
  dust.className = 'tailor-dust';
  dust.width = 320;
  dust.height = 180;
  dust.setAttribute('aria-hidden', 'true');
  scene.append(dust);
  const skip = el('button', 'tailor-skip', t('tailor.skip'));
  skip.type = 'button';
  skip.addEventListener('click', () => { audio.stopAll(); showSketchbook(); });
  stage.append(scene, skip);
  scope.add(wipeIn(scene));
  startDust(dust, scope);

  audio.play.creak();
  later(() => { if (!sceneDone) scene.classList.add('is-pushing'); }, SCENE_MS - 1500);
  later(() => { if (!sceneDone) showSketchbook(); }, SCENE_MS);
  scope.add(() => audio.stopAll());

  return { skip: showSketchbook };
}
