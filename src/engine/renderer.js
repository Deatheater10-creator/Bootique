/**
 * KIROWEEN — Costume renderer (hybrid compositor)
 *
 * Pipeline (public API unchanged; options are additive)
 *   resolveOutfit(outfit, opts)     pure: catalogue lookup → ordered layers
 *   renderOutfitMarkup(r, prefix)   pure: layers → HTML string
 *   layerMarkup(layer, uid)         pure: one layer → HTML string
 *   describeOutfit(r)               pure: accessible description
 *   renderOutfit(outfit, el, opts)  DOM: build the stage, wire image fallbacks
 *
 * Options (resolveOutfit / renderOutfit)
 *   pose     pose set id (data/poses.js); default: the outfit's pose, else
 *            standing-front. Every layer comes from the same pose set; items
 *            without a drawing for it become labelled outlines.
 *   state    outfit state id (outfit.states), e.g. 'sacrificed'
 *   mode     'layered'   one element per component, independently
 *                        selectable and hideable (default)
 *            'composite' the complete look as one element: the outfit's
 *                        composite image when it has one, otherwise all
 *                        layers flattened into a single SVG
 *   hidden   item ids to leave out (layered mode only)
 *
 * Every layer covers the pose's full canvas, so procedural SVG and raster
 * art mix freely. Rigid parts (structures, props, crowns) are flagged
 * data-rigid and never get a fabric animation.
 */

import {
  getItem, getTheme, slotOf, classOf, isRigid, applyOutfitState, outfitRefs, outfitCategory,
} from '../data/catalogue.js';
import { getAsset, assetForPose, DEFAULT_BASE_MODEL, CANVAS } from '../data/manifest.js';
import { getPoseSet, DEFAULT_POSE_SET } from '../data/poses.js';
import { getColour } from '../data/colours.js';
import { getMaterial } from '../data/materials.js';
import { buildTemplate } from './placeholders.js';
import { evaluateMarkers } from './silhouette.js';
import { createPainter, lighten, darken, mix, stitchColour } from './paint.js';

/** Back to front. "back" sits behind the body (wings, inner cape panels). */
export const BANDS = ['back', 'base', 'main', 'overlay', 'secondary', 'outerwear', 'structure', 'accessories', 'effects'];
export const RENDER_MODES = ['layered', 'composite'];

const MANNEQUIN_TONE  = '#b6a6c8';
const FALLBACK_COLOUR = '#8a72a8';
const VOID            = '#0b0710';
const MATTE           = { id: 'matte', label: 'Matte', finish: 'matte', drape: 'soft', thickness: 0.3 };
const DRAPE_FOLD      = { fluid: 1, soft: 0.8, structured: 0.45, rigid: 0 };

/** Where fabric motion pivots, per slot (pose anchor names). */
const MOTION_ANCHOR = {
  main: 'waist', overskirt: 'waist', bodice: 'bust', outerwear: 'neck', back: 'bust',
  face: 'eyes', head: 'crown', neck: 'neck', hands: 'handR', held: 'handR', effect: 'floor',
};

let renderCount = 0;

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ═══════════════════════════════════════════════════════════
//  RESOLVE (pure)
// ═══════════════════════════════════════════════════════════

function missingLayer(slot, label, itemId, canvas) {
  const [p] = buildTemplate('missing', { slot, label, canvas });
  return {
    itemId, name: label, slot, cls: null, rigid: false, band: p.band, order: p.order, kind: 'svg',
    shapes: p.shapes, colours: [FALLBACK_COLOUR], material: MATTE, animation: null, missing: true,
  };
}

function hexColours(ids, warnings, who) {
  const out = (ids || []).map(id => {
    const c = getColour(id);
    if (!c) warnings.push(`${who}: unknown colour "${id}", using fallback`);
    return c ? c.hex : FALLBACK_COLOUR;
  });
  return out.length ? out : [FALLBACK_COLOUR];
}

