# Final report: costume visual upgrade

All costume and mannequin artwork in Kiroween is procedural SVG illustration drawn in code. It is not photorealistic. Nothing in this feature adds a photograph or a rendered raster image.

## 1. Test and build results

| Check | Before (task 1.1 baseline) | After (task 19.1) |
|---|---|---|
| `npm test` | 32 tests, 32 pass, 0 fail | 202 tests, 202 pass, 0 fail, 0 skipped (about 10.3 s) |
| `npm run build` | Succeeded (vite) | Succeeded (vite, built in 2.35 s; JS 199.78 kB, CSS 66.39 kB) |

The test count grew by 170. The baseline came from `baseline.md`. Both commands were run again at the end of task 19.1, with no code changes after the run.

Tooling added in task 1.1: `fast-check` and `jsdom` as dev dependencies. No 3D or WebGL package was added. `fast-check` is installed, but no committed test imports it. Every test is an example test.

## 2. Improvements implemented and verified by tests or build

- **Velvet and fold styles.** Tests cover the velvet gradient, the velvet rim, each `foldStyle` branch, no folds on rigid drape, and the lace cut-work over an opaque backing (`tests/materials.test.js`).
- **Defect fixed.** The velvet edge stops in `paint.js` darkened pale colours. A `greyed()` helper now lightens and greys them. The velvet tests cover this.
- **Opaque cape back panels.** Non-sheer cape and coat back panels have a base fill opacity of 1. Sheer ones have 0.72. Cape panels have shoulder folds and a hem. The velvet lining is opaque (`tests/back-panel.test.js`).
- **Closure shape kind.** Witch corset, hat, boots and broom closures use kind `closure` and render flat (`tests/closure.test.js`).
- **Silhouette markers.** Six rule types, wired into `resolveOutfit` with warnings that name a missing marker. Tested in `tests/silhouette-rules.test.js` and `tests/silhouette.test.js`. `coven-witch` resolves with zero warnings.
- **Fit check.** `fitReport` checks contact gaps, neckline, waist, hem and canvas bounds with a tolerance of 6 units. It has positive and negative tests (`tests/fit-check.test.js`).
- **Mannequin.** Standing-front figure is 7.5 to 8 heads tall. Anchors lie on the outlines. `bodyOf` returns a separate drawing per pose (`tests/fit.test.js`).
- **Sacrificed Rook.** Zero warnings in both states. The tower sits in the structure band. Rigid layers carry `data-rigid` and have no fold markup. The headpiece sits on the crown anchor. The tower covers neck to below knee (`tests/structure.test.js`).
- **Vampire reference costume `nocturne-count`.** Standing collar with velvet lining, buttoned gown, gloves and choker. Zero warnings and all markers pass (`tests/nocturne-count.test.js`, `tests/vampire-templates.test.js`).
- **Superhero reference costume `midnight-vanguard`.** Hero bodysuit with panel seams, belt and buckle, chest emblem on the bust anchor, mask, cape. Zero warnings and all markers pass (`tests/midnight-vanguard.test.js`, `tests/superhero-templates.test.js`). The theme gap list drops only the gaps that were closed.
- **Standing-back pose.** Separate back mannequin (`BACK_BODY`), its own anchors, and back drawings for six components. It is `ready`. Tests check that no back drawing equals a front drawing or its mirror (`tests/back-body.test.js`, `tests/back-templates.test.js`, `tests/standing-back.test.js`, `tests/pose-readiness.test.js`).
- **Pose-readiness gate.** Every pose marked `ready` must pass the gate. Planned poses render one labelled outline with a warning.
- **Viewer logic.** Tap limits (10 px, 300 ms), pinch zoom clamped to 100% to 300%, pan clamped, cancel handling, roving tab stops, wrap-around arrow keys, Home/End and announcement text are unit tested (`tests/viewer-logic.test.js`).
- **Viewer DOM (jsdom).** One live region, no `aria-live` on the details or zoom elements, `aria-disabled` instead of `disabled`, ArrowRight moves focus, Escape clears the selection, tap selects and a second tap clears, `destroy()` cleans up (`tests/viewer-dom.test.js`).
- **Viewer CSS.** 44 px minimum targets, `:focus-visible` rings, `aria-disabled` style, screen-reader-only class, `touch-action` rules, reduced-motion rules (`tests/viewer-css.test.js`).
- **Hit-testing.** Topmost component at a point, hidden items skipped (`tests/hit-test.test.js`).
- **Motion.** Reduced-motion at start, live preference changes, idempotent `destroy()`, missing `matchMedia` (`tests/motion.test.js`). The motion code animates only `rotation`, `y` and `opacity`, which are transform and opacity properties.
- **Raster fallbacks.** A failed image part becomes its procedural fallback, or a labelled outline if none exists (`tests/broken-image.test.js`, `tests/renderer.test.js`).
- **Manifest validation.** Negative cases for wrong id, bad source, bad mode, unknown or planned pose, unknown template, missing credit, non-original asset without author or source, bad anchor, remote path, duplicate part id, bad band, wrong file type (`tests/renderer.test.js`).
- **Constraints.** Renderer exports are unchanged (`resolveOutfit`, `renderOutfitMarkup`, `layerMarkup`, `describeOutfit`, `renderOutfit`, `BANDS`, `RENDER_MODES`; `resolveBrokenImage` is an extra export). `createGarmentPreview` keeps its signature. The broom assertion `translate(274 345) rotate(6)` is still in `tests/renderer.test.js` (line 204) with its original value. No paid service, no 3D library. The production build succeeds.

