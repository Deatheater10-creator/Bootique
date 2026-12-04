// Scientist path: establishing scene (CSS/SVG workshop), then the bench with the Wish_Box.
// Wish, painting, alterations and sides run in the shared workbench (hammer mode).
import { t } from '../../content/copy.js';
import { reducedMotion } from '../../lib/motion.js';
import { audio } from '../../lib/audio.js';
import { createBenchHammer } from './drawing/bench-hammer.js';
import { el } from './concept-ui.js';
import { buildWorkbench } from './workbench.js';
import { wipeIn } from './step-wipe.js';

export const SCIENTIST_SCENE_MS = 6000;
const SVG_NS = 'http://www.w3.org/2000/svg';

function buildWorkshop() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'scientist-workshop-art');
  svg.setAttribute('viewBox', '0 0 320 180');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `
    <rect width="320" height="180" fill="#0d0a10"/>
    <path class="scientist-arc" d="M160 0 L150 30 L168 44 L156 80" fill="none" stroke="#7dffb2" stroke-width="3"/>
    <rect x="20" y="110" width="280" height="14" fill="#8a6b4a"/>
    <rect x="30" y="124" width="8" height="50" fill="#8a6b4a"/><rect x="282" y="124" width="8" height="50" fill="#8a6b4a"/>
    <g class="scientist-vials">
      <rect x="50" y="80" width="18" height="30" rx="4" fill="#7dffb2" opacity="0.8"/>
      <rect x="80" y="70" width="18" height="40" rx="4" fill="#f0b44c" opacity="0.8"/>
      <rect x="240" y="76" width="22" height="34" rx="4" fill="#7dffb2" opacity="0.8"/>
    </g>
    <g fill="#d9c9a3"><rect x="130" y="88" width="60" height="22"/><circle cx="160" cy="84" r="10"/></g>`;
  return svg;
}

/** Starts the scientist scene. ctx = { state, stage, scope, newRun, ai }. */
export function startScientistScene(ctx) {
  const { stage, scope } = ctx;
  stage.replaceChildren();
  let timers = [];
  let bench = null;
  const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
  scope.add(() => {
    for (const id of timers) clearTimeout(id);
    timers = [];
  });

  function showBench() {
    if (bench) return;
    stage.replaceChildren();
    bench = buildBench();
    stage.append(bench.root);
    scope.add(wipeIn(bench.root));
    bench.textarea.focus();
  }

  function buildBench() {
    return buildWorkbench(ctx, {
      mode: 'hammer',
      makeDrawing: createBenchHammer,
      pageClass: 'bench-plates',
      copyPrefix: 'scientist',
      rootClass: 'bench',
      formClass: 'wish-form bench-form',
    });
  }

  // Reduced motion skips the establishing scene.
  if (reducedMotion()) {
    showBench();
    return { skip: showBench };
  }

  const scene = el('section', 'scientist-scene');
  scene.setAttribute('role', 'img');
  scene.setAttribute('aria-label', t('scientist.scene.label'));
  scene.append(buildWorkshop());
  const skip = el('button', 'scientist-skip', t('scientist.skip'));
  skip.type = 'button';
  skip.addEventListener('click', () => { audio.stopAll(); showBench(); });
  stage.append(scene, skip);
  scope.add(wipeIn(scene));

  audio.play.creak();
  later(() => { if (!bench) scene.classList.add('is-pushing'); }, SCIENTIST_SCENE_MS - 1500);
  later(() => { if (!bench) showBench(); }, SCIENTIST_SCENE_MS);
  scope.add(() => audio.stopAll());

  return { skip: showBench };
}
