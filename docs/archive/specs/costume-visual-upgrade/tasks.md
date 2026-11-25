# Implementation Plan: Costume Visual Upgrade

## Overview

The design uses JavaScript (vanilla JS, Vite, `node --test`), so all tasks use JavaScript. Work follows the design's staged delivery (stages 0 to 12). Each stage ends with `npm test` and `npm run build` passing. Measurement modules (geometry, silhouette, fit check, hit-test, viewer logic) are built first, so later costume and pose work can be checked by tests. Side and back poses are gated: a pose becomes `ready` only when `poseReadiness` passes, and front art is never mirrored or rotated into back or side art. Procedural artwork is described as illustration, never as photorealistic.

## Tasks

- [x] 1. Stage 0: Test infrastructure and geometry
  - [x] 1.1 Add test tooling and record the baseline
    - Run `npm test` and `npm run build` and record the baseline test count (expected 32) and build result in `.kiro/specs/costume-visual-upgrade/baseline.md`
    - Add `fast-check` and `jsdom` to `devDependencies` in `package.json`; add no 3D or WebGL package
    - Create `tests/helpers/register.mjs` (calls `module.register('./css-loader.mjs', import.meta.url)`), `tests/helpers/css-loader.mjs` (resolves `.css` imports to an empty module) and `tests/helpers/dom.mjs` (jsdom window, `matchMedia` stub, `pointer(type, init)` helper)
    - Change the `test` script to `node --import ./tests/helpers/register.mjs --test "tests/**/*.test.js"`; confirm the 32 existing tests still pass and the build passes
    - _Requirements: 14.1, 14.2, 14.6, 14.7, 14.12_

  - [x] 1.2 Implement `src/engine/geometry.js`
    - Export `flatten`, `pathBounds`, `unionBounds`, `matrixOf`, `applyMatrix`, `invertMatrix`, `pointInContours`, `distanceToContours`, `scanExtent`, `mirrorContours`
    - Support absolute `M L H V C Q Z` and `A` (endpoint-to-centre conversion); return `null` bounds for unsupported commands; cache by path string in a bounded `Map`; no DOM access
    - _Requirements: 4.5, 4.6, 13.5, 13.6_

  - [ ]* 1.3 Write property test for geometry helpers
    - Create `tests/geometry.test.js` with arc and Bézier flattening examples
    - **Property 13: Geometry helpers are consistent under mirroring, translation and containment**
    - **Validates: Requirements 4.5, 4.6, 8.2**

- [x] 2. Stage 1: Verify the untested partial edits (velvet, foldStyle, rim, lace)
  - [x] 2.1 Write tests for the partial edits and fix any defects they expose
    - Create `tests/materials.test.js` covering the velvet gradient, the velvet rim (`rim: true` clipped to the shape), each `foldStyle` branch (`velvet`, `specular`, `hard`, `soft`, `creased`, `none`), no fold markup for `drape: 'rigid'`, and the lace cut-work pattern over an opaque backing with raised cord outlines
    - If a test fails because of a defect in `src/data/materials.js`, `src/engine/paint.js` or `src/engine/renderer.js`, fix the defect without changing public exports
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.7, 3.9_

  - [ ]* 2.2 Write property test for the velvet pile gradient
    - Create `tests/props/velvet-gradient.test.js`
    - **Property 6: Velvet pile is lighter and greyer at the edges than in the interior**
    - **Validates: Requirements 3.1**

  - [ ]* 2.3 Write property test for the edge rim
    - Create `tests/props/rim.test.js`
    - **Property 7: The edge rim is drawn if and only if the material has a rim**
    - **Validates: Requirements 3.2**

  - [ ]* 2.4 Write property test for fold style
    - Create `tests/props/fold-style.test.js`
    - **Property 8: Fold markup follows the material and is empty for rigid builds**
    - **Validates: Requirements 3.3, 3.4, 7.3**

  - [ ]* 2.5 Write property test and swatch test for material distinction
    - Create `tests/props/material-distinct.test.js`; render one swatch per catalogue material at one fixed colour and assert pairwise markup differs; assert velvet, satin, lace, leather, wool, tulle and vinyl differ in at least two Material_Signature parts
    - **Property 10: Different materials render different markup at the same colour**
    - **Validates: Requirements 3.5, 3.6, 3.8**

  - [ ]* 2.6 Write property test for opaque texture base
    - Create `tests/props/texture-base.test.js`
    - **Property 5: Textures are drawn over an opaque base**
    - **Validates: Requirements 2.3**

