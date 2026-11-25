// Unit and property tests for the dev-only PoC benchmark helpers (dev/lib/poc-bench.js, Task 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  parseBenchSeconds, orbitAt, percentile, slowestWindow, summarizeFrames, evaluateBench,
  isSoftwareRenderer, benchFilename, buildBenchResult, BENCH_DEFAULT_S, ORBIT_PERIOD_S, ZOOM_PERIOD_S,
} from '../dev/lib/poc-bench.js';

test('parseBenchSeconds: absent -> null, empty or junk -> 60, clamped to 5..600', () => {
  assert.equal(parseBenchSeconds(''), null);
  assert.equal(parseBenchSeconds('?pose=lying'), null);
  assert.equal(parseBenchSeconds('?bench'), BENCH_DEFAULT_S);
  assert.equal(parseBenchSeconds('?bench=abc'), 60);
  assert.equal(parseBenchSeconds('?bench=10'), 10);
  assert.equal(parseBenchSeconds('?bench=1'), 5);
  assert.equal(parseBenchSeconds('?bench=99999'), 600);
});

test('orbitAt: full orbit every 12 s, zoom 1x at start and 3x at half the zoom period', () => {
  assert.equal(orbitAt(0).azimuth, 0);
  assert.equal(orbitAt(0).zoom, 1);
  assert.ok(Math.abs(orbitAt(ORBIT_PERIOD_S / 4).azimuth - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(orbitAt(ZOOM_PERIOD_S / 2).zoom - 3) < 1e-12);
  fc.assert(fc.property(fc.double({ min: 0, max: 600, noNaN: true }), (t) => {
    const { azimuth, zoom } = orbitAt(t);
    return azimuth >= 0 && azimuth < 2 * Math.PI && zoom >= 1 && zoom <= 3;
  }), { numRuns: 100 });
});

test('percentile: nearest rank, element of the list, monotonic in p', () => {
  assert.equal(percentile([], 50), null);
  assert.equal(percentile([5, 1, 3, 2, 4], 50), 3);
  assert.equal(percentile([5, 1, 3, 2, 4], 100), 5);
  assert.equal(percentile([5, 1, 3, 2, 4], 0), 1);
  fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 1 }), fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (v, a, b) => {
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    return v.includes(percentile(v, lo)) && percentile(v, lo) <= percentile(v, hi);
  }), { numRuns: 100 });
});

test('slowestWindow: constant rate gives that rate; a stall shows up; short runs give null', () => {
  const stamps = (fps, seconds, start = 0) => Array.from({ length: fps * seconds }, (_, i) => start + ((i + 1) * 1000) / fps);
  assert.deepEqual(slowestWindow(stamps(30, 10), 0, 10000), { fps: 30, startMs: 0 });
  assert.equal(slowestWindow(stamps(60, 10), 0, 10000).fps, 60);
  assert.equal(slowestWindow(stamps(60, 1).slice(0, 10), 0, 999), null);
  // 60 fps with a 500 ms stall after 3 s: the worst window holds 30 frames.
  const s = stamps(60, 10).filter((t) => t <= 3000 || t > 3500);
  assert.equal(slowestWindow(s, 0, 10000).fps, 30);
});

test('summarizeFrames: frame count over duration, intervals and window', () => {
  const stamps = Array.from({ length: 300 }, (_, i) => 1000 + (i + 1) * 20); // 50 fps for 6 s
  const s = summarizeFrames(stamps, 1000, 7000, [2, 3, 4]);
  assert.equal(s.frames, 300);
  assert.equal(s.avgFps, 50);
  assert.equal(s.slowestWindowFps, 50);
  assert.equal(s.frameMs.p50, 20);
  assert.equal(s.frameMs.max, 20);
  assert.equal(s.cpuMs.p95, 4);
});

test('evaluateBench: average fps, slowest 1-s window, draw calls and triangles all gate', () => {
  const ok = { avgFps: 30, slowestWindowFps: 24, calls: 10, triangles: 40000 };
  assert.equal(evaluateBench(ok).pass, true);
  assert.equal(evaluateBench({ ...ok, avgFps: 29.99 }).pass, false);
  assert.equal(evaluateBench({ ...ok, slowestWindowFps: 23 }).pass, false);
  assert.equal(evaluateBench({ ...ok, slowestWindowFps: null }).pass, false);
  assert.equal(evaluateBench({ ...ok, calls: 11 }).pass, false);
  assert.equal(evaluateBench({ ...ok, triangles: 40001 }).pass, false);
});

test('isSoftwareRenderer flags SwiftShader, llvmpipe and Microsoft Basic Render, not real GPUs', () => {
  for (const s of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)']) {
    assert.equal(isSoftwareRenderer(s), true, s);
  }
  assert.equal(isSoftwareRenderer('ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11)'), false);
  assert.equal(isSoftwareRenderer(undefined), false);
});

test('benchFilename uses the local date and time', () => {
  assert.equal(benchFilename(new Date(2025, 9, 31, 18, 5, 9)), 'kiroween-bench-2025-10-31T18-05-09.json');
});

test('buildBenchResult: shape, heap in MB, software and short-run labelling', () => {
  const stamps = Array.from({ length: 600 }, (_, i) => (i + 1) * (1000 / 60));
  const base = {
    seconds: 10, warmupMs: 3000, start: 0, end: 10000, stamps, cpuMs: [1],
    heap: { load: 10 * 1048576, start: 12 * 1048576, peak: 15 * 1048576, end: 14 * 1048576 },
    info: { calls: 4, triangles: 25628, textures: 0, geometries: 4, programs: 3 },
    gpu: { renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))', vendor: 'Google Inc.', source: 'WEBGL_debug_renderer_info' },
    env: { userAgent: 'test' }, scene: { meshes: 4 }, errors: [], hiddenDuringRun: false, timestamp: '2025-10-31T00:00:00.000Z', page: '/dev/3d-poc.html?bench=10',
  };
  const r = buildBenchResult(base);
  assert.equal(r.schema, 'kiroween-poc-bench/1');
  assert.equal(r.frames.avgFps, 60);
  assert.equal(r.pass, true);
  assert.equal(r.environment.softwareRendering, true);
  assert.equal(r.validHardwareRun, false);
  assert.deepEqual(r.heap, { available: true, pageLoadMB: 10, startMB: 12, peakMB: 15, endMB: 14, peakIncreaseFromLoadMB: 5 });
  assert.equal(r.pageMemoryIncreaseMB, null);
  assert.ok(r.notes.some((n) => n.startsWith('Software rendering')));
  assert.ok(r.notes.some((n) => n.startsWith('Short run')));
  const hw = buildBenchResult({ ...base, seconds: 60, end: 60000, heap: null, gpu: { renderer: 'ANGLE (Intel, Intel(R) HD Graphics 520)' } });
  assert.equal(hw.validHardwareRun, true);
  assert.deepEqual(hw.heap, { available: false });
  assert.equal(buildBenchResult({ ...base, hiddenDuringRun: true }).pass, false);
});