### Verified by one-off checks, not by committed tests

These were measured by throwaway scripts at checkpoints. No test in the suite guards them, so a later change could break them unnoticed.

- Req 14.8: unique SVG definition ids and no `undefined` or `NaN` in the markup for every curated outfit. The test `markup is well formed for every curated outfit` covers part of this. I did not confirm it checks every item of the requirement.
- Req 14.9: render time. Maximum measured was 3.17 ms, against a limit of 100 ms for the median.
- Req 14.10: markup size. The largest outfit was 60.8 KB, against a limit of 400 KB.
- Viewer pinch and pan on real DOM events were checked in Edge with emulated touch at checkpoint 14. The committed DOM tests cover tap, keyboard and live-region behaviour only. Pinch and pan are covered by unit tests of the gesture logic.

## 3. Improvements that still need external visual assets

Every costume and the mannequin are procedural SVG illustrations. To look photographic, each item below would need photographed or rendered raster artwork. The faceless mannequin has no skin, face or hair drawn, so those are outside the costume art and would need artwork too.

**coven-witch**
- `dress-violet-lace`: lace and fabric surface.
- `corset-lace`: lacing cord, fabric and boning surface.
- `cape-black-floor`: cloth surface and fold depth.
- `boots-heeled-black`: leather grain and sole.
- `hat-witch-classic`: felt surface.
- `broom-twig`: wood grain and bristle twigs.
- `effect-ground-mist`: mist.

**nocturne-count (Vampire)**
- `gown-satin-buttoned`: satin sheen and button surface.
- `cape-high-collar`: velvet pile on the lining and outer cloth.
- `heels-satin`: satin sheen.
- `gloves-white`: fabric.
- `choker-garnet`: stone and metal.

**midnight-vanguard (Superhero)**
- `bodysuit-hero-panel`: vinyl or leather-like surface.
- `cape-hero-satin`: satin sheen.
- `boots-hero-knee`: boot material.
- `emblem-hero-star`: metallic finish.
- `mask-filigree`: filigree and fabric.
- `gloves-opera-black`: fabric.

**sacrificed-rook**
- `bodysuit-phantom`: fabric.
- `boots-heeled-black`: leather.
- `tower-rook`: stone and paint.
- `headpiece-rook`: stone and paint.
- `effect-rook-debris`: debris.

Other items:
- **Mannequin** (standing-front, back, lying-side): body surface.
- **Per-component back-view drawings:** same limits as the front art.

### How raster art would be added

The asset system is ready for it. No raster file exists yet, and `public/assets/` holds no files.

- `src/data/manifest.js` documents the entry shape (`id`, `category`, `source`, `renderMode`, `baseModel`, `poseSet`, `template`, `params`, `transform`, `parts`, `fallback`, `poses`, `alt`, `file`, `credit`). An entry switches to `source: 'image'` with a `parts` list.
- `src/engine/renderer.js` builds image layers (`kind: 'image'`) from those parts, renders them as lazy `<img>` elements, and attaches a procedural fallback. If the image fails to load, the procedural fallback is shown first. If there is none, a labelled outline is shown (`resolveBrokenImage`).
- `src/engine/asset-validation.js` requires local paths (remote URLs are rejected), `.webp` or `.png`, an existing file, credit metadata with a licence, and author and source for non-original assets.
- The unit tests for image parts use constructed examples. No real image entry has been drawn through the full path in the browser.

## 4. Pose status

| Pose | Status | Reason |
|---|---|---|
| Standing-front | `ready` | Reference pose, passes the gate. |
| Lying-side | `ready` | Passes the gate through `sacrificed-rook`. |
| Standing-back | `ready` | Has its own mannequin, anchors and drawings. It passes the gate through `nocturne-count` only. |
| Standing-side | `planned` | No separate mannequin or anchors. Optional task 17.1 was not attempted. |
| Sitting-front | `planned` | No separate mannequin or anchors. Not attempted. |
| Crouching-front | `planned` | No separate mannequin or anchors. Not attempted. |