- [ ] 3. Checkpoint - Stage 1 complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Stage 2: Closure kind and Witch construction
  - [x] 4.1 Add the `closure` shape kind
    - In `src/engine/renderer.js` add a `closure` branch in `detailMarkup` (flat fill with darker outline and highlight, or round-capped stroke; no fabric shading, texture or folds; drawn on rigid builds too)
    - In `src/engine/placeholders.js` add `CLOSE` and `CLOSE_LINE` helpers
    - _Requirements: 13.7, 1.1_

  - [x] 4.2 Retag closures in the Witch templates
    - Retag grommets, lacing, buckles, straps and broom binding bands in `corset`, `hat-witch`, `boots` and `broom` from `D`/`S` to `CLOSE`/`CLOSE_LINE`
    - _Requirements: 1.3, 1.4, 1.6, 13.7_

  - [x] 4.3 Audit and fix Witch template construction
    - Check each `coven-witch` template against criteria 1.2 to 1.6 (dress: neckline facing, bust and waist shaping, two or more skirt folds radiating from the waist seam, hem with thickness; corset: four or more panel seams, boning on both sides of the lacing gap, grommets, crossed lacing; hat: brim underside, bent crown with stitched seam, band, buckle; boots: turned top edge, side seam, ankle creases, toe cap, sole edge, heel; broom: wood grain, individual twigs, two or more bindings)
    - Add the missing shapes (including a `closure` placket row on `dress-midi`) in `src/engine/placeholders.js`; keep each template a pure function
    - Keep the broom transform and existing renderer test expectations passing
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 13.1, 13.5_

  - [ ]* 4.4 Write the template conformance table tests
    - Create `tests/templates.test.js` with minimum shape counts per kind (`seam`, `fold`, `hem`, `closure`) and named features for each Witch template
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 13.3_

  - [ ]* 4.5 Write property tests for template purity and closure rendering
    - Create `tests/props/template-purity.test.js`
    - **Property 32: Templates and the painter are pure**
    - **Property 33: Every closure shape renders**
    - **Validates: Requirements 13.5, 13.6, 13.7**

- [x] 5. Stage 3: Opaque cape back panels
  - [x] 5.1 Write back-panel opacity tests and fix any defects
    - Create `tests/back-panel.test.js`: for `velvet-countess`, `coven-witch`, `night-sorcerer` and `last-heir`, every non-sheer cape or coat `back` panel base fill has `fill-opacity` 1, and a sheer back panel has 0.72; assert radiating shoulder folds and a hem; assert a velvet lining is opaque
    - Fix `src/engine/placeholders.js` or `src/engine/renderer.js` only if a test fails
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.6, 2.7, 2.8_

  - [ ]* 5.2 Write property test for back-panel opacity
    - Create `tests/props/back-panel-opacity.test.js`
    - **Property 4: Back-panel base opacity depends only on the material finish**
    - **Validates: Requirements 2.1, 2.2, 2.8**

