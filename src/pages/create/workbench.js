// Shared workbench of both Create paths: wish form, concept text, painting with a Live_Drawing,
// reveal, alterations, versions, 360 sides on the Turntable and the Sorry_Moment buttons.
// The tailor path runs it in 'pencil' mode, the scientist path in 'hammer' mode.
import { t } from '../../content/copy.js';
import { storyMessage } from '../../lib/errors-story.js';
import { reducedMotion } from '../../lib/motion.js';
import { createLiveDrawing } from './drawing/live-drawing.js';
import { revealImage, eraseImage, defaultRaf, defaultCaf } from './drawing/reveal.js';
import { createVersions, renderVersionList } from './versions.js';
import { createTurntable } from './turntable.js';
import { createSorryMoment } from './sorry-moment.js';
import { wipeIn } from './step-wipe.js';
import { el, renderConcept, renderRefusal, renderConceptError } from './concept-ui.js';

const SIDE_VIEWS = ['right', 'back', 'left'];
const REVEAL_MS = 900;
const noop = () => {};
const quietAudio = {
  play: { pencilStart: noop, pencilStop: noop, hammerStart: noop, hammerStop: noop, spark: noop },
};

/**
 * @param {object} ctx create page context { state, scope, newRun, ai, deps }
 * @param {object} options
 * @param {'pencil'|'hammer'} [options.mode]
 * @param {Function} [options.makeDrawing] Live_Drawing factory (container, deps) => drawing
 * @param {string} [options.pageClass] class added to the Turntable (CSS look of its pages)
 * @param {string} [options.copyPrefix] copy.js key prefix: 'tailor' or 'scientist'
 * @param {string} [options.rootClass] classes of the root element
 * @param {string} [options.formClass] classes of the wish form
 */
