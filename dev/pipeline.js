// Plain developer page that exercises concept -> paint -> forge. No styling, placeholder wording.
import { getJSON, isAbortError } from '../src/ai/client.js';
import { createConcept, alterConcept } from '../src/ai/concept.js';
import { paintFront, paintSides, SIDE_VIEWS } from '../src/ai/paint.js';
import { forgeCostume } from '../src/ai/forge.js';
import { costLabel } from '../src/ai/costs.js';
import { canvasToJpeg } from '../src/ai/jpeg.js';
import {
  validateText, formatHealth, describeError, describeForgeError, createVersionList, UNKNOWN,
  IMAGES_UNAVAILABLE_MESSAGE,
} from './pipeline-lib.js';

const VIEWS = ['front', 'right', 'back', 'left'];
const FORGE_MAX_WAIT_MS = 5 * 60 * 1000;
const $ = (id) => document.getElementById(id);

const versions = createVersionList();
let showCosts = true; // mock off or unknown
let controller = new AbortController();
let forging = false;
let disposeViewer = null;
let imagesOff = false; // health says painting is off, or a paint call said so

const say = (text) => { $('status').textContent = text; };

/** After an images_unavailable answer, painting stays off for the rest of the session. */
function noteImagesError(err) {
  if (!err || err.code !== 'images_unavailable' || imagesOff) return;
  imagesOff = true;
  render();
}

function missingSides(v) {
  return SIDE_VIEWS.filter((s) => !(v.views && v.views[s]));
}

function currentVersion() {
  const i = versions.selectedIndex;
  return i >= 0 ? versions.list()[i] : null;
}

function renderCosts() {
  const v = currentVersion();
  const set = (id, text) => { $(id).textContent = showCosts && text ? `Cost: ${text}` : ''; };
  set('wish-cost', costLabel('concept'));
  set('alter-cost', costLabel('alteration'));
  set('sides-cost', costLabel('sides'));
  set('forge-cost', costLabel('forge', { missing: v ? missingSides(v).length : 3 }));
}

function renderConcept(v) {
  const box = $('concept-text');
  box.replaceChildren();
  $('concept-json').textContent = '';
  if (!v) return;
  const c = v.concept;
  $('concept-json').textContent = JSON.stringify(c, null, 2);
  const add = (tag, text) => { const el = document.createElement(tag); el.textContent = text; box.append(el); return el; };
  add('h3', c.name);
  add('p', c.tagline);
  add('p', `Why this is you: ${c.why_this_is_you}`);
  if (c.change_summary) add('p', `Change: ${c.change_summary}`);
  add('p', `Pieces: ${c.pieces.map((p) => `${p.name} (${p.material}, ${p.colour})`).join('; ')}`);
  add('p', `Safety notes: ${(c.safety_notes || []).join(' ') || 'none'}`);
}

function renderViews(v) {
  const box = $('views');
  const errs = $('view-errors');
  box.replaceChildren();
  errs.replaceChildren();
  if (!v) return;
  for (const view of VIEWS) {
    const image = v.views[view];
    if (image) {
      const fig = document.createElement('figure');
      const img = document.createElement('img');
      img.src = image.dataUrl;
      img.alt = `${view[0].toUpperCase()}${view.slice(1)} view of ${v.concept.name}`;
      img.width = 180;
      const cap = document.createElement('figcaption');
      cap.textContent = view;
      fig.append(img, cap);
      box.append(fig);
    }
    const err = v.errors && v.errors[view];
    if (err && !image) {
      const li = document.createElement('li');
      li.append(`${view}: ${describeError(err)} `);
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `Retry ${view}`;
      b.disabled = imagesOff;
      b.addEventListener('click', () => retryView(view));
      li.append(b);
      errs.append(li);
    }
  }
}

function renderVersions() {
  const sel = $('version-select');
  sel.replaceChildren();
  versions.list().forEach((v, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = `Version ${i + 1}: ${v.concept.name}${v.alteration ? ` (altered: ${v.alteration.slice(0, 30)})` : ''}`;
    sel.append(o);
  });
  if (versions.selectedIndex >= 0) sel.value = String(versions.selectedIndex);
}

function renderButtons() {
  const v = currentVersion();
  const has = !!v && !!v.paintToken;
  const hasFront = has && !!v.views.front;
  $('sides-btn').disabled = !hasFront || missingSides(v).length === 0 || forging || imagesOff;
  $('alter-submit').disabled = !has;
  // Forge needs the painted sides; with painting off it works only when all four views exist.
  $('forge-btn').disabled = !hasFront || forging || (imagesOff && missingSides(v).length > 0);
  $('images-note').textContent = imagesOff ? IMAGES_UNAVAILABLE_MESSAGE : '';
}

function render() {
  const v = currentVersion();
  renderConcept(v);
  renderViews(v);
  renderVersions();
  renderCosts();
  renderButtons();
}

/** Updates a version's data; redraws only if it is the one on screen. */
function patch(idx, change) {
  versions.update(idx, change);
  if (versions.selectedIndex === idx) render();
}

function stored(idx) {
  return versions.list()[idx];
}

