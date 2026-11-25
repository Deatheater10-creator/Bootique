# 3D proof of concept: notes

Development-only page `dev/3d-poc.html` (3D Costume Studio, Phase 1). Not part of the app build.

## Preset views

Azimuth is three.js `Spherical.theta`: measured around +Y from +Z, increasing towards +X. The avatar faces +Z.
"Left" and "Right" name where the camera goes as seen by a viewer who starts at the front:
Right (π/2) moves the camera to the viewer's right (+X), Left (3π/2) to the viewer's left (-X).
All presets use polar π/2 (camera at the orbit target height, 1.0 m), as in design.md.

## Overlay

FPS counts frames actually rendered in the last second. Rendering is on demand, so FPS is 0 while
the scene is idle. Draw calls and triangles describe the last rendered frame. JS heap reads
`performance.memory.usedJSHeapSize` (Chromium only) and shows "n/a" elsewhere.

## Benchmark mode

`/dev/3d-poc.html?bench=N` (N seconds, default 60, clamped to 5..600; the "Start 60 s benchmark"
button opens `?bench=60`). After loading, the page renders continuously for a 3 s warm-up that is not
measured, then for N seconds while the camera orbits 360° every 12 s and zooms smoothly 1x → 3x → 1x
every 20 s. Mouse input is off during the run. Afterwards the page goes back to on-demand rendering.
The scene is unchanged (4 draw calls).

The results panel shows PASS or FAIL (average ≥ 30 fps, no 1-second window below 24 fps, ≤ 10 draw
calls, ≤ 40,000 triangles), frame-time p50/p95/p99/max, JS heap start/peak/end ("n/a" without
`performance.memory`), renderer counts, canvas size and pixel ratios, and the unmasked GPU string.
"Copy JSON" and "Download JSON" (`kiroween-bench-<date>.json`) export the result (helpers in
`dev/lib/poc-bench.js`). A warning appears when the GPU string names SwiftShader, llvmpipe or
Microsoft Basic Render: software rendering is not a hardware measurement.

Owner steps: [hd520-benchmark.md](hd520-benchmark.md). Report: `node scripts/poc-report.mjs <json ...>
[--memory-mb N]` writes [3d-poc-report.md](3d-poc-report.md). The page memory increase
(requirement 14.11) is read by the owner in Edge Task Manager; the page cannot measure it.
`benchmarks/headless-swiftshader-sample.json` is a 10 s headless SwiftShader run, kept as a format
sample only.

## Known limitations

- Cape folds are shallow (at most 28 mm at the hem) and barely visible from the back, even with the
  camera-relative key light. Accepted by the owner for the PoC; to be improved in the Phase 3 asset work.
- In the lying pose the cape stands up like a stiff sheet: it is weighted only to spine and shoulder
  bones and its drape is baked for standing.
- Seams where avatar zones overlap are visible at the hips at 2x zoom.
- Two bone textures are uploaded per frame, because the avatar and the cape use separate Skeleton
  objects (same bones).
- All visual checks so far ran on SwiftShader in headless Edge, not on the Intel HD 520 target.
