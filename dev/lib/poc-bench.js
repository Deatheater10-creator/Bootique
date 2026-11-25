// Development-only helpers for the PoC timed benchmark (?bench=N, Task 1). Not part of the app bundle.
// Free of DOM and WebGL so they run under Node tests. Times are milliseconds unless named otherwise.
import { normalizeAngle } from './poc-view.js';

export const BENCH_SCHEMA = 'kiroween-poc-bench/1';
export const BENCH_DEFAULT_S = 60;
export const BENCH_MIN_S = 5;
export const BENCH_MAX_S = 600;
export const WARMUP_MS = 3000; // rendered continuously but excluded from the statistics
export const ORBIT_PERIOD_S = 12; // one full 360° orbit
export const ZOOM_PERIOD_S = 20; // one 1x -> 3x -> 1x zoom cycle

// All four gate the result: 14.10 (average fps), 12.11 (no 1-second window below 24 fps), 14.9 (calls, triangles).
export const BENCH_THRESHOLDS = Object.freeze({ minAvgFps: 30, minWindowFps: 24, maxCalls: 10, maxTriangles: 40000 });

/** Benchmark length in seconds from a query string, or null when there is no `bench` parameter. */
export function parseBenchSeconds(search) {
  const q = new URLSearchParams(search);
  if (!q.has('bench')) return null;
  const raw = q.get('bench').trim();
  const n = Number(raw);
  if (raw === '' || !Number.isFinite(n)) return BENCH_DEFAULT_S;
  return Math.min(BENCH_MAX_S, Math.max(BENCH_MIN_S, Math.round(n)));
}

/** Camera path at t seconds: azimuth in [0, 2π) (full orbit every 12 s), zoom 1x..3x starting at 1x. */
export function orbitAt(tSec) {
  return {
    azimuth: normalizeAngle((2 * Math.PI * tSec) / ORBIT_PERIOD_S),
    zoom: 2 - Math.cos((2 * Math.PI * tSec) / ZOOM_PERIOD_S),
  };
}

/** Nearest-rank percentile (p in 0..100) of a list of numbers; null for an empty list. */
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((Math.min(100, Math.max(0, p)) / 100) * sorted.length);
  return sorted[Math.max(0, rank - 1)];
}

