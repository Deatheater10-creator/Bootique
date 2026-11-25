// Pure helpers for scripts/poc-report.mjs: classify benchmark JSON files and build the
// Requirement 14 rows of docs/3d-poc-report.md. No file or network access here.
import { isSoftwareRenderer, BENCH_THRESHOLDS } from '../../dev/lib/poc-bench.js';

export const MAX_MEMORY_INCREASE_MB = 300; // requirement 14.11
export const MAX_GLB_BYTES = 3_000_000; // requirement 14.9, 3 MB decimal
export const TARGET_GPU = /HD Graphics 520/i;

/** "Microsoft Edge 142.0.0.0", "headless Edge 157.0.0.0", "Chrome 120.0.0.0" ... from a userAgent. */
export function browserName(ua = '') {
  const edge = /Edg\/([\d.]+)/.exec(ua);
  const chrome = /(?:Headless)?Chrome\/([\d.]+)/.exec(ua);
  const firefox = /Firefox\/([\d.]+)/.exec(ua);
  const headless = /Headless/i.test(ua) ? 'headless ' : '';
  if (edge) return `${headless}Microsoft Edge ${edge[1]}`;
  if (chrome) return `${headless}Chrome ${chrome[1]}`;
  if (firefox) return `Firefox ${firefox[1]}`;
  return ua ? 'unknown browser' : 'browser not recorded';
}

/**
 * Classify one benchmark JSON. kind:
 *  - 'software': software rasteriser (never a hardware or HD 520 result)
 *  - 'invalid': page hidden during the run, or shorter than 60 s (not a 14.10 result)
 *  - 'hardware-other': real GPU, but not the HD 520
 *  - 'hd520': real HD 520 run of at least 60 s
 */
export function classifyBench(b, name = 'benchmark') {
  const gpu = String(b?.environment?.gpu?.renderer ?? '');
  const software = isSoftwareRenderer(gpu) || b?.environment?.softwareRendering === true;
  const hidden = b?.notes?.some?.((n) => /hidden during the run/.test(n)) ?? false;
  const reasons = [];
  let kind;
  if (software) kind = 'software';
  else if (hidden || !(b?.durationS >= 60)) {
    kind = 'invalid';
    if (hidden) reasons.push('page hidden during the run');
    if (!(b?.durationS >= 60)) reasons.push(`run of ${b?.durationS ?? '?'} s, 60 s required`);
  } else if (!TARGET_GPU.test(gpu)) kind = 'hardware-other';
  else kind = 'hd520';
  const device = `${gpu || 'GPU not recorded'}, ${browserName(b?.environment?.userAgent)}`;
  const label = kind === 'software'
    ? `software rendering — not target hardware (${device})`
    : kind === 'invalid'
      ? `not valid for 14.10: ${reasons.join(', ')} (${device})`
      : kind === 'hardware-other'
        ? `hardware, but not the HD 520 (${device})`
        : `HD 520 (${device})`;
  return { name, kind, software, device, label, timestamp: b?.timestamp ?? null, bench: b };
}

/** The newest HD 520 run, or null. */
export function pickHd520(classified) {
  const runs = classified.filter((c) => c.kind === 'hd520');
  runs.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  return runs[0] ?? null;
}

/**
 * Owner-measured peak page memory increase: --memory-mb wins, then a pageMemoryIncreaseMB field.
 * beforeMb (optional, --memory-before-mb) is the owner's "before" Task Manager reading; it is
 * recorded alongside the increase but does not change it.
 */
export function ownerMemory(cliMb, classified, beforeMb = null) {
  const before = typeof beforeMb === 'number' && Number.isFinite(beforeMb) ? { beforeMb } : {};
  if (typeof cliMb === 'number' && Number.isFinite(cliMb)) return { mb: cliMb, source: '--memory-mb', ...before };
  const hd = pickHd520(classified);
  const order = hd ? [hd, ...classified.filter((c) => c !== hd)] : classified;
  for (const c of order) {
    const v = c.bench?.pageMemoryIncreaseMB;
    if (typeof v === 'number' && Number.isFinite(v)) return { mb: v, source: `pageMemoryIncreaseMB in ${c.name}`, run: c, ...before };
  }
  return null;
}

const NM = 'not measured';
const num = (v, d = 1) => (typeof v === 'number' ? (Number.isInteger(v) ? v.toLocaleString('en-GB') : v.toFixed(d)) : 'n/a');
const verdict = (pass) => (pass == null ? 'n/a' : pass ? 'PASS' : 'FAIL');

/**
 * Requirement 14 rows. Each row: { req, item, limit, value, status, source, result }.
 * status is 'measured', 'measured offline', 'not measured' or 'estimated'.
 * input: { fit, assets: { files: [{ file, bytes, triangles, textures }] }, cape, classified, memory }.
 */
