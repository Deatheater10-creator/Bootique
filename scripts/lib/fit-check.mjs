// Offline fit checker: garment GLBs against the avatar in rest pose (requirements 3.1, 3.2, 3.5,
// 6.3, 6.4, 6.5, 6.9, 8.13, 14.8). Used by scripts/fit-check.mjs, scripts/poc-report.mjs and tests.
//
// The verdict functions (penetrationCheck ... avatarChecks) are pure. measureGarment works on plain
// position/index arrays and a distance field from clearance.mjs, so tests can feed synthetic shapes.
// Comparisons allow EPS (1 nm) of floating-point noise, so a value of exactly 3 mm passes a 3 mm limit.
import { buildField, readMeshes } from './clearance.mjs';
import { bbox } from './cape-checks.mjs';

export const EPS = 1e-9;

export const FIT_LIMITS = Object.freeze({
  maxPenetration: 0.003, // 6.3: deeper than 3 mm fails, exactly 3 mm passes
  minClearance: 0.003, // 6.9 / 14.8: PoC cape, outside the shoulder and neck contact region
  minExtent: 0.001, // every garment mesh, every axis
  farDistance: 0.1, // distances beyond 10 cm are reported as 10 cm (exact value irrelevant)
  avatar: Object.freeze({
    minTriangles: 12000,
    maxTriangles: 20000,
    minBones: 25,
    maxBones: 40,
    requiredBones: Object.freeze(['head', 'spine', 'handL', 'handR']),
    clips: Object.freeze(['stand', 'lying']),
  }),
});

/** Metres as a millimetre string with two decimals, e.g. 0.003 -> "3.00 mm". */
export function fmtMm(m) {
  if (m === Infinity) return '∞';
  if (typeof m !== 'number' || Number.isNaN(m)) return 'n/a';
  return `${(m * 1000).toFixed(2)} mm`;
}

const result = (id, label, pass, value, limit, message, gating = true) => ({ id, label, pass, gating, value, limit, message });

/** Requirement 6.3: maximum inward depth of any garment vertex. */
export function penetrationCheck(maxDepth, limit = FIT_LIMITS.maxPenetration, { gating = true } = {}) {
  const depth = Math.max(0, maxDepth);
  const pass = depth <= limit + EPS;
  const message = pass
    ? `max penetration ${fmtMm(depth)} (limit ${fmtMm(limit)})`
    : `garment penetrates the body by ${fmtMm(depth)}, more than ${fmtMm(limit)}`;
  return result('penetration', 'Max penetration into body', pass, depth, `≤ ${fmtMm(limit)}`, message, gating);
}

/** Requirements 6.9 / 14.8: smallest clearance of any vertex outside the contact region. */
export function clearanceCheck(minOutside, limit = FIT_LIMITS.minClearance, at = null) {
  const pass = minOutside >= limit - EPS;
  const where = at ? ` at [${at.map((x) => x.toFixed(3)).join(', ')}]` : '';
  const message = minOutside === Infinity
    ? 'no vertices outside the contact region'
    : pass
      ? `min clearance outside the contact region ${fmtMm(minOutside)}${where} (limit ${fmtMm(limit)})`
      : `clearance outside the contact region is ${fmtMm(minOutside)}${where}, less than ${fmtMm(limit)}`;
  return result('clearance', 'Clearance outside contact region', pass, minOutside, `≥ ${fmtMm(limit)}`, message);
}

/** Requirement 6.4: closest garment-to-body distance near a declared landmark. null = no vertices found. */
export function landmarkCheck(name, distance, tolerance) {
  const found = typeof distance === 'number' && Number.isFinite(distance);
  const pass = found && distance <= tolerance + EPS;
  const message = !found
    ? `landmark ${name}: no garment vertices near the landmark`
    : pass
      ? `landmark ${name} is ${fmtMm(distance)} from the body (tolerance ${fmtMm(tolerance)})`
      : `landmark ${name} is ${fmtMm(distance)} from the body, more than its tolerance ${fmtMm(tolerance)}`;
  return result(`landmark:${name}`, `Landmark ${name}`, pass, found ? distance : null, `≤ ${fmtMm(tolerance)}`, message);
}