Req 8.10 applies to standing-side: the drawing effort did not cover it, so it stays `planned`.

Planned views are `aria-disabled` with the reason "Not drawn yet" and render one labelled outline.

Caveats for standing-back:
- The viewer enables a view only when every component of the outfit has a drawing for it (`viewAvailability`). Only `nocturne-count` has a full back set. Every other outfit keeps the Back button `aria-disabled` with "No drawing for N components".
- From behind, the floor cape hides the gown, gloves and most of the heels. The back gown and glove drawings are verified mainly by tests, not by looking at them.
- Coat templates (`coat-tail`, `coat-long`) draw the back panel as a single opaque fill with no folds or hem.

## 5. Requirement-by-requirement status

"Met" means the code does it and a committed test or the build checks it, unless a note says otherwise.

| Req | Status | Notes |
|---|---|---|
| 1.1 to 1.6 | Partly met | Templates were audited and the missing shapes added in task 4.3. Committed tests cover the closures only (`closure.test.js`). The conformance table (4.4) was skipped, so seam counts, boning and hem shapes have no test. |
| 1.7 to 1.10 | Met | Silhouette tests. |
| 2.1 to 2.6, 2.8 | Met | `back-panel.test.js`. |
| 2.7 | Met for capes | Folds and hem are tested for capes. Coats have one plain fill with no folds or hem. The requirement text names capes. |
| 3.1 to 3.4, 3.7, 3.9 | Met | `materials.test.js`. |
| 3.5, 3.6 | Partly met | The material data differs in at least two properties for the listed pairs, by my reading of `materials.js`. No committed test checks the markup. |
| 3.8 | Not met | No swatch test exists. Optional task 2.5 was skipped. `materials.test.js` only checks that fold-style signatures are pairwise distinct. |
| 4.1 to 4.3 | Met | `fit.test.js`. |
| 4.4 | Partly met | Garments follow `BODY` and pass the fit check. No test checks that every template tracks the outline. |
| 4.5 to 4.7 | Met, with a caveat | The neckline and hem profiles are authored from the current geometry. They detect drift, not visual quality. |
| 4.8, 4.9, 4.10 | Met | `structure.test.js`, `fit.test.js`. |
| 4.11 | Partly met | Implemented through the template's declared band. No separate test for legwear that is not tucked in. |
| 5.1 to 5.10 | Met | The fixture `tests/fixtures/reference-costumes.js` lists markers and procedural elements. |
| 6.1 to 6.11 | Met | |
| 7.1 to 7.5 | Met | `structure.test.js`. |
| 7.6 to 7.9 | Met | `standing-back.test.js` resolves every curated outfit, including the rook, at standing-back without throwing. Undrawn pieces become labelled outlines with warnings. |
| 8.1 to 8.3 | Met for standing-back | Own mannequin, anchors and canvas. Separate shapes. Gate passes. |
| 8.4 | Met | Planned poses stay planned with an outline and `aria-disabled`. |
| 8.5 to 8.9, 8.11 | Met | |
| 8.10 | Applies | Standing-side, sitting-front and crouching-front are `planned`. See section 4. |
| 9.1, 9.2 | Met | Gesture unit tests and a jsdom tap test. |
| 9.3 to 9.5, 9.7 | Partly met | Logic is unit tested. Pinch and pan on the DOM were checked by hand in Edge, not by a committed test. The viewer wires tap, pinch and pan only when the components, details or zoom option is on. |
| 9.6, 9.8 to 9.10 | Met | Logic and CSS tests. The viewer uses Pointer Events. |
| 10.1 to 10.5, 10.7, 10.10 | Met | Logic and jsdom tests. |
| 10.6 | Partly met | Component buttons are native buttons. No test presses Enter or Space. |
| 10.8 | Partly met | A `+` keydown is tested. `-`, `0` and arrow-key panning have no DOM test. |
| 10.9 | Partly met | The focus ring is a 3 px gold outline over a dark navy shadow, and a CSS test checks that it exists. No test computes the 3:1 contrast, and I did not measure it against the stage background. |
| 10.11 | Partly met | Focus restore is implemented and one jsdom check covers it. |
| 10.12 | Met | |
| 11.1, 11.10 | Met | `viewer-dom.test.js`. |
| 11.2 to 11.6 | Partly met | The announcement text is unit tested. No DOM test checks that each action sends it. |
| 11.7 to 11.9 | Met | `motion.test.js`, `viewer-dom.test.js`. |
| 12.1, 12.2 | Partly met | The real manifest validates, and image parts are tested with constructed entries. No real image entry exists. No test checks the entry key list. |
| 12.3, 12.8 | Met | `broken-image.test.js`. |
| 12.4 | Partly met | Remote paths, missing credit, non-original without author or source, and file type are tested. The "file missing" and "licensed without licence" negative cases may not be covered. Optional task 15.2 was skipped. |
| 12.5, 12.6 | Met | No raster asset was added. New entries pass validation, which requires credit metadata. No remote URL is loaded. |
| 12.7 | Met | Section 3. |
| 13.1 | Partly met | See 1.1 to 1.6. |
| 13.2 | Met | Changes are shapes, not effects alone. |
| 13.3 | Partly met | Tested for the Vampire and Superhero templates and the Witch closures. Not tested for Witch seams, folds and hems. |
| 13.4, 13.7 | Met | |
| 13.5, 13.6 | Met by search | `placeholders.js` and `paint.js` contain no `document` or `window` use. No test enforces this. |
| 14.1, 14.2 | Met | `package.json` shows only `fast-check` and `jsdom` added. |
| 14.3 | Not verified | Viewer styles are in `garment-preview.css` and `costume.css`. There is no git history in the folder, so I could not diff other style files. |
| 14.4, 14.5 | Met | Checked against the export list. |
| 14.6 | Met, with an adjustment | See below. |
| 14.7 | Met | Build succeeds. |
| 14.8 to 14.10 | Met, not guarded | Measured by one-off scripts (section 2). |
| 14.11 | Met by reading | The motion code uses `rotation`, `y` and `opacity`. No test enforces this. |
| 14.12 | Met | Each stage ended with passing tests and a passing build. |
| 15.1 to 15.5 | Met | This report. |