/** Turn a manifest transform into pose-space numbers, or null. */
function placeTransform(t, pose, warnings, who) {
  if (!t) return null;
  const a = pose.anchors?.[t.anchor];
  if (!a) { warnings.push(`${who}: anchor "${t.anchor}" does not exist in pose "${pose.id}"`); return null; }
  return { anchor: t.anchor, x: a.x, y: a.y, dx: t.dx || 0, dy: t.dy || 0, rotate: t.rotate || 0, scale: t.scale ?? 1 };
}

/** Normalized anchor as a CSS transform-origin string. */
function originOf(pose, anchorName) {
  const a = pose.anchors?.[anchorName];
  if (!a) return '50% 50%';
  return `${+(100 * a.x / pose.canvas.width).toFixed(2)}% ${+(100 * a.y / pose.canvas.height).toFixed(2)}%`;
}

/**
 * Turn an outfit record into an ordered list of render layers.
 * Never throws for bad data: problems become warnings plus visible
 * "missing" outline layers.
 * @param {object} outfit
 * @param {{ pose?: string, state?: string, mode?: 'layered'|'composite', hidden?: string[]|Set<string> }} [opts]
 * @returns {{ outfit, theme, category: string, pose: string, canvas: {width:number,height:number},
 *   mode: string, composite: boolean, layers: object[], components: object[], warnings: string[] }}
 */