- [x] 6. Checkpoint - Stages 2 and 3 complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Stage 4: Silhouette markers
  - [x] 7.1 Implement `src/engine/silhouette.js`
    - Export `MARKER_MARGIN` (7) , `MARKER_RULES` and `evaluateMarkers`; implement rules `top-above`, `bottom-below`, `wider-than`, `beyond-torso-both-sides`, `inside`, `covers`; derive `head`, `shoulders`, `hips` and `torso` extents from the pose; skip hidden, absent or missing-outline items
    - _Requirements: 1.7, 1.8, 5.5, 6.5_

  - [x] 7.2 Hook markers into `resolveOutfit` and add Witch markers
    - In `src/engine/renderer.js` call `evaluateMarkers` after the final sort inside `try/catch`; append `Silhouette marker "<id>" missing: ...` warnings; expose `resolved.markers` (additive); skip for composite images; keep public exports unchanged
    - Extend `validateOutfitRecord` in `src/data/catalogue.js` to check marker `id` uniqueness, `rule`, `item`, `anchor` and `ref`
    - Add the five Witch markers (hat apex, brim width, cape edge, skirt hem, broom top) to `coven-witch` in `src/data/outfits.js`
    - _Requirements: 1.7, 1.8, 1.9, 1.10, 14.4_

  - [ ]* 7.3 Write property test for marker rules
    - Create `tests/props/marker-rules.test.js`
    - **Property 1: Marker rules pass exactly when the feature clears its reference by the margin**
    - **Validates: Requirements 1.8, 5.5, 6.5**

  - [ ]* 7.4 Write property test for marker warnings
    - Create `tests/props/marker-warnings.test.js`
    - **Property 2: A failed marker produces exactly one warning that names it**
    - **Validates: Requirements 1.10, 5.10, 6.10**

  - [ ]* 7.5 Write Witch marker example tests
    - Create `tests/silhouette.test.js` asserting every Witch marker is `ok` at standing-front and zero warnings for `coven-witch`
    - _Requirements: 1.7, 1.8, 1.9_

- [x] 8. Stage 5: Mannequin fit, rook structure and layer order
  - [x] 8.1 Add `bodyOf`, pose contacts and anchor consistency tests
    - In `src/engine/mannequin.js` add `bodyOf(poseId)` returning `BODY` for standing-front and `LYING_BODY` for lying-side (null for others); keep `LYING_BODY` as its own drawing
    - In `src/data/poses.js` add a `contacts` list to standing-front built from anchor half widths
    - Create `tests/fit.test.js` with the 7.5 to 8 head-height check, anchor-on-outline checks for `crown`, `eyes`, `neck`, `shoulderL/R`, `waist`, `hip`, `knee`, `ankle`, `floor`, `handL/R`, and the torso widths at anchor heights; adjust outlines or anchors only if a check fails
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.10_

  - [x] 8.2 Implement `src/engine/fit-check.js`
    - Export `FIT_TOLERANCE` (6) and `fitReport(resolved)`; check contact gaps, waistline, neckline and hem against an authored fit profile table (values taken from current template geometry, passing on unmodified code), and canvas bounds
    - _Requirements: 4.5, 4.6, 4.7_

  - [ ]* 8.3 Write fit report tests
    - Add to `tests/fit.test.js` (append) tests that `fitReport` passes for every Reference_Costume garment at standing-front and that a deliberately shifted garment fails
    - _Requirements: 4.5, 4.6, 4.7_

  - [x] 8.4 Write rook structure and layer order tests
    - Create `tests/structure.test.js`: `sacrificed-rook` renders with zero warnings in `in-play` and `sacrificed`; tower in `structure` band between bodysuit and headpiece; layers flagged `data-rigid="true"` with no fold markup or animation; tower covers neck anchor to below knee anchor; headpiece on `crown` in both poses; a new structure template can be added without changing renderer exports; footwear is behind gowns and in front of tucked-in legwear; layers sort by `BANDS` index
    - Adjust the rook-tower template only if a check fails
    - _Requirements: 4.8, 4.9, 4.11, 7.1, 7.2, 7.3, 7.4, 7.5, 7.7_

  - [ ]* 8.5 Write property tests for outfits and layer order
    - Create `tests/props/outfit-invariants.test.js`
    - **Property 3: Every curated outfit resolves with zero warnings in every state**
    - **Property 9: Rigid components are flagged and never animated as fabric**
    - **Property 11: Footwear depth follows the main garment's declared legwear**
    - **Property 12: Layers are ordered back to front by band**
    - **Validates: Requirements 1.9, 4.8, 4.9, 4.11, 5.7, 6.7, 7.1, 7.3, 13.4**

