# Design Document

## Overview

Kiroween draws each costume as stacked procedural SVG layers on one shared canvas. `resolveOutfit` (renderer) looks up catalogue items, finds their drawing through the asset manifest, and sorts the layers into render bands. `renderOutfitMarkup` turns the layers into markup. `garment-preview.js` wraps this in a viewer.

This design raises the quality and usability of that pipeline without changing its public surface. It covers seven areas: Witch construction, opaque cape back panels with a verified velvet finish, two new reference costumes (Vampire, Superhero), mannequin fit checking, rigid structures staying intact, gated side and back poses, and touch and keyboard access in the Viewer.

Most of the work is not new rendering features. The partial edits (velvet, `foldStyle`, `rim`, lace cut-work) and much of the Witch construction already exist in the code. The design therefore does three things:

1. Adds **measurement**: pure geometry, silhouette-marker checks, a fit check and a pose-readiness gate, so claims such as "the hem sits on the anchor" or "the cape is wider than the shoulders" become tests and `resolveOutfit` warnings.
2. Adds **missing data and templates**: a `closure` shape kind, a vampire collar, a superhero emblem and belt, two reference outfits, and (only if the gate passes) standing-back drawings.
3. Rebuilds the **Viewer interaction layer** on small pure modules (gesture state machine, roving focus, announcements, hit-testing) that run under `node --test`, with a thin DOM layer on top.

Procedural illustration is not photorealism. Every reference costume stays Procedural_Illustration, and the manifest stays ready for raster parts.

### Design decisions

| Decision | Rationale |
|---|---|
| Pure measurement modules (`geometry`, `silhouette`, `fit-check`, `hit-test`, `viewer-logic`) with no DOM | Property-based tests run in plain Node. No browser test runner is needed. |
| Silhouette markers are declared on the outfit record and evaluated inside `resolveOutfit` | The requirements say missing markers must appear as `resolveOutfit` warnings. Declaring them as data keeps the renderer generic. |
| Fit check measures real template geometry against mannequin outlines and anchors | A rule like "within 6 units" is only meaningful if it is computed from the shapes that are drawn. |
| A pose is `ready` only if `poseReadiness()` passes, and a test enforces this | This stops a pose from being declared ready with mirrored or missing art. |
| Standing-back is the pilot for new poses, using the Vampire costume. Standing-side is a separate, optional stage | The vampire components all have a natural back view. Side view needs the most new anatomy and may legitimately stay `planned`. |
| `fast-check` and `jsdom` are added as free dev dependencies | Properties need a real PBT library. Viewer DOM wiring needs a DOM. Both are MIT licensed and used only in tests. |
| Hit-testing is geometric, not DOM-based | `.costume-layer` is `pointer-events: none` so layers never intercept the page. Selecting a layer by tap therefore needs shape-level hit-testing against the resolved layers. |

## Research Findings

Sources were read as design input. Content is paraphrased.