export function resolveOutfit(outfit, opts = {}) {
  const warnings = [];
  const o = applyOutfitState(outfit || {}, opts.state);
  if (opts.state && !o.activeState) warnings.push(`Unknown outfit state "${opts.state}"`);
  const theme = getTheme(o.themeId) || null;
  if (o.themeId && !theme) warnings.push(`Unknown theme "${o.themeId}"`);

  // Internal/test seams (absent in normal use, so behaviour is unchanged):
  //   opts.poseSet  candidate pose record used instead of getPoseSet(id) when its id matches
  //   opts.assetFor (asset, poseId) => drawing | null, used instead of assetForPose
  // They let poseReadiness evaluate a pose before its record is switched to ready.
  const lookupPose = id => (opts.poseSet && opts.poseSet.id === id ? opts.poseSet : getPoseSet(id));
  const assetFor = typeof opts.assetFor === 'function' ? opts.assetFor : assetForPose;

  let poseId = opts.pose || o.pose || DEFAULT_POSE_SET;
  if (!lookupPose(poseId)) { warnings.push(`Unknown pose set "${poseId}", using ${DEFAULT_POSE_SET}`); poseId = DEFAULT_POSE_SET; }
  const pose = lookupPose(poseId);
  const canvas = { ...pose.canvas };

  let mode = opts.mode || 'layered';
  if (!RENDER_MODES.includes(mode)) { warnings.push(`Unknown render mode "${mode}", using layered`); mode = 'layered'; }
  const hidden = new Set(mode === 'layered' ? [...(opts.hidden || [])] : []);

  const entries = outfitRefs(o).map(({ ref, list }) => ({ ref, list, item: getItem(ref.id) }));
  const main = entries.find(e => e.item && slotOf(e.item) === 'main')?.item;
  const layers = [];
  const components = [];
  const result = extra => ({ outfit: o, theme, category: outfitCategory(o), pose: poseId, canvas, mode,
    composite: mode === 'composite', layers, components, warnings, ...extra });

  // A planned pose has no model: say so instead of drawing misaligned art
  if (pose.status !== 'ready') {
    warnings.push(`Pose set "${poseId}" is planned but has no model yet`);
    layers.push({ ...missingLayer('base', `${pose.label}: not drawn yet`, 'base-model', canvas), z: 1, key: 'pose:0' });
    for (const { ref, item } of entries) components.push({ id: ref.id, name: item?.name || ref.id, available: false, hidden: false });
    return result({});
  }

  // Complete-look image, when the outfit has one for this pose
  if (mode === 'composite' && o.compositeAsset && !opts.ignoreCompositeAsset) {
    const v = assetFor(getAsset(o.compositeAsset), poseId);
    if (v?.renderMode === 'composite' && v.source === 'image' && (v.parts || []).length) {
      const p = v.parts[0];
      layers.push({ itemId: 'composite', name: o.name || 'Costume', slot: 'base', cls: null, rigid: true,
        band: 'base', order: 0, kind: 'image', src: p.src, alt: p.alt || v.alt || '', opacity: p.opacity,
        animation: null, composite: true, z: 1, key: 'composite:0' });
      for (const { ref, item } of entries) components.push({ id: ref.id, name: item?.name || ref.id, available: true, hidden: false });
      return result({ compositeImage: true });
    }
    if (o.compositeAsset) warnings.push(`Composite asset "${o.compositeAsset}" has no image for pose "${poseId}"; flattening layers instead`);
  }

  const addAsset = (source, asset) => {
    const { itemId, name, slot } = source;
    if (!asset) {
      warnings.push(`${itemId}: asset "${source.assetId}" is not in the manifest`);
      layers.push(missingLayer(slot, name, itemId, canvas));
      return false;
    }
    const v = assetFor(asset, poseId);
    if (!v) {
      warnings.push(`${itemId}: no drawing for pose "${poseId}"`);
      layers.push(missingLayer(slot, `${name} (not drawn for this pose)`, itemId, canvas));
      return false;
    }
    const placed = placeTransform(v.transform, pose, warnings, itemId);
    const base = {
      ...source, assetId: asset.id, pose: poseId, canvas, transform: placed,
      origin: originOf(pose, placed?.anchor || MOTION_ANCHOR[slot] || 'neck'),
    };

    if (v.source === 'image') {
      (v.parts || []).forEach((p, i) => layers.push({
        ...base, key: `${itemId}:${p.id || i}`, band: p.band, order: i, kind: 'image', src: p.src,
        alt: p.alt || '', opacity: p.opacity,
        transform: placeTransform(p.transform || (p.anchor && { anchor: p.anchor }), pose, warnings, itemId) || placed,
        fallback: { template: v.fallback?.template || v.template, params: v.fallback?.params || v.params || {}, band: p.band },
      }));
      if (!(v.parts || []).length) {
        warnings.push(`${itemId}: image asset "${asset.id}" has no parts`);
        layers.push(missingLayer(slot, name, itemId, canvas));
        return false;
      }
      return true;
    }

    const parts = buildTemplate(v.template, v.params);
    if (!parts) {
      warnings.push(`${itemId}: unknown placeholder template "${v.template}"`);
      layers.push(missingLayer(slot, name, itemId, canvas));
      return false;
    }
    parts.forEach((p, i) => {
      let { band, order } = p;
      // Footwear sits under a gown hem, but over legwear tucked into it.
      if (slot === 'footwear') ({ band, order } = main?.footwearOver ? { band: 'secondary', order: -1 } : { band: 'main', order: 0 });
      layers.push({ ...base, key: `${itemId}:${i}`, band, order, kind: 'svg', shapes: p.shapes });
    });
    return true;
  };

  // Base model first
  addAsset({ itemId: 'base-model', name: 'Mannequin', slot: 'base', cls: null, rigid: false,
    colours: [MANNEQUIN_TONE], material: MATTE, animation: null, assetId: DEFAULT_BASE_MODEL }, getAsset(DEFAULT_BASE_MODEL));

  for (const { ref, list, item } of entries) {
    if (!item) {
      warnings.push(`Unknown catalogue item "${ref.id}"`);
      layers.push(missingLayer('main', `Unknown: ${ref.id}`, ref.id, canvas));
      components.push({ id: ref.id, name: ref.id, list, available: false, hidden: false, unknown: true });
      continue;
    }
    const rigid = isRigid(item);
    const comp = { id: item.id, name: item.name, list, slot: slotOf(item), cls: classOf(item), rigid,
      hidden: hidden.has(item.id), available: true };
    components.push(comp);
    if (comp.hidden) continue;
    comp.available = addAsset({
      itemId: item.id, name: item.name, slot: slotOf(item), cls: classOf(item), rigid,
      colours: hexColours(ref.colours?.length ? ref.colours : item.colours, warnings, item.id),
      material: getMaterial(item.materials[0]) || MATTE,
      animation: rigid ? null : item.animation, assetId: item.asset,
    }, getAsset(item.asset));
  }

  // Stable sort: band, then order within band, then outfit order
  layers.forEach((l, i) => { l.seq = i; if (!l.key) l.key = `${l.itemId}:m${i}`; });
  layers.sort((a, b) => (BANDS.indexOf(a.band) - BANDS.indexOf(b.band)) || (a.order - b.order) || (a.seq - b.seq));
  layers.forEach((l, i) => { l.z = i + 1; });

  let markers = [];
  try {
    markers = evaluateMarkers(o.silhouetteMarkers, layers, pose, { hidden });
    for (const m of markers) {
      if (!m.ok && !m.skipped) warnings.push(`Silhouette marker "${m.id}" missing: ${m.label} (${m.detail})`);
    }
  } catch (e) {
    markers = [];
  }

  return result({ markers });
}