- [x] 9. Checkpoint - Stages 4 and 5 complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Stage 6: Vampire reference costume
  - [x] 10.1 Add Vampire catalogue data
    - Add items `gown-satin-buttoned` and `cape-high-collar` (colours and materials from the design table) to `src/data/garments.js`, with `construction` notes
    - Add `'vampire'` to the `themes` of `gloves-white` in `src/data/accessories.js`
    - Add manifest entries for both items in `src/data/manifest.js` using `proc(...)` with original credit; no remote assets
    - _Requirements: 5.2, 5.6, 6.9, 12.5, 12.6, 14.1_

  - [x] 10.2 Add Vampire templates
    - In `src/engine/placeholders.js` add `collar: 'standing'` to `cape` (back-band lining piece in the lining colour with an opaque base and velvet material, front-band collar edge with `HEM` and `SEAM`, apex above the neck anchor) and `closures: 'buttons'` to `gown-column` using `CLOSE`
    - _Requirements: 5.2, 5.3, 5.4, 13.1, 13.7_

  - [x] 10.3 Add the `nocturne-count` outfit and its markers
    - In `src/data/outfits.js` add `nocturne-count` (`themeId: 'vampire'`, `reference: true`) with the collar apex, cape edge and gown hem markers
    - In `src/data/themes.js` remove the `Wired standing cape collar` gap from the vampire theme
    - Create `tests/fixtures/reference-costumes.js` listing marker ids and the elements that remain Procedural_Illustration
    - _Requirements: 5.1, 5.5, 5.7, 5.8, 5.9, 6.11_

  - [ ]* 10.4 Write Vampire tests
    - Create `tests/vampire.test.js`: passes `validateOutfitRecord`, zero warnings, all markers `ok`, at least two materials with different Material_Signatures, collar and lining shapes present, velvet lining opaque, template kinds `seam`/`fold`/`hem`/`closure` present, fit report passes
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 13.3_

- [x] 11. Stage 7: Superhero reference costume
  - [x] 11.1 Add Superhero catalogue data
    - Add `emblem` to `src/data/taxonomy.js` (slot `overlay`); add `'emblem'` to the superhero theme `accessoryTypes`
    - Add items `bodysuit-hero-panel`, `cape-hero-satin`, `boots-hero-knee` to `src/data/garments.js` and `emblem-hero-star` to `src/data/accessories.js`, plus their manifest entries in `src/data/manifest.js`
    - _Requirements: 6.2, 6.6, 6.9, 12.5, 12.6_

  - [x] 11.2 Add Superhero templates
    - In `src/engine/placeholders.js` extend `bodysuit` with `seams: 'hero'` and `belt: true` (panel seams, belt band with `HEM`, buckle `CLOSE`), add the `emblem` template (one shape group centred on `bust`, opaque fill, outline, inner `HEM`), and `boots` with `heel: false`
    - _Requirements: 6.2, 6.3, 6.4, 13.1, 13.7_

  - [x] 11.3 Add the `midnight-vanguard` outfit and update theme gaps
    - In `src/data/outfits.js` add `midnight-vanguard` (`themeId: 'superhero'`, `reference: true`) with cape-both-sides, emblem-in-torso and mask-upper-face markers
    - In `src/data/themes.js` remove `Chest emblem overlay` and `Short shoulder cape` gaps and keep `Utility belt` and `Moulded armour panels`
    - Extend `tests/fixtures/reference-costumes.js` with this outfit
    - _Requirements: 6.1, 6.5, 6.7, 6.8, 6.11_

  - [ ]* 11.4 Write Superhero and catalogue tests
    - Create `tests/superhero.test.js`: validity, zero warnings, markers `ok`, differing Material_Signatures (vinyl, satin, metallic), emblem centred on `bust` with an opaque fill and outline, theme gap table (a gap is listed if and only if a required item is missing)
    - Create `tests/props/catalogue-assets.test.js`
    - **Property 17: Every catalogue item points at a manifest asset**
    - **Validates: Requirements 6.2, 6.3, 6.4, 6.5, 6.6, 6.9, 6.11**