// Number of sorted stamps <= x.
function countUpTo(stamps, x) {
  let lo = 0;
  let hi = stamps.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (stamps[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Slowest sliding window: frames completed in (s, s + windowMs] for every window start s in
 * {start} ∪ stamps with s + windowMs <= end. Returns { fps, startMs } (startMs relative to start),
 * or null when the run is shorter than one window.
 */
export function slowestWindow(stamps, start, end, windowMs = 1000) {
  if (end - start < windowMs) return null;
  let best = Infinity;
  let bestStart = 0;
  for (const s of [start, ...stamps]) {
    if (s + windowMs > end) break;
    // 1 ns slack so a frame due exactly at s + windowMs is not lost to floating-point rounding.
    const n = countUpTo(stamps, s + windowMs + 1e-6) - countUpTo(stamps, s + 1e-6);
    if (n < best) { best = n; bestStart = s - start; }
  }
  return { fps: (best * 1000) / windowMs, startMs: bestStart };
}

const round = (x, d = 2) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);

/** Statistics for frame timestamps (sorted, each in (start, end]) and optional per-frame CPU times. */
export function summarizeFrames(stamps, start, end, cpuMs = []) {
  const durationMs = end - start;
  const intervals = stamps.map((t, i) => t - (i ? stamps[i - 1] : start));
  const win = slowestWindow(stamps, start, end);
  const stat = (v) => ({
    mean: v.length ? round(v.reduce((s, x) => s + x, 0) / v.length) : null,
    p50: round(percentile(v, 50)),
    p95: round(percentile(v, 95)),
    p99: round(percentile(v, 99)),
    max: v.length ? round(Math.max(...v)) : null,
  });
  return {
    frames: stamps.length,
    durationMs: round(durationMs, 1),
    avgFps: durationMs > 0 ? round((stamps.length * 1000) / durationMs) : 0,
    slowestWindowFps: win ? win.fps : null,
    slowestWindowStartS: win ? round(win.startMs / 1000) : null,
    frameMs: stat(intervals),
    cpuMs: stat(cpuMs),
  };
}

/** Pass/fail checks: average fps, slowest 1-second window, draw calls and triangles all gate. */
export function evaluateBench({ avgFps, slowestWindowFps, calls, triangles }, t = BENCH_THRESHOLDS) {
  const checks = [
    { id: 'avgFps', label: 'Average fps', value: avgFps, limit: `≥ ${t.minAvgFps}`, pass: avgFps >= t.minAvgFps, gating: true, requirement: '14.10' },
    { id: 'slowestWindowFps', label: 'Slowest 1-s window fps', value: slowestWindowFps, limit: `≥ ${t.minWindowFps}`, pass: slowestWindowFps != null && slowestWindowFps >= t.minWindowFps, gating: true, requirement: '12.11' },
    { id: 'calls', label: 'Draw calls', value: calls, limit: `≤ ${t.maxCalls}`, pass: calls <= t.maxCalls, gating: true, requirement: '14.9' },
    { id: 'triangles', label: 'Triangles', value: triangles, limit: `≤ ${t.maxTriangles}`, pass: triangles <= t.maxTriangles, gating: true, requirement: '14.9' },
  ];
  return { checks, pass: checks.every((c) => c.pass || !c.gating) };
}

/** True for renderer strings of software rasterisers, which are not hardware measurements. */
export function isSoftwareRenderer(renderer) {
  return /swiftshader|llvmpipe|softpipe|basic render|microsoft basic|software rasterizer/i.test(String(renderer ?? ''));
}

/** kiroween-bench-2025-10-31T18-05-09.json (local time). */
export function benchFilename(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `kiroween-bench-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}-${p(date.getMinutes())}-${p(date.getSeconds())}.json`;
}

const MB = 1024 * 1024;
const toMb = (b) => (typeof b === 'number' && Number.isFinite(b) ? round(b / MB, 1) : null);

/**
 * Assemble the benchmark JSON. raw: { seconds, warmupMs, start, end, stamps, cpuMs, heap, info, gpu,
 * env, scene, errors, hiddenDuringRun, timestamp, page }. heap: { load, start, peak, end } in bytes, or null.
 */
export function buildBenchResult(raw) {
  const frames = summarizeFrames(raw.stamps, raw.start, raw.end, raw.cpuMs ?? []);
  const software = isSoftwareRenderer(raw.gpu?.renderer);
  const { checks, pass } = evaluateBench({ ...frames, calls: raw.info.calls, triangles: raw.info.triangles });
  const heap = raw.heap && typeof raw.heap.peak === 'number'
    ? {
      available: true,
      pageLoadMB: toMb(raw.heap.load),
      startMB: toMb(raw.heap.start),
      peakMB: toMb(raw.heap.peak),
      endMB: toMb(raw.heap.end),
      peakIncreaseFromLoadMB: typeof raw.heap.load === 'number' ? toMb(raw.heap.peak - raw.heap.load) : null,
    }
    : { available: false };
  const notes = [];
  if (software) notes.push('Software rendering: not a hardware measurement.');
  if (raw.seconds < 60) notes.push(`Short run (${raw.seconds} s): requirement 14.10 asks for 60 s.`);
  if (raw.hiddenDuringRun) notes.push('The page was hidden during the run; the result is not valid.');
  if (raw.errors?.length) notes.push(`Page errors: ${raw.errors.join('; ')}`);
  return {
    schema: BENCH_SCHEMA,
    timestamp: raw.timestamp,
    page: raw.page,
    durationS: raw.seconds,
    warmupS: raw.warmupMs / 1000,
    environment: { ...raw.env, gpu: raw.gpu, softwareRendering: software },
    frames,
    heap,
    renderer: raw.info,
    scene: raw.scene,
    pageMemoryIncreaseMB: null, // requirement 14.11: owner-measured in Edge Task Manager, see docs/hd520-benchmark.md
    thresholds: BENCH_THRESHOLDS,
    checks,
    pass: pass && !raw.hiddenDuringRun,
    validHardwareRun: !software && !raw.hiddenDuringRun && raw.seconds >= 60,
    notes,
  };
}
