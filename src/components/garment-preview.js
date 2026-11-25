/**
 * KIROWEEN — Garment preview component
 *
 * Reusable costume viewer around engine/renderer.js. With no options it is
 * the original minimal preview (a <figure> with the stage and an optional
 * caption), so existing callers are unchanged. Optional controls:
 *
 *   views       front / side / back (pose sets of the current pose). Views
 *               without a model, or without drawings for every component,
 *               are aria-disabled and labelled, never faked.
 *   states      alternate costume states (outfit.states)
 *   modes       complete look (composite) vs individual components (layered)
 *   components  component list: select, show/hide
 *   details     selected component: class, materials, colours, construction
 *   zoom        zoom and pan for inspection (buttons, keyboard, pointer)
 *   motion      lightweight fabric motion (engine/motion.js)
 *   controls    shorthand: turns all of the above on
 *
 * Toolbar groups use a roving tabindex (arrows, Home, End). Unavailable
 * controls are aria-disabled (still focusable) with a reason. One polite live
 * region announces changes. Pointer Events only: tap a piece to select it,
 * pinch to zoom, drag to pan. Styling lives in styles/garment-preview.css
 * under .gp-* classes, so the site's frontend can be replaced without
 * touching this file or the renderer.
 *
 * Usage
 *   const preview = createGarmentPreview(outfit, { caption: true, controls: true });
 *   container.appendChild(preview.element);
 *   preview.update(otherOutfit);   // re-render in place
 *   preview.destroy();             // stop motion and listeners
 */

import '../styles/costume.css';
import '../styles/garment-preview.css';
import { renderOutfit, resolveOutfit } from '../engine/renderer.js';
import { applyCostumeMotion } from '../engine/motion.js';
import { hitTest } from '../engine/hit-test.js';
import { getItem, classOf, isRigid, applyOutfitState } from '../data/catalogue.js';
import { getAsset, assetForPose } from '../data/manifest.js';
import { getPoseSet, viewsOfPose, isPoseReady, DEFAULT_POSE_SET } from '../data/poses.js';
import { getMaterial } from '../data/materials.js';
import { getColour } from '../data/colours.js';
import { COMPONENT_CLASSES } from '../data/taxonomy.js';
import {
  createGesture, clampPan as clampPanTo, touchActionFor, nextIndex, tabStops,
  announcementFor, clampZoom, ZOOM_MIN, ZOOM_MAX, ZOOM_STEP,
} from './viewer-logic.js';

const PAN_STEP = 24;
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
let previewCount = 0;

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k != null));
  return n;
};
const labelOf = (lookup, ids) => (ids || []).map(id => lookup(id)?.label || id).join(', ');
const cap = s => s[0].toUpperCase() + s.slice(1);

/**
 * @param {object} outfit outfit record
 * @param {{ caption?: boolean, background?: boolean, controls?: boolean,
 *   views?: boolean, states?: boolean, modes?: boolean, components?: boolean,
 *   details?: boolean, zoom?: boolean, motion?: boolean,
 *   pose?: string, state?: string, mode?: 'layered'|'composite' }} [options]
 */