- [x] 12. Checkpoint - Stages 6 and 7 complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 13. Stage 8: Viewer touch, keyboard and live announcements
  - [x] 13.1 Implement `src/components/viewer-logic.js`
    - Export gesture state machine (`createGesture`, `clampPan`, `touchActionFor`, tap limits 10 px and 300 ms, zoom 1 to 3), roving helpers (`nextIndex`, `tabStops`) and `announcementFor`; pure, no DOM
    - _Requirements: 9.1, 9.3, 9.4, 9.5, 9.6, 9.7, 10.2, 10.3, 10.4, 10.5, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [ ]* 13.2 Write property tests for viewer logic
    - Create `tests/props/viewer-logic.test.js`
    - **Property 18: A tap is recognised if and only if it is short, small and single-pointer**
    - **Property 20: A tap on empty space or the selected piece clears the selection**
    - **Property 21: Pinch zoom is proportional to the change in pointer distance and stays in range**
    - **Property 22: Pan never leaves the zoomed bounds**
    - **Property 23: Touch action follows the zoom level**
    - **Property 24: Cancelling pointers ends the gesture and keeps state in bounds**
    - **Property 25: Roving navigation moves within the group and wraps**
    - **Property 29: Announcements contain the information they report**
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.6, 9.7, 10.3, 10.4, 10.5, 11.2, 11.3, 11.4, 11.5, 11.6**

  - [x] 13.3 Implement `src/engine/hit-test.js`
    - Export `hitTest(resolved, x, y, opts)`: walk layers from highest `z`, skip `base-model`, `effects`, missing, composite and hidden layers, map the point with `invertMatrix`, test with `pointInContours`; use fallback template bounds for image layers
    - _Requirements: 9.1, 9.2_

  - [ ]* 13.4 Write property test for hit-testing
    - Create `tests/props/hit-test.test.js`
    - **Property 19: Hit-testing returns the topmost painted component**
    - **Validates: Requirements 9.1**

  - [x] 13.5 Add the reduced-motion listener to `src/engine/motion.js`
    - Controller reads `opts.reduced` or subscribes to `prefers-reduced-motion` (with an `opts.mediaQuery` test seam), starts or stops tweens on change, removes the subscription in `destroy()`, tolerates a missing `matchMedia`, animates only transform and opacity
    - _Requirements: 11.7, 11.8, 11.9, 14.11_

  - [x] 13.6 Rewire `src/components/garment-preview.js`
    - Keep `createGarmentPreview(outfit, options)` and `update(outfit)` signatures and return members
    - Add roving tabindex per group (view, state, display, zoom) with `data-gp-key`, `aria-disabled` plus `title`/`aria-describedby` reasons instead of `disabled`, one `aria-live="polite" aria-atomic="true"` live region (remove `aria-live` from details and zoom percentage), announcements, Escape to clear selection, focus restoration after re-render, Pointer Events only (tap select via `hitTest`, pinch, pan, cancel and lost-capture handling, `touch-action` from `touchActionFor`), reduced-motion class, and a `listen` helper whose disposers `destroy()` runs
    - _Requirements: 8.4, 8.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.9, 9.10, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.10, 10.11, 10.12, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.9, 11.10_

  - [x] 13.7 Update `src/styles/garment-preview.css`
    - Add 44 × 44 px minimum targets, `:focus-visible` rings with 3:1 contrast, `[aria-disabled="true"]` styling, `.gp-sr-only`, `.is-dragging`, `.gp-reduced`, and `touch-action` rules (`pan-y`, `none` when `.is-zoomed`); change no other styles
    - _Requirements: 9.6, 9.8, 9.10, 10.9, 14.3_

  - [ ]* 13.8 Write jsdom Viewer tests
    - Create `tests/viewer-dom.test.js`: native controls with accessible names, Enter and Space select, Escape clears and keeps focus, `aria-disabled` controls stay focusable and do nothing, focus restoration, announcements, no mouse-only or touch-event listeners, `destroy()` balance, 44 px and focus-ring CSS declarations, `touch-action` switching
    - **Property 26: Exactly one control per group is a Tab stop**
    - **Property 27: Keyboard zoom and pan stay in range**
    - **Property 28: Exactly one live region exists for any option set**
    - **Validates: Requirements 9.5, 9.6, 9.8, 9.9, 10.1, 10.2, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 11.1, 11.9, 11.10**

  - [ ]* 13.9 Write motion tests
    - Create `tests/motion.test.js`: no animation when reduced motion is set, animation starts and stops when the preference changes, `destroy()` removes the subscription, only transform and opacity are animated
    - _Requirements: 11.7, 11.8, 11.9, 14.11_

