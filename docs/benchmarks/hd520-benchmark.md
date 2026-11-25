# HD 520 benchmark result (Task 1)

Results record for the owner's run of `/dev/3d-poc.html?bench=60` on the target laptop.
How to run it again: [../hd520-benchmark.md](../hd520-benchmark.md). Full Requirement 14 report: [../3d-poc-report.md](../3d-poc-report.md).

## Run

| Item | Value |
| --- | --- |
| File | [`kiroween-bench-2026-11-20T17-55-39.json`](kiroween-bench-2026-11-20T17-55-39.json) (copied unchanged from the owner's Downloads folder) |
| Time | 2026-11-20T15:55:39.020Z |
| GPU | ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11) |
| Browser | Microsoft Edge 158.0.0.0 |
| Software rendering | false (`validHardwareRun: true`) |
| Duration | 60 s after a 3 s warm-up, 3,603 frames |
| Canvas | CSS 2640 x 1288, devicePixelRatio 0.5, drawing buffer 1320 x 644 device pixels |
| Frame time p50 / p95 / p99 / max | 16.7 / 16.8 / 16.9 / 33.2 ms |
| CPU time per frame (mean) | 0.98 ms |
| Textures (renderer.info) | 4 |
| JS heap start / peak / end | 13.6 / 14.7 / 14.0 MB |
| Page verdict | PASS |

## Acceptance criteria

Measured values come from the JSON unless marked otherwise.

| Criterion | Measured | Limit | Result |
| --- | --- | --- | --- |
| Average fps over 60 s (14.10) | 60.05 fps | ≥ 30 fps | PASS |
| Slowest 1-second window (12.11) | 59 fps | ≥ 24 fps | PASS |
| Draw calls (14.9) | 4 | ≤ 10 | PASS |
| Triangles per frame (14.9) | 25,628 (GLB files: 16,368 + 9,212 = 25,580, plus the 48-triangle floor) | ≤ 40,000 | PASS |
| GLB size, avatar + cape (14.9) | 812,632 bytes (509,452 + 303,180), measured offline | ≤ 3 MB (3,000,000 bytes) | PASS |
| Peak page memory increase (14.11) | 14 MB (Edge Task Manager, owner-reported; before the run about 58 MB) | ≤ 300 MB | PASS |
| Fit checks (`node scripts/fit-check.mjs`) | avatar 16,368 triangles, 30 bones, clips stand/lying; cape clearance 23.43 mm, penetration 0.00 mm, hem 0.00 mm off target, landmarks 16 mm | see the report | PASS |

## Notes

- **Typed summary vs JSON.** The owner's typed summary says average 60.5 fps and slowest 1-s window 56 fps. The JSON says 60.05 fps and 59 fps. Both pass. The JSON is used as the measured source; the typed values are recorded as owner-reported.
- **Vsync cap.** 60 fps is almost certainly the display refresh limit: frame times sit at 16.7–16.9 ms. The result shows the target is met but not how much GPU headroom remains. CPU work per frame was about 1 ms (mean 0.98 ms).
- **Browser zoom.** devicePixelRatio 0.5 with a 2640 x 1288 CSS viewport means Edge was at 50% zoom. The page drew 1320 x 644 device pixels, the physical window size. At 100% zoom on the same screen the drawing buffer would be about the same size, so the measurement is representative. The next run should use 100% zoom (Ctrl+0) for consistency.
- **Memory.** The 14 MB increase (from about 58 MB) is the owner's Edge Task Manager reading. The JS heap peak in the JSON (14.7 MB) is a different metric: only the JS heap, as an absolute size.

## Earlier SwiftShader results (software rendering — not target hardware)

File [`headless-swiftshader-sample.json`](headless-swiftshader-sample.json): headless Microsoft Edge 158.0.0.0 with the SwiftShader software rasteriser, 10 s run, 2026-11-20T15:22:46.306Z. The CPU drew the scene, so these frame rates say nothing about the HD 520 and do not count for any criterion.

| Value | Measured |
| --- | --- |
| Average fps | 6.04 fps over 10 s |
| Slowest 1-second window | 5 fps |
| Frame time p50 / p95 / p99 / max | 166.5 / 183.2 / 199.8 / 199.8 ms |
| Draw calls / triangles / textures | 4 / 25,628 / 4 |