- **Pinch and pan with Pointer Events.** MDN describes tracking active pointers in a cache keyed by `pointerId`, computing the distance between two pointers on move, and using `touch-action` to stop the browser from taking the gesture ([MDN: Pinch zoom gestures](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Pinch_zoom_gestures), [MDN: touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action)). `pan-y` leaves vertical single-finger scrolling to the browser and withholds browser pinch-zoom, so two-finger gestures reach the page. When the browser takes over a gesture it sends `pointercancel`, so cancel handling is part of the normal path.
- **Roving tabindex and focusable disabled controls.** The WAI-ARIA Authoring Practices describe toolbars and composite widgets as a single Tab stop with arrow keys, Home and End moving inside the group ([APG: Toolbar](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/), [APG: Keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/)). They also note that unavailable items in such widgets can stay focusable so users can discover them. That matches the requirement to use `aria-disabled` instead of `disabled`.
- **Touch target size.** WCAG 2.1 SC 2.5.5 sets a 44 × 44 CSS px target ([Understanding SC 2.5.5](https://www.w3.org/WAI/WCAG21/Understanding/target-size.html)). The requirement adopts that number, so it is applied unconditionally, not only on coarse pointers.
- **Elliptical arcs.** `mannequin.js` builds ellipses from SVG `A` commands. Flattening them for geometry uses the endpoint-to-centre conversion in the SVG implementation notes ([SVG 1.1 F.6.5](https://www.w3.org/TR/SVG11/implnote.html#ArcConversionEndpointToCenter)).
- **Property-based testing in Node.** `fast-check` runs under `node:test` with `fc.assert(fc.property(...), { numRuns })` ([fast-check docs](https://fast-check.dev/)).
- **Loading CSS under `node --test`.** `garment-preview.js` imports `.css`, which Node cannot load. Node's module customization hooks (`module.register`, available in the installed Node 24) let a test-only loader stub `.css` imports ([Node: module customization hooks](https://nodejs.org/api/module.html#customization-hooks)).

### Findings from the existing code

| Area | Finding | Consequence |
|---|---|---|
| Mannequin | `BODY.head` is 70 units tall. Crown anchor y=44, floor y=576, so the figure is 532 / 70 = 7.6 head heights. | Req 4.1 already holds. A test locks it in (range 7.5 to 8). Outline edits are made only where the fit check shows a mismatch. |
| Mannequin | Waist anchor half width 32 and hip anchor half width 52 match the torso path at y=262 and y=308. | Req 4.2 and 4.3 become tests, not redraws. |
| Witch templates | `corset`, `hat-witch`, `boots`, `broom` and `dress-midi` already draw seams, folds, hems, buckles, grommets and lacing as separate shapes. | Req 1 starts with a conformance audit, then fixes gaps. It is not a rewrite. |
| Closures | Buttons, buckles and grommets are plain `D(...)` shapes. `detailMarkup` returns `''` for unknown `kind` values. | A new `closure` kind needs a render branch, and closures in existing templates are retagged. |
| Cape back panel | `cape` draws the back panel with `F(...)` (opaque fabric base). Sheer materials get 0.72 in `shapeMarkup`. | The opaque rule is already true by construction. It needs a guarding test, not new code. |
| Image fallback | `replaceBrokenImage` already tries the fallback template, then a labelled outline. It is inline DOM code. | The decision logic moves into a pure function so it can be property-tested. |
| Viewer | Unavailable controls use `disabled`. `aria-live` sits on the zoom percentage and the details box. There is no live region, no roving tabindex and no tap, pinch or hit-test. The toolbar is rebuilt on each render, which drops focus. | Req 9, 10 and 11 need real changes to `garment-preview.js` and its CSS. |
| Motion | `applyCostumeMotion` returns a no-op when reduced motion is set at start and never listens for changes. | Req 11.8 needs a media query listener inside the Motion_Engine. |
| Manifest validation | `checkDrawing` rejects a drawing for a pose whose status is `planned`. | Pose status and its drawings must change in the same increment. |
| Tests | 32 tests pass. They run with `node --test "tests/**/*.test.js"`. `fast-check` and `jsdom` are not installed. | Both are added as dev dependencies. A `--import` hook is added to `npm test`. |

## Architecture

```mermaid
flowchart TD
  subgraph Data
    OUT[outfits.js<br/>+ silhouetteMarkers]
    ITEMS[garments / accessories / structures]
    MAN[manifest.js<br/>+ poses variants]
    POSES[poses.js<br/>+ back / side anchors]
    TAX[taxonomy.js<br/>+ emblem type]
  end

  subgraph Engine
    TPL[placeholders.js<br/>templates + closure kind]
    PAINT[paint.js]
    GEO[geometry.js NEW]
    SIL[silhouette.js NEW]
    FIT[fit-check.js NEW]
    READY[pose-readiness.js NEW]
    HIT[hit-test.js NEW]
    REN[renderer.js]
    MOT[motion.js<br/>+ reduced-motion listener]
  end

  subgraph Viewer
    VL[viewer-logic.js NEW<br/>gestures, roving, announcements]
    GP[garment-preview.js]
    CSS[garment-preview.css]
  end

  OUT --> REN
  ITEMS --> REN
  MAN --> REN
  POSES --> REN
  TPL --> REN
  PAINT --> REN
  GEO --> SIL --> REN
  GEO --> FIT
  GEO --> HIT
  TPL --> FIT
  POSES --> READY
  FIT --> READY
  MAN --> READY
  REN --> GP
  HIT --> GP
  VL --> GP
  MOT --> GP
  CSS --> GP
```

### Render and warning flow

```mermaid
sequenceDiagram
  participant C as Caller
  participant R as resolveOutfit
  participant T as buildTemplate
  participant S as evaluateMarkers
  C->>R: outfit, opts
  R->>T: template + params per item
  T-->>R: parts (band, order, shapes)
  R->>R: sort layers by band, order
  R->>S: outfit.silhouetteMarkers, layers, pose
  S-->>R: marker results
  R-->>C: layers, components, markers, warnings
```

### Module changes at a glance

| Module | Change |
|---|---|
| `src/engine/geometry.js` | New. SVG path parsing, flattening, bounds, point-in-path, distance, transform helpers. |
| `src/engine/silhouette.js` | New. Evaluates marker rules against resolved layers. |
| `src/engine/fit-check.js` | New. Fit report for garments against mannequin outlines and anchors. |
| `src/engine/pose-readiness.js` | New. Decides whether a pose set may be `ready`. |
| `src/engine/hit-test.js` | New. Maps a canvas point to the topmost painted component. |
| `src/engine/renderer.js` | Adds a `closure` branch in `detailMarkup`, a marker hook in `resolveOutfit`, and pure `resolveBrokenImage`. Public exports unchanged. |
| `src/engine/placeholders.js` | Adds `CLOSE`/`CLOSE_LINE` helpers, retags closures, adds vampire collar, hero bodysuit panels and belt, emblem, and (gated) back templates. |
| `src/engine/mannequin.js` | Adds `bodyOf(poseId)` and separately drawn `BACK_BODY` (and `SIDE_BODY` if reached). `BODY` and `LYING_BODY` are unchanged unless the fit check demands it. |
| `src/engine/motion.js` | Controller listens to `prefers-reduced-motion` changes. |
| `src/data/*` | New items, manifest entries, two outfits, `emblem` type, back anchors, theme gap updates. |
| `src/components/viewer-logic.js` | New. Pure gesture, roving and announcement logic. |
| `src/components/garment-preview.js` | Rewires controls, adds the live region, pointer gestures, focus restoration. |
| `src/styles/garment-preview.css` | Focus ring, 44 px targets, live-region and `aria-disabled` styles, touch-action rules. |

## Components and Interfaces

### 1. Geometry (`src/engine/geometry.js`)

Pure functions over SVG path strings. The templates and mannequin use absolute `M L H V C Q Z` and `A` (from `ellipse()`), so those are the supported commands. `mirrorPath` already rejects arcs and relative commands. Relative commands are not needed by the Template_Library.

```js
/** @typedef {{minX:number,minY:number,maxX:number,maxY:number}} Bounds */
export function flatten(d, tolerance = 0.5)      // → number[][][]  (contours of [x,y])
export function pathBounds(d)                    // → Bounds | null (null if d has an unsupported command)
export function unionBounds(list)                // → Bounds | null
export function matrixOf(transform)              // layer.transform → [a,b,c,d,e,f] (identity if null)
export function applyMatrix(m, [x, y])           // → [x', y']
export function invertMatrix(m)                  // → matrix | null
export function pointInContours(contours, x, y)  // nonzero winding rule, like SVG's default fill-rule
export function distanceToContours(contours, x, y) // 0 when inside, else shortest distance to an edge
export function scanExtent(contours, y)          // → {min,max} | null: horizontal span at height y
export function mirrorContours(contours, axisX = 200)
```

Arcs are flattened with the SVG endpoint-to-centre conversion. Béziers are flattened by fixed subdivision until segment flatness is below the tolerance. `pathBounds` is computed from flattened points, so control points do not inflate the box. Results are cached by path string in a bounded `Map`.

`layerShapes(layer)` (internal helper in `silhouette.js`) returns the fabric and flat-fill shapes of a layer (not strokes, not `kind` details, not shadows with opacity below 0.5) with their bounds transformed by `matrixOf(layer.transform)`. The transform order matches `transformAttr` in the renderer: `translate(x y) rotate scale translate(dx dy)`. Bounds of a rotated shape are the bounds of its transformed contour points.

### 2. Silhouette markers (`src/engine/silhouette.js`)

```js
export const MARKER_MARGIN = 7;  // canvas units
export const MARKER_RULES = ['top-above', 'bottom-below', 'wider-than',
                             'beyond-torso-both-sides', 'inside', 'covers'];

/**
 * @param {Marker[]} markers  outfit.silhouetteMarkers
 * @param {object[]} layers   resolved layers (after sort)
 * @param {object} pose       pose set record
 * @param {{hidden:Set<string>}} ctx
 * @returns {{id:string,label:string,ok:boolean,skipped?:string,detail:string}[]}
 */
export function evaluateMarkers(markers, layers, pose, ctx)
```

`MARKER_MARGIN` is 7 canvas units. A Thumbnail_Size stage is 120 px wide for a 400-unit canvas (0.3 px per unit), so 7 units is about 2 px. A marker passes only when the feature clears its reference by at least that margin on each side that matters. This is how "distinct outline at thumbnail size" (Req 1.8, 5.5, 6.5) becomes a computable rule. It does not rasterise anything.

Rule meanings (all use the union of an item's visible layer bounds):

| Rule | Passes when |
|---|---|
| `top-above` + `anchor` | item `minY` ≤ `anchors[anchor].y − 7` |
| `bottom-below` + `anchor` | item `maxY` ≥ `anchors[anchor].y + 7` |
| `wider-than` + `ref` | item width ≥ width of `ref` + 2 × 7. `ref` is `head`, `shoulders`, `hips` or `torso`. |
| `beyond-torso-both-sides` | item `minX` ≤ torso `minX` − 7 and item `maxX` ≥ torso `maxX` + 7 |
| `inside` + `ref` | item bounds lie inside `ref` bounds shrunk by 7. Used for the chest emblem inside the torso. |
| `covers` + `anchor` + `within` + `tolerance` | item bounds contain the anchor and extend at most `tolerance` beyond `within`. Used for the mask over the upper face. |

Reference extents come from the pose: `head` and `torso` from `bodyOf(poseId)`, `shoulders` from `shoulderL.x` to `shoulderR.x`, `hips` from `hip.x ± hip.halfWidth`.

Behaviour in `resolveOutfit`:

- Markers apply only to the pose they declare (default `standing-front`). Other poses skip them silently.
- A marker whose item is hidden, not in the active outfit state, or drawn as a missing outline is `skipped`. The missing-asset case already produces its own warning.
- A failed marker adds `Silhouette marker "<id>" missing: <label> (<detail>)` to `warnings`. The id appears in the text so Req 1.10, 5.10 and 6.10 can be asserted on the id.
- Evaluation is wrapped in `try/catch`. A geometry error becomes a `skipped` result with a warning, never a thrown error.
- The result is also exposed as `resolved.markers`. This is an additive field.

### 3. Fit check (`src/engine/fit-check.js`)

```js
export const FIT_TOLERANCE = 6;  // canvas units (Req 4.5, 4.6)

/**
 * @param {object} resolved  result of resolveOutfit (layers carry shapes)
 * @returns {{ ok:boolean, checks:{id:string,item:string,kind:'neckline'|'waist'|'hem'|'contact'|'bounds',
 *            value:number,target:number,delta:number,ok:boolean}[] }}
 */
export function fitReport(resolved)
```

What is measured, per main garment and structure layer set (the union of fabric shapes of the item across its bands, excluding `base`):

- **Contact gap.** The pose lists contact points: for standing-front, `shoulderL`, `shoulderR`, and the waist and hip edge points `(x ± halfWidth, y)`. For each point the check computes `distanceToContours(garmentContours, x, y)`. This is 0 when the point is inside the garment. The check passes when the distance is at most 6. This is the "no gap wider than 6 units" test (Req 4.6).
- **Waistline.** The narrowest horizontal span of the garment between the bust and hip anchors must occur within 6 units of `waist.y`. Garments with `waist: false` in their profile (robe, tower) skip this.
- **Neckline and hem.** The top edge of the torso part and the lowest edge of the garment (`maxY`) are compared with a **fit profile** by type and template parameters, for example `{ neckline: { anchor: 'bust', dy: -22 }, hem: { anchor: 'floor', dy: 0 } }`. The delta must be at most 6.
- **Bounds.** Every fabric shape of every reference garment lies inside the pose canvas (Req 4.7).

The profile values are authored, not discovered. They record the design intent for each template (for example a sweetheart bodice sits about 22 units above the bust anchor). The fit check therefore detects drift when the mannequin outlines or anchors change (Req 4.3, 4.4). It does not judge whether a neckline looks good.

The profile table lives at the top of `fit-check.js` next to the checks. Values are set when the table is written, from the current template geometry, and must pass on the unmodified code before any outline is changed.

### 4. Mannequin helpers (`src/engine/mannequin.js`)

```js
export function bodyOf(poseId)   // → outline set for that pose, or null
```

- `standing-front` returns `BODY`. `lying-side` returns `LYING_BODY`. Both are unchanged unless a fit or anchor test fails.
- `standing-back` returns `BACK_BODY`. This is a separately authored outline set: broad shoulder line, shoulder blades and spine cue, no face, no bust line. It is never produced from `BODY` by `mirrorPath` or rotation.
- `standing-side` returns `SIDE_BODY` only if stage 11 is reached. It stays absent otherwise.

Anchor consistency tests (Req 4.3) scan `bodyOf(pose).torso` at each anchor's `y` and require that the anchor is on or inside the matching region: `crown` within 6 of the top of `head`, `eyes` inside `head`, `neck` inside `neck`, `shoulderL/R` within 6 of the torso extent at that height, `waist` and `hip` edge points within 3 of the torso extent, `knee` and `ankle` inside a leg outline, `floor` within 6 of the lowest foot point, `handL/R` inside an arm outline.

### 5. Pose readiness (`src/engine/pose-readiness.js`)

```js
/**
 * @returns {{ ready:boolean, reasons:string[], outfitId?:string }}
 */
export function poseReadiness(poseId, { outfits = getCuratedOutfits() } = {})
```

A pose is ready only when all of these hold (Req 8.1, 8.3, 8.8):

1. `getPoseSet(poseId).anchors` is non-null and contains every standard anchor name with finite coordinates.
2. `assetForPose(getAsset(DEFAULT_BASE_MODEL), poseId)` exists, and its template or parts are not identical to, and share fewer than half of their path strings with, the standing-front drawing or its mirror.
3. At least one outfit with `reference: true` exists in which every component (`outfitRefs`) has `assetForPose(...)`, and `fitReport` for that outfit in that pose passes.
4. The pose `canvas` is defined, and the renderer's `viewBox` equals it.

A test asserts: for every pose with `status: 'ready'`, `poseReadiness(...).ready` is true. It does not assert the reverse, so a pose can stay `planned` while its drawings are in progress. The Viewer shows `planned` poses as `aria-disabled` with the reason `Not drawn yet`.

### 6. Hit-testing (`src/engine/hit-test.js`)

```js
/**
 * @param {object} resolved  resolveOutfit result
 * @param {number} x @param {number} y  canvas units
 * @param {{hidden?:Set<string>}} [opts]
 * @returns {string|null}  item id of the topmost painted component, or null (background or mannequin)
 */
export function hitTest(resolved, x, y, opts)
```

Layers are walked from the highest `z`. These are skipped: `base-model`, `effects`-band layers, missing outlines, composite layers and hidden items. For an SVG layer the point is mapped into the layer's local space with `invertMatrix(matrixOf(layer.transform))`, then tested against each painted shape with `pointInContours`. For an image layer the bounds of its fallback template shapes are used as the hit area, because pixel alpha is not available in Node. The component list in the panel stays the exact way to select a piece.

### 7. Renderer changes (`src/engine/renderer.js`)

Exports are unchanged (`resolveOutfit`, `renderOutfitMarkup`, `layerMarkup`, `describeOutfit`, `renderOutfit`, `BANDS`, `RENDER_MODES`). The changes are internal and additive.

- `detailMarkup` gets a `closure` branch. A closure shape is `{ d, kind: 'closure', fill?, stroke?, width?, on? }`. A filled closure draws a flat fill, a darker 0.7 outline and a small light highlight. A stroked closure (lacing, cord) draws a round-capped line. Closures never use fabric shading, texture or folds, and they are drawn on rigid builds too.
- `shapeMarkup` keeps the base-opacity rule: `op = s.opacity ?? (mat.finish === 'sheer' ? 0.72 : 1)`. A fabric shape emits `fill-opacity="${op}"` on its base path only. This single attribute is what the Back_Panel tests read.
- `resolveOutfit` calls `evaluateMarkers` after the final sort and appends failed markers to `warnings`. It skips markers when the result is a composite image.
- `resolveBrokenImage(layer)` (internal export for tests, not part of the public list) holds the fallback decision:

```js
// Order (Req 12.3, 12.8): 1) procedural fallback shapes, 2) labelled outline.
export function resolveBrokenImage(layer) {
  const fb = layer?.fallback;
  const parts = fb?.template ? buildTemplate(fb.template, fb.params) : null;
  const p = parts && (parts.find(x => x.band === fb.band) || parts[0]);
  if (p) return { shapes: p.shapes, missing: false };
  const [o] = buildTemplate('missing', { slot: layer?.slot, label: layer?.name, canvas: layer?.canvas });
  return { shapes: o.shapes, missing: true };
}
```

`replaceBrokenImage` then calls this function, so DOM behaviour is unchanged.

### 8. Templates (`src/engine/placeholders.js`)

New helpers next to `F`, `D`, `S`, `SEAM`, `FOLD`, `HEM`:

```js
const CLOSE      = (d, fill = 'c3', extra = {}) => ({ d, kind: 'closure', fill, ...extra });
const CLOSE_LINE = (d, stroke = 'c2', width = 1.6, extra = {}) => ({ d, kind: 'closure', stroke, width, ...extra });
```

Templates stay pure functions that return plain data.

**Witch audit (Req 1, 13).** A conformance table in the tests lists, per template, the minimum shape count per kind and the named features. For example `corset` needs at least four seam shapes, grommets and crossed lacing as `closure` shapes, and boning channels on both sides of the gap. The audit runs first. Gaps found are fixed in the template. The known candidates are:

- `dress-midi`: add bust shaping seams, and a placket closure row so a `closure` shape exists where the neckline facing meets the bodice.
- `corset`, `hat-witch`, `boots`: retag grommets, lacing, buckles and straps from `D`/`S` to `CLOSE`/`CLOSE_LINE`.
- `broom`: retag the binding bands as closures (they fasten the bundle to the handle).

**Cape back panel (Req 2).** The `cape` template already draws the back panel as an `F(...)` base with radiating folds and a hem. A `collar` parameter is added (see below). No change is needed for opacity beyond tests.

**Vampire collar.** `cape` gets `collar: 'standing'`. It adds two separate pieces:

- A `back`-band collar lining (`part('back', 2, ...)`) in the lining colour, behind the head, rising above the neck anchor. It uses the cape's `c2` colour with the velvet material.
- An `outerwear`-band collar edge drawn in front, with a `HEM` and a `SEAM`.

The collar apex is above `neck.y − 7` and the collar spans past the shoulder anchors. The lining piece draws as an `F` with an opaque base, so it meets the velvet Opaque_Fill rule.

**Hero bodysuit.** `bodysuit` gets `seams: 'hero'` and `belt: true`. Hero adds panel division seams, a waist belt band (`F` plus `HEM`) and a buckle `CLOSE`.

**Emblem.** A new `emblem` template draws a star or crest as one shape group centred on `bust` (200, 196) in `part('overlay', 0, ...)`. It has an opaque fill, an outline `S`, and an inner `HEM`.

**Gated back templates (stage 10).** `mannequin-back`, `gown-column-back`, `cape-back`, `heels-back`, `gloves-back`, `choker-back`. Each is authored from scratch against `BACK_BODY` and the back anchors.

### 9. Viewer logic (`src/components/viewer-logic.js`)

Pure, DOM-free, importable from `node --test`.

```js
export const TAP_MAX_MOVE = 10;   // CSS px
export const TAP_MAX_MS   = 300;
export const ZOOM_MIN = 1, ZOOM_MAX = 3;

// Gesture state machine
export function createGesture({ zoom = 1, panX = 0, panY = 0, viewport = {w, h} })
//   .down(id, x, y, t)  .move(id, x, y, t)  .up(id, x, y, t)  .cancel(id)
//   each returns { zoom, panX, panY, mode: 'idle'|'pending'|'pan'|'pinch', tap?: {x, y} }

export function clampPan(panX, panY, zoom, viewport)   // → {panX, panY}
export function touchActionFor(zoom)                   // → 'none' | 'pan-y'

// Roving focus
export function nextIndex(key, index, count)           // → new index, or index for non-nav keys
export function tabStops(count, active)                // → boolean[] with exactly one true

// Announcements
export function announcementFor(event)                 // → string
```

The gesture rules:

| Situation | Behaviour |
|---|---|
| One pointer, `zoom > 1`, moved more than 10 px | `pan`. Pan follows the pointer and is clamped to the zoomed bounds. |
| One pointer, `zoom = 1` | No gesture. The page scrolls natively (`touch-action: pan-y`). The handler never calls `preventDefault` on `pointermove` at 100%. |
| One pointer, released within 10 px and 300 ms, no earlier second pointer | A **tap**: `{x, y}` in client coordinates. |
| Two pointers | `pinch`. `zoom = clamp(z0 × d / d0, 1, 3)` where `d0` and `z0` are the start distance and zoom. The pan is adjusted so the content point under the pointer midpoint stays under it: `p' = m − (m − p) × z' / z` (coordinates relative to the viewport centre). |
| Any pointer up or `pointercancel` or `lostpointercapture` with fewer than two pointers left | Pinch ends. The remaining pointer's baseline resets to its current position and `pending` starts again. |
| Any gesture that had two pointers | No tap is emitted until all pointers are up. |
| Zoom returns to 1 | Pan resets to 0, 0. |

`touchActionFor(zoom)` returns `'none'` when `zoom > 1` and `'pan-y'` otherwise. The Viewer writes this to `viewport.style.touchAction` after every zoom change, and the CSS keeps the matching `.is-zoomed` rule as a fallback.

Roving focus: `nextIndex` handles `ArrowRight` and `ArrowDown` (next, wrapping), `ArrowLeft` and `ArrowUp` (previous, wrapping), `Home` and `End`. It counts every control in the group, including `aria-disabled` ones. `tabStops(count, active)` marks exactly one control as the Tab stop.

`announcementFor` maps a typed event to a sentence: `{ type: 'view', label }`, `{ type: 'state', label }`, `{ type: 'mode', composite }`, `{ type: 'select', name, className }`, `{ type: 'clear' }`, `{ type: 'visibility', name, hidden }`, `{ type: 'zoom', percent }`, `{ type: 'undrawn', names }`. Each sentence contains the label, name or number it was given.

### 10. Viewer (`src/components/garment-preview.js`)

`createGarmentPreview(outfit, options)` and `update(outfit)` keep their signatures, option names and return members (`element`, `warnings`, `resolved`, `update`, `setView`, `setState`, `setMode`, `select`, `setHidden`, `zoomBy`, `resetZoom`, `destroy`, `getState`).

**Controls and roving focus**

- Groups: view, state, display, zoom. Each group is a `role="group"` with a label. Each control has `data-gp-key` (for example `view:standing-back`, `zoom:in`, `mode:layered`).
- Within a group, one control has `tabindex="0"` and the rest `tabindex="-1"`. The Tab stop is the last focused control, else the pressed one, else the first.
- Arrow, Home and End keys move focus using `nextIndex`. The zoom percentage is a `span` outside the roving set.
- Unavailable controls use `aria-disabled="true"`, never `disabled`, plus a reason in `title` and `aria-describedby`. Their click handler returns early. Component buttons that are hidden or in composite mode follow the same rule.
- Component buttons and "Show" checkboxes stay normal tab stops. Enter and Space activate native buttons.

**Focus restoration.** Before each re-render the Viewer records the `data-gp-key` of `document.activeElement` if it is inside the figure. After rendering it focuses the control with the same key if it exists. This covers `render()`, `renderToolbar()` and `renderPanel()`.

**Escape.** A `keydown` listener on the figure handles Escape while a component is selected. It calls `select(null)` and leaves focus where it was (the restoration step keeps it on the same control).

**Live region.** The Viewer creates one element, `<div class="gp-live gp-sr-only" aria-live="polite" aria-atomic="true">`. It is the only `aria-live` element. The zoom percentage and the details box lose their `aria-live`. `announce(msg)` sets `textContent` and toggles a trailing non-breaking space when the text is unchanged, so repeated messages are announced again. After `destroy()` it does nothing.

Announcements are sent for: view change, costume state change, display mode change, component select and clear (name and class), hide and show, zoom percentage, and "not drawn for this view" (when a component with no drawing is selected, shown, or a view change leaves components undrawn).

**Pointer input.** The viewport uses `pointerdown`, `pointermove`, `pointerup`, `pointercancel` and `lostpointercapture` only. It calls `setPointerCapture` on `pointerdown`. A tap in layered mode converts the client point to canvas units:

```
rect = stage.getBoundingClientRect()          // includes the zoom/pan transform
x = (clientX − rect.left) / rect.width  × canvas.width
y = (clientY − rect.top)  / rect.height × canvas.height
id = hitTest(resolved, x, y, { hidden })
select(id && id !== view.selected ? id : null)   // empty area or selected piece clears
```

During a drag the `.gp-pan` transition is disabled with an `.is-dragging` class so the content follows the finger. Under `prefers-reduced-motion`, zoom and pan changes apply with no transition (CSS already does this, and the Viewer adds `.gp-reduced` so the JS-driven changes match).

**Keyboard on the viewport.** The existing `+`, `=`, `-`, `0` and arrow handler stays. Arrow keys pan only when `zoom > 1` and do not call `preventDefault` otherwise.

**Cleanup.** Every listener is registered through one `listen(target, type, fn)` helper that records a disposer. `destroy()` runs all disposers, stops motion, removes the media query listener and marks the Viewer destroyed.

**CSS (`garment-preview.css`).** Only Viewer focus, touch and live-region styles change:

- `.gp-btn`, `.gp-toggle` and the viewport controls get `min-width: 44px; min-height: 44px`.
- `:focus-visible` uses a 2 px accent outline with 2 px offset plus a dark 5 px ring in `box-shadow`. At least one of the two rings reaches 3:1 against any adjacent colour. The accent `#e2bc4a` against the dark ring colour `#0b0710` is well above 3:1.
- `.gp-btn[aria-disabled="true"]` gets the reduced-opacity look the `:disabled` rule has now, with `cursor: not-allowed`.
- `.gp-sr-only` is the standard visually hidden pattern (clip, 1 px box, no overflow).
- `.gp-viewport` keeps `touch-action: pan-y`. `.is-zoomed` sets `touch-action: none`.

### 11. Motion (`src/engine/motion.js`)

`applyCostumeMotion(stage, opts)` always returns a controller when a stage exists. It reads `opts.reduced` if given. Otherwise it subscribes to `matchMedia('(prefers-reduced-motion: reduce)')` and starts or stops tweens when the preference changes. `destroy()` removes the subscription. `opts.mediaQuery` lets tests supply a fake with `matches` and `addEventListener`. Tweens animate only `rotation`, `y` (both compiled to transform) and `opacity`.

### 12. Test infrastructure

- `package.json`: add `fast-check` and `jsdom` to `devDependencies`. Change `test` to `node --import ./tests/helpers/register.mjs --test "tests/**/*.test.js"`.
- `tests/helpers/register.mjs` calls `module.register('./css-loader.mjs', import.meta.url)`. `css-loader.mjs` resolves `.css` imports to an empty module.
- `tests/helpers/dom.mjs` creates a jsdom window, exposes `document`, `window`, `CSS.escape`, `IntersectionObserver` and a controllable `matchMedia` stub, and provides a `pointer(type, init)` helper because not every jsdom build ships `PointerEvent`.

## Data Models

### Template shape kinds

| Kind | Fields | Rendering |
|---|---|---|
| (none, `fabric: true`) | `d, fill, fabric, material?, opacity?` | Material gradient, texture, rim, edge depth, outline |
| (none, flat) | `d, fill, opacity?` | Flat fill |
| (none, stroke) | `d, stroke, width, dash?, cap?` | Stroke |
| `seam` | `d, on` | Stitched dashed line |
| `fold` | `d, on, strength` | Per `foldStyle`. Empty for rigid drape. |
| `hem` | `d, on` | Edge thickness line pair |
| `closure` (new) | `d, fill?` or `d, stroke?, width?` | Flat filled or stroked fastening: button, buckle, clasp, grommet, lacing, binding, zip |

### Outfit record additions

```js
{
  // existing fields unchanged
  silhouetteMarkers: [
    { id: 'hat-apex', label: 'Hat apex above the crown', item: 'hat-witch-classic',
      rule: 'top-above', anchor: 'crown', pose: 'standing-front' },
    { id: 'brim-width', label: 'Brim wider than the head', item: 'hat-witch-classic',
      rule: 'wider-than', ref: 'head' },
    // ...
  ]
}
```

`pose` defaults to `standing-front`. `validateOutfitRecord` checks each marker: `id` unique within the outfit, `rule` in `MARKER_RULES`, `item` present in the outfit (or one of its states), `anchor` and `ref` valid for the rule.

### Witch markers (Req 1.7)

| id | item | rule | reference |
|---|---|---|---|
| `hat-apex` | `hat-witch-classic` | `top-above` | anchor `crown` |
| `brim-width` | `hat-witch-classic` | `wider-than` | ref `head` |
| `cape-edge` | `cape-black-floor` | `wider-than` | ref `shoulders` |
| `skirt-hem` | `dress-violet-lace` | `wider-than` | ref `hips` |
| `broom-top` | `broom-twig` | `top-above` | anchor `handR` |

### resolveOutfit result additions

```js
{ /* existing */ markers: [{ id, label, ok, skipped?, detail }] }
```

### New catalogue items

All colour ids exist in `colours.js`. All material ids exist in `materials.js`.

| Item id | Type (slot) | Materials | Colours | Themes | Asset id | Template and params |
|---|---|---|---|---|---|---|
| `gown-satin-buttoned` | gown (main) | satin | oxblood, black | vampire | `garments/gown-satin-buttoned` | `gown-column` `{ closures: 'buttons' }` |
| `cape-high-collar` | cape (outerwear) | velvet | black, crimson | vampire | `garments/cape-high-collar` | `cape` `{ length: 'floor', collar: 'standing' }` |
| `bodysuit-hero-panel` | bodysuit (main) | vinyl | navy, scarlet | superhero | `garments/bodysuit-hero-panel` | `bodysuit` `{ seams: 'hero', belt: true }` |
| `cape-hero-satin` | cape (outerwear) | satin | scarlet, gold | superhero | `garments/cape-hero-satin` | `cape` `{ length: 'hip' }` |
| `boots-hero-knee` | boots (footwear) | vinyl | scarlet, black | superhero | `garments/boots-hero-knee` | `boots` `{ heel: false }` |
| `emblem-hero-star` | emblem (overlay) | metallic | gold, scarlet | superhero | `accessories/emblem-hero-star` | `emblem` `{ shape: 'star' }` |

Notes:

- `bodysuit-hero-panel` sets `footwearOver: true` like the other bodysuits. `compatibleWith` on both capes and the emblem includes `bodysuit`/`gown` as each needs, following the pattern of `cape-black-floor`.
- Existing item `gloves-white` gets `'vampire'` added to `themes`, because the catalogue test requires no warnings and an outfit warns when an item is not tagged for the outfit's theme. `gloves` is already in the Vampire theme's `accessoryTypes`.
- The Superhero theme's `accessoryTypes` gets `'emblem'`. `garmentTypes` already lists `bodysuit`, `cape`, `boots`.
- Every new item has `construction` notes and a manifest entry. No new image files are added, so there is nothing to place in `public/assets/` (Req 12.6).

### Taxonomy addition

```js
emblem: { slot: 'overlay', cls: 'overlay', label: 'Chest emblem' }
```

`overlay` is already in `SLOT_LAYER` (layer 2) and `ACCESSORY_SLOTS`. The `overlay` band exists in `BANDS`.

### Manifest entries

New entries use the existing `proc(id, template, params, extra)` helper, so they carry `credit: ORIGINAL_CREDIT` (ownership `original`), a `fallback`, and the standard entry shape. Back-pose drawings (stage 10) are added through the existing `poses` field:

```js
proc('garments/gown-satin-buttoned', 'gown-column', { closures: 'buttons' }, {
  poses: { 'standing-back': { template: 'gown-column-back', params: { closures: 'buttons' } } },
}),
```

Because `checkDrawing` rejects a variant for a planned pose, the `poses` entries and the `status: 'ready'` change land in the same increment.

### Reference outfits

```js
{
  id: 'nocturne-count', name: 'The Nocturne Count', themeId: 'vampire', reference: true,
  garments: [
    { id: 'gown-satin-buttoned' },
    { id: 'cape-high-collar' },
    { id: 'heels-satin' },
  ],
  accessories: [{ id: 'gloves-white', colours: ['pearl'] }, { id: 'choker-garnet' }],
  colourPalette: ['oxblood', 'black', 'crimson', 'pearl'],
  silhouetteMarkers: [
    { id: 'collar-apex', item: 'cape-high-collar', rule: 'top-above', anchor: 'neck' },
    { id: 'cape-edge',   item: 'cape-high-collar', rule: 'wider-than', ref: 'shoulders' },
    { id: 'gown-hem',    item: 'gown-satin-buttoned', rule: 'bottom-below', anchor: 'knee' },
  ],
  featured: true, createdAt: 0, version: 1,
},
{
  id: 'midnight-vanguard', name: 'The Midnight Vanguard', themeId: 'superhero', reference: true,
  garments: [
    { id: 'bodysuit-hero-panel' },
    { id: 'cape-hero-satin' },
    { id: 'boots-hero-knee' },
  ],
  accessories: [
    { id: 'emblem-hero-star' },
    { id: 'mask-filigree', colours: ['scarlet', 'black'] },
    { id: 'gloves-opera-black', colours: ['scarlet'] },
  ],
  colourPalette: ['navy', 'scarlet', 'gold', 'black'],
  silhouetteMarkers: [
    { id: 'cape-both-sides', item: 'cape-hero-satin', rule: 'beyond-torso-both-sides' },
    { id: 'emblem-in-torso', item: 'emblem-hero-star', rule: 'inside', ref: 'torso' },
    { id: 'mask-upper-face', item: 'mask-filigree', rule: 'covers', anchor: 'eyes', within: 'head', tolerance: 12 },
  ],
  featured: true, createdAt: 0, version: 1,
}
```

Material signatures differ in both: the Vampire outfit uses satin and velvet, the Superhero outfit uses vinyl, satin and metallic.

The "elements that remain Procedural_Illustration" for each reference costume are listed in `tests/fixtures/reference-costumes.js` together with the marker ids (Req 5.9). The fixture is read by the tests and by the Final_Report.

### Theme gap updates (Req 6.11)

A gap is removed from a theme's `visualGaps` only when all items that close it exist:

| Gap | Required items | Theme |
|---|---|---|
| `Wired standing cape collar` | `cape-high-collar` | vampire |
| `Chest emblem overlay` | `emblem-hero-star` | superhero |
| `Short shoulder cape` | `cape-hero-satin` (hip-length) | superhero |

`Utility belt` and `Moulded armour panels` stay listed. The hero belt is a fabric band, not a utility belt. A test holds this map and asserts, for each gap, that it is listed if and only if some required item is missing.

### Pose records

`poses.js` gains `STANDING_BACK_ANCHORS` (and `STANDING_SIDE_ANCHORS` if stage 11 is reached) as separate frozen objects with the same anchor names. Values may coincide with the front where the body is the same width (for example `crown.y`), but each pose is its own data. The poses stay `status: 'planned'` with `anchors: null` until `poseReadiness` passes for them. Each pose gains a `contacts` list used by the fit check:

```js
contacts: [{ anchor: 'shoulderL' }, { anchor: 'shoulderR' },
           { anchor: 'waist', dx: -32 }, { anchor: 'waist', dx: 32 },
           { anchor: 'hip',   dx: -52 }, { anchor: 'hip',   dx: 52 }]
```

For standing-front the `dx` values come from `waist.halfWidth` and `hip.halfWidth`, so they cannot drift from the anchors.

### Fit profile

```js
// keyed by `${type}` or `${type}:${param signature}`
{ neckline: { anchor, dy } | null, waist: boolean, hem: { anchor, dy } }
```

### Staged delivery

Each stage ends with `npm test` and `npm run build` passing. The test count is recorded before stage 0 (32) and after the last stage.

| Stage | Content | Requirements |
|---|---|---|
| 0 | Add `fast-check`, `jsdom`, the CSS loader, `geometry.js` and its tests. Record baseline counts. | 14.6, 14.12 |
| 1 | Tests that verify the partial edits (velvet gradient, rim, each `foldStyle`, lace cut-work), material signature tests. | 3, 13.5, 13.6 |
| 2 | `closure` kind, retag closures, Witch conformance audit and template fixes. | 1, 13 |
| 3 | Back-panel opacity guard tests for all caped outfits. | 2 |
| 4 | `silhouette.js`, marker hook in `resolveOutfit`, Witch markers. | 1.7 to 1.10 |
| 5 | Mannequin anchor tests, `fit-check.js`, rook structure checks, footwear ordering tests. | 4, 7 |
| 6 | Vampire items, collar, outfit, markers, manifest entries. | 5 |
| 7 | Superhero items, `emblem` type, theme gaps, outfit, markers. | 6 |
| 8 | Viewer: `viewer-logic.js`, roving focus, `aria-disabled`, live region, gestures, hit-test, focus restoration, motion listener, CSS. | 9, 10, 11 |
| 9 | `resolveBrokenImage`, raster swap tests, performance, size and unique id checks. | 12, 14 |
| 10 | Standing-back pilot with the Vampire costume. `poseReadiness` decides the status. | 8 |
| 11 | Optional standing-side attempt. The pose stays `planned` if the gate fails. | 8 |
| 12 | Final_Report: improvements verified, items needing external raster art, pose status per set, test counts, build result, unmet requirements. | 15 |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Reflection on redundancy

The prework produced about 45 testable criteria. These were merged where one property implies another:

- 1.8, 1.10, 5.10 and 6.10 all describe the marker rule. They become Properties 1 and 2.
- 1.9, 5.7, 6.7, 7.1 and the "zero warnings" part of 7.6 all say that every curated outfit resolves cleanly. They become Property 3.
- 2.1, 2.2 and 2.8 test one rule (base fill-opacity of a back panel). 2.3 is the texture-over-base order. They become Properties 4 and 5.
- 3.3, 3.4 and 7.3 (no folds on rigid builds) share the fold output. They become Property 8.
- 4.8 and 4.11 are the two branches of one footwear rule. They become Property 11.
- 4.9 and 13.4 are the same band ordering rule. They become Property 12.
- 8.1, 8.2, 8.3, 8.8 and 8.9 share the pose gate. They become Property 14.
- 8.4, 8.6, 7.6, 7.8 and 7.9 are all "missing drawing becomes an outline plus a warning". They become Property 15.
- 9.1 and 9.2 are split into the tap rule, the hit-test and the selection result (Properties 18 to 20). 9.3, 9.4, 9.6 and 9.7 are separate rules (Properties 21 to 24). 10.8 is Property 27.
- 10.2 to 10.5 become one roving-focus property pair (Properties 25 and 26).
- 11.2 to 11.6 are one announcement property (Property 29).
- 12.3 and 12.8 are the two outcomes of one function (Property 30).
- 13.5 and 13.6 are one purity property (Property 32).

Properties that only restate an example (for example "the hem is inside the canvas") are kept as example tests in the Testing Strategy, not as properties.

### Property 1: Marker rules pass exactly when the feature clears its reference by the margin

*For any* marker rule, any item bounds and any reference extent, `evaluateMarkers` reports `ok` if and only if the rule's inequality holds with a clearance of at least `MARKER_MARGIN` (7 canvas units) on each side the rule uses.

**Validates: Requirements 1.8, 5.5, 6.5**

### Property 2: A failed marker produces exactly one warning that names it

*For any* outfit with silhouette markers and any layer geometry, `resolveOutfit(...).warnings` contains one entry naming marker `id` for each marker whose rule fails and whose item is visible and drawn, and no entry for markers that pass or are skipped.

**Validates: Requirements 1.10, 5.10, 6.10**

### Property 3: Every curated outfit resolves with zero warnings in every state

*For any* curated outfit and any of its states (including the default), `resolveOutfit` returns an empty `warnings` array.

**Validates: Requirements 1.9, 5.7, 6.7, 7.1**

### Property 4: Back-panel base opacity depends only on the material finish

*For any* cape or coat item, any colour override and any material, every fabric shape in its `back`-band layer has a base `fill-opacity` of 1 when the material finish is not `sheer`, and exactly 0.72 when it is `sheer`.

**Validates: Requirements 2.1, 2.2, 2.8**

### Property 5: Textures are drawn over an opaque base

*For any* material with a texture and any colour, the markup for a fabric shape places the base path (with its gradient fill and `fill-opacity`) before the texture path, and the base `fill-opacity` is 1 unless the finish is `sheer`.

**Validates: Requirements 2.3**

### Property 6: Velvet pile is lighter and greyer at the edges than in the interior

*For any* base colour, the velvet gradient has interior stops (offsets 0.32 to 0.58) darker than both edge stops (offsets 0 and 1), and the lightness change between adjacent stops divided by the offset gap stays below a fixed limit, so no narrow specular band appears.

**Validates: Requirements 3.1**

### Property 7: The edge rim is drawn if and only if the material has a rim

*For any* material and any colour, the markup of a fabric shape contains a rim stroke clipped to the shape if and only if `material.rim` is true.

**Validates: Requirements 3.2**

### Property 8: Fold markup follows the material and is empty for rigid builds

*For any* material and any fold strength, the fold markup uses the stroke widths and opacities of that material's `foldStyle`, and the markup is empty when the drape is `rigid` or the `foldStyle` is `none`.

**Validates: Requirements 3.3, 3.4, 7.3**

### Property 9: Rigid components are flagged and never animated as fabric

*For any* curated outfit and any state, every layer of a rigid item has `data-rigid="true"`, and no layer with that flag is selected by the motion engine.

**Validates: Requirements 7.3**

### Property 10: Different materials render different markup at the same colour

*For any* colour and any two distinct materials in the catalogue, the swatch markup (fabric shape, fold and hem) differs.

**Validates: Requirements 3.6**

### Property 11: Footwear depth follows the main garment's declared legwear

*For any* main garment and any footwear item, the footwear layer is above the main garment layer if the main garment sets `footwearOver`, and below it otherwise.

**Validates: Requirements 4.8, 4.11**

### Property 12: Layers are ordered back to front by band

*For any* outfit, state, pose, display mode and set of hidden items, the layer list has non-decreasing `BANDS` indices, and `z` values increase with list position.

**Validates: Requirements 4.9, 13.4**

### Property 13: Geometry helpers are consistent under mirroring, translation and containment

*For any* supported absolute path, `mirrorPath(mirrorPath(d))` equals `d`, the bounds of a translated path equal the translated bounds, the distance from a point to a path equals the distance from the mirrored point to the mirrored path, and the distance is 0 for any point inside the path.

**Validates: Requirements 4.5, 4.6, 8.2**

### Property 14: A pose marked ready passes the readiness gate and its art is not mirrored front art

*For any* pose set with `status: 'ready'`, `poseReadiness` reports `ready: true`, and for every non-front pose the mannequin drawing and every component drawing share fewer than half of their path strings with the standing-front drawing or its mirror image.

**Validates: Requirements 8.1, 8.2, 8.3, 8.8, 8.9**

### Property 15: A missing drawing becomes a labelled outline and a warning

*For any* outfit and any pose set, `resolveOutfit` does not throw. Every component without a drawing for that pose appears as a layer with `missing: true` and a label, and the result has a warning for it. A `planned` pose yields exactly one such outline layer for the whole figure.

**Validates: Requirements 7.6, 7.8, 7.9, 8.4, 8.6**

### Property 16: The SVG viewBox equals the pose canvas

*For any* outfit and any ready pose set, every rendered SVG layer's `viewBox` equals `0 0 width height` of that pose's canvas.

**Validates: Requirements 8.11**

### Property 17: Every catalogue item points at a manifest asset

*For any* catalogue item, `getAsset(item.asset)` is defined.

**Validates: Requirements 6.9**

### Property 18: A tap is recognised if and only if it is short, small and single-pointer

*For any* sequence of pointer events, the gesture machine reports a tap if and only if exactly one pointer went down and up, its total movement was at most 10 px, its duration was at most 300 ms, and no second pointer joined before it lifted.

**Validates: Requirements 9.1**

### Property 19: Hit-testing returns the topmost painted component

*For any* resolved outfit and any canvas point, `hitTest` returns the item id of the highest-`z` visible layer with a painted shape containing the point, or `null` when only the mannequin, an effect, or nothing is there.

**Validates: Requirements 9.1**

### Property 20: A tap on empty space or the selected piece clears the selection

*For any* current selection and any hit result, the next selection is the hit item if it is non-null and different from the current selection, and `null` otherwise.

**Validates: Requirements 9.1, 9.2**

### Property 21: Pinch zoom is proportional to the change in pointer distance and stays in range

*For any* start zoom, start distance and new distance, the zoom after a pinch equals `clamp(z0 × d / d0, 1, 3)`.

**Validates: Requirements 9.3**

### Property 22: Pan never leaves the zoomed bounds

*For any* zoom, viewport size and sequence of pan moves, the resulting pan satisfies `|panX| ≤ w(zoom−1)/2` and `|panY| ≤ h(zoom−1)/2`, and pan is zero when zoom is 1.

**Validates: Requirements 9.4**

### Property 23: Touch action follows the zoom level

*For any* zoom value, `touchActionFor(zoom)` is `'none'` if the zoom is above 1 and `'pan-y'` otherwise, and the Viewer applies that value to the viewport.

**Validates: Requirements 9.6**

### Property 24: Cancelling pointers ends the gesture and keeps state in bounds

*For any* sequence of pointer events that includes `cancel` or `lostpointercapture`, once no pointers remain the mode is `idle`, and zoom and pan are within bounds. With one pointer remaining, pinch ends and no tap is reported for that gesture.

**Validates: Requirements 9.7**

### Property 25: Roving navigation moves within the group and wraps

*For any* group size `n ≥ 1`, current index and navigation key, `nextIndex` returns an index in `[0, n)`. `ArrowRight`/`ArrowDown` give `(i+1) mod n`, `ArrowLeft`/`ArrowUp` give `(i−1+n) mod n`, `Home` gives 0 and `End` gives `n−1`. Disabled controls are counted.

**Validates: Requirements 10.3, 10.4, 10.5**

### Property 26: Exactly one control per group is a Tab stop

*For any* group size `n ≥ 1` and any active index, `tabStops` marks exactly one control as the Tab stop, and in the rendered Viewer each of the view, state, display and zoom groups has exactly one control with `tabindex="0"`.

**Validates: Requirements 10.2**

### Property 27: Keyboard zoom and pan stay in range

*For any* sequence of the keys `+`, `-`, `0` and the arrow keys, the Viewer's zoom stays within 1 to 3 and its pan stays within the zoomed bounds.

**Validates: Requirements 10.8**

### Property 28: Exactly one live region exists for any option set

*For any* subset of Viewer options, the Viewer element contains exactly one element with `aria-live`, and it has `aria-live="polite"` and `aria-atomic="true"`.

**Validates: Requirements 11.1, 11.10**

### Property 29: Announcements contain the information they report

*For any* view label, state label, display mode, component name and class, visibility change, zoom percentage or list of undrawn component names, `announcementFor` returns a sentence that contains each of those values.

**Validates: Requirements 11.2, 11.3, 11.4, 11.5, 11.6**

### Property 30: A broken image falls back to procedural art first, then to a labelled outline

*For any* image layer, `resolveBrokenImage` returns the shapes of the fallback template with `missing: false` when that template exists and builds, and a labelled outline with `missing: true` when the fallback is absent or its template is unknown.

**Validates: Requirements 12.3, 12.8**

### Property 31: Switching a manifest entry to image parts changes only the layer kind

*For any* procedural manifest entry converted to `source: 'image'` with parts and a fallback, `resolveOutfit` produces image layers with the parts' bands and the same component list and warnings count, without any renderer change.

**Validates: Requirements 12.2**

### Property 32: Templates and the painter are pure

*For any* template id and parameter set, two calls return deeply equal, JSON-serialisable results while no `document` or `window` global exists. Painter functions return strings under the same condition.

**Validates: Requirements 13.5, 13.6**

### Property 33: Every closure shape renders

*For any* template output, every shape with `kind: 'closure'` produces non-empty markup, and every shape `kind` in any template is one of `seam`, `fold`, `hem` or `closure`.

**Validates: Requirements 13.7**

### Property 34: Markup has unique definition ids and no invalid text

*For any* curated outfit, state, display mode and set of hidden items, the rendered markup has no duplicated `id` values and contains neither `undefined` nor `NaN`.

**Validates: Requirements 14.8**

## Error Handling

| Situation | Behaviour |
|---|---|
| Marker item hidden, absent from the active state, or drawn as a missing outline | The marker is `skipped`. No marker warning is added. The missing-asset warning already exists. |
| Marker references an unknown anchor, rule or reference | `validateOutfitRecord` reports an error. At runtime the marker is `skipped` with a warning, and rendering continues. |
| Path contains a command `geometry.js` does not support | `pathBounds` returns `null`. The marker or fit check that needed it is `skipped` with a warning naming the path owner. It never throws. |
| `evaluateMarkers` throws for any reason | `resolveOutfit` catches it and adds `Silhouette markers could not be evaluated: <message>`. Layers are still returned. |
| Pose is `planned` | One labelled outline layer and a warning, as today. The Viewer marks the view button `aria-disabled="true"` with the reason `Not drawn yet`. |
| Pose variant declared for a `planned` pose | `validateManifest` returns an error. The variant and the status change are made in one increment. |
| Component has no drawing for a `ready` pose | Labelled outline, a warning, and the Viewer's "Not drawn for this view" note and live announcement. |
| Image part fails to load | `resolveBrokenImage`: procedural fallback shapes first, then a labelled outline. A `console.warn` is logged. |
| Composite image fails to load | The flattened procedural look replaces it, as today. |
| Pointer capture is unavailable, or `setPointerCapture` throws | The error is caught. Gestures still work from events on the viewport. |
| `matchMedia` is missing | Reduced motion is treated as not set, and no listener is added. |
| `pointercancel` or `lostpointercapture` during a drag or pinch | The gesture ends, zoom and pan are re-clamped, and no tap is reported. |
| Viewport has zero size (hidden container) | `clampPan` uses zero extents, so pan is 0. Zoom is still stored. |
| Hit-test on an image layer | The fallback template's shape bounds are the hit area. If none exist the layer is not hit-testable and the component list remains the way to select it. |
| Control activated while `aria-disabled` | Nothing happens. Focus stays on the control. The reason stays in `title` and `aria-describedby`. |
| Re-render replaces the control that had focus and it no longer exists | Focus is left on the figure's viewport so it is not lost to the page body. |
| Viewer is destroyed | Listeners, motion and the media query subscription are removed. `announce()` does nothing. |
| `fast-check` finds a counterexample | `node --test` fails. The seed and shrunk example are printed and are added as an example test next to the property. |

## Testing Strategy

### Approach

Both kinds of test are used. Unit tests cover specific examples, integration points and error cases. Property tests cover universal rules across generated inputs. Properties are written only where the prework found a universal rule. Fixed data (the mannequin, the six new items, the reference outfits) is checked with examples.

### Libraries and configuration

- Runner: `node:test`, started by `npm test`.
- Property-based testing: `fast-check` (free, MIT), added to `devDependencies`. Properties are not hand-rolled.
- Viewer DOM wiring: `jsdom` (free, MIT) added to `devDependencies`. Pure logic is tested without it.
- `npm test` becomes `node --import ./tests/helpers/register.mjs --test "tests/**/*.test.js"`. The hook stubs `.css` imports so `garment-preview.js` loads in Node.
- Each property test runs at least 100 iterations (`{ numRuns: 100 }` minimum) and implements exactly one property from this document.
- Each property test carries a comment tag in this format:
  `// Feature: costume-visual-upgrade, Property 4: Back-panel base opacity depends only on the material finish`

### Files

| File | Contents |
|---|---|
| `tests/geometry.test.js` | Property 13, arc and Bézier flattening examples |
| `tests/materials.test.js` | Properties 5 to 8, 10. Velvet gradient, rim, each `foldStyle`, lace cut-work, material signatures |
| `tests/templates.test.js` | Properties 32, 33. Conformance table for the Witch, Vampire and Superhero components |
| `tests/silhouette.test.js` | Properties 1, 2. Witch, Vampire and Superhero marker examples |
| `tests/fit.test.js` | Mannequin proportion and anchor examples, fit report over reference garments |
| `tests/poses.test.js` | Properties 14, 15, 16. Readiness gate, non-mirror check, planned pose outline |
| `tests/outfits.test.js` | Properties 3, 4, 9, 11, 12, 17, 34. Gap table, performance and size checks |
| `tests/viewer-logic.test.js` | Properties 18 to 25, 27, 29 |
| `tests/viewer-dom.test.js` | Properties 26, 28 and the jsdom examples (focus restoration, Escape, `aria-disabled`, announcements, `destroy`, reduced motion) |
| `tests/raster.test.js` | Properties 30, 31. Validator negatives, remote `src` rejection |
| `tests/helpers/` | `register.mjs`, `css-loader.mjs`, `dom.mjs` |
| `tests/fixtures/reference-costumes.js` | Marker ids and Procedural_Illustration element lists per reference outfit |

Existing tests in `catalogue.test.js` and `renderer.test.js` keep their assertions. Only expected values derived from changed anchors may be updated (Req 14.6). No anchor changes are planned.

### Generators

- **Outfits and states:** drawn from `getCuratedOutfits()` and their `states`, with random `hidden` subsets and modes.
- **Materials and colours:** `fc.constantFrom(...materials)` and `fc.hexaString({ minLength: 6, maxLength: 6 })` mapped to `#rrggbb`.
- **Paths:** a generator for closed polygons and Bézier loops using absolute `M L C Q Z`, with bounded coordinates.
- **Pointer events:** arrays of `{ type: 'down'|'move'|'up'|'cancel', id: 0..2, x, y, dt }`, filtered to be valid sequences (no move before down).
- **Viewer options:** `fc.subarray(['views','states','modes','components','details','zoom','motion'])` converted to option flags.

### Example-based tests

- Witch conformance table (Req 1.1 to 1.6, 13.1, 13.3): minimum count per shape kind and named feature for each template.
- Witch, Vampire and Superhero markers all `ok` at standing-front (Req 1.7, 5.5, 6.5).
- Mannequin: 7.5 to 8 head heights, anchor-on-outline table, torso widths at anchor heights (Req 4.1 to 4.3).
- Fit report passes for every reference garment (Req 4.5 to 4.7).
- Rook: structure band between bodysuit and headpiece, tower covers neck to below knee, headpiece on the crown anchor in both poses (Req 7.2, 7.4, 7.5, 7.7).
- Catalogue: new outfits pass `validateOutfitRecord` with no warnings, theme gap table, new items have manifest entries with `original` credit (Req 5.8, 6.8, 6.11, 12.5).
- Viewer: native controls with names, Enter and Space, Escape, `aria-disabled` behaviour, focus restoration, contrast of the focus ring, 44 px CSS declarations, no mouse or touch listeners in the source, destroy balance (Req 9.5, 9.8 to 9.10, 10.1, 10.6, 10.7, 10.9 to 10.12, 11.7 to 11.9).
- Performance and size: 20 runs after one warm-up with median under 100 ms, and standing-front markup under 400 KB for each curated outfit (Req 14.9, 14.10). The timing test is an integration check and is kept loose enough not to depend on one machine.
- Dependencies: `package.json` lists no 3D or WebGL library (Req 14.2).
- Build: `npm run build` succeeds at the end of every stage (Req 14.7).

### Why PBT does not cover everything

- Template appearance and layout is illustration, so it uses counted-shape conformance tables, not properties.
- The DOM wiring of the Viewer depends on the browser, so it uses jsdom example tests. The decision logic behind it is property-tested as pure functions.
- Manifest and file checks are configuration validation, so they use example tests.
- Reporting requirements (Req 15) and process requirements (Req 14.1, 14.3, 14.6, 14.12) are not code behaviour. They are checked by reviewing the Final_Report against the test output.

### Final_Report inputs

The Final_Report (stage 12) uses: the test count before (32) and after, the build result, the list of properties and examples that cover each requirement, the status and reason for each of standing-side, standing-back, sitting-front and crouching-front, the list of Procedural_Illustration elements that would need external raster art, and any requirement not met with the reason. It describes procedural art as illustration, never as photorealistic.