// ═══════════════════════════════════════════════════════════
//  MARKUP (pure)
// ═══════════════════════════════════════════════════════════

function colourOf(key, layer) {
  if (key.startsWith('#')) return key;
  const [name, mod] = key.split('-');
  const c = layer.colours;
  const hex = { c1: c[0], c2: c[1] ?? c[0], c3: c[2] ?? c[1] ?? c[0], base: MANNEQUIN_TONE, void: VOID }[name] ?? FALLBACK_COLOUR;
  if (mod === 'dark')  return darken(hex, 0.3);
  if (mod === 'light') return lighten(hex, 0.32);
  return hex;
}

const opAttr = op => (op != null ? ` opacity="${op}"` : '');

/** Construction details: seams, folds and hems. */
function detailMarkup(s, layer) {
  const d = esc(s.d);
  const on = colourOf(s.on || 'c1', layer);
  const mat = layer.material || MATTE;
  // Closures (buttons, buckles, lacing, cord) are hard hardware: flat colour
  // only, never fabric shading, texture or folds, and drawn on rigid builds too.
  if (s.kind === 'closure') {
    if (s.stroke) {
      return `<path d="${d}" fill="none" stroke="${colourOf(s.stroke, layer)}" stroke-width="${s.width || 1.6}" stroke-linecap="round" stroke-linejoin="round"${opAttr(s.opacity)}/>`;
    }
    const hex = colourOf(s.fill || 'c3', layer);
    return `<path d="${d}" fill="${hex}" stroke="${darken(hex, 0.45)}" stroke-width="0.8" stroke-linejoin="round" stroke-opacity="0.7"${opAttr(s.opacity)}/>`
      + `<path d="${d}" fill="none" stroke="${lighten(hex, 0.5)}" stroke-width="0.6" stroke-linecap="round" transform="translate(-0.6 -0.6)" opacity="0.45"/>`;
  }
  if (s.kind === 'seam') {
    return `<path d="${d}" fill="none" stroke="${stitchColour(on)}" stroke-width="0.9" stroke-dasharray="2.6 2" stroke-linecap="round" opacity="0.85"/>`;
  }
  if (s.kind === 'fold') {
    const k = (s.strength ?? 1) * (DRAPE_FOLD[mat.drape] ?? 0.8);
    const style = mat.foldStyle || 'soft';
    if (!k || style === 'none') return '';
    const line = (stroke, w, op, dx = 0) =>
      `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"${dx ? ` transform="translate(${dx} 0)"` : ''} opacity="${+(op * k).toFixed(2)}"/>`;
    // Each material family catches light differently on a fold
    if (style === 'velvet') return line(darken(on, 0.6), 7, 0.34) + line(mix(lighten(on, 0.45), '#a49ab4', 0.35), 2.4, 0.42, 3.4);
    if (style === 'specular') return line(darken(on, 0.4), 4.5, 0.24) + line(lighten(on, 0.6), 1, 0.6, 1.8);
    if (style === 'hard') return line(darken(on, 0.45), 3.5, 0.3) + line('#ffffff', 0.9, 0.55, 1.4);
    if (style === 'creased') return line(darken(on, 0.55), 1.6, 0.5) + line(lighten(on, 0.35), 0.7, 0.35, 1);
    return line(darken(on, 0.45), 4.5, 0.24) + line(lighten(on, 0.25), 1.1, 0.2, 1.8);
  }
  if (s.kind === 'hem') {
    const t = mat.thickness ?? 0.3;
    return `<path d="${d}" fill="none" stroke="${darken(on, 0.45)}" stroke-width="${+(1.2 + t * 3.5).toFixed(2)}" stroke-linecap="round" opacity="0.55"/>`
      + `<path d="${d}" fill="none" stroke="${lighten(on, 0.28)}" stroke-width="0.7" stroke-linecap="round" transform="translate(0 -1)" opacity="0.5"/>`;
  }
  return '';
}

