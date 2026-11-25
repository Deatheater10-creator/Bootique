# 3D proof of concept: Requirement 14 report

Generated 2026-11-20T16:54:54.317Z by `node scripts/poc-report.mjs docs/benchmarks/headless-swiftshader-sample.json docs/benchmarks/kiroween-bench-2026-11-20T17-55-39.json --memory-mb 14 --memory-before-mb 58 --owner-note Owner typed summary for the HD 520 run: GPU Intel(R) HD Graphics 520; average 60.5 fps; slowest 1-s window 56 fps; peak memory increase 14 MB (Edge Task Manager); 60 s; starting tab memory about 58 MB. --owner-note Discrepancy: the JSON records 60.05 fps average and 59 fps slowest 1-s window; the typed summary says 60.5 and 56. Both pass (limits 30 and 24 fps). This report uses the JSON as the measured source and records the typed values as owner-reported. --owner-note Vsync cap: 60 fps is almost certainly the display refresh limit (frame time p50 16.7 ms, p99 16.9 ms). It shows the target is met, not how much GPU headroom remains. CPU work per frame averaged 0.98 ms. --owner-note Browser zoom: devicePixelRatio 0.5 with a 2640 x 1288 CSS viewport means Edge was at 50% zoom. The drawing buffer was 1320 x 644 device pixels, the physical window size. At 100% zoom on the same screen it would be about the same size, so the run is representative; the next run should use 100% zoom (Ctrl+0) for consistency. --owner-note Memory: the 14.11 value (14 MB increase from about 58 MB) is the owner Edge Task Manager reading. The JS heap peak in the JSON (14.7 MB) is a different metric (JS heap only, absolute, not an increase).`. Do not edit by hand; re-run the script.

Known limitations and conventions: [3d-poc-notes.md](3d-poc-notes.md). Owner benchmark steps: [hd520-benchmark.md](hd520-benchmark.md).

## Verdict

**PASS**: every Requirement 14 value that was measured passes, and the HD 520 performance and memory values are measured.

HD 520 result: kiroween-bench-2026-11-20T17-55-39.json (HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0), 2026-11-20T15:55:39.020Z).

## Benchmark files

- `headless-swiftshader-sample.json`: software rendering — not target hardware (ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver), headless Microsoft Edge 158.0.0.0); 2026-11-20T15:22:46.306Z; 10 s after a 3 s warm-up; page verdict FAIL (does not count as the HD 520 result).
  - **Software rendering — not target hardware.** The browser drew the scene on the CPU, so the frame rates say nothing about the HD 520.
  - Canvas 1000 x 900 px, devicePixelRatio 1, applied pixel ratio 1; vendor Google Inc. (Google) (WEBGL_debug_renderer_info).
  - User agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0
- `kiroween-bench-2026-11-20T17-55-39.json`: HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0); 2026-11-20T15:55:39.020Z; 60 s after a 3 s warm-up; page verdict PASS.
  - Canvas 1320 x 644 px, devicePixelRatio 0.5, applied pixel ratio 0.5; vendor Google Inc. (Intel) (WEBGL_debug_renderer_info).
  - User agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0

## Requirement 14 values

"measured" = read in a browser (device and browser in Source); "measured offline" = computed from the GLB files by Node; "estimated" = from code or unit tests, not timed; "not measured" = no data yet.