export function createGarmentPreview(outfit, options = {}) {
  const all = Boolean(options.controls);
  const opt = k => options[k] ?? all;
  const { caption = false, background = true } = options;
  const uid = `gp${++previewCount}`;

  const view = {
    outfit, pose: options.pose || null, state: options.state || null,
    mode: options.mode || 'layered', hidden: new Set(), selected: null,
    zoom: 1, panX: 0, panY: 0,
  };

  const figure = el('figure', { className: 'garment-preview' });
  const toolbar = el('div', { className: 'gp-toolbar', role: 'toolbar' });
  toolbar.setAttribute('aria-label', 'Costume view controls');
  const viewport = el('div', { className: 'gp-viewport' });
  const pan = el('div', { className: 'gp-pan' });
  const stageHost = el('div', { className: 'gp-stage-host' });
  pan.append(stageHost);
  viewport.append(pan);
  const panel = el('div', { className: 'gp-panel' });
  const captionEl = caption ? el('figcaption', { className: 'garment-preview-caption' }) : null;
  const live = el('div', { className: 'gp-live gp-sr-only' });
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');

  const hasToolbar = ['views', 'states', 'modes', 'zoom'].some(opt);
  const hasPanel = opt('components') || opt('details');
  const canSelect = hasPanel;
  const canZoom = opt('zoom');
  if (hasToolbar) figure.append(toolbar);
  figure.append(viewport);
  if (hasPanel) figure.append(panel);
  if (captionEl) figure.append(captionEl);
  figure.append(live);
  if (hasToolbar || hasPanel) figure.classList.add('has-controls');

  const api = {
    element: figure, warnings: [], resolved: null,
    update, setView, setState, setMode, select, setHidden, zoomBy, resetZoom, destroy,
    getState: () => ({ pose: effectivePose(), state: view.state, mode: view.mode,
      hidden: [...view.hidden], selected: view.selected, zoom: view.zoom }),
  };

  let motion = null;
  let stageEl = null;
  let destroyed = false;
  let reasonCount = 0;
  const lastKey = {}; // group name -> last focused data-gp-key

  // ── Listener bookkeeping ─────────────────────────────────
  const disposers = [];
  function listen(target, type, fn, opts) {
    if (!target) return () => {};
    if (typeof target.addEventListener === 'function') {
      target.addEventListener(type, fn, opts);
      const off = () => target.removeEventListener(type, fn, opts);
      disposers.push(off);
      return off;
    }
    if (type === 'change' && typeof target.addListener === 'function') {
      target.addListener(fn);
      const off = () => target.removeListener?.(fn);
      disposers.push(off);
      return off;
    }
    return () => {};
  }

  // ── Live region ──────────────────────────────────────────
  function announce(msg) {
    if (destroyed || !msg) return;
    live.textContent = live.textContent === msg ? `${msg}\u00a0` : msg;
  }
  const say = event => announce(announcementFor(event));

  // ── Reduced motion class ─────────────────────────────────
  {
    let mql = null;
    try { mql = typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia(REDUCED_QUERY) : null; } catch { mql = null; }
    const sync = e => figure.classList.toggle('gp-reduced', typeof e?.matches === 'boolean' ? e.matches : Boolean(mql?.matches));
    if (mql) { sync(); listen(mql, 'change', sync); }
  }

  // ── Focus restoration ────────────────────────────────────
  function keepFocus(fn) {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const key = active && figure.contains(active) ? active.getAttribute?.('data-gp-key') : null;
    const result = fn();
    if (key) {
      const target = [...figure.querySelectorAll('[data-gp-key]')].find(n => n.getAttribute('data-gp-key') === key);
      if (target && document.activeElement !== target) target.focus?.({ preventScroll: true });
    }
    return result;
  }

  // ── Pose helpers ─────────────────────────────────────────
  function statePose() {
    return applyOutfitState(view.outfit, view.state).pose || DEFAULT_POSE_SET;
  }
  function effectivePose() { return view.pose || statePose(); }

  /** Can every component be drawn in this pose set? */
  function viewAvailability(poseId) {
    if (!isPoseReady(poseId)) return { ok: false, reason: 'Not drawn yet' };
    const o = applyOutfitState(view.outfit, view.state);
    const missing = ['garments', 'structures', 'accessories']
      .flatMap(list => o[list] || [])
      .filter(ref => { const item = getItem(ref.id); return !item || !assetForPose(getAsset(item.asset), poseId); });
    return missing.length ? { ok: false, reason: `No drawing for ${missing.length} component${missing.length > 1 ? 's' : ''}` } : { ok: true };
  }

  const undrawnNames = () => (api.resolved?.components || [])
    .filter(c => !c.unknown && !c.available && !c.hidden).map(c => c.name);
  const undrawnMessage = () => {
    const names = undrawnNames();
    return names.length ? announcementFor({ type: 'undrawn', names }) : '';
  };

  // ── Controls ─────────────────────────────────────────────
  /**
   * Native button. `reason` (string) marks it aria-disabled: still focusable,
   * explained through title and aria-describedby, and activation does nothing.
   */
  function control(label, key, onClick, { pressed, reason, extra = {}, ariaLabel } = {}) {
    const b = el('button', { type: 'button', className: 'gp-btn', textContent: label, ...extra });
    b.setAttribute('data-gp-key', key);
    if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
    if (reason) {
      const id = `${uid}-r${++reasonCount}`;
      b.setAttribute('aria-disabled', 'true');
      b.title = reason;
      b.setAttribute('aria-describedby', id);
      b._reason = el('span', { id, className: 'gp-sr-only', textContent: reason });
    }
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') === 'true') return;
      onClick();
    });
    return b;
  }

  function group(name, label, ...kids) {
    const g = el('div', { className: 'gp-group', role: 'group' }, ...kids);
    g.setAttribute('aria-label', label);
    g.dataset.gpGroup = name;
    for (const k of kids) if (k?._reason) g.append(k._reason);
    return g;
  }

  const groupControls = g => [...g.querySelectorAll('button[data-gp-key]')];
  function applyRoving(g) {
    const ctrls = groupControls(g);
    if (!ctrls.length) return;
    let active = ctrls.findIndex(c => c.getAttribute('data-gp-key') === lastKey[g.dataset.gpGroup]);
    if (active < 0) active = ctrls.findIndex(c => c.getAttribute('aria-pressed') === 'true');
    if (active < 0) active = 0;
    tabStops(ctrls.length, active).forEach((on, i) => { ctrls[i].tabIndex = on ? 0 : -1; });
  }

  function onToolbarKeydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const g = e.target?.closest?.('.gp-group');
    if (!g || !toolbar.contains(g)) return;
    const ctrls = groupControls(g);
    const at = ctrls.indexOf(e.target);
    if (at < 0) return;
    const next = nextIndex(e.key, at, ctrls.length);
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    if (next !== at) ctrls[next].focus();
  }
  function onToolbarFocusin(e) {
    const g = e.target?.closest?.('.gp-group');
    const key = e.target?.getAttribute?.('data-gp-key');
    if (!g || !key || !toolbar.contains(g)) return;
    lastKey[g.dataset.gpGroup] = key;
    applyRoving(g);
  }

  // ── Rendering ────────────────────────────────────────────
  function render() {
    return keepFocus(() => {
      motion?.destroy();
      motion = null;
      const { element, resolved, warnings } = renderOutfit(view.outfit, stageHost, {
        background, pose: effectivePose(), state: view.state || undefined, mode: view.mode,
        hidden: [...view.hidden], selected: view.mode === 'layered' ? view.selected : null,
      });
      element.classList.add('garment-preview-stage');
      stageEl = element;
      api.warnings = warnings;
      api.resolved = resolved;
      if (opt('motion')) motion = applyCostumeMotion(element, { selected: view.selected });
      applyZoom();
      renderToolbar();
      renderPanel();
      renderCaption(resolved);
      return warnings;
    });
  }

  function renderCaption(resolved) {
    if (!captionEl) return;
    captionEl.replaceChildren(el('strong', { textContent: resolved.outfit.name || 'Untitled costume' }), resolved.category || '');
  }

  function renderToolbar() {
    if (!hasToolbar) return;
    keepFocus(() => {
      const groups = [];
      const poseId = effectivePose();
      const current = getPoseSet(poseId);

      if (opt('views') && current) {
        groups.push(group('view', 'View', ...viewsOfPose(current.pose).map(p => {
          const avail = viewAvailability(p.id);
          const name = cap(p.view);
          return control(name, `view:${p.id}`, () => setView(p.id), {
            pressed: p.id === poseId,
            reason: avail.ok ? undefined : avail.reason,
            ariaLabel: avail.ok ? undefined : `${p.view} view: ${avail.reason}`,
          });
        })));
      }
      if (opt('states') && (view.outfit.states || []).length) {
        const active = view.state || view.outfit.states[0].id;
        groups.push(group('state', 'Costume state', ...view.outfit.states.map(s =>
          control(s.label, `state:${s.id}`, () => setState(s.id), { pressed: s.id === active }))));
      }
      if (opt('modes')) {
        groups.push(group('display', 'Display',
          control('Complete look', 'mode:composite', () => setMode('composite'), { pressed: view.mode === 'composite' }),
          control('Components', 'mode:layered', () => setMode('layered'), { pressed: view.mode === 'layered' })));
      }
      if (canZoom) {
        const atMin = view.zoom <= ZOOM_MIN, atMax = view.zoom >= ZOOM_MAX;
        groups.push(group('zoom', 'Zoom',
          control('−', 'zoom:out', () => zoomBy(-ZOOM_STEP), {
            reason: atMin ? 'Already at minimum zoom' : undefined, ariaLabel: 'Zoom out', extra: { title: 'Zoom out' } }),
          el('span', { className: 'gp-zoom-level', textContent: `${Math.round(view.zoom * 100)}%` }),
          control('+', 'zoom:in', () => zoomBy(ZOOM_STEP), {
            reason: atMax ? 'Already at maximum zoom' : undefined, ariaLabel: 'Zoom in', extra: { title: 'Zoom in' } }),
          control('Reset', 'zoom:reset', resetZoom, {
            reason: view.zoom === 1 && !view.panX && !view.panY ? 'Already at 100%' : undefined })));
      }
      groups.forEach(applyRoving);
      toolbar.replaceChildren(...groups);
    });
  }

  function renderPanel() {
    if (!hasPanel) return;
    keepFocus(() => {
      const comps = (api.resolved?.components || []).filter(c => !c.unknown);
      const composite = view.mode === 'composite';
      const nodes = [];

      if (opt('components')) {
        const list = el('ul', { className: 'gp-components' });
        for (const c of comps) {
          const id = `${uid}-${c.id}`;
          const reason = composite ? 'Complete look: switch to Components to select pieces'
            : c.hidden ? 'Hidden: show it to select' : undefined;
          const sel = control(c.name, `comp:${c.id}`, () => select(view.selected === c.id ? null : c.id),
            { pressed: view.selected === c.id, reason, extra: { className: 'gp-btn gp-component' } });
          const box = el('input', { type: 'checkbox', id, checked: !c.hidden });
          box.setAttribute('data-gp-key', `show:${c.id}`);
          if (composite) {
            box.setAttribute('aria-disabled', 'true');
            box.title = 'Complete look: switch to Components to show or hide pieces';
          }
          box.addEventListener('change', () => {
            if (box.getAttribute('aria-disabled') === 'true') { box.checked = !box.checked; return; }
            setHidden(c.id, !box.checked);
          });
          const show = el('label', { className: 'gp-toggle', htmlFor: id }, box, el('span', { textContent: 'Show' }));
          const li = el('li', { className: `gp-component-row${c.available ? '' : ' is-unavailable'}` }, sel, show);
          if (sel._reason) li.append(sel._reason);
          if (!c.available && !c.hidden) li.append(el('span', { className: 'gp-note', textContent: 'Not drawn for this view' }));
          list.append(li);
        }
        const head = el('p', { className: 'gp-heading', textContent: 'Components' });
        nodes.push(head, list);
        if (composite) nodes.push(el('p', { className: 'gp-note', textContent: 'Complete look: switch to Components to inspect or hide individual pieces.' }));
      }

      if (opt('details')) {
        const box = el('div', { className: 'gp-details' });
        const item = view.selected && getItem(view.selected);
        if (!item) {
          box.append(el('p', { className: 'gp-note', textContent: composite ? 'Showing the complete look.' : 'Select a component to see its materials and construction.' }));
        } else {
          const dl = el('dl');
          const row = (k, v) => v && dl.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
          row('Type', COMPONENT_CLASSES[classOf(item)]?.label);
          row('Materials', labelOf(getMaterial, item.materials));
          row('Colours', labelOf(getColour, item.colours));
          row('Construction', item.construction);
          if (isRigid(item)) row('Behaviour', 'Rigid: keeps its shape and does not move like fabric.');
          box.append(el('p', { className: 'gp-heading', textContent: item.name }), el('p', { className: 'gp-description', textContent: item.description }), dl);
        }
        nodes.push(box);
      }
      panel.replaceChildren(...nodes);
    });
  }

  // ── Zoom and pan ─────────────────────────────────────────
  const viewportSize = () => ({ w: viewport.clientWidth || 0, h: viewport.clientHeight || 0 });
  function applyZoom() {
    const p = clampPanTo(view.panX, view.panY, view.zoom, viewportSize());
    view.panX = p.panX; view.panY = p.panY;
    pan.style.transform = `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`;
    viewport.classList.toggle('is-zoomed', view.zoom > 1);
    if (canZoom) viewport.style.touchAction = touchActionFor(view.zoom);
  }
  function setZoomValue(z) {
    view.zoom = clampZoom(+z.toFixed(2));
    if (view.zoom === 1) { view.panX = 0; view.panY = 0; }
  }
  function zoomBy(delta) {
    const before = view.zoom;
    setZoomValue(view.zoom + delta);
    applyZoom(); renderToolbar();
    if (view.zoom !== before) say({ type: 'zoom', percent: Math.round(view.zoom * 100) });
  }
  function resetZoom() {
    const before = view.zoom;
    view.zoom = 1; view.panX = 0; view.panY = 0;
    applyZoom(); renderToolbar();
    if (before !== 1) say({ type: 'zoom', percent: 100 });
  }

  const onKey = e => {
    const k = e.key;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (k === '+' || k === '=') zoomBy(ZOOM_STEP);
    else if (k === '-' || k === '_') zoomBy(-ZOOM_STEP);
    else if (k === '0') resetZoom();
    else if (view.zoom > 1 && k.startsWith('Arrow')) {
      view.panX += k === 'ArrowLeft' ? PAN_STEP : k === 'ArrowRight' ? -PAN_STEP : 0;
      view.panY += k === 'ArrowUp' ? PAN_STEP : k === 'ArrowDown' ? -PAN_STEP : 0;
      applyZoom();
    } else return;
    e.preventDefault();
  };

  // ── Pointer input (Pointer Events only) ──────────────────
  let gesture = null;
  let activePointers = 0;
  let zoomAtStart = 1;

  function viewportBox() {
    const r = viewport.getBoundingClientRect();
    return { w: r.width || 0, h: r.height || 0, left: r.left || 0, top: r.top || 0 };
  }
  function applyGesture(s) {
    if (!canZoom) return;
    const zoomChanged = s.zoom !== view.zoom;
    view.zoom = s.zoom; view.panX = s.panX; view.panY = s.panY;
    viewport.classList.toggle('is-dragging', s.mode === 'pan' || s.mode === 'pinch');
    applyZoom();
    if (zoomChanged) renderToolbar();
  }
  function endDrag() {
    viewport.classList.remove('is-dragging');
    if (canZoom && view.zoom !== zoomAtStart) {
      zoomAtStart = view.zoom;
      say({ type: 'zoom', percent: Math.round(view.zoom * 100) });
    }
  }
  function handleTap(cx, cy) {
    if (!canSelect || view.mode !== 'layered' || !api.resolved || !stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const c = api.resolved.canvas;
    if (!rect.width || !rect.height || !c) return;
    const x = ((cx - rect.left) / rect.width) * c.width;
    const y = ((cy - rect.top) / rect.height) * c.height;
    const id = hitTest(api.resolved, x, y, { hidden: view.hidden });
    if (!id && !view.selected) return;
    select(id && id !== view.selected ? id : null);
  }
  const onDown = e => {
    if (e.pointerType === 'mouse' && e.button > 0) return;
    if (activePointers === 0) {
      gesture = createGesture({ zoom: view.zoom, panX: view.panX, panY: view.panY, viewport: viewportBox() });
      zoomAtStart = view.zoom;
    }
    activePointers++;
    try { viewport.setPointerCapture?.(e.pointerId); } catch { /* pointer already gone */ }
    applyGesture(gesture.down(e.pointerId, e.clientX, e.clientY, Date.now()));
  };
  const onMove = e => {
    if (!gesture || !activePointers) return;
    const s = gesture.move(e.pointerId, e.clientX, e.clientY);
    if ((s.mode === 'pan' || s.mode === 'pinch') && (view.zoom > 1 || s.mode === 'pinch') && e.cancelable) e.preventDefault();
    applyGesture(s);
  };
  function finish(e, cancelled) {
    if (!gesture || !activePointers) return;
    const s = cancelled ? gesture.cancel(e.pointerId) : gesture.up(e.pointerId, e.clientX, e.clientY, Date.now());
    activePointers = Math.max(0, activePointers - 1);
    applyGesture(s);
    if (activePointers === 0) { gesture = null; endDrag(); }
    if (s.tap) handleTap(s.tap.x, s.tap.y);
  }
  const onUp = e => finish(e, false);
  const onCancel = e => finish(e, true);
  const onLost = e => { if (gesture && activePointers) finish(e, true); };

  if (canZoom || canSelect) {
    if (canZoom) {
      viewport.tabIndex = 0;
      viewport.setAttribute('aria-label', 'Costume preview. Plus and minus zoom, arrow keys pan when zoomed, 0 resets.');
      listen(viewport, 'keydown', onKey);
      viewport.style.touchAction = touchActionFor(view.zoom);
    }
    listen(viewport, 'pointerdown', onDown);
    listen(viewport, 'pointermove', onMove);
    listen(viewport, 'pointerup', onUp);
    listen(viewport, 'pointercancel', onCancel);
    listen(viewport, 'lostpointercapture', onLost);
  }

  if (hasToolbar) {
    listen(toolbar, 'keydown', onToolbarKeydown);
    listen(toolbar, 'focusin', onToolbarFocusin);
  }
  listen(figure, 'keydown', e => {
    if (e.key === 'Escape' && view.selected) select(null);
  });

  // ── Public actions ───────────────────────────────────────
  function update(next) {
    if (next?.id !== view.outfit?.id) {
      view.hidden.clear(); view.selected = null; view.state = null; view.pose = options.pose || null;
    }
    view.outfit = next;
    return render();
  }
  function setView(poseId) {
    if (!getPoseSet(poseId) || !viewAvailability(poseId).ok) return false;
    view.pose = poseId; render();
    announce([announcementFor({ type: 'view', label: getPoseSet(poseId).label || poseId }), undrawnMessage()].filter(Boolean).join(' '));
    return true;
  }
  function setState(stateId) {
    const s = (view.outfit.states || []).find(x => x.id === stateId);
    if (!s) return false;
    view.state = stateId; view.pose = null; render();
    announce([announcementFor({ type: 'state', label: s.label }), undrawnMessage()].filter(Boolean).join(' '));
    return true;
  }
  function setMode(mode) {
    if (!['layered', 'composite'].includes(mode)) return false;
    // A complete look has no separate pieces to select
    if (mode === 'composite') view.selected = null;
    view.mode = mode; render();
    say({ type: 'mode', composite: mode === 'composite' });
    return true;
  }
  function select(itemId) {
    const prev = view.selected;
    view.selected = itemId && !view.hidden.has(itemId) ? itemId : null;
    render();
    if (view.selected) {
      const item = getItem(view.selected);
      const comp = (api.resolved?.components || []).find(c => c.id === view.selected);
      const msg = announcementFor({ type: 'select', name: item?.name || comp?.name || view.selected,
        className: COMPONENT_CLASSES[item && classOf(item)]?.label });
      announce(comp && !comp.available ? `${msg} ${announcementFor({ type: 'undrawn', names: [comp.name] })}` : msg);
    } else if (prev) say({ type: 'clear' });
  }
  function setHidden(itemId, isHidden) {
    if (isHidden) { view.hidden.add(itemId); if (view.selected === itemId) view.selected = null; }
    else view.hidden.delete(itemId);
    render();
    const comp = (api.resolved?.components || []).find(c => c.id === itemId);
    const name = comp?.name || getItem(itemId)?.name || itemId;
    const msg = announcementFor({ type: 'visibility', name, hidden: Boolean(isHidden) });
    announce(!isHidden && comp && !comp.available ? `${msg} ${announcementFor({ type: 'undrawn', names: [name] })}` : msg);
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    motion?.destroy(); motion = null;
    while (disposers.length) disposers.pop()();
    figure.classList.remove('gp-reduced');
    viewport.classList.remove('is-dragging');
    live.textContent = '';
    gesture = null; activePointers = 0;
  }

  render();
  return api;
}

/** Resolve without rendering (for callers that only need component data). */
export const describePreview = (outfit, opts) => resolveOutfit(outfit, opts);