/** Requirement 6.5: the hem band (lowest point and top of the bottom band) against its target height. */
export function hemCheck(low, high, target, tolerance) {
  const distance = Math.max(Math.abs(low - target), Math.abs(high - target));
  const pass = distance <= tolerance + EPS;
  const span = `hem y ${fmtMm(low)} to ${fmtMm(high)}`;
  const message = pass
    ? `${span}, at most ${fmtMm(distance)} from target ${fmtMm(target)} (tolerance ${fmtMm(tolerance)})`
    : `${span} is ${fmtMm(distance)} from target ${fmtMm(target)}, more than its tolerance ${fmtMm(tolerance)}`;
  return result('hem', 'Hem height', pass, distance, `≤ ${fmtMm(tolerance)} from ${fmtMm(target)}`, message);
}

/** Requirement 3.x / 8.13 asset rule: every mesh has extent ≥ min on all three axes. */
export function extentChecks(meshExtents, min = FIT_LIMITS.minExtent) {
  return meshExtents.map(({ node, extent }) => {
    const smallest = Math.min(...extent);
    const pass = extent.length === 3 && extent.every((e) => e >= min - EPS);
    const message = `${node}: extent ${extent.map((e) => e.toFixed(4)).join(' x ')} m${pass ? '' : `, an axis is below ${min} m`}`;
    return result(`extent:${node}`, `Extent ${node}`, pass, smallest, `≥ ${min} m`, message);
  });
}

/** Requirements 3.1, 3.2, 3.5, 8.13: avatar triangle and bone counts, required bones, clips. */
export function avatarChecks({ triangles, bones, clips }, limits = FIT_LIMITS.avatar) {
  const missing = limits.requiredBones.filter((b) => !bones.includes(b));
  const want = [...limits.clips].sort();
  const got = [...clips].sort();
  const clipsOk = got.length === want.length && got.every((c, i) => c === want[i]);
  return [
    result('avatar:triangles', 'Avatar triangles', triangles >= limits.minTriangles && triangles <= limits.maxTriangles,
      triangles, `${limits.minTriangles}–${limits.maxTriangles}`, `avatar has ${triangles} triangles`),
    result('avatar:bones', 'Avatar bones', bones.length >= limits.minBones && bones.length <= limits.maxBones,
      bones.length, `${limits.minBones}–${limits.maxBones}`, `avatar has ${bones.length} bones`),
    result('avatar:requiredBones', 'Avatar required bones', missing.length === 0,
      missing.length ? `missing ${missing.join(', ')}` : 'all present', limits.requiredBones.join(', '),
      missing.length ? `avatar is missing bones: ${missing.join(', ')}` : 'avatar has head, spine, handL, handR'),
    result('avatar:clips', 'Avatar clips', clipsOk, clips.join(', ') || 'none', `exactly ${limits.clips.join(', ')}`,
      clipsOk ? `avatar clips: ${clips.join(', ')}` : `avatar clips are [${clips.join(', ')}], expected exactly [${limits.clips.join(', ')}]`),
  ];
}

/**
 * Measure a garment against a body distance field (from clearance.buildField).
 * meshes: [{ node, positions, indices }]; profile: see fit-profiles.mjs;
 * boneWorld: { [boneName]: [x, y, z] } rest-pose positions for landmark references.
 */