| Req | Value | Limit | Result | Status | Measured value | Source (device / browser) |
| --- | --- | --- | --- | --- | --- | --- |
| 14.10 | Average fps over 60 s on the HD 520 | ≥ 30 fps | PASS | measured | 60.05 fps over 60 s | HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| 14.10 | Average fps over 60 s on the HD 520 (other run, does not count) | ≥ 30 fps | FAIL (not counted) | measured, software | 6.04 fps over 10 s | software rendering — not target hardware (ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver), headless Microsoft Edge 158.0.0.0) |
| 12.11 | Slowest 1-second window on the HD 520 | ≥ 24 fps | PASS | measured | 59 fps | HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| 12.11 | Slowest 1-second window on the HD 520 (other run, does not count) | ≥ 24 fps | FAIL (not counted) | measured, software | 5 fps | software rendering — not target hardware (ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver), headless Microsoft Edge 158.0.0.0) |
| — | Frame time p50 / p95 / p99 / max on the HD 520 | information | n/a | measured | 16.7 / 16.8 / 16.9 / 33.2 ms | HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| — | Frame time p50 / p95 / p99 / max on the HD 520 (other run, does not count) | information | n/a (not counted) | measured, software | 166.5 / 183.2 / 199.8 / 199.8 ms | software rendering — not target hardware (ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver), headless Microsoft Edge 158.0.0.0) |
| 14.9 | Draw calls | ≤ 10 | PASS | measured | 4 | renderer.info in HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| 14.9 | Triangles per frame | ≤ 40,000 | PASS | measured | 25,628 | renderer.info in HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| 14.9 | Triangles in the GLB files (avatar + cape) | ≤ 40,000 | PASS | measured offline | 16,368 + 9,212 = 25,580 | GLB files read with @gltf-transform/core |
| 14.4 | Texture count (renderer.info.memory.textures) | information | n/a | measured | 4 | renderer.info in HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| 14.4 | Textures stored in the GLB files | information | n/a | measured offline | 0 | GLB files |
| 14.5 | JS heap start / peak / end | information | n/a | measured | 13.6 / 14.7 / 14 MB | HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| 14.9 | GLB size (avatar + cape) | ≤ 3 MB (3,000,000 bytes) | PASS | measured offline | 509,452 + 303,180 = 812,632 bytes | file sizes on disk |
| 14.11 | Peak page memory increase (Edge Task Manager) | ≤ 300 MB | PASS | measured | 14 MB (before the run 58 MB) | owner, --memory-mb; HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| 14.8 | Cape clearance outside the shoulder/neck region (y < 1.40 m) | ≥ 3 mm | PASS | measured offline | min clearance outside the contact region 23.43 mm at [0.009, 1.398, -0.120] (limit 3.00 mm) | scripts/fit-check.mjs, rest pose |
| 6.3 | Cape max penetration into the body | ≤ 3 mm (information for the cape) | PASS | measured offline | max penetration 0.00 mm (limit 3.00 mm) | scripts/fit-check.mjs, rest pose |
| 14.8 | Cape hem height | within 20 mm of the floor | PASS | measured offline | hem y 10.00 mm to 10.00 mm, at most 0.00 mm from target 10.00 mm (tolerance 10.00 mm) | scripts/fit-check.mjs |
| 14.2 | Cape edge thickness (lining to outer shell) | ≥ 2 mm | PASS | measured offline | min 3.26 mm, max 3.50 mm | scripts/lib/cape-checks.mjs |
| 14.7 | Lights | exactly 1 directional + 1 hemisphere | PASS | measured | 1 directional, 1 hemisphere, 0 other | scene traversal in HD 520 (ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11), Microsoft Edge 158.0.0.0) |
| 14.4–14.6 | Overlay (fps, draw calls, triangles, textures, JS heap or "n/a") | refreshed at least once per second | PASS (not measured) | estimated | refreshed every 500 ms; heap shows "n/a" without performance.memory | code inspection (dev/3d-poc.js) and tests/poc-view.test.js; not timed by this script |
| 14.3 | Orbit 360°, zoom 1x–3x, presets Front / Back / Left / Right / Three-quarter | all present | PASS (not measured) | estimated | Right = azimuth π/2 (viewer's right), Left = 3π/2 | tests/poc-view.test.js and tests/poc-3d.test.js; not measured by this script |

## Fit check (offline, rest pose)

| Check | Result | Limit | Detail |
| --- | --- | --- | --- |
| Avatar triangles | PASS | 12000–20000 | avatar has 16368 triangles |
| Avatar bones | PASS | 25–40 | avatar has 30 bones |
| Avatar required bones | PASS | head, spine, handL, handR | avatar has head, spine, handL, handR |
| Avatar clips | PASS | exactly stand, lying | avatar clips: stand, lying |
| cape-black-floor: Clearance outside contact region | PASS | ≥ 3.00 mm | min clearance outside the contact region 23.43 mm at [0.009, 1.398, -0.120] (limit 3.00 mm) |
| cape-black-floor: Max penetration into body | info | ≤ 3.00 mm | max penetration 0.00 mm (limit 3.00 mm) |
| cape-black-floor: Landmark neckline | PASS | ≤ 20.00 mm | landmark neckline is 15.99 mm from the body (tolerance 20.00 mm) |
| cape-black-floor: Landmark shoulderL | PASS | ≤ 20.00 mm | landmark shoulderL is 16.00 mm from the body (tolerance 20.00 mm) |
| cape-black-floor: Landmark shoulderR | PASS | ≤ 20.00 mm | landmark shoulderR is 16.00 mm from the body (tolerance 20.00 mm) |
| cape-black-floor: Hem height | PASS | ≤ 10.00 mm from 10.00 mm | hem y 10.00 mm to 10.00 mm, at most 0.00 mm from target 10.00 mm (tolerance 10.00 mm) |
| cape-black-floor: Extent cape-black-floor_outer | PASS | ≥ 0.001 m | cape-black-floor_outer: extent 0.8902 x 1.5452 x 0.3305 m |
| cape-black-floor: Extent cape-black-floor_lining | PASS | ≥ 0.001 m | cape-black-floor_lining: extent 0.8833 x 1.5449 x 0.3261 m |

Fit check overall: PASS.

## Asset files

| File | Bytes | Triangles | Textures |
| --- | --- | --- | --- |
| `public/assets/models/avatar.glb` | 509,452 | 16,368 | 0 |
| `public/assets/3d/garments/cape-black-floor.glb` | 303,180 | 9,212 | 0 |

## Owner-reported figures and notes

Supplied with `--owner-note`. The benchmark JSON stays the measured source for the table above.

- Owner typed summary for the HD 520 run: GPU Intel(R) HD Graphics 520; average 60.5 fps; slowest 1-s window 56 fps; peak memory increase 14 MB (Edge Task Manager); 60 s; starting tab memory about 58 MB.
- Discrepancy: the JSON records 60.05 fps average and 59 fps slowest 1-s window; the typed summary says 60.5 and 56. Both pass (limits 30 and 24 fps). This report uses the JSON as the measured source and records the typed values as owner-reported.
- Vsync cap: 60 fps is almost certainly the display refresh limit (frame time p50 16.7 ms, p99 16.9 ms). It shows the target is met, not how much GPU headroom remains. CPU work per frame averaged 0.98 ms.
- Browser zoom: devicePixelRatio 0.5 with a 2640 x 1288 CSS viewport means Edge was at 50% zoom. The drawing buffer was 1320 x 644 device pixels, the physical window size. At 100% zoom on the same screen it would be about the same size, so the run is representative; the next run should use 100% zoom (Ctrl+0) for consistency.
- Memory: the 14.11 value (14 MB increase from about 58 MB) is the owner Edge Task Manager reading. The JS heap peak in the JSON (14.7 MB) is a different metric (JS heap only, absolute, not an increase).

## Notes

- Draw calls, triangles per frame, textures and lights do not depend on the GPU, so a software-rendered run is accepted as a measurement of those counts. Frame rates are not.
- The per-frame triangle count includes the 48-triangle floor disc; the GLB count does not.
- Peak page memory increase (14.11) is read by the owner in Edge Task Manager (Shift+Esc); the JS heap is only part of it.
- Headless runs are not proof of laptop performance (tasks.md, Notes).