export function buildRows({ fit, assets, cape, classified, memory }) {
  const t = BENCH_THRESHOLDS;
  const hd = pickHd520(classified);
  const browserRun = hd ?? classified.find((c) => c.kind === 'hardware-other') ?? classified.find((c) => c.kind === 'invalid') ?? classified.find((c) => c.kind === 'software') ?? null;
  const rows = [];
  const add = (r) => rows.push(r);

  // Target-hardware performance: only an HD 520 JSON counts.
  const perf = (req, item, limit, get, ok) => {
    if (hd) {
      const v = get(hd.bench);
      add({ req, item, limit, value: v.text, status: 'measured', source: hd.label, result: verdict(ok(v.raw)) });
    } else {
      add({ req, item, limit, value: 'n/a', status: NM, source: 'no HD 520 benchmark JSON supplied', result: 'n/a' });
    }
    for (const c of classified.filter((x) => x !== hd)) {
      const v = get(c.bench);
      add({ req, item: `${item} (other run, does not count)`, limit, value: v.text, status: c.software ? 'measured, software' : 'measured, not target', source: c.label, result: `${verdict(ok(v.raw))} (not counted)` });
    }
  };
  perf('14.10', 'Average fps over 60 s on the HD 520', `≥ ${t.minAvgFps} fps`,
    (b) => ({ raw: b.frames?.avgFps, text: `${num(b.frames?.avgFps, 2)} fps over ${num(b.durationS)} s` }), (v) => v >= t.minAvgFps);
  perf('12.11', 'Slowest 1-second window on the HD 520', `≥ ${t.minWindowFps} fps`,
    (b) => ({ raw: b.frames?.slowestWindowFps, text: `${num(b.frames?.slowestWindowFps)} fps` }), (v) => v != null && v >= t.minWindowFps);
  perf('—', 'Frame time p50 / p95 / p99 / max on the HD 520', 'information',
    (b) => ({ raw: null, text: ['p50', 'p95', 'p99', 'max'].map((k) => num(b.frames?.frameMs?.[k])).join(' / ') + ' ms' }), () => null);

  // Renderer counts: the same scene gives the same counts on any renderer, so any browser run is a measurement.
  const counts = (req, item, limit, key, ok, offline) => {
    if (browserRun) {
      const v = browserRun.bench.renderer?.[key];
      add({ req, item, limit, value: num(v), status: 'measured', source: `renderer.info in ${browserRun.label}`, result: verdict(ok(v)) });
    } else {
      const has = typeof offline === 'number';
      add({ req, item, limit, value: has ? num(offline) : 'n/a', status: has ? 'estimated' : NM, source: has ? 'offline GLB count; no benchmark JSON supplied' : 'no benchmark JSON supplied', result: has ? `${verdict(ok(offline))} (estimated)` : 'n/a' });
    }
  };
  const glbTriangles = assets.files.reduce((s, f) => s + f.triangles, 0);
  counts('14.9', 'Draw calls', `≤ ${t.maxCalls}`, 'calls', (v) => v <= t.maxCalls, null);
  counts('14.9', 'Triangles per frame', `≤ ${num(t.maxTriangles)}`, 'triangles', (v) => v <= t.maxTriangles, glbTriangles);
  add({ req: '14.9', item: 'Triangles in the GLB files (avatar + cape)', limit: `≤ ${num(t.maxTriangles)}`, value: assets.files.map((f) => `${num(f.triangles)}`).join(' + ') + ` = ${num(glbTriangles)}`, status: 'measured offline', source: 'GLB files read with @gltf-transform/core', result: verdict(glbTriangles <= t.maxTriangles) });
  counts('14.4', 'Texture count (renderer.info.memory.textures)', 'information', 'textures', () => null, null);
  add({ req: '14.4', item: 'Textures stored in the GLB files', limit: 'information', value: num(assets.files.reduce((s, f) => s + f.textures, 0)), status: 'measured offline', source: 'GLB files', result: 'n/a' });

  if (browserRun?.bench.heap?.available) {
    const h = browserRun.bench.heap;
    add({ req: '14.5', item: 'JS heap start / peak / end', limit: 'information', value: `${num(h.startMB)} / ${num(h.peakMB)} / ${num(h.endMB)} MB`, status: 'measured', source: browserRun.label, result: 'n/a' });
  } else {
    add({ req: '14.5 / 14.6', item: 'JS heap start / peak / end', limit: 'information', value: 'n/a', status: NM, source: browserRun ? `performance.memory not available (${browserRun.label})` : 'no benchmark JSON supplied', result: 'n/a' });
  }

  const bytes = assets.files.reduce((s, f) => s + f.bytes, 0);
  add({ req: '14.9', item: 'GLB size (avatar + cape)', limit: '≤ 3 MB (3,000,000 bytes)', value: assets.files.map((f) => num(f.bytes)).join(' + ') + ` = ${num(bytes)} bytes`, status: 'measured offline', source: 'file sizes on disk', result: verdict(bytes <= MAX_GLB_BYTES) });

  if (memory) {
    const where = memory.run ? memory.run.label : hd ? hd.label : 'device as reported by the owner';
    add({ req: '14.11', item: 'Peak page memory increase (Edge Task Manager)', limit: `≤ ${MAX_MEMORY_INCREASE_MB} MB`, value: `${num(memory.mb)} MB` + (memory.beforeMb != null ? ` (before the run ${num(memory.beforeMb)} MB)` : ''), status: 'measured', source: `owner, ${memory.source}; ${where}`, result: verdict(memory.mb <= MAX_MEMORY_INCREASE_MB) });
  } else {
    add({ req: '14.11', item: 'Peak page memory increase (Edge Task Manager)', limit: `≤ ${MAX_MEMORY_INCREASE_MB} MB`, value: 'n/a', status: NM, source: 'owner measurement not supplied (--memory-mb)', result: 'n/a' });
  }

  const g = fit.garments.find((x) => x.id === 'cape-black-floor');
  const chk = (id) => g?.checks.find((c) => c.id === id);
  const clr = chk('clearance');
  add({ req: '14.8', item: 'Cape clearance outside the shoulder/neck region (y < 1.40 m)', limit: '≥ 3 mm', value: clr ? clr.message : 'n/a', status: clr ? 'measured offline' : NM, source: 'scripts/fit-check.mjs, rest pose', result: clr ? verdict(clr.pass) : 'n/a' });
  const pen = chk('penetration');
  add({ req: '6.3', item: 'Cape max penetration into the body', limit: '≤ 3 mm (information for the cape)', value: pen ? pen.message : 'n/a', status: pen ? 'measured offline' : NM, source: 'scripts/fit-check.mjs, rest pose', result: pen ? verdict(pen.pass) : 'n/a' });
  const hem = chk('hem');
  add({ req: '14.8', item: 'Cape hem height', limit: 'within 20 mm of the floor', value: hem ? hem.message : 'n/a', status: hem ? 'measured offline' : NM, source: 'scripts/fit-check.mjs', result: hem ? verdict(hem.pass) : 'n/a' });
  add({ req: '14.2', item: 'Cape edge thickness (lining to outer shell)', limit: '≥ 2 mm', value: cape ? `min ${num(cape.edgeThickness.min * 1000, 2)} mm, max ${num(cape.edgeThickness.max * 1000, 2)} mm` : 'n/a', status: cape ? 'measured offline' : NM, source: 'scripts/lib/cape-checks.mjs', result: cape ? verdict(cape.edgeThickness.min >= 0.002) : 'n/a' });

  const lightsRun = browserRun?.bench.scene?.lights;
  if (lightsRun) {
    const ok = lightsRun.directional === 1 && lightsRun.hemisphere === 1 && lightsRun.other === 0;
    add({ req: '14.7', item: 'Lights', limit: 'exactly 1 directional + 1 hemisphere', value: `${lightsRun.directional} directional, ${lightsRun.hemisphere} hemisphere, ${lightsRun.other} other`, status: 'measured', source: `scene traversal in ${browserRun.label}`, result: verdict(ok) });
  } else {
    add({ req: '14.7', item: 'Lights', limit: 'exactly 1 directional + 1 hemisphere', value: '1 directional, 1 hemisphere (dev/3d-poc.js)', status: 'estimated', source: 'code inspection; no benchmark JSON supplied', result: 'PASS (not measured)' });
  }
  add({ req: '14.4–14.6', item: 'Overlay (fps, draw calls, triangles, textures, JS heap or "n/a")', limit: 'refreshed at least once per second', value: 'refreshed every 500 ms; heap shows "n/a" without performance.memory', status: 'estimated', source: 'code inspection (dev/3d-poc.js) and tests/poc-view.test.js; not timed by this script', result: 'PASS (not measured)' });
  add({ req: '14.3', item: 'Orbit 360°, zoom 1x–3x, presets Front / Back / Left / Right / Three-quarter', limit: 'all present', value: 'Right = azimuth π/2 (viewer\'s right), Left = 3π/2', status: 'estimated', source: 'tests/poc-view.test.js and tests/poc-3d.test.js; not measured by this script', result: 'PASS (not measured)' });
  return rows;
}

/** Overall Requirement 14 verdict: target-hardware rows decide; 'incomplete' while any is not measured. */
export function overall(rows) {
  const counted = rows.filter((r) => !/not counted/.test(r.result) && r.result !== 'n/a');
  const failed = counted.filter((r) => r.result.startsWith('FAIL'));
  const missing = rows.filter((r) => ['14.10', '12.11', '14.11'].includes(r.req) && r.status === NM);
  if (failed.length) return { verdict: 'FAIL', failed, missing };
  if (missing.length) return { verdict: 'INCOMPLETE', failed, missing };
  return { verdict: 'PASS', failed, missing };
}