function shapeMarkup(s, layer, painter) {
  if (s.text) {
    return `<text x="${s.x}" y="${s.y}" font-size="${s.size || 11}" fill="${esc(s.fill || '#fff')}" text-anchor="middle" dominant-baseline="middle" font-family="DM Sans, system-ui, sans-serif">${esc(s.text)}</text>`;
  }
  if (s.kind) return detailMarkup(s, layer);
  const d = esc(s.d);
  if (s.stroke) {
    const dash = s.dash ? ` stroke-dasharray="${esc(s.dash)}"` : '';
    return `<path d="${d}" fill="none" stroke="${colourOf(s.stroke, layer)}" stroke-width="${s.width || 2}" stroke-linecap="${s.cap || 'round'}" stroke-linejoin="round"${dash}${opAttr(s.opacity)}/>`;
  }
  const hex = colourOf(s.fill || 'c1', layer);
  if (!s.fabric) return `<path d="${d}" fill="${hex}"${opAttr(s.opacity)}/>`;

  const mat = (s.material && getMaterial(s.material)) || layer.material || MATTE;
  // Sheer fabrics are translucent; everything else is opaque unless a
  // shape asks otherwise (e.g. a veil).
  const op = s.opacity ?? (mat.finish === 'sheer' ? 0.72 : 1);
  const tex = mat.texture === 'lace' ? painter.laceCutwork(hex) : painter.texture(hex, mat);
  let out = `<path d="${d}" fill="${painter.fabric(hex, mat, s.light)}" fill-opacity="${op}"/>`;
  if (tex) out += `<path d="${d}" fill="${tex}" opacity="${+((mat.texture === 'lace' ? 0.8 : 0.5) * op).toFixed(2)}"/>`;
  // Velvet pile catches light on the silhouette edge
  if (mat.rim) {
    out += `<path d="${d}" fill="none" clip-path="${painter.clip(s.d)}" stroke="${mix(lighten(hex, 0.5), '#b0a6c0', 0.4)}" stroke-width="5" opacity="${+(0.32 * op).toFixed(2)}"/>`;
  }
  // Edge depth: a darker band just inside the cut edge reads as thickness
  const t = mat.thickness ?? 0.3;
  if (t > 0.15 && mat.finish !== 'sheer') {
    out += `<path d="${d}" fill="none" clip-path="${painter.clip(s.d)}" stroke="${darken(hex, 0.5)}" stroke-width="${+(1.5 + t * 5).toFixed(2)}" opacity="${+(0.3 * op).toFixed(2)}"/>`;
  }
  out += `<path d="${d}" fill="none" stroke="${darken(hex, 0.55)}" stroke-width="0.7" opacity="${+(0.55 * op).toFixed(2)}"/>`;
  return out;
}

const transformAttr = t => (t
  ? `translate(${t.x} ${t.y}) rotate(${t.rotate}) scale(${t.scale}) translate(${t.dx} ${t.dy})`
  : '');

function attrs(layer) {
  return `class="costume-layer" data-item="${esc(layer.itemId)}" data-slot="${esc(layer.slot)}" data-band="${esc(layer.band)}"`
    + ` data-class="${esc(layer.cls || '')}" data-animation="${esc(layer.animation || '')}" data-rigid="${layer.rigid ? 'true' : 'false'}"`
    + `${layer.missing ? ' data-missing="true"' : ''} style="z-index:${layer.z};transform-origin:${esc(layer.origin || '50% 50%')}"`;
}

