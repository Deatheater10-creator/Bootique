import test from 'node:test';
import assert from 'node:assert/strict';

import { assetForPose } from '../src/data/manifest.js';
import { poseReadiness } from '../src/engine/pose-readiness.js';
import { POSE_SETS, STANDING_BACK_ANCHORS, STANDING_BACK_CONTACTS } from '../src/data/poses.js';
import { buildTemplate } from '../src/engine/placeholders.js';
import { flatten, pointInContours } from '../src/engine/geometry.js';
import { BANDS, resolveOutfit } from '../src/engine/renderer.js';
import { fitReport, FIT_PROFILES_BY_POSE } from '../src/engine/fit-check.js';
import { getCuratedOutfit } from '../src/data/catalogue.js';

const BACK = 'standing-back';
const candidate = { ...POSE_SETS[BACK], status: 'ready', anchors: STANDING_BACK_ANCHORS, contacts: STANDING_BACK_CONTACTS };
const variant = (template, params = {}) => ({ poses: { [BACK]: { template, params } } });
const variants = () => ({
  'models/mannequin-standard': variant('mannequin-back'),
  'garments/cape-high-collar': variant('cape-back', { length: 'floor', collar: 'standing' }),
  'garments/gown-satin-buttoned': variant('gown-column-back'),
  'garments/heels-satin': variant('heels-back'),
  'accessories/gloves-white': variant('gloves-back', { length: 'wrist' }),
  'accessories/choker-garnet': variant('choker-back'),
});

test('every pose declared ready passes the gate', () => {
  for (const p of Object.values(POSE_SETS).filter(p => p.status === 'ready')) {
    const r = poseReadiness(p.id);
    assert.equal(r.ready, true, `${p.id}: ${r.reasons.join('; ')}`);
    assert.ok(r.outfitId);
  }
});

test('standing-front is ready through a reference costume', () => {
  assert.deepEqual(poseReadiness('standing-front').reasons, []);
});

test('lying-side is ready through the sacrificed rook', () => {
  const r = poseReadiness('lying-side');
  assert.equal(r.ready, true);
  assert.equal(r.outfitId, 'sacrificed-rook');
});

test('a planned pose without anchors is not ready and names the anchors', () => {
  const r = poseReadiness('standing-side');
  assert.equal(r.ready, false);
  assert.ok(r.reasons.some(x => x.startsWith('anchors:')));
});

test('standing-back with candidate pose and templates is ready via the vampire', () => {
  const r = poseReadiness(BACK, { pose: candidate, manifest: variants() });
  assert.deepEqual(r.reasons, []);
  assert.equal(r.ready, true);
  assert.equal(r.outfitId, 'nocturne-count');
  assert.equal(POSE_SETS[BACK].status, 'ready', 'committed data passes the gate');
  assert.equal(poseReadiness(BACK).ready, true);
});

test('standing-back candidate fails when a component has no back drawing', () => {
  const r = poseReadiness(BACK, { pose: candidate,
    assetFor: (a, p) => (a.id === 'accessories/choker-garnet' ? null : assetForPose(a, p)) });
  assert.equal(r.ready, false);
  assert.match(r.reasons.join(' '), /choker-garnet/);
});

test('a back drawing that reuses the front art is rejected', () => {
  const m = variants();
  m['models/mannequin-standard'] = variant('mannequin');
  const r = poseReadiness(BACK, { pose: candidate, manifest: m });
  assert.equal(r.ready, false);
  assert.match(r.reasons.join(' '), /mannequin: drawing shares/);
});

test('missing anchor names are reported', () => {
  const { handL, ...rest } = STANDING_BACK_ANCHORS;
  const r = poseReadiness(BACK, { pose: { ...candidate, anchors: rest }, manifest: variants() });
  assert.equal(r.ready, false);
  assert.match(r.reasons.join(' '), /anchors: missing handL/);
});

test('never throws on bad input', () => {
  for (const id of ['nope', undefined, null, 42]) assert.equal(poseReadiness(id).ready, false);
  assert.equal(poseReadiness('standing-front', { outfits: [] }).ready, false);
  assert.equal(poseReadiness('standing-front', null).ready, true);
});

test('standing-back fit check passes with profiles and detects drift', () => {
  const resolved = resolveOutfit(getCuratedOutfit('nocturne-count'), {
    pose: BACK, poseSet: candidate,
    assetFor: (a, p) => {
      const v = variants()[a.id]?.poses?.[p];
      return v ? { ...a, poseSet: p, transform: undefined, parts: undefined, ...v, fallback: { template: v.template, params: v.params } } : null;
    },
  });
  const report = fitReport(resolved, { poseSet: candidate });
  assert.ok(report.ok, JSON.stringify(report.checks.filter(c => !c.ok)));
  for (const item of Object.keys(FIT_PROFILES_BY_POSE[BACK])) {
    assert.ok(report.checks.some(c => c.item === item && c.kind !== 'bounds'), `${item} is profiled`);
  }
  const shifted = { ...candidate, anchors: { ...STANDING_BACK_ANCHORS, floor: { x: 200, y: 520 } } };
  assert.equal(fitReport(resolved, { poseSet: shifted }).ok, false);
});

test('back gloves are drawn under the cape that covers the hands', () => {
  const cape = buildTemplate('cape-back', { length: 'floor', collar: 'standing' });
  const contours = cape.flatMap(p => p.shapes).filter(s => s.fabric).flatMap(s => flatten(s.d));
  const { handL, handR } = STANDING_BACK_ANCHORS;
  assert.ok(pointInContours(contours, handL.x, handL.y));
  assert.ok(pointInContours(contours, handR.x, handR.y));
  const gloves = buildTemplate('gloves-back', { length: 'wrist' });
  for (const g of gloves) assert.ok(BANDS.indexOf(g.band) < BANDS.indexOf('outerwear'), g.band);
});