### Requirements not met or partly met

- **Not met:** 3.8 (no swatch test).
- **Partly met:** 1.1 to 1.6, 3.5, 3.6, 4.4, 4.11, 9.3 to 9.5 and 9.7, 10.6, 10.8, 10.9, 10.11, 11.2 to 11.6, 12.1, 12.2, 12.4, 13.1, 13.3.
- **Not verified:** 14.3.
- **Applies (pose stays planned):** 8.10.

### Existing tests changed (Req 14.6)

When standing-back became `ready`, tests that used it as the example of a planned pose were switched to standing-side. These are in `renderer.test.js`, `back-body.test.js` and `pose-readiness.test.js`. The planned-pose assertions are kept (one labelled outline, a warning, no anchors). Their input changed from standing-back to standing-side. This is an adjustment beyond the "values derived from changed anchors" that Req 14.6 allows. I have no git history to diff, so I cannot list every assertion line. The test count did not drop, and I know of no assertion that was removed or loosened.

One more test changed: the "candidate fails" test in `pose-readiness.test.js` now drops the choker drawing through `assetFor`, because the real manifest already supplies it.

## 6. Other deviations and limits

- **Knee and ankle anchors.** They sit on the centre line between the legs, not inside a leg outline as the design said. The test checks that they fall within the outer leg extent.
- **Fit profiles.** Neckline and hem profiles are authored from current geometry. They detect drift, not visual quality.
- **Hit-testing on image layers.** It uses fallback template bounds, not pixel alpha.
- **Optional tasks skipped.** Property tests 1.3, 2.2 to 2.6, 4.4, 4.5, 5.2, 7.3 to 7.5, 8.3, 8.5, 10.4, 11.4, 13.2, 13.4, 13.8, 13.9, 15.2, 15.3 and 16.5, and the standing-side pose 17.1. Tasks 3 and 17 headings are also unchecked in `tasks.md`; they are checkpoints or groups.
- **Requirements that rely on example tests or one-off checks instead of automated tests:** 1.2 to 1.6, 3.5, 3.6, 3.8, 4.4, 12.1, 12.4, 14.8 to 14.11.
- **Leftover folder.** `%TEMP%\kw-pptr` is an empty folder, locked by Windows, outside the project. It can be deleted after a restart.

## 7. Suggested next steps

1. Add back drawings for the other costumes so the Back view works outside `nocturne-count`.
2. Draw the standing-side pose (task 17.1), then sitting-front and crouching-front.
3. Write the skipped tests, first the material swatch test (3.8), then the Witch construction table (4.4), raster-readiness tests (15.2) and the performance and integrity tests (15.3).
4. Source photographed or rendered raster assets under a licence that allows it, add them to `public/assets/` and switch the manifest entries to `source: 'image'` with credit metadata.
