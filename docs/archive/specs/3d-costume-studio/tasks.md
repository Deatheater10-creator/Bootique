# Implementation Plan: 3D Costume Studio (seven-task delivery plan)

## Overview

The hackathon deadline is a few days away. The seven tasks below are sequential: Task N must be complete and owner-approved before Task N+1 starts.

- Essential goal: a working, integrated 3D costume studio inside Kiroween.
- Priority costumes: The Nocturne Count and The Sacrificed Rook, both as genuine 3D geometry. The Rook must be clearly recognisable in its standing and sacrificed (fallen) states.
- Coven Witch is an optional stretch goal and must not delay the priority costumes.
- The procedurally generated mannequin stays. The CC0 avatar swap is deferred; Requirement 3.8 is recorded as a deviation and the avatar is credited as original work.
- `?studio=3d` is a temporary per-session switch for development and integration. 3D does not become the default until final HD 520 results exist and the owner approves.
- No Blender, paid services or unnecessary dependencies.
- Preserve the 2D renderer, existing 3D assets, the PoC, the Left/Right camera conventions (Right = camera at azimuth π/2, the viewer's right) and all existing tests.
- Do NOT implement the unapproved Witch/Vampire/Superhero 2D corrections that are still in the working tree.
- Headless browser results are not proof of laptop performance. If a benchmark fails, propose the smallest practical optimisation.

## Completed foundation (before restructuring)

- Dependencies: `three@0.187.0` and `@gltf-transform/core@4.5.1`.
- `scripts/lib/mesh.mjs`, `scripts/gen-avatar.mjs`, `scripts/inspect-glb.mjs`.
- `public/assets/models/avatar.glb`: 16,368 triangles, 30 bones, 11 zones, clips `stand` and `lying`.
- Cape generation: `scripts/gen-cape.mjs`, `scripts/verify-cape.mjs`, `scripts/lib/clearance.mjs`, `scripts/lib/cape-spec.mjs`, `scripts/lib/cape-checks.mjs`, producing `public/assets/3d/garments/cape-black-floor.glb` (9,212 triangles).
- PoC page: `dev/3d-poc.html`, `dev/3d-poc.js`, `dev/lib/poc-3d.js` (rebind by bone name, avatar zone merge, `setHiddenZones`, cape shell+rim merge, 4 draw calls), `dev/lib/poc-view.js` (presets, overlay).
- `docs/3d-poc-notes.md` (known limitations, including owner-accepted shallow cape folds).
- Tests: cape-asset, poc-3d, poc-view. Last verified: 225 tests passing, build OK.

## Tasks

- [x] 1. Prove the 3D foundation on the target HD 520
  - Objective: show that the existing avatar, cape and PoC meet fit and performance targets on the owner's HD 520 laptop.
  - Work:
    - Re-run the tests and build baseline.
    - Offline fit checker `scripts/fit-check.mjs`: penetration over 3 mm fails with depth in mm (exactly 3 mm passes); landmark and hem tolerances reported in mm; PoC cape rule (at least 3 mm outside except the shoulder/neck contact region); mesh extent at least 0.001 on all axes; avatar 12k–20k triangles, 25–40 bones including `head`, `spine`, `handL`, `handR`, clips exactly `stand` and `lying`.
    - Property test for the fit and avatar checks (design Property 16, fit/avatar part).
    - Timed benchmark mode on the PoC page, `?bench=60`: continuous auto-orbit and zoom for N seconds; records average fps, slowest 1-second window fps, frame-time percentiles, peak JS heap where available, draw calls, triangles, textures and GPU renderer string; shows results on the page and offers JSON download/copy.
    - `scripts/poc-report.mjs` writes `docs/3d-poc-report.md` from benchmark JSON plus fit/asset checks, marking each value as measured (device/browser) or estimated/not measured, and linking `docs/3d-poc-notes.md`.
    - Step-by-step owner instructions in `docs/hd520-benchmark.md`.
  - Acceptance criteria:
    - Fit checker and tests pass.
    - At most 10 draw calls, 40,000 triangles and 3 MB GLB.
    - On the owner's HD 520 laptop: average at least 30 fps over 60 s and peak memory increase at most 300 MB (owner-measured; if failing, the smallest optimisation is proposed and the owner decides).
    - The report lists every Requirement 14 value as measured or not measured.
  - Validation: full test suite, build, fit checker, owner-run benchmark JSON fed into the report.
  - _Requirements: 3.1, 3.2, 3.5, 4.3, 6.3, 6.4, 6.5, 6.9, 12.11, 12.13, 14.4–14.12, 18.1_

- [ ] 2. Core 3D pipeline
  - Objective: build the manifest-driven loading and scene-building pipeline under `src/three/` as new files only.
  - Work:
    - `src/three/material-map.js`, `src/data/manifest3d.js`, `src/three/resolve-scene.js`.
    - Validator `src/three/validator.js` and `scripts/validate-assets.mjs` (reports all violations).
    - `scripts/coverage.mjs`.
    - `src/three/asset-path.js` (same-origin) and `src/three/asset-loader.js` (cache, dispose, 15 s timeout, at most 3 retries, placeholders).
    - `src/three/scene-builder.js` reusing the PoC rebind/merge/zone logic (moved or shared; the PoC page keeps working).
  - Acceptance criteria:
    - The PoC cape scene builds through the pipeline with the same visuals and at most 5 draw calls.
    - Nothing in `src/three/` enters the main bundle.
    - `manifest.js` is unchanged.
  - Validation: unit and property tests (design Properties 1–9), full suite, build, main bundle unchanged.
  - _Requirements: 2.2–2.4, 2.9, 2.10, 3.6, 3.7, 4.2–4.4, 5.1–5.14, 6.1, 6.2, 6.7, 6.8, 7.1–7.15, 13.3–13.9, 16.2–16.4, 18.5_

- [ ] 3. Reference costume: The Nocturne Count
  - Objective: deliver the Nocturne Count as genuine 3D garments that fit the avatar within budget.
  - Work:
    - Procedural generators for `gown-satin-buttoned`, `cape-high-collar` (standing collar, crimson lining, deeper folds than the PoC cape; the PoC cape stays untouched), `heels-satin`, `gloves-white` (pearl), `choker-garnet`.
    - Layer offsets of at least 4 mm per layer.
    - `manifest3d` entries with credits.
    - `scripts/check-budgets.mjs` and the budget property test (Property 16, budget part).
    - Optional stretch: Coven Witch (`dress-violet-lace`, `corset-lace`, `boots-heeled-black`, `hat-witch-classic`, `broom-twig`), only if it does not delay Tasks 4–7.
  - Acceptance criteria:
    - Every Nocturne Count item is a genuine 3D mesh that passes the fit checker.
    - No poke-through between layers.
    - The outfit stays within budget: at most 80,000 triangles, 25 draw calls and 6 MB.
    - The validator passes.
    - Front, back, side and three-quarter screenshots exist.
  - Validation: fit checker, budget check, validator, full suite, screenshots reviewed by the owner.
  - _Requirements: 4.1, 4.5–4.7, 6.3–6.6, 8.1, 8.2, 12.1–12.6, 13.3_

- [ ] 4. The Sacrificed Rook: standing and sacrificed states
  - Objective: deliver the Sacrificed Rook with clearly readable standing and toppled states.
  - Work:
    - `bodysuit-phantom` (skinned base layer) and `boots-heeled-black` (skinned).
    - `tower-rook`: rigid, ivory stone-like, attached to the spine bone, crenellated parapet, stepped base, arm slots; hides `torso`, `legL`, `legR`, never the arms.
    - `headpiece-rook`: rigid, on the head bone.
    - `effect-rook-debris`: separate rubble meshes.
    - Sacrificed state: `lying` clip with the toppled tower and debris at authored offsets; if debris fails to load, the lying pose still plays with an error notice.
    - Fix lying-pose floor contact if needed.
    - Manifest entries.
  - Acceptance criteria:
    - Both states switch correctly and read clearly as standing rook and toppled rook in screenshots.
    - The tower never deforms.
    - The outfit stays within budget.
    - Fit checker and validator pass.
  - Validation: fit checker, budget check, validator, full suite, screenshots reviewed by the owner.
  - _Requirements: 8.3–8.12, 8.13, 12.1–12.6_

- [ ] 5. Interactive studio: inspect and customise
  - Objective: make the 3D viewer interactive, accessible and efficient for both priority costumes.
  - Work:
    - Camera math and controls, generalising the PoC logic: Arrow Left/Right rotate 15°, `+`/`−`/`0` zoom, presets, polar clamp, pan clamped or disabled.
    - Selection: raycast, at most 5 px movement counts as click (otherwise drag), Escape/empty space/avatar clears, single emissive tint with exact restore.
    - Colour overrides: palette-based, one record per componentId+slot, invalid arguments are a no-op with an error, 2D records stay valid.
    - `src/three/viewer3d.js`: `setOutfit`, `setColour`, `setView`, `select`, idempotent `destroy`; on-demand rendering; pixel ratio at most 1.5; no shadows or post-processing.
    - Component list with roving focus (`nextIndex`/`tabStops`) and a live region (`announcementFor`).
    - Outfit switcher (Nocturne Count, Sacrificed Rook, PoC cape outfit) and Rook state switcher.
    - Reduced motion support.
    - Simplified quality step-down: lower pixel ratio first, then offer 2D.
    - Dev harness `dev/3d-studio.html`.
    - Sway is deferred.
  - Acceptance criteria:
    - Every orbit, zoom, view and selection action works by keyboard.
    - Selection and recolour work on both priority costumes.
    - Idle rendering is 0 fps.
    - Property tests (Properties 10–15) and jsdom tests pass.
  - Validation: property tests, jsdom tests, full suite, build, manual check in the dev harness.
  - _Requirements: 1.7–1.9, 4.9, 9.1–9.10, 10.1–10.11, 11.1–11.9, 12.8–12.10, 12.12_

- [ ] 6. Integration into Kiroween behind the `?studio=3d` switch
  - Objective: mount the studio on the Create page only when the switch is on, leaving the default app unchanged.
  - Work:
    - `src/three-flag.js`: default off; `?studio=3d` and/or a stored per-session setting; WebGL2 detection, with the flag ignored when WebGL2 is unavailable.
    - Lazy dynamic import with a 10 s timeout and fallback.
    - The existing 2D garment preview (`createGarmentPreview`, unchanged) is the fallback where 3D cannot run.
    - Mount the studio on the Create page only when the switch is on; with the flag off the DOM is byte-identical to before.
    - WebGL context loss/restore handling.
    - Screenshot save through `storage/media.js`.
    - `scripts/check-bundle.mjs`: no Three.js in the default bundle; lazy chunk at most 250 KB gzipped.
    - Integration tests: flag off, no WebGL2, import failure, double destroy, protected files byte-identical.
  - Acceptance criteria:
    - Switch off: the app is unchanged.
    - Switch on: the studio works on the Create page with both priority costumes.
    - Bundle checks pass.
    - 2D thumbnails are unchanged.
  - Validation: integration tests, bundle check, full suite, build.
  - _Requirements: 1.1–1.6, 2.1, 2.5–2.8, 13.2, 15.1–15.7, 17.1–17.6_

- [ ] 7. Hackathon-ready delivery
  - Objective: produce a verified, honestly documented demo build.
  - Work:
    - Owner decides whether to approve or revert the pending Witch/Vampire/Superhero 2D edits (backups in `.kiro/specs/costume-visual-upgrade/visual-review/backup/`) before the final build.
    - Owner runs the final studio benchmark on the HD 520 with the Nocturne Count and the Sacrificed Rook.
    - Owner decides whether 3D becomes the default.
    - Run the full suite, build, budget, fit, validator, coverage and bundle checks.
    - README/demo script, credits and licences, known limitations and deviations (CC0 avatar deferral, sway deferral, catalogue coverage deferral, shallow PoC cape folds).
    - Final screenshots.
    - Remove temporary tooling in `%TEMP%`.
  - Acceptance criteria:
    - All checks pass.
    - HD 520 results are recorded as measured.
    - The demo works from a fresh build plus preview.
    - Limitations are stated honestly.
    - 3D is the default only with owner approval.
  - Validation: all automated checks, owner-run HD 520 benchmark, fresh build and preview.
  - _Requirements: 12.11, 12.13, 13.10, 18.2–18.6_

## Deferred (recorded, not silently removed)

- CC0 avatar swap (Requirement 3.8).
- Remaining catalogue items in 3D (Phase 6); the coverage report lists them.
- Fabric sway (Requirement 4.8).
- Full multi-step quality controller and memory-tier step-down (simplified in Task 5).
- Midnight Vanguard in 3D.
- Deeper folds for the PoC cape (Phase 3+ asset work).

## Notes

- Tasks are gated sequentially: Task N+1 starts only after Task N is complete.
- The owner approves the result at the end of each task.
- Headless browser results are not hardware proof; performance claims rely on owner measurements on the HD 520.
