// Unit tests for the Requirement 14 report helpers (scripts/lib/poc-report.mjs, Task 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyBench, pickHd520, ownerMemory, buildRows, overall, browserName } from '../scripts/lib/poc-report.mjs';

const SWIFT = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';
const HD520 = 'ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const bench = (renderer, over = {}) => ({
  schema: 'kiroween-poc-bench/1', timestamp: '2026-11-20T10:00:00.000Z', durationS: 60, warmupS: 3, pass: true,
  environment: { userAgent: 'Mozilla/5.0 Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0', gpu: { renderer }, softwareRendering: false },
  frames: { avgFps: 45, slowestWindowFps: 30, frameMs: { p50: 22, p95: 30, p99: 40, max: 60 } },
  heap: { available: true, startMB: 10, peakMB: 12, endMB: 11 },
  renderer: { calls: 4, triangles: 25628, textures: 4 },
  scene: { lights: { directional: 1, hemisphere: 1, other: 0 } },
  notes: [], pageMemoryIncreaseMB: null, ...over,
});
const fit = { garments: [{ id: 'cape-black-floor', checks: [
  { id: 'clearance', pass: true, message: 'min clearance 23.43 mm' },
  { id: 'penetration', pass: true, message: '0.00 mm' },
  { id: 'hem', pass: true, message: 'hem 10.00 mm' },
] }] };
const assets = { files: [{ bytes: 1000, triangles: 16368, textures: 0 }, { bytes: 500, triangles: 9212, textures: 0 }] };
const cape = { edgeThickness: { min: 0.0035, max: 0.004 } };
const row = (rows, req) => rows.find((r) => r.req === req);

test('classifyBench: software never counts, short or hidden runs are invalid, HD 520 recognised', () => {
  assert.equal(classifyBench(bench(SWIFT)).kind, 'software');
  assert.match(classifyBench(bench(SWIFT)).label, /software rendering — not target hardware/);
  assert.equal(classifyBench(bench(HD520, { durationS: 10 })).kind, 'invalid');
  assert.equal(classifyBench(bench(HD520, { notes: ['The page was hidden during the run; the result is not valid.'] })).kind, 'invalid');
  assert.equal(classifyBench(bench('ANGLE (NVIDIA, GeForce GTX 1060)')).kind, 'hardware-other');
  assert.equal(classifyBench(bench(HD520)).kind, 'hd520');
  // A hardware-looking renderer flagged as software by the page still counts as software.
  assert.equal(classifyBench(bench(HD520, { environment: { gpu: { renderer: HD520 }, softwareRendering: true } })).kind, 'software');
  assert.equal(browserName('x HeadlessChrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0'), 'headless Microsoft Edge 157.0.0.0');
});

test('buildRows: with only a software run the HD 520 rows stay "not measured" and the verdict is INCOMPLETE', () => {
  const classified = [classifyBench(bench(SWIFT, { frames: { avgFps: 6.6, slowestWindowFps: 3, frameMs: {} } }), 'sw.json')];
  const rows = buildRows({ fit, assets, cape, classified, memory: ownerMemory(null, classified) });
  assert.equal(row(rows, '14.10').status, 'not measured');
  assert.equal(row(rows, '12.11').status, 'not measured');
  assert.equal(row(rows, '14.11').status, 'not measured');
  const sw = rows.find((r) => r.req === '14.10' && r.item.includes('does not count'));
  assert.equal(sw.status, 'measured, software');
  assert.match(sw.result, /not counted/);
  assert.equal(rows.find((r) => r.item === 'Draw calls').result, 'PASS');
  assert.equal(overall(rows).verdict, 'INCOMPLETE');
});

test('buildRows: an HD 520 run plus --memory-mb gives measured rows with pass/fail', () => {
  const classified = [classifyBench(bench(HD520), 'hd.json'), classifyBench(bench(SWIFT), 'sw.json')];
  assert.equal(pickHd520(classified).name, 'hd.json');
  let rows = buildRows({ fit, assets, cape, classified, memory: ownerMemory(120, classified) });
  assert.equal(row(rows, '14.10').status, 'measured');
  assert.equal(row(rows, '14.10').result, 'PASS');
  assert.match(row(rows, '14.10').source, /HD Graphics 520.*Microsoft Edge 142/);
  assert.equal(row(rows, '14.11').result, 'PASS');
  assert.equal(overall(rows).verdict, 'PASS');
  rows = buildRows({ fit, assets, cape, classified, memory: ownerMemory(301, classified) });
  assert.equal(row(rows, '14.11').result, 'FAIL');
  assert.equal(overall(rows).verdict, 'FAIL');
  // The memory value can also come from the JSON.
  const withField = [classifyBench(bench(HD520, { pageMemoryIncreaseMB: 80 }), 'hd.json')];
  assert.equal(ownerMemory(null, withField).mb, 80);
});

test('ownerMemory: --memory-before-mb is recorded next to the increase without changing it', () => {
  const classified = [classifyBench(bench(HD520), 'hd.json')];
  const m = ownerMemory(14, classified, 58);
  assert.equal(m.mb, 14);
  assert.equal(m.beforeMb, 58);
  const rows = buildRows({ fit, assets, cape, classified, memory: m });
  assert.equal(row(rows, '14.11').value, '14 MB (before the run 58 MB)');
  assert.equal(row(rows, '14.11').result, 'PASS');
  // Without a before reading the value is unchanged, and a non-number is ignored.
  assert.equal(ownerMemory(14, classified).beforeMb, undefined);
  assert.equal(ownerMemory(14, classified, Number.NaN).beforeMb, undefined);
});