async function paintFrontFor(idx, signal, alteration, frontImage) {
  const v = stored(idx);
  if (imagesOff) {
    say(IMAGES_UNAVAILABLE_MESSAGE);
    return;
  }
  say('Painting the front view...');
  try {
    await paintFront({
      concept: v.concept, paintToken: v.paintToken, alteration, frontImage, convert: canvasToJpeg, signal,
      onView: (view, image) => patch(idx, { views: { [view]: image } }),
    });
    say('Front view ready.');
  } catch (e) {
    if (isAbortError(e)) return;
    noteImagesError(e);
    say(`Front view failed. ${describeError(e)}`);
  }
}

async function runConcept({ alteration } = {}) {
  controller.abort();
  controller = new AbortController();
  const { signal } = controller;
  forging = false;
  const prev = currentVersion();
  const wish = $('wish').value;
  say(alteration ? 'Altering the costume...' : 'Designing the costume...');
  let res;
  try {
    res = alteration
      ? await alterConcept({ wish, current: prev.concept, alteration, signal })
      : await createConcept(wish, { signal });
  } catch (e) {
    if (!isAbortError(e)) say(`Concept failed. ${describeError(e)}`);
    return;
  }
  if (res.refused) {
    say(`The spirits won't sew that one. Reason: ${res.refused.reason} Try instead: ${res.refused.alternative_wish}`);
    return;
  }
  const idx = versions.add({
    wish, concept: res.concept, paintToken: res.paintToken, views: {}, errors: {}, alteration: alteration || null,
  });
  render();
  await paintFrontFor(idx, signal, alteration ? alteration : undefined, alteration ? prev.views.front : undefined);
}

function onSideResult(idx) {
  return {
    onView: (view, image) => patch(idx, { views: { [view]: image }, errors: { [view]: null } }),
    onViewError: (view, err) => { noteImagesError(err); patch(idx, { errors: { [view]: err } }); },
  };
}

async function paintMissing(views) {
  const idx = versions.selectedIndex;
  const v = stored(idx);
  const { signal } = controller;
  say('Painting views...');
  try {
    const r = await paintSides({
      concept: v.concept, paintToken: v.paintToken, frontImage: v.views.front, missing: views,
      convert: canvasToJpeg, signal, ...onSideResult(idx),
    });
    say(Object.keys(r.errors).length ? 'Some views failed. See the list below the views.' : 'Views ready.');
  } catch (e) {
    if (!isAbortError(e)) { noteImagesError(e); say(`Painting failed. ${describeError(e)}`); }
  }
}

function retryView(view) {
  return paintMissing([view]);
}

async function forge() {
  const idx = versions.selectedIndex;
  const v = stored(idx);
  const { signal } = controller;
  forging = true;
  renderButtons();
  const bar = $('forge-progress');
  const text = $('forge-text');
  bar.hidden = false;
  bar.value = 0;
  text.textContent = missingSides(v).length ? 'Painting the missing views first...' : 'Starting the forge...';
  try {
    const out = await forgeCostume({
      concept: v.concept, paintToken: v.paintToken, views: v.views, convert: canvasToJpeg, signal,
      maxWaitMs: FORGE_MAX_WAIT_MS, ...onSideResult(idx),
      onProgress: (p) => { bar.value = p; text.textContent = `Forging: ${p}%`; },
    });
    text.textContent = 'Forged. Loading the model...';
    try {
      const { showModel } = await import('./pipeline-viewer.js');
      disposeViewer = await showModel($('viewer'), out.modelUrl, { signal });
      text.textContent = 'Model ready. Drag to rotate.';
    } catch (e) {
      if (isAbortError(e) || e.cause === 'aborted') return;
      text.textContent = e.cause === 'download' || e.cause === 'webgl'
        ? e.message
        : `The 3D viewer failed: ${e.message || 'unknown cause'}`;
    }
  } catch (e) {
    if (!isAbortError(e)) { noteImagesError(e); text.textContent = describeForgeError(e); }
  } finally {
    bar.hidden = true;
    forging = false;
    renderButtons();
  }
}

function wireText(formId, fieldId, errorId, label, action) {
  $(formId).addEventListener('submit', (ev) => {
    ev.preventDefault();
    const field = $(fieldId);
    const r = validateText(field.value, { label });
    $(errorId).textContent = r.message; // the typed text is left untouched
    if (r.ok) action(field.value);
  });
}

function wire() {
  wireText('wish-form', 'wish', 'wish-error', 'wish', () => runConcept());
  wireText('alter-form', 'alteration', 'alter-error', 'alteration', (text) => runConcept({ alteration: text }));
  $('sides-btn').addEventListener('click', () => paintMissing(missingSides(currentVersion())));
  $('forge-btn').addEventListener('click', forge);
  $('version-select').addEventListener('change', (ev) => {
    if (versions.select(Number(ev.target.value))) render();
  });
}

async function loadHealth() {
  let health = null;
  try {
    health = await getJSON('/api/health', { timeoutMs: 5000 });
  } catch {
    health = null;
  }
  const h = formatHealth(health);
  showCosts = h.showCosts;
  if (!h.imagesEnabled) imagesOff = true;
  $('banner').textContent = h.mockText;
  $('banner-store').textContent = `Store: ${h.store}`;
  $('banner-upstash').textContent = `Upstash variables: ${h.upstash}`;
  $('banner-env').textContent = `Environment: ${h.env === UNKNOWN ? UNKNOWN : h.env}`;
  render();
}

wire();
renderCosts();
loadHealth();
window.addEventListener('pagehide', () => { controller.abort(); if (disposeViewer) disposeViewer(); });