export function buildWorkbench(ctx, options = {}) {
  const { state, scope, ai } = ctx;
  const {
    mode = 'pencil',
    makeDrawing = createLiveDrawing,
    pageClass = '',
    copyPrefix = 'tailor',
    rootClass = 'sketchbook paper',
    formClass = 'wish-form',
  } = options;
  const c = (key) => t(`${copyPrefix}.${key}`);
  let cancelTyping = () => {};
  scope.add(() => cancelTyping());

  const root = el('section', rootClass);
  const form = document.createElement('form');
  form.className = formClass;
  const id = 'wish-box';
  const label = el('label', 'wish-label', c('wish.label'));
  label.htmlFor = id;
  const textarea = document.createElement('textarea');
  textarea.id = id;
  textarea.className = 'wish-input';
  textarea.rows = 3;
  textarea.maxLength = 500;
  textarea.placeholder = c('wish.placeholder');
  textarea.value = state.wish || '';
  const submit = el('button', 'wish-submit', c('wish.submit'));
  submit.type = 'submit';
  form.append(label, textarea, submit);

  const status = el('p', 'wish-status');
  status.setAttribute('role', 'status');
  const result = el('div', 'concept-result');
  const live = el('div', 'visually-hidden concept-live');
  live.setAttribute('aria-live', 'polite');

  // Painting area: drawing stage, status, errors, alteration form and the version list.
  const deps = ctx.deps || {}; // tests inject decode, getContext, raf, convert, loading...

  // Loading_Scene: shown while a call runs and no Live_Drawing is on the stage (concept text
  // steps). loading.js is imported on demand so the main bundle does not carry it or `three`.
  const loadingBox = el('div', 'loading-box');
  loadingBox.hidden = true;
  let loadingHandle = null;
  let loadingToken = 0;
  function stopLoading() {
    loadingToken += 1; // a pending import must not show the scene afterwards
    if (loadingHandle) {
      try { loadingHandle.dispose(); } catch { /* decoration only */ }
      loadingHandle = null;
    }
    loadingBox.replaceChildren();
    loadingBox.hidden = true;
  }
  async function startLoading() {
    stopLoading();
    const token = loadingToken;
    try {
      const show = typeof deps.loading === 'function'
        ? deps.loading
        : (await import('../../scenes/loading.js')).showLoading;
      if (token !== loadingToken) return;
      loadingBox.hidden = false;
      const handle = show(loadingBox);
      if (token !== loadingToken) { handle?.dispose?.(); return; }
      loadingHandle = handle || null;
    } catch {
      loadingBox.hidden = true; // the plain status text still shows
    }
  }
  scope.add(stopLoading);
  const versions = createVersions(state);
  const stageBox = el('div', 'costume-stage');
  const paintStatus = el('p', 'paint-status');
  paintStatus.setAttribute('role', 'status');
  const paintError = el('div', 'paint-error');
  const alterForm = document.createElement('form');
  alterForm.className = 'alter-form';
  alterForm.hidden = true;
  const alterLabel = el('label', 'alter-label', c('alter.label'));
  alterLabel.htmlFor = 'alter-box';
  const alterInput = document.createElement('input');
  alterInput.type = 'text';
  alterInput.id = 'alter-box';
  alterInput.className = 'alter-input';
  alterInput.maxLength = 500;
  alterInput.placeholder = c('alter.placeholder');
  const alterSubmit = el('button', 'alter-submit', c('alter.submit'));
  alterSubmit.type = 'submit';
  alterForm.append(alterLabel, alterInput, alterSubmit);
  const versionsBox = el('div', 'versions');
  versionsBox.hidden = true;
  const sidesBox = el('div', 'sides-box');
  sidesBox.hidden = true;
  const sidesStatus = el('p', 'sides-status');
  sidesStatus.setAttribute('role', 'status');
  const sidesBtn = el('button', 'sides-paint', c('sides.paint'));
  sidesBtn.type = 'button';
  sidesBtn.hidden = true;
  // "Make it 3D" and "Done" both open the Sorry_Moment. No request is made.
  const finishBox = el('div', 'finish-box');
  finishBox.hidden = true;
  const make3dBtn = el('button', 'make3d-btn', c('make3d'));
  make3dBtn.type = 'button';
  const doneBtn = el('button', 'done-btn', c('done'));
  doneBtn.type = 'button';
  finishBox.append(make3dBtn, doneBtn);
  let sorry = null;
  const openSorry = (opener) => {
    sorry?.close();
    sorry = createSorryMoment({ returnTo: opener, ...deps.sorry });
    sorry.open();
  };
  make3dBtn.addEventListener('click', () => openSorry(make3dBtn));
  doneBtn.addEventListener('click', () => openSorry(doneBtn));
  scope.add(() => sorry?.close());
  root.append(form, status, loadingBox, result, live, stageBox, sidesBox, sidesStatus, sidesBtn, paintStatus, paintError, alterForm, finishBox, versionsBox);

  // 360 sides. They belong to a version (version.sides), so switching versions shows that
  // version's sides without an AI call. A dedicated controller keeps retries from aborting
  // the views still in flight; it is aborted when the shown version changes.
  let sidesCtl = null;
  let sidesTT = null;
  let sidesTimers = [];
  const pendingDrawings = new Map();
  const inFlight = new Set();
  const failed = new Set();

  const sidePage = (view) => sidesTT?.el.querySelector(`[data-view="${view}"]`) ?? null;

  function disposePending(view) {
    const d = pendingDrawings.get(view);
    if (d) { d.dispose(); pendingDrawings.delete(view); }
  }

  function teardownSides() {
    if (sidesCtl) { sidesCtl.abort(); sidesCtl = null; }
    for (const d of pendingDrawings.values()) d.dispose();
    pendingDrawings.clear();
    for (const timer of sidesTimers) clearTimeout(timer);
    sidesTimers = [];
    if (sidesTT) { sidesTT.dispose(); sidesTT = null; }
    sidesBox.replaceChildren();
    inFlight.clear();
    failed.clear();
  }
  scope.add(teardownSides);

  function updateSidesUi() {
    const v = versions.current();
    const complete = !v || SIDE_VIEWS.every((n) => v.sides?.[n]);
    sidesBtn.hidden = !v || complete || inFlight.size > 0 || failed.size > 0;
    sidesBtn.disabled = state.busy;
    sidesStatus.textContent = inFlight.size > 0 ? c('sides.wait') : '';
  }

  function buildTurntable(v) {
    sidesTT = createTurntable({});
    if (pageClass) sidesTT.el.classList.add(pageClass);
    sidesTT.setViewImage('front', v.image.dataUrl);
    for (const n of SIDE_VIEWS) if (v.sides?.[n]) sidesTT.setViewImage(n, v.sides[n].dataUrl);
    sidesBox.append(sidesTT.el);
    sidesBox.hidden = false;
    scope.add(wipeIn(sidesBox));
    stageBox.hidden = true;
  }

  /** Shows the sides of the current version (if any) and resets the sides controls. */
  function rebuildSides() {
    teardownSides();
    const v = versions.current();
    if (v && SIDE_VIEWS.some((n) => v.sides?.[n])) buildTurntable(v);
    else { sidesBox.hidden = true; stageBox.hidden = false; }
    updateSidesUi();
  }

  function mountPending(view) {
    const page = sidePage(view);
    if (!page) return;
    page.querySelector('.side-retry-box')?.remove();
    disposePending(view);
    try {
      const d = makeDrawing(page, {
        raf: defaultRaf, caf: defaultCaf, audio: quietAudio, outlineOnly: true, ...deps.drawing,
      });
      d.start();
      pendingDrawings.set(view, d);
    } catch {
      // decoration only
    }
  }

  function revealSide(view) {
    if (reducedMotion()) return;
    const page = sidePage(view);
    if (!page) return;
    page.classList.add('is-revealing');
    sidesTimers.push(setTimeout(() => page.classList.remove('is-revealing'), REVEAL_MS));
  }

  function showSideFail(view, err) {
    disposePending(view);
    const page = sidePage(view);
    if (!page) return;
    page.querySelector('.side-retry-box')?.remove();
    const box = el('div', 'side-retry-box');
    const story = storyMessage(err);
    if (story) box.append(el('p', 'side-retry-story', story));
    const retry = el('button', 'side-retry', c('sides.retry'));
    retry.type = 'button';
    retry.dataset.view = view;
    retry.addEventListener('click', () => paintSidesFor([view]));
    box.append(retry);
    page.append(box);
  }

  async function paintSidesFor(views) {
    const v = versions.current();
    if (!v || views.length === 0) return;
    if (!sidesTT) buildTurntable(v);
    if (!sidesCtl) sidesCtl = new AbortController();
    const ctl = sidesCtl;
    for (const view of views) {
      failed.delete(view);
      inFlight.add(view);
      mountPending(view);
    }
    updateSidesUi();
    const settle = () => { if (!ctl.signal.aborted) updateSidesUi(); };
    try {
      await ai.paintSides({
        concept: v.concept,
        paintToken: v.paintToken,
        frontImage: v.image,
        missing: views,
        convert: deps.convert,
        signal: ctl.signal,
        onView: (view, image) => {
          if (ctl.signal.aborted) return;
          v.sides = { ...(v.sides || {}), [view]: image };
          inFlight.delete(view);
          disposePending(view);
          sidesTT.setViewImage(view, image.dataUrl);
          revealSide(view);
          settle();
        },
        onViewError: (view, err) => {
          if (ctl.signal.aborted) return;
          inFlight.delete(view);
          failed.add(view);
          showSideFail(view, err);
          settle();
        },
      });
    } catch (err) {
      if (ctl.signal.aborted) return;
      for (const view of views) {
        if (!inFlight.has(view)) continue;
        inFlight.delete(view);
        failed.add(view);
        showSideFail(view, err);
      }
    }
    settle();
  }

  sidesBtn.addEventListener('click', () => {
    const v = versions.current();
    if (!v || state.busy) return;
    paintSidesFor(SIDE_VIEWS.filter((n) => !v.sides?.[n]));
  });

  let drawing = null;
  let revealed = null;
  let erasing = null;
  let shownConcept = null;
  function clearStage() {
    if (drawing) { drawing.dispose(); drawing = null; }
    if (revealed) { revealed.cancel(); revealed = null; }
    if (erasing) { erasing.cancel(); erasing = null; }
    stageBox.replaceChildren();
  }
  scope.add(clearStage);

  function setBusy(busy) {
    state.busy = busy;
    submit.disabled = busy;
    alterSubmit.disabled = busy;
    sidesBtn.disabled = busy;
  }

  let sidesFor = -1; // index of the version whose sides are shown; -1 forces a rebuild
  function showVersion(i, instant = false) {
    const v = versions.get(i);
    if (!v) return;
    clearStage();
    if (i !== sidesFor) { sidesFor = i; rebuildSides(); }
    revealed = revealImage(stageBox, {
      dataUrl: v.image.dataUrl,
      alt: `${c('art.alt')} ${v.concept?.name ?? ''}`.trim(),
      mode,
      instant,
    }, deps.reveal);
    if (!instant) scope.add(wipeIn(stageBox)); // look only: ink-bleed mask over the new view
  }

  function refreshVersions() {
    renderVersionList(versionsBox, state, { onSelect: selectVersion, prefix: copyPrefix });
  }

  function selectVersion(i) {
    const v = versions.select(i); // no AI call
    if (!v) return;
    state.concept = v.concept;
    state.paintToken = v.paintToken;
    paintError.replaceChildren();
    if (v.concept !== shownConcept) showConcept(v.concept);
    showVersion(i);
    refreshVersions();
  }

  function showPaintError(err, retryFn) {
    const story = storyMessage(err);
    paintError.replaceChildren();
    if (story === '') return;
    const box = el('div', 'paint-error-box');
    box.setAttribute('role', 'alert');
    box.append(el('p', 'paint-error-story', story));
    const friendly = typeof err?.message === 'string' ? err.message : '';
    if (friendly) box.append(el('p', 'paint-error-message', friendly));
    const retry = el('button', 'paint-retry', c('retry'));
    retry.type = 'button';
    retry.addEventListener('click', retryFn);
    box.append(retry);
    paintError.append(box);
  }

  /** Paints the front view with the Live_Drawing running, then reveals it. */
  async function runPaint(job) {
    const run = ctx.newRun();
    setBusy(true);
    paintError.replaceChildren();
    paintStatus.textContent = c(job.alteration ? 'alter.wait' : 'paint.wait');
    // hammer mode: an alteration first takes the shown costume apart, in reverse reveal order
    const rebuildFrom = job.alteration && mode === 'hammer' ? versions.current() : null;
    clearStage();
    sidesFor = -1; // the drawing shows on the stage; sides come back with the next showVersion
    stageBox.hidden = false;
    sidesBox.hidden = true;
    try {
      const painting = Promise.resolve(ai.paintFront({
        concept: job.concept,
        paintToken: job.paintToken,
        frontImage: job.frontImage,
        alteration: job.alteration,
        convert: deps.convert,
        signal: run.signal,
      }));
      painting.catch(noop); // the error is handled where the result is awaited
      if (rebuildFrom) {
        try {
          erasing = eraseImage(stageBox, { dataUrl: rebuildFrom.image.dataUrl, mode }, deps.reveal);
          const rebuild = erasing;
          await rebuild.done;
          rebuild.el.remove();
          if (erasing === rebuild) erasing = null;
        } catch {
          erasing = null; // decoration only
        }
        if (run.signal.aborted) return;
      }
      try {
        drawing = makeDrawing(stageBox, { raf: defaultRaf, caf: defaultCaf, ...deps.drawing });
        drawing.start();
      } catch {
        drawing = null; // the drawing is decoration; painting goes on without it
      }
      const image = await painting;
      if (run.signal.aborted) return;
      drawing?.stop(); // finish the strokes, then the reveal takes over the stage
      const i = versions.add({
        concept: job.concept, paintToken: job.paintToken, image, alteration: job.alteration || null,
      });
      state.concept = job.concept;
      state.paintToken = job.paintToken;
      paintStatus.textContent = '';
      if (job.concept !== shownConcept) { result.replaceChildren(); showConcept(job.concept); }
      showVersion(i);
      alterForm.hidden = false;
      finishBox.hidden = false;
      refreshVersions();
    } catch (err) {
      if (run.signal.aborted && (err?.code === 'aborted' || err?.name === 'AbortError')) return;
      paintStatus.textContent = '';
      if (drawing) drawing.stop(); // what is drawn stays on the stage
      if (versions.current()) showVersion(state.current, true); // alteration failed: show the last painted version again
      showPaintError(err, () => runPaint(job));
    } finally {
      if (!run.signal.aborted) setBusy(false);
    }
  }

  alterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitAlteration();
  });

  async function submitAlteration() {
    const text = alterInput.value.trim();
    const base = versions.current();
    if (!text || !base || state.busy) return;
    const run = ctx.newRun();
    setBusy(true);
    paintError.replaceChildren();
    paintStatus.textContent = c('alter.wait');
    let job = null;
    startLoading();
    try {
      const out = await ai.alterConcept({
        wish: state.wish, current: base.concept, alteration: text, signal: run.signal,
      });
      if (run.signal.aborted) return;
      if (out && out.refused) {
        paintStatus.textContent = '';
        const box = el('div', 'paint-refused');
        box.append(el('p', 'concept-refused-reason', String(out.refused.reason ?? '')));
        paintError.append(box);
      } else if (out && out.concept) {
        job = { concept: out.concept, paintToken: out.paintToken, frontImage: base.image, alteration: text };
      } else showPaintError({ code: 'internal_error', message: '' }, submitAlteration);
    } catch (err) {
      if (run.signal.aborted && (err?.code === 'aborted' || err?.name === 'AbortError')) return;
      paintStatus.textContent = '';
      showPaintError(err, submitAlteration);
    } finally {
      stopLoading();
      if (!run.signal.aborted) setBusy(false);
    }
    if (job) runPaint(job); // after the finally, so newRun() does not skip the reset
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitWish();
  });

  function clearResult() {
    cancelTyping();
    cancelTyping = () => {};
    result.replaceChildren();
    live.textContent = '';
    status.textContent = '';
    // a new wish starts a new costume: drop the old drawing and versions
    clearStage();
    versions.reset();
    sidesFor = -1;
    rebuildSides();
    shownConcept = null;
    paintStatus.textContent = '';
    paintError.replaceChildren();
    alterForm.hidden = true;
    finishBox.hidden = true;
    refreshVersions();
  }

  function showError(err) {
    renderConceptError(result, err, submitWish);
  }

  function showRefusal(refused) {
    renderRefusal(result, refused, {
      titleKey: `${copyPrefix}.refused.title`,
      onUse: (alt) => { textarea.value = alt; textarea.focus(); },
    });
  }

  function showConcept(concept) {
    cancelTyping();
    shownConcept = concept;
    cancelTyping = renderConcept(result, live, concept);
  }

  async function submitWish() {
    const wish = textarea.value.trim();
    state.wish = textarea.value; // kept on refusal and on errors
    clearResult();
    if (!wish) return;
    const run = ctx.newRun();
    setBusy(true);
    status.textContent = c('wait');
    let job = null;
    startLoading();
    try {
      const out = await ai.createConcept(wish, { signal: run.signal });
      if (run.signal.aborted) return;
      status.textContent = '';
      if (out && out.refused) showRefusal(out.refused);
      else if (out && out.concept) {
        state.concept = out.concept;
        state.paintToken = out.paintToken;
        showConcept(out.concept);
        job = { concept: out.concept, paintToken: out.paintToken };
      } else showError({ code: 'internal_error', message: '' });
    } catch (err) {
      if (run.signal.aborted && (err?.code === 'aborted' || err?.name === 'AbortError')) return;
      status.textContent = '';
      showError(err);
    } finally {
      stopLoading();
      if (!run.signal.aborted) setBusy(false);
    }
    if (job) runPaint(job); // after the finally, so newRun() does not skip the reset
  }

  return { root, textarea, form };
}