- [x] 14. Checkpoint - Stage 8 complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Stage 9: Raster readiness, performance and integrity
  - [x] 15.1 Extract `resolveBrokenImage` in `src/engine/renderer.js`
    - Add a pure `resolveBrokenImage(layer)` (procedural fallback first, then labelled outline) and call it from `replaceBrokenImage`; do not add it to the public export list beyond a test-only export
    - _Requirements: 12.2, 12.3, 12.8, 14.4_

  - [ ]* 15.2 Write raster readiness tests
    - Create `tests/raster.test.js`: manifest entry shape kept, validator negatives (missing file, missing credit, missing licence fields), remote `src` rejection, new assets have `original` credit
    - **Property 30: A broken image falls back to procedural art first, then to a labelled outline**
    - **Property 31: Switching a manifest entry to image parts changes only the layer kind**
    - **Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.8**

  - [ ]* 15.3 Write integrity, performance and dependency tests
    - Create `tests/integrity.test.js`: median `renderOutfitMarkup` time under 100 ms over 20 runs after one warm-up, standing-front markup under 400 KB, `package.json` has no 3D or WebGL library
    - **Property 34: Markup has unique definition ids and no invalid text**
    - **Validates: Requirements 14.2, 14.8, 14.9, 14.10**

- [x] 16. Stage 10: Standing-back pose pilot (Vampire costume)
  - [x] 16.1 Author the standing-back mannequin and anchors
    - In `src/engine/mannequin.js` add a separately drawn `BACK_BODY` (shoulder line, shoulder blades, spine cue, no face or bust) and return it from `bodyOf('standing-back')`; never derive it from `BODY` by mirroring or rotating
    - In `src/data/poses.js` add `STANDING_BACK_ANCHORS` and contacts as their own data; keep `status: 'planned'` and `anchors: null` until task 16.4
    - _Requirements: 8.1, 8.2, 8.5, 8.11_

  - [x] 16.2 Draw the Vampire back templates and declare them
    - In `src/engine/placeholders.js` add `mannequin-back`, `gown-column-back`, `cape-back`, `heels-back`, `gloves-back` and `choker-back`, each authored from scratch against `BACK_BODY` and the back anchors
    - In `src/data/manifest.js` declare them through the existing `poses` variants of the Vampire assets, only in the same increment as the status change in task 16.4
    - _Requirements: 8.1, 8.2, 8.3, 8.5, 13.1, 13.5_

  - [x] 16.3 Implement `src/engine/pose-readiness.js`
    - Export `poseReadiness(poseId, opts)`: non-null complete anchors, a mannequin drawing and component drawings that share fewer than half their path strings with the front drawing or its mirror, at least one Reference_Costume with all components drawn and a passing `fitReport`, and a defined canvas
    - _Requirements: 8.1, 8.2, 8.3, 8.8, 8.9_

  - [x] 16.4 Gate the status change for `standing-back`
    - Set `standing-back` to `ready` with its anchors in `src/data/poses.js` only if `poseReadiness('standing-back')` returns `ready: true`; otherwise leave it `planned` and record the reasons for the Final_Report
    - Keep unfinished poses `planned` with a single labelled outline and an `aria-disabled` view button reading `Not drawn yet`
    - _Requirements: 8.3, 8.4, 8.6, 8.7, 8.10_

  - [ ]* 16.5 Write pose tests
    - Create `tests/poses.test.js`: every `ready` pose has anchors, a mannequin drawing and a fully drawn Reference_Costume; no side or back drawing equals front art or its mirror; a `planned` pose gives one labelled outline; a missing component drawing gives a labelled outline plus a warning and the renderer does not throw (rook included)
    - **Property 14: A pose marked ready passes the readiness gate and its art is not mirrored front art**
    - **Property 15: A missing drawing becomes a labelled outline and a warning**
    - **Property 16: The SVG viewBox equals the pose canvas**
    - **Validates: Requirements 7.6, 7.8, 7.9, 8.1, 8.3, 8.4, 8.6, 8.8, 8.9, 8.11**

