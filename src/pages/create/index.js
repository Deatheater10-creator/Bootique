// Create page factory. Holds the page state, one AbortController per run and the cleanup scope.
// Only these src/ai helpers are used here (Sorry_Moment covers the 3D step).
import { createConcept, alterConcept } from '../../ai/concept.js';
import { paintFront, paintSides } from '../../ai/paint.js';
import { AiError } from '../../ai/client.js';
import { createScope } from '../../lib/page-scope.js';
import { t } from '../../content/copy.js';
import { createPathChooser } from './path-chooser.js';
import { createAtmosphere } from './atmosphere.js';
import { startTailorScene } from './tailor-scene.js';
import { startScientistScene } from './scientist-scene.js';

export function createCreatePage() {
  const scope = createScope();
  const state = {
    path: null, wish: '', versions: [], current: -1, busy: false, controller: null,
  };

  const el = document.createElement('div');
  el.className = 'page page-create';
  const heading = document.createElement('h1');
  heading.className = 'create-heading';
  heading.tabIndex = -1;
  heading.textContent = t('create.heading');
  const stage = document.createElement('div');
  stage.className = 'create-stage';
  el.append(heading, stage);

  // Look only: photo backdrop, light, fog and embers behind the stage.
  const atmosphere = createAtmosphere(el, { scene: 'chooser' });
  scope.add(() => atmosphere.dispose());

  /** Starts a new run: aborts the previous one and returns the new signal's controller. */
  function newRun() {
    if (state.controller) state.controller.abort();
    state.controller = new AbortController();
    return state.controller;
  }

  function abortRun() {
    if (state.controller) state.controller.abort();
    state.controller = null;
    state.busy = false;
  }
  scope.add(abortRun);

  // What the scenes get. Task 6.3 onward use these helpers.
  const ctx = {
    state, el, stage, scope, newRun,
    ai: { createConcept, alterConcept, paintFront, paintSides, AiError },
  };

  function startTailor() {
    startTailorScene(ctx);
  }

  function startScientist() {
    startScientistScene(ctx);
  }

  function choose(path) {
    state.path = path;
    atmosphere.setScene(path === 'tailor' ? 'tailor' : 'scientist');
    if (path === 'tailor') startTailor(ctx);
    else startScientist(ctx);
  }

  let chooser = null;
  function showChooser() {
    if (chooser) chooser.dispose();
    chooser = createPathChooser({ onChoose: choose, parent: el, returnTo: heading });
    chooser.open();
  }
  scope.add(() => { if (chooser) chooser.dispose(); });

  // The router attaches the page right after this factory returns, and focus only moves into
  // an attached overlay, so open the chooser on the next microtask.
  let disposed = false;
  scope.add(() => { disposed = true; });
  queueMicrotask(() => { if (!disposed) showChooser(); });

  el.dispose = () => scope.dispose();
  el.ctx = ctx;
  return el;
}