export function measureGarment(meshes, body, profile, boneWorld = {}, far = FIT_LIMITS.farDistance) {
  const contactMinY = profile.contactRegion?.minY ?? Infinity;
  const landmarks = (profile.landmarks ?? []).map((lm) => {
    const b = boneWorld[lm.bone] ?? lm.point;
    if (!b) throw new Error(`landmark ${lm.name}: unknown bone ${lm.bone}`);
    const off = lm.offset ?? [0, 0, 0];
    return { ...lm, ref: [b[0] + off[0], b[1] + off[1], b[2] + off[2]], distance: Infinity, vertices: 0 };
  });
  let minAll = Infinity;
  let minOutside = Infinity;
  let worstOutsideAt = null;
  let worstPenetrationAt = null;
  let lowY = Infinity;
  let vertices = 0;
  let triangles = 0;
  for (const m of meshes) {
    triangles += m.indices.length / 3;
    const pos = m.positions;
    for (let i = 0; i < pos.length; i += 3) {
      const p = [pos[i], pos[i + 1], pos[i + 2]];
      const { d } = body.signed(p, far);
      const dd = Number.isFinite(d) ? d : d > 0 ? far : -Infinity;
      vertices++;
      if (dd < minAll) { minAll = dd; worstPenetrationAt = p; }
      if (p[1] < contactMinY && dd < minOutside) { minOutside = dd; worstOutsideAt = p; }
      if (p[1] < lowY) lowY = p[1];
      for (const lm of landmarks) {
        if (Math.hypot(p[0] - lm.ref[0], p[1] - lm.ref[1], p[2] - lm.ref[2]) > lm.radius) continue;
        lm.vertices++;
        if (Math.abs(dd) < lm.distance) lm.distance = Math.abs(dd);
      }
    }
  }
  let hem = null;
  if (profile.hem) {
    const band = profile.hem.band ?? 0.02;
    let high = -Infinity;
    for (const m of meshes) for (let i = 1; i < m.positions.length; i += 3) {
      if (m.positions[i] < lowY + band) high = Math.max(high, m.positions[i]);
    }
    hem = { low: lowY, high };
  }
  const nodes = [...new Set(meshes.map((m) => m.node))];
  const meshExtents = nodes.map((node) => {
    const b = meshes.filter((m) => m.node === node).reduce((acc, m) => bbox(m.positions, acc), undefined);
    return { node, extent: b.max.map((x, a) => x - b.min[a]) };
  });
  return {
    vertices,
    triangles,
    minDistance: minAll,
    maxPenetration: Math.max(0, -minAll),
    worstPenetrationAt: minAll < 0 ? worstPenetrationAt : null,
    minOutsideContact: minOutside,
    worstOutsideAt,
    landmarks: landmarks.map(({ name, bone, ref, radius, tolerance, distance, vertices: n }) => ({
      name, bone, ref, radius, tolerance, vertices: n, distance: n ? distance : null,
    })),
    hem,
    meshExtents,
  };
}

/** Turn measurements into checks for a profile. */
export function evaluateGarment(m, profile, limits = FIT_LIMITS) {
  const checks = [];
  if (profile.rule === 'poc-cape-clearance') {
    // Requirement 6.9: the cape clearance rule replaces criterion 3; penetration is shown for information.
    checks.push(clearanceCheck(m.minOutsideContact, profile.minClearance ?? limits.minClearance, m.worstOutsideAt));
    checks.push(penetrationCheck(m.maxPenetration, limits.maxPenetration, { gating: false }));
  } else {
    checks.push(penetrationCheck(m.maxPenetration, limits.maxPenetration));
  }
  for (const lm of m.landmarks) checks.push(landmarkCheck(lm.name, lm.distance, lm.tolerance));
  if (profile.hem && m.hem) checks.push(hemCheck(m.hem.low, m.hem.high, profile.hem.target, profile.hem.tolerance));
  checks.push(...extentChecks(m.meshExtents, limits.minExtent));
  return checks;
}

export const passes = (checks) => checks.every((c) => c.pass || !c.gating);

/** Rest-pose world positions of the avatar's skin joints. */
function boneWorldPositions(doc) {
  const out = {};
  for (const skin of doc.getRoot().listSkins()) for (const j of skin.listJoints()) out[j.getName()] = j.getWorldTranslation();
  return out;
}

/** Read the avatar and every profiled garment, measure and evaluate. */
export async function runFitCheck(profiles, avatarFile) {
  const avatar = await readMeshes(avatarFile);
  const root = avatar.doc.getRoot();
  const stats = {
    file: avatarFile,
    triangles: avatar.meshes.reduce((s, m) => s + m.indices.length / 3, 0),
    bones: root.listSkins()[0]?.listJoints().map((j) => j.getName()) ?? [],
    clips: root.listAnimations().map((a) => a.getName()),
  };
  const avatarResult = { stats, checks: avatarChecks(stats) };
  const body = buildField(avatar.meshes.filter((m) => m.extras.bodyZone));
  const boneWorld = boneWorldPositions(avatar.doc);
  const garments = [];
  for (const profile of profiles) {
    const g = await readMeshes(profile.file);
    const measurements = measureGarment(g.meshes, body, profile, boneWorld);
    const checks = evaluateGarment(measurements, profile);
    garments.push({ id: profile.id, file: profile.file, rule: profile.rule ?? 'penetration', measurements, checks, pass: passes(checks) });
  }
  return { avatar: avatarResult, garments, pass: passes(avatarResult.checks) && garments.every((g) => g.pass) };
}