- [ ] 17. Stage 11: Standing-side pose (optional)
  - [ ]* 17.1 Attempt the standing-side pose
    - Only if the standing-back stage passed: author a separate `SIDE_BODY`, side anchors, side templates and manifest variants; never mirror or rotate front or back art; set `standing-side` to `ready` only when `poseReadiness('standing-side')` passes, otherwise leave it `planned` and record the reason
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.10_

- [x] 18. Checkpoint - Stages 9 to 11 complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 19. Stage 12: Final verification and report
  - [x] 19.1 Run the full suite and build, then write the Final_Report
    - Run `npm test` and `npm run build`; record the test count before (baseline from task 1.1) and after, and the build result
    - Write `.kiro/specs/costume-visual-upgrade/final-report.md` with: improvements implemented and verified by tests or build; a separate list of improvements and Procedural_Illustration elements that still need external photographic or rendered raster assets; the `ready` or `planned` status and reason for Standing-side, Standing-back, Sitting-front and Crouching-front; any requirement not met with the reason
    - Describe procedural artwork as illustration and never as photorealistic
    - _Requirements: 14.6, 14.7, 14.12, 15.1, 15.2, 15.3, 15.4, 15.5, 12.7, 8.10_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. Verification tests for the partial edits (2.1), back-panel opacity (5.1) and rook and layer order (8.4) are not optional because the requirements demand them.
- Property tests each live in their own file under `tests/props/` and run at least 100 iterations with `fast-check`, tagged `// Feature: costume-visual-upgrade, Property N: <title>`.
- Each stage ends with `npm test` and `npm run build` passing.
- Side and back poses become `ready` only when `poseReadiness` passes, and never from mirrored or rotated front art.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "4.1", "13.1", "13.5"] },
    { "id": 4, "tasks": ["4.2", "5.1", "13.2", "13.9"] },
    { "id": 5, "tasks": ["4.3"] },
    { "id": 6, "tasks": ["4.4", "4.5", "5.2", "7.1"] },
    { "id": 7, "tasks": ["7.2"] },
    { "id": 8, "tasks": ["7.3", "7.4", "7.5", "8.1", "13.3"] },
    { "id": 9, "tasks": ["8.2", "13.4", "13.6", "15.1"] },
    { "id": 10, "tasks": ["8.3", "8.4", "8.5", "10.1", "13.7", "15.2"] },
    { "id": 11, "tasks": ["10.2", "13.8", "16.1"] },
    { "id": 12, "tasks": ["10.3", "16.3"] },
    { "id": 13, "tasks": ["10.4", "11.1"] },
    { "id": 14, "tasks": ["11.2"] },
    { "id": 15, "tasks": ["11.3", "16.2"] },
    { "id": 16, "tasks": ["11.4", "16.4"] },
    { "id": 17, "tasks": ["15.3", "16.5"] },
    { "id": 18, "tasks": ["17.1"] },
    { "id": 19, "tasks": ["19.1"] }
  ]
}
```