function shapesMarkup(layer, shapes, painter) {
  const body = shapes.map(s => shapeMarkup(s, layer, painter)).join('');
  return layer.transform ? `<g transform="${transformAttr(layer.transform)}">${body}</g>` : body;
}

function svgMarkup(layer, shapes, uid) {
  const painter = createPainter(uid);
  const body = shapesMarkup(layer, shapes, painter);
  const { width, height } = layer.canvas || CANVAS;
  return `<svg ${attrs(layer)} viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><defs>${painter.defs()}</defs>${body}</svg>`;
}

/** One layer as markup. Image layers become <img>; everything else SVG. */
export function layerMarkup(layer, uid) {
  if (layer.kind === 'image') {
    const t = layer.transform;
    const extra = [
      layer.opacity != null ? `opacity:${layer.opacity}` : '',
      t ? `transform:rotate(${t.rotate}deg) scale(${t.scale})` : '',
    ].filter(Boolean).join(';');
    const html = `<img ${attrs(layer)} data-layer-key="${esc(layer.key)}" src="${esc(layer.src)}" alt="${esc(layer.composite ? layer.alt : '')}"`
      + `${layer.composite ? '' : ' aria-hidden="true"'} draggable="false" decoding="async" loading="lazy">`;
    return extra ? html.replace(/style="([^"]*)"/, (m, s) => `style="${s};${extra}"`) : html;
  }
  return svgMarkup(layer, layer.shapes, uid);
}

/** Every layer flattened into one SVG (composite mode without an image). */
function flatCompositeMarkup(resolved, prefix) {
  const painter = createPainter(`${prefix}-c`);
  const { width, height } = resolved.canvas || CANVAS;
  const body = resolved.layers.map(l => {
    if (l.kind === 'image') return `<image href="${esc(l.src)}" x="0" y="0" width="${width}" height="${height}"${opAttr(l.opacity)}/>`;
    return `<g data-item="${esc(l.itemId)}">${shapesMarkup(l, l.shapes, painter)}</g>`;
  }).join('');
  const layer = { itemId: 'composite', slot: 'base', band: 'base', cls: '', animation: null, rigid: true, z: 1, origin: '50% 50%' };
  return `<svg ${attrs(layer)} data-composite="true" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><defs>${painter.defs()}</defs>${body}</svg>`;
}

/** Whole resolved outfit as markup (layers only, no stage wrapper). */
export function renderOutfitMarkup(resolved, prefix = `kw${++renderCount}`) {
  if (resolved.mode === 'composite' && !resolved.compositeImage) return flatCompositeMarkup(resolved, prefix);
  return resolved.layers.map((l, i) => layerMarkup(l, `${prefix}-${i}`)).join('');
}

/** Short accessible description for the stage's aria-label. */
export function describeOutfit(resolved) {
  const names = [...new Set(resolved.layers.filter(l => l.itemId !== 'base-model' && !l.missing && !l.composite).map(l => l.name))];
  const title = resolved.outfit.name || 'Costume';
  const cat = resolved.theme ? `, ${resolved.theme.name} theme` : resolved.category ? `, ${resolved.category} concept` : '';
  const state = resolved.outfit.activeState
    ? `, ${(resolved.outfit.states || []).find(s => s.id === resolved.outfit.activeState)?.label || resolved.outfit.activeState} state` : '';
  return names.length ? `${title}${cat}${state}. Wearing ${names.join(', ')}.` : `${title}${cat}${state}.`;
}

// ═══════════════════════════════════════════════════════════
//  DOM
// ═══════════════════════════════════════════════════════════

/**
 * Decide what replaces a failed image: the procedural fallback part matching the
 * layer's band, else a labelled outline. Pure; never throws. Test-only export.
 */
