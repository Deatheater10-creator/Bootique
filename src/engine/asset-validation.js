/**
 * KIROWEEN — Asset manifest validation
 *
 * validateManifest() checks every manifest entry's structure, pose sets,
 * anchors, templates, image parts and credit metadata. Pass `fileExists`
 * (a function taking a public URL path such as '/assets/garments/x.webp')
 * to also check that declared image files are present; tests do this with
 * the real filesystem.
 *
 * Pure: no DOM, no filesystem access of its own.
 */

import {
  assetManifest, ASSET_SOURCES, ASSET_CATEGORIES, RENDER_MODES, BASE_MODEL_ID,
} from '../data/manifest.js';
import { getPoseSet, isPoseReady } from '../data/poses.js';
import { TEMPLATES } from './placeholders.js';
import { BANDS } from './renderer.js';

const OWNERSHIP = ['original', 'licensed', 'public-domain'];
const IMAGE_EXT = /\.(webp|png)$/i;
const isNum = n => typeof n === 'number' && Number.isFinite(n);

function checkTransform(t, pose, tag, errors) {
  if (!t) return;
  if (!pose?.anchors?.[t.anchor]) errors.push(`${tag}: transform anchor "${t.anchor}" is not an anchor of pose "${pose?.id}"`);
  for (const k of ['dx', 'dy', 'rotate', 'scale']) {
    if (t[k] !== undefined && !isNum(t[k])) errors.push(`${tag}: transform.${k} must be a number`);
  }
  if (t.scale !== undefined && t.scale <= 0) errors.push(`${tag}: transform.scale must be positive`);
}

function checkParts(parts, pose, tag, errors, fileExists, { composite }) {
  if (!Array.isArray(parts) || !parts.length) { errors.push(`${tag}: image source needs parts`); return; }
  const ids = new Set();
  parts.forEach((p, i) => {
    const pt = `${tag} part ${p?.id ?? i}`;
    if (typeof p?.id !== 'string' || !p.id) errors.push(`${pt}: missing id`);
    else if (ids.has(p.id)) errors.push(`${pt}: duplicate part id`);
    ids.add(p?.id);
    if (!BANDS.includes(p?.band)) errors.push(`${pt}: unknown band "${p?.band}"`);
    if (typeof p?.src !== 'string' || !p.src) { errors.push(`${pt}: missing src`); return; }
    if (/^[a-z]+:\/\//i.test(p.src) || p.src.startsWith('//')) errors.push(`${pt}: src must be a local path, not "${p.src}"`);
    else if (!p.src.startsWith('/assets/')) errors.push(`${pt}: src must live under /assets/`);
    if (!IMAGE_EXT.test(p.src)) errors.push(`${pt}: src must be .webp or .png`);
    if (typeof p.alt !== 'string') errors.push(`${pt}: alt text must be a string (use "" for decorative layers)`);
    else if (composite && !p.alt.trim()) errors.push(`${pt}: composite images need descriptive alt text`);
    if (p.opacity !== undefined && !(isNum(p.opacity) && p.opacity >= 0 && p.opacity <= 1)) errors.push(`${pt}: opacity must be between 0 and 1`);
    if (p.anchor && !pose?.anchors?.[p.anchor]) errors.push(`${pt}: anchor "${p.anchor}" is not an anchor of pose "${pose?.id}"`);
    checkTransform(p.transform, pose, pt, errors);
    if (fileExists && !fileExists(p.src)) errors.push(`${pt}: file "${p.src}" does not exist`);
  });
}

/** Checks shared by an entry and each of its pose variants. */
function checkDrawing(d, poseId, tag, errors, fileExists, entry) {
  const pose = getPoseSet(poseId);
  if (!pose) { errors.push(`${tag}: unknown pose set "${poseId}"`); return; }
  if (!isPoseReady(poseId)) errors.push(`${tag}: pose set "${poseId}" is planned and has no model to draw against`);
  const source = d.source || entry.source;
  if (source === 'procedural' && !TEMPLATES[d.template]) errors.push(`${tag}: unknown template "${d.template}"`);
  if (source === 'image') {
    checkParts(d.parts, pose, tag, errors, fileExists, { composite: entry.renderMode === 'composite' });
    const fb = d.fallback || entry.fallback;
    if (!fb?.template || !TEMPLATES[fb.template]) errors.push(`${tag}: image assets need a fallback template`);
  }
  checkTransform(d.transform, pose, tag, errors);
}

/**
 * Validate manifest entries.
 * @param {{ manifest?: Record<string, object>, fileExists?: (src: string) => boolean }} [opts]
 * @returns {{ valid: boolean, errors: string[], warnings: string[] }}
 */
export function validateManifest({ manifest = assetManifest, fileExists } = {}) {
  const errors = [], warnings = [];
  for (const [key, a] of Object.entries(manifest)) {
    const tag = `asset "${key}"`;
    if (!a || typeof a !== 'object') { errors.push(`${tag}: entry must be an object`); continue; }
    if (a.id !== key) errors.push(`${tag}: id "${a.id}" does not match its key`);
    if (!ASSET_CATEGORIES.includes(a.category)) errors.push(`${tag}: unknown category "${a.category}"`);
    else if (!key.startsWith(`${a.category}/`)) errors.push(`${tag}: key must start with its category "${a.category}/"`);
    if (!ASSET_SOURCES.includes(a.source)) errors.push(`${tag}: unknown source "${a.source}"`);
    if (!RENDER_MODES.includes(a.renderMode)) errors.push(`${tag}: unknown renderMode "${a.renderMode}"`);
    if (a.renderMode === 'composite') {
      if (a.source !== 'image') errors.push(`${tag}: composite assets must be images`);
      if (a.category !== 'looks') errors.push(`${tag}: composite assets belong in "looks/"`);
      if (typeof a.alt !== 'string' || !a.alt.trim()) errors.push(`${tag}: composite assets need alt text`);
    }
    if (a.baseModel !== BASE_MODEL_ID) warnings.push(`${tag}: base model "${a.baseModel}" is not ${BASE_MODEL_ID}`);
    const pose = getPoseSet(a.poseSet);
    if (pose && (a.pose !== pose.pose || a.view !== pose.view)) errors.push(`${tag}: pose/view "${a.pose}/${a.view}" do not match pose set "${a.poseSet}"`);

    const c = a.credit;
    if (!c || typeof c !== 'object') errors.push(`${tag}: missing credit metadata`);
    else {
      if (!OWNERSHIP.includes(c.ownership)) errors.push(`${tag}: credit.ownership must be one of ${OWNERSHIP.join(', ')}`);
      if (typeof c.licence !== 'string' || !c.licence) errors.push(`${tag}: credit.licence is required`);
      if (c.ownership !== 'original' && (!c.author || !c.source)) errors.push(`${tag}: non-original assets need credit.author and credit.source`);
    }
    if (a.file !== undefined && (typeof a.file !== 'string' || !a.file.startsWith('/assets/'))) warnings.push(`${tag}: planned file path should live under /assets/`);

    checkDrawing(a, a.poseSet, tag, errors, fileExists, a);
    for (const [poseId, v] of Object.entries(a.poses || {})) {
      if (poseId === a.poseSet) errors.push(`${tag}: pose variant "${poseId}" repeats the main pose set`);
      checkDrawing(v || {}, poseId, `${tag} pose "${poseId}"`, errors, fileExists, a);
    }
  }
  return { valid: errors.length === 0, errors, warnings };
}