export function resolveBrokenImage(layer) {
  let parts = null;
  try {
    const fb = layer?.fallback;
    parts = fb?.template ? buildTemplate(fb.template, fb.params) : null;
    const band = fb?.band ?? layer?.band;
    const p = Array.isArray(parts) && parts.length ? (parts.find(x => x.band === band) || parts[0]) : null;
    if (p && Array.isArray(p.shapes) && p.shapes.length) return { shapes: p.shapes, missing: false };
  } catch { /* fall through to the outline */ }
  const [o] = buildTemplate('missing', { slot: layer?.slot, label: layer?.name, canvas: layer?.canvas });
  return { shapes: o.shapes, missing: true };
}

/** Swap a failed image layer for its procedural fallback (or an outline). */
function replaceBrokenImage(img, layer, prefix) {
  const { shapes, missing } = resolveBrokenImage(layer);
  img.outerHTML = svgMarkup({ ...layer, missing }, shapes, `${prefix}-fb`);
  console.warn(`[kiroween] Image "${layer?.src}" failed to load; showing ${missing ? 'an outline' : 'placeholder art'} for ${layer?.itemId}.`);
}
function stageBackground(resolved) {
  if (resolved.theme) {
    const { from, to } = resolved.theme.identity;
    return `radial-gradient(ellipse 70% 60% at 50% 38%, ${lighten(from, 0.1)} 0%, ${from} 45%, ${to} 100%)`;
  }
  const lead = getColour(resolved.outfit.colourPalette?.[0])?.hex;
  const from = lead ? darken(lead, 0.72) : '#1e0d38';
  return `radial-gradient(ellipse 70% 60% at 50% 38%, ${lighten(from, 0.12)} 0%, ${from} 50%, ${darken(from, 0.4)} 100%)`;
}

/**
 * Render an outfit into a stage element.
 * @param {object} outfit  outfit record (see data/outfits.js)
 * @param {HTMLElement} [container] stage replaces this element's children
 * @param {{ background?: boolean, pose?: string, state?: string, mode?: string,
 *           hidden?: string[], selected?: string }} [opts]
 * @returns {{ element: HTMLElement, resolved: object, warnings: string[] }}
 */
export function renderOutfit(outfit, container, opts = {}) {
  const { background = true, selected = null } = opts;
  let resolved = resolveOutfit(outfit, opts);
  const prefix = `kw${++renderCount}`;
  const stage = document.createElement('div');
  stage.className = 'costume-stage';
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', describeOutfit(resolved));
  stage.dataset.pose = resolved.pose;
  stage.dataset.mode = resolved.mode;
  stage.style.aspectRatio = `${resolved.canvas.width} / ${resolved.canvas.height}`;
  if (resolved.theme) stage.dataset.theme = resolved.theme.id;
  if (background) stage.style.background = stageBackground(resolved);
  stage.innerHTML = renderOutfitMarkup(resolved, prefix);

  const markSelected = () => {
    stage.querySelectorAll('.costume-layer.is-selected').forEach(n => n.classList.remove('is-selected'));
    if (selected) stage.querySelectorAll(`.costume-layer[data-item="${CSS.escape(selected)}"]`).forEach(n => n.classList.add('is-selected'));
    stage.toggleAttribute('data-has-selection', Boolean(selected) && resolved.mode === 'layered');
  };

  const byKey = new Map(resolved.layers.map(l => [l.key, l]));
  stage.querySelectorAll('img.costume-layer').forEach(img => {
    img.addEventListener('error', () => {
      const layer = byKey.get(img.dataset.layerKey);
      if (layer?.composite) {
        // Complete-look image failed: show the flattened procedural look
        console.warn(`[kiroween] Composite image "${layer.src}" failed to load; flattening layers instead.`);
        resolved = resolveOutfit(outfit, { ...opts, ignoreCompositeAsset: true });
        stage.innerHTML = renderOutfitMarkup(resolved, `${prefix}-fb`);
      } else {
        replaceBrokenImage(img, layer, prefix);
      }
      markSelected();
    }, { once: true });
  });
  markSelected();

  if (resolved.warnings.length) console.warn('[kiroween] Costume rendered with problems:', resolved.warnings);
  if (container) container.replaceChildren(stage);
  return { element: stage, resolved, warnings: resolved.warnings };
}
