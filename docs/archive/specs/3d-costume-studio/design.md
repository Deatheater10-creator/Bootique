# Design Document: 3D Costume Studio

## Overview

Kiroween will gain a genuine 3D costume preview: a human avatar wearing real garment meshes that the user can orbit through 360 degrees, zoom, select and recolour. The 2D layered-SVG renderer stays in place and keeps working. The 3D viewer is added beside it, behind a feature flag and on a separate dev page, and replaces the 2D preview only after it passes the acceptance gates in this document.

The stack is Three.js (MIT) with glTF 2.0 / GLB assets, authored in Blender (free), with a CC0 avatar base. Garments are skinned meshes that share the avatar's armature. Rigid pieces are static meshes attached to bones. No cloth simulation runs at runtime. Existing costume data (taxonomy, materials, colours, outfits, construction text) is reused as the source of truth; a new data file maps each existing asset id to a 3D asset.

The 3D preview and the 2D construction guide are separate systems. The guide may keep using illustrations, diagrams and photographs and is out of scope here.

**Scope of this document:** architecture, technology choice, asset and fitting strategy, performance estimates, migration plan, proof-of-concept (PoC) spec, risks. No application code is written yet. No prompt-generation work is included.

### Assumptions (made because the user is away)

1. Three.js with plain ES modules and Vite; no framework (matches the vanilla JS codebase).
2. The avatar is a neutral, faceless-or-minimal-face adult body, matching the current mannequin tone. Skin, hair and face are not a goal for the PoC.
3. The PoC garment is `cape-black-floor` (an existing id, used in three curated outfits). A simple dress (`dress-violet-lace`) is the stretch goal.
4. Target is WebGL2 with a WebGL1-capable fallback not guaranteed. Three.js r163+ requires WebGL2, so WebGL1 is dropped. Intel HD 520 supports WebGL2 in current Chrome and Edge.
5. All performance numbers below are estimates. They are not measured. The PoC must measure them (see PoC acceptance).
6. Licences named below come from general knowledge and must be re-checked on the asset page at download time.

### Open questions (do not block the PoC)

| # | Question | Default used |
|---|---|---|
| Q1 | Which avatar source: MakeHuman CC0 export, Quaternius CC0 base mesh, or a self-modelled body? | MakeHuman export, decimated in Blender |
| Q2 | Should the avatar have a face and hair? | No. Faceless, as today |
| Q3 | One body shape or several? | One in the PoC. Parametric body sizes deferred |
| Q4 | Does the 3D viewer eventually replace the 2D preview on cards and the wardrobe grid? | No. 2D thumbnails stay on cards. 3D is for the detail and create views |
| Q5 | Who authors garments (Blender skill)? | The user or a contributor. Per-garment effort is estimated below |

## Architecture

### Current architecture (audited)

| Layer | Files | Role |
|---|---|---|
| Data | `src/data/{garments,structures,accessories,outfits,materials,colours,taxonomy,themes,poses,manifest,catalogue}.js` | Items, outfits, vocabulary, asset manifest. `catalogue.js` exposes `getItem`, `getCuratedOutfit`, `normalizeOutfit`, `applyOutfitState`, `outfitRefs`, `validateOutfitRecord`, `validateCatalogue`, `isRigid`, `classOf`, `slotOf`. |
| Engine | `src/engine/renderer.js` (`resolveOutfit`, `renderOutfitMarkup`, `BANDS`), `placeholders.js` (SVG templates), `paint.js` (colour maths, SVG painters), `mannequin.js`, `geometry.js` (SVG path maths), `hit-test.js`, `fit-check.js`, `silhouette.js`, `pose-readiness.js`, `motion.js`, `asset-validation.js` | Procedural SVG layers on a 400x600 canvas |
| Component | `src/components/garment-preview.js` (`createGarmentPreview`), `viewer-logic.js` (gestures, roving focus, announcements), `navbar.js` | DOM viewer and pure logic |
| Storage | `src/storage/media.js` (working IndexedDB image store); `database.js`, `wardrobe.js` are stubs that throw | Saved images |
| Pages | `src/pages/{home,discover,create,wardrobe,about}.js`, `src/main.js` | Routing and UI |
| Tooling | Vite 5, gsap, lenis, node `--test`, fast-check, jsdom; 202 tests | |

### Target architecture

```mermaid
graph TD
    subgraph Data[Existing data - unchanged]
        CAT[catalogue.js / outfits.js]
        MAT[materials.js]
        COL[colours.js]
        TAX[taxonomy.js]
    end
    subgraph New3D[New: src/three/ - lazy loaded]
        M3D[data/manifest3d.js]
        RES[resolve-scene.js]
        MM[material-map.js]
        LOAD[asset-loader.js]
        SCENE[scene-builder.js]
        VIEW[viewer3d.js]
        SEL[selection.js]
        CTRL[camera-controls.js]
    end
    subgraph Old2D[Existing 2D - kept]
        REND[renderer.js + placeholders.js]
        GP[garment-preview.js]
        VL[viewer-logic.js]
    end
    CAT --> RES
    M3D --> RES
    RES --> SCENE
    MAT --> MM
    COL --> MM
    MM --> SCENE
    LOAD --> SCENE
    SCENE --> VIEW
    CTRL --> VIEW
    SEL --> VIEW
    VL --> SEL
    VL --> CTRL
    CAT --> REND
    REND --> GP
    FLAG{feature flag} --> VIEW
    FLAG --> GP
    GLB[(GLB files in public/assets/3d)] --> LOAD
```

New code lives in `src/three/` and is imported only by dynamic `import()`. The default bundle therefore does not grow, and the 2D app is unaffected when the flag is off.

### Sequence: load and render an outfit

```mermaid
sequenceDiagram
    participant U as User
    participant P as 3D page / flag
    participant R as resolve-scene
    participant L as asset-loader
    participant S as scene-builder
    participant V as viewer3d
    U->>P: open outfit (id + state)
    P->>R: resolveScene(outfit, stateId)
    R-->>P: SceneSpec (avatar, parts[], warnings[])
    P->>L: load avatar.glb + part GLBs (cached)
    L-->>S: gltf scenes
    S->>S: bind skinned parts to avatar skeleton
    S->>S: apply materials and colours
    S->>S: hide body zones covered by garments
    S-->>V: Object3D root
    V->>V: render loop (on demand)
    U->>V: orbit / zoom / tap part
    V-->>U: camera moves, selection announced
```

## Components and Interfaces

### Technology decisions

| Decision | Choice | Alternatives considered | Reason |
|---|---|---|---|
| 3D engine | Three.js (MIT) | Babylon.js (Apache-2.0, heavier, ~1.5 MB+), raw WebGL, PlayCanvas | Smallest mainstream engine, tree-shakable, largest GLB and community support, no build changes needed under Vite |
| Asset format | glTF 2.0 binary (GLB) | FBX, OBJ, USDZ | Open Khronos standard, skeletons, skinning, PBR materials, Blender exporter is built in |
| Compression | meshopt (`EXT_meshopt_compression`) optional; Draco optional | Draco only | Meshopt decodes faster on a weak CPU and keeps skinned data intact. Skip both for the PoC if files are under 3 MB |
| Textures | 1024 px max, WebP or PNG; KTX2/Basis later | Raw 2K PNG | GPU memory on HD 520 shares system RAM |
| Controls | Three `OrbitControls` (addon) wrapped by our own limits | Custom | Mature touch, pinch, damping, keyboard hooks |
| Selection | `Raycaster` against per-part meshes; part id in `userData.componentId` | GPU colour picking | Fewer than 30 meshes, so CPU raycast is cheap |
| Cloth | None at runtime. Baked drape in the mesh plus optional skinned sway | Verlet or Ammo.js cloth | Cost and stability on integrated graphics |
| Post-processing | None. One directional key light, one hemisphere fill, optional environment map | SSAO, bloom, shadows | Fill-rate budget on HD 520 |
| Selection highlight | Emissive tint on the selected part | Outline pass | An outline pass costs a second render |

Dependency footprint: `three` (about 170 KB gzipped with the modules we use, estimate), `GLTFLoader` and `OrbitControls` from `three/examples/jsm`, and `meshoptimizer` decoder only if meshopt is adopted. No other runtime packages.

### Component 1: `manifest3d.js` (new data)

**Purpose:** Map existing asset ids to 3D assets without editing `manifest.js` (the 2D manifest stays untouched).

```
interface Asset3D {
  assetId: string            // matches an existing manifest.js / item.asset id
  file: string               // 'assets/3d/garments/cape-black-floor.glb'
  attach: 'skinned' | 'bone'
  bone?: string              // required when attach = 'bone'
  hides: BodyZone[]          // body zones this piece covers
  layer: number              // 1..6, from taxonomy SLOT_LAYER
  slots: Record<string, string>   // mesh name -> material slot ('primary'|'secondary'|'trim'|'lining')
  rigid: boolean             // mirrors isRigid(item)
  credit: { ownership: 'original'|'licensed', author: string /*1..100*/, licence: string /*1..50*/, source?: string /*required if licensed, 1..500*/ }
}
// bone names include: head, spine, handL, handR (avatar skeleton has 25..40 bones)
type BodyZone = 'head'|'neck'|'torso'|'armL'|'armR'|'handL'|'handR'|'legL'|'legR'|'footL'|'footR'
```

### Component 2: `resolve-scene.js`

**Purpose:** Pure function from an outfit record to a `SceneSpec`. No Three.js import, so it is testable in Node.

```
resolveScene(outfit, opts: { stateId?: string, pose?: string }): SceneSpec | { error: string }
// error result for missing outfit or unknown item id; unknown stateId is ignored; never throws
// trim/lining slots fall back to secondary colour, or primary when one colour is listed
interface SceneSpec {
  avatar: { file: string, pose: string }
  parts: PartSpec[]
  hiddenZones: BodyZone[]
  warnings: string[]          // e.g. 'No 3D asset for cape-hero-satin'
}
interface PartSpec {
  itemId: string, componentId: string, asset: Asset3D,
  colours: string[], materialIds: string[], layer: number
}
```

It reuses `normalizeOutfit`, `applyOutfitState`, `outfitRefs`, `getItem`, `isRigid`. Items without a 3D asset produce a warning and are skipped, never an exception.

### Component 3: `material-map.js`

**Purpose:** Convert a `Material` from `materials.js` plus a colour hex into `MeshStandardMaterial` parameters. Pure data out, so it can be tested without WebGL.

| `finish` | roughness | metalness | extras |
|---|---|---|---|
| matte | 0.9 | 0 | |
| sheen | `1 - 0.7*sheen` | 0 | `sheen` colour via `MeshPhysicalMaterial` only if cost allows; otherwise lower roughness |
| velvet | 0.95 | 0 | `MeshPhysicalMaterial.sheen = 1`, sheen colour lighter than base. Fallback: rim term via emissive |
| sheer | 0.7 | 0 | `transparent`, `opacity 0.55`, `depthWrite false`, `side DoubleSide` |
| textured | 0.8 | 0 | normal or alpha map from `texture` key (optional) |
| metallic | `1 - sheen` clamped to 0.15..0.6 | 0.9 | |
| rigid | 0.7 | 0 | `texture` stone or wood selects a small tileable map |

An invalid hex (not `#RRGGBB`) or an unrecognised finish returns an error result with no partial parameters, and never throws. The module imports only data and colour helpers and needs no WebGL.

`foldStyle`, `drape` and `thickness` do not map to shading. They steer asset authoring (fold depth, hem thickness) and the optional sway amount. `drape: 'rigid'` means no sway.

### Component 4: `asset-loader.js`

Loads GLBs with `GLTFLoader`, caches by file, disposes geometry, materials and textures on removal. Only same-origin local paths load; others are refused. Each load times out after 15 s, and a file can be retried up to 3 times per session. Failure policy mirrors the 2D `resolveBrokenImage`: a failed part is skipped and reported in `warnings`, and the viewer shows a labelled placeholder box at the part's attach point.

### Component 5: `scene-builder.js`

Builds the scene graph. Skinned parts bind to the avatar's `SkinnedMesh.skeleton`. Bone-attached parts are added to the named bone. Body zones listed in `hiddenZones` have their body sub-meshes set `visible = false`. Applies `material-map` output per slot.

### Component 6: `viewer3d.js`, `camera-controls.js`, `selection.js`

```
createViewer3D(container, outfit, options): {
  setOutfit(outfit, stateId): Promise<void>
  setColour(componentId, slot, hex): void
  setView(name: 'front'|'back'|'left'|'right'|'three-quarter'): void
  select(componentId | null): void
  destroy(): void
}
```

Options mirror `createGarmentPreview` where they make sense (`controls`, `details`, `zoom`) so the page code can swap one for the other.

### Reuse and replacement

| Module | Decision | Notes |
|---|---|---|
| `data/catalogue.js`, `garments.js`, `structures.js`, `accessories.js`, `outfits.js`, `themes.js`, `taxonomy.js`, `colours.js`, `materials.js` | Reuse as is | Source of truth. `construction` text still feeds the guide |
| `data/manifest.js`, `asset-validation.js` | Keep for 2D; add parallel `manifest3d.js` and a validator | Do not mix 2D and 3D entries |
| `data/poses.js` | Adapt later | 3D poses become bone rotations. Standing-front, back, side become camera views, not separate drawings |
| `components/viewer-logic.js` | Reuse | `nextIndex`, `tabStops`, `announcementFor`, `clampZoom`, `zoomStep` are DOM-free. Pan helpers are not needed in 3D |
| `components/garment-preview.js`, `engine/renderer.js`, `placeholders.js`, `paint.js`, `mannequin.js`, `geometry.js`, `hit-test.js`, `silhouette.js`, `pose-readiness.js`, `motion.js` | Keep. Eventually retire from the main preview only after the gates pass | Still serve cards, thumbnails, fallback and tests. `paint.js` colour maths (`hexToRgb`, `mix`, `lighten`) can be reused by `material-map.js` |
| `engine/fit-check.js` | Adapt the idea | `FIT_PROFILES` (neckline, hem, contacts) become 3D landmark checks. The code is not reused |
| `storage/media.js` | Keep | Saved screenshots from the 3D canvas can go in here as image blobs |
| `storage/wardrobe.js`, `database.js` | Unchanged stubs | Outfit records are plain data and need no 3D fields beyond optional per-component colour overrides |
| `engine/generator.js`, `compatibility.js` | Untouched | Prompt generation is out of scope |

## Data Models

```
interface ColourOverride { componentId: string; slot: 'primary'|'secondary'|'trim'|'lining'; colourId: string }
```

An outfit record stays valid for 2D. Colours already stored as `colours: [id, id]` on each item map to the slots `primary` and `secondary`. Slot names `trim` and `lining` fall back to `secondary` when the item lists fewer colours.

**Validation rules**
- Every `assetId` in `manifest3d.js` exists in the 2D manifest.
- `attach = 'bone'` requires `bone` to exist in the avatar skeleton.
- `rigid` equals `isRigid(item)` for the item that owns the asset.
- Every `slots` value is one of the four slot names.
- Every `hides` value is a valid `BodyZone`.
- `file` is a local relative path ending in `.glb` (case-insensitive), with no URL scheme (`http:`, `https:`, `data:`).
- Credit has ownership (`original` or `licensed`), author and licence. A `licensed` asset also needs a source URL and its full licence text under `public/licenses/`. Licences named in this document are re-verified at download time.
- The validator collects every violation and returns pass only when there are none.

## Asset Creation and Fitting Strategy

### Avatar

- Base: a CC0 body. MakeHuman exports and Quaternius base meshes are CC0 in general; the MakeHuman application is AGPL but its exported models and the system assets are documented as CC0. Re-verify the licence text at download time and store it under `public/licenses/`.
- Decimate in Blender to 12k to 20k triangles, standard A-pose or T-pose rest, about 25 to 40 bones (spine, neck, head, shoulders, arms, hands as two or three bones, legs, feet). Fingers are merged or omitted.
- Split the body mesh into the zones in `BodyZone` so zones can be hidden under garments. Keep a small overlap at zone borders so no gaps show.
- Export one `avatar.glb` with the armature, a rest pose, and optional pose clips (`stand`, `lying`).

### Garments

1. Import `avatar.glb` into Blender as a locked reference.
2. Model the garment on the body: duplicate the relevant body zone, extrude or Shrinkwrap with an offset of 6 to 12 mm for close garments, larger for loose ones. Use Solidify for thickness (maps to the `thickness` field).
3. Loose garments (cape, skirt, gown) are modelled in the drape shape by hand or by running Blender's cloth simulation once, offline, and applying the result as a static mesh. Runtime simulation is not used.
4. Transfer skin weights from the body with Data Transfer, then clean up near joints. Garments share the avatar armature, so one pose animates everything.
5. Name material slots `primary`, `secondary`, `trim`, `lining`. Name meshes by component id.
6. Export GLB with only the garment mesh and the armature reference. Apply meshopt if needed.

**Layering.** Each layer in `taxonomy.js` (1 to 6) gets a fixed authoring offset from the skin: for example 4 mm per layer, so a cape (layer 4) clears a dress (layer 2) without z-fighting. Decals and trim use `polygonOffset`. Body zones under opaque garments are hidden, which also saves fill rate.

**Fit contract (3D version of `FIT_PROFILES`).** Each garment declares landmarks: neckline, hem, contact points (shoulders, waist, hips). The validator measures the distance from garment vertices to the nearest body surface point. A garment passes when (a) no vertex lies inside the body, (b) contact landmarks are within a tolerance of the body, and (c) the hem is within tolerance of its declared target (for example floor level for a floor-length cape).

### Accessories and unusual structures

| Piece | 3D representation |
|---|---|
| Hat, mask, choker, gloves | Mask, choker and gloves: skinned. Hat: static mesh on the `head` bone |
| Broom, staff | Static mesh on a hand bone, with a grip offset |
| Mist, debris, starlight (`effect-*`) | Debris: static meshes. Mist and starlight: a few alpha-textured planes or points, cheap |
| Sacrificed Rook `tower-rook` | Rigid, static mesh on the `spine` bone. `hides` the torso and upper legs. The base layer (`bodysuit-phantom`) stays skinned beneath. Arms keep their poses and pass through slots modelled into the tower, or a lowered-arm clip is used |
| Rook `headpiece-rook` | Rigid mesh on the `head` bone |
| Rook "sacrificed" state | Already data-driven in `outfits.js` (`pose: 'lying-side'`, adds `effect-rook-debris`). In 3D, the `lying` clip rotates the avatar and the tower follows the bones. Debris meshes are placed by the asset with fixed offsets |
| Wings, large rigid builds | Rigid mesh on a back bone. Optional sway only if `drape` is not `rigid` |

Rigid pieces never deform, so intersection with moving limbs is controlled by pose limits, not by physics.

## Interaction Design

| Action | Mouse | Touch | Keyboard |
|---|---|---|---|
| Rotate 360 degrees | Drag | One-finger drag | Arrow Left and Right orbit by 15 degrees |
| Zoom | Wheel | Pinch | `+`, `-`, `0` (reset). Map to `zoomStep` and `clampZoom` (1x to 3x) via camera distance |
| Pan | Right-drag, limited | Two-finger drag | Not provided |
| Select part | Click | Tap | Component list buttons (existing roving focus via `nextIndex`, `tabStops`) |
| Clear selection | Click empty space | Tap empty space | Escape |
| Preset views | Buttons: Front, Back, Left, Right, Three-quarter | Same | Same |

Selection is announced through one live region using `announcementFor`. The DOM component list stays the accessible path, since a canvas has no semantics. With `prefers-reduced-motion`, damping and auto-rotate are off. Customising a component sets a `ColourOverride` and updates one material, with no scene rebuild.

Preset view table (polar angle π/2 for all; camera reaches the view within 500 ms; zoom stays 1x to 3x):

| View | Azimuth |
|---|---|
| front | 0 |
| right | π/2 |
| back | π |
| left | 3π/2 |
| three-quarter | π/4 |

Orbit covers azimuth 0 to 360 degrees and elevation 0 to 80 degrees above horizontal. Avatar clips are exactly `stand` and `lying`. Selection counts as a click when pointer movement is 5 px or less; larger movement is an orbit drag.

Camera limits: polar angle clamped so the camera cannot go under the floor, `minDistance` and `maxDistance` tied to the 1x to 3x zoom, pan clamped to keep the avatar in frame.

## Algorithmic Pseudocode

### Resolve scene

```pascal
ALGORITHM resolveScene(outfit, stateId)
INPUT: outfit, stateId
OUTPUT: SceneSpec

BEGIN
  o ← applyOutfitState(outfit, stateId)
  spec ← new SceneSpec(avatar ← AVATAR_DEFAULT, parts ← [], hiddenZones ← {}, warnings ← [])
  FOR each (ref, list) IN outfitRefs(o) DO
    item ← getItem(ref.id)
    asset ← manifest3d[item.asset]
    IF asset = NULL THEN
      spec.warnings.add("No 3D asset for " + ref.id)
      CONTINUE
    END IF
    spec.parts.add(PartSpec(item, asset, ref.colours OR item.colours, item.materials, asset.layer))
    spec.hiddenZones ← spec.hiddenZones ∪ asset.hides
  END FOR
  sort spec.parts by layer ascending, then by item id
  RETURN spec
END
```

**Preconditions:** `outfit` passes `validateOutfitRecord`.
**Postconditions:** never throws for a valid outfit; parts are sorted by layer; each part appears at most once per component id.
**Loop invariants:** `spec.parts` contains only items with a 3D asset; `spec.warnings.length + spec.parts.length` equals the number of items visited.

### Material mapping

```pascal
ALGORITHM mapMaterial(material, hex)
INPUT: material of type Material, hex of type colour string
OUTPUT: params of type StandardParams

BEGIN
  base ← parseSRGB(hex)
  params ← defaultsFor(material.finish)
  params.color ← base
  IF material.finish IN {sheen, metallic} THEN
    params.roughness ← clamp(1 - 0.7 * material.sheen, 0.15, 1)
  END IF
  IF material.finish = sheer THEN
    params.transparent ← true; params.opacity ← 0.55; params.depthWrite ← false
  END IF
  RETURN params
END
```

**Postconditions:** roughness and metalness in [0,1]; opacity in (0,1]; `transparent` is true if and only if finish is `sheer`; colour round-trips to the input hex within 1/255 per channel.

### Camera zoom mapping

```pascal
ALGORITHM distanceForZoom(zoom, dMin, dMax)
BEGIN
  z ← clampZoom(zoom)
  RETURN dMax - (z - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN) * (dMax - dMin)
END
```

**Postconditions:** result in [dMin, dMax]; monotonically decreasing in zoom.

## Correctness Properties

Suitable for `fast-check` (at least 100 runs each, Node `--test`, no WebGL). Properties 1 to 15 test pure modules. Property 16 runs offline on GLB data.

### Property 1: Material mapping total and bounded

For every material in `materials.js` and any valid `#RRGGBB` hex, `mapMaterial` returns roughness and metalness in [0,1], and `transparent` is true iff `finish = 'sheer'`. When `transparent` is false, opacity is 1.

**Validates: Requirements 7.1, 7.3, 7.11**

### Property 2: Per-finish values

For any valid hex, `matte` gives roughness 0.9 and metalness 0; `sheen` gives roughness `1 - 0.7*sheen`; `velvet` gives roughness 0.95 and a sheen layer; `textured` 0.8; `rigid` 0.7; `metallic` gives metalness 0.9 and roughness `1 - sheen` clamped to 0.15..0.6; `sheer` gives roughness 0.7, opacity 0.55, `depthWrite` false and double-sided.

**Validates: Requirements 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10**

### Property 3: Mapper errors and colour round trip

For any string that is not `#RRGGBB`, or any material with an unrecognised finish, `mapMaterial` returns an error result with no partial parameters and does not throw. For any valid hex, converting the returned base colour back to hex differs by at most 1/255 per channel.

**Validates: Requirements 7.2, 7.12**

### Property 4: Slot colour fallback

For any item with one listed colour, `trim` and `lining` take the `primary` colour. For any item with two listed colours, `trim` and `lining` take the `secondary` colour.

**Validates: Requirements 7.14**

### Property 5: Scene resolution closure and determinism

For every curated outfit and every state, `resolveScene` does not throw. Parts are sorted by non-decreasing layer, then by item id in code-unit order, so the same input yields the same order. `hiddenZones` equals the duplicate-free union of part `hides` (empty when none). Each item without a manifest3d entry yields exactly one warning "No 3D asset for <id>" and no part, and the other items remain.

**Validates: Requirements 2.4, 5.1, 5.3, 5.4**

### Property 6: Scene resolution errors and unknown state

For a missing outfit record or an item id unknown to `getItem`, `resolveScene` returns an error result naming the id or input, returns no partial SceneSpec, leaves the input unmodified and does not throw. For a state id not defined for the outfit, the result equals the result with no state.

**Validates: Requirements 5.5, 5.6**

### Property 7: Validator reports all violations

For any set of manifest3d entries, the Asset_Validator returns pass iff it finds zero violations, and otherwise returns fail with every violation, not only the first. Violations cover: file path not local or not ending in `.glb` (case-insensitive) or starting with a URL scheme (`http:`, `https:`, `data:`); unknown `assetId`; `rigid` differing from `isRigid`; unknown bone for `attach = 'bone'`; invalid `slots` or `hides` value; credit missing author, licence or ownership; `licensed` credit missing source or a licence file under `public/licenses/`. Each violation names the entry and the offending field or value.

**Validates: Requirements 4.2, 5.9, 5.10, 5.11, 5.12, 5.13, 5.14, 13.3, 13.4, 13.6**

### Property 8: Same-origin loading

For any asset path, the Asset_Loader accepts it iff it resolves to the same origin, and otherwise refuses to load it and the Scene_Builder shows a Placeholder_Box.

**Validates: Requirements 13.7, 13.8**

### Property 9: Placeholder label and unknown zones

For any part id, the Placeholder_Box label is the id truncated to at most 32 characters and equals the id when it is 32 characters or fewer. For any `hiddenZones` list, unknown zone names are ignored, each one yields a warning naming it, and all known zones are applied.

**Validates: Requirements 2.3, 3.6, 3.7**

### Property 10: Zoom, distance and orbit invariants

For any zoom value, `clampZoom` returns a value in 1..3, and `distanceForZoom` equals dMax at 1x, dMin at 3x, and strictly decreases as zoom increases. `zoomStep` changes zoom by 0.25 clamped to 1..3. Azimuth normalised to [0, 2π) is idempotent, and adding 2π returns the same normalised angle.

**Validates: Requirements 9.3, 9.4, 9.6, 9.10**

### Property 11: Preset views

Each preset resolves to the azimuth and polar angle in the table: front 0, right π/2, back π, left 3π/2, three-quarter π/4, polar π/2 for all. Each target azimuth lies in [0, 2π), and the transition is specified to complete within 500 ms. Keyboard orbit by Arrow Left or Right changes azimuth by exactly 15 degrees. Polar angle always keeps the camera at or above the floor.

**Validates: Requirements 9.2, 9.7, 9.9**

### Property 12: Click versus drag

For any pointer press and release, the gesture is a selection click iff the movement is 5 px or less, and otherwise an orbit drag that leaves the selection unchanged. Escape or a click on empty space or the Avatar body clears the selection.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4**

### Property 13: ColourOverride and setColour

For any sequence of valid `setColour` calls, the store holds at most one record per `(componentId, slot)` and the last call wins. For an unknown component id, a slot the component does not have, or an invalid colour id, `setColour` returns an error naming the argument and leaves the scene and all records unchanged. An outfit with any ColourOverride data stays valid for the 2D renderer.

**Validates: Requirements 10.8, 10.9, 10.10, 10.11**

### Property 14: Selection and tint round trip

At most one part is tinted at any time. The id in `userData.componentId` equals the component id in the SceneSpec. Selecting then clearing restores the emissive colour and intensity to their pre-selection values.

**Validates: Requirements 10.5, 10.6, 10.7**

### Property 15: Quality step-down and coverage report

The quality controller applies steps in the fixed order lower pixel ratio, simpler material, disabled sway, Legacy_Preview, one step at a time, re-measuring for 3 seconds after each step, and stops once average frame time is at or below 33 ms. It takes no step when the first measurement is at or below 33 ms. The Coverage_Tool output, for each outfit, lists items with a manifest3d entry and items without one, and the two counts sum to the number of items in the outfit. The memory-failure handler lowers the texture tier by one level and keeps the lowest tier when already there.

**Validates: Requirements 2.8, 12.12, 18.5**

### Property 16: Fit, budget and avatar checks (offline)

For each garment GLB bound to the avatar rest pose, no vertex lies inside the body surface by more than 3 mm (exactly 3 mm passes), declared landmarks and hem are within their tolerances, and the failure message states the depth or distance in millimetres. The PoC cape instead clears the body by at least 3 mm outside the shoulder and neck region. Garment meshes have extent of at least 0.001 on every axis. Every Curated_Outfit has at most 80,000 triangles, a median of at most 40,000 across outfits, at most 30 meshes, at most 25 draw calls, at most 6 skinned meshes of at most 64 bones, textures of at most 1024 x 1024, and at most 6 MB of GLB. The avatar body has 12,000 to 20,000 triangles, a Skeleton of 25 to 40 bones including `head`, `spine`, `handL`, `handR`, and exactly the clips `stand` and `lying`.

**Validates: Requirements 3.1, 3.2, 3.5, 4.3, 6.3, 6.4, 6.5, 6.9, 8.13, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6**

## Error Handling

| Scenario | Condition | Response | Recovery |
|---|---|---|---|
| Flag off | Feature_Flag disabled | Legacy_Preview only; no Viewer, no GLB or Three.js requests | None needed |
| No WebGL2 | `getContext('webgl2')` is null | Legacy_Preview within 1 s; no Viewer; no Three.js or GLB requests; flag ignored for the session | None |
| Import fails | Dynamic `import()` of `src/three/` fails or takes over 10 s | Legacy_Preview, error indication, outfit and colour selection preserved | User may retry |
| GLB fails to load | Network error, HTTP failure, parse error, or no response within 15 s | Part skipped, one warning per file, Placeholder_Box labelled with the id (max 32 chars) | Retry on user action, at most 3 retries per file per session. Success removes the warning and replaces the box. A failed retry keeps both and says so |
| Cross-origin path | Asset path resolves to another origin | Load refused, scene unchanged, Placeholder_Box | None |
| No 3D asset | No manifest3d entry | Warning "No 3D asset for <id>", item omitted | Legacy_Preview shows it |
| Unknown bone | Garment references a bone not in the Skeleton | Item skipped, error indication names the item | Fix manifest |
| Unknown body zone | `hiddenZones` has an undefined zone | Name ignored, warning, rest applied | Fix manifest |
| Debris fails | `effect-rook-debris` fails in `sacrificed` | `lying` clip still plays, error indication | Retry |
| Context lost | `webglcontextlost` | Pause within 1 frame, notice, SceneSpec and selection kept | On restore, rebuild and resume, notice removed within 5 s. Not restored within 10 s: offer Legacy_Preview |
| Out of memory | Allocation failure | Dispose cached assets, lower texture tier by one level (keep lowest), reduced-quality notice | Offer Legacy_Preview |
| Screenshot save fails | `media.js` write fails | Error "screenshot not saved"; Viewer state unchanged | User retries |
| Reduced motion | Preference set or changed | Sway, damping and auto-rotate off; applied within 250 ms of a change | None |

## Testing Strategy

**Unit:** `resolveScene`, `mapMaterial`, `distanceForZoom`, angle normalisation, manifest3d validator. All pure, Node `--test`, same style as the existing 202 tests. Do not import `three` into these modules unless the code needs it.

**Property-based:** properties 1 to 6 and 8 with `fast-check`.

**Offline asset checks:** a script (not part of `npm test` initially) that runs property 7 and budget counts on GLBs.

**Integration:** jsdom cannot render WebGL. The viewer's DOM parts (component list, live region, view buttons) are tested with jsdom and a stubbed renderer. Rendering is verified manually and by a headless Chromium screenshot on the dev page.

**Performance:** manual run on the target laptop; record frame time with `renderer.info` (draw calls, triangles) and the browser performance panel.

## Performance and Hardware Assessment (estimates, not measured)

Target: Windows laptop, 8 GB RAM, Intel HD 520 (about 24 execution units, shared memory, roughly 400 GFLOPS peak).

| Item | Budget | Estimate for the PoC |
|---|---|---|
| Triangles in view | 80,000 max; 40,000 typical | Avatar 15k + cape 6k = about 21k |
| Draw calls | at most 25 | about 6 |
| Skinned meshes | at most 6; at most 64 bones each | 2 |
| Texture memory | at most 64 MB GPU | about 8 MB (a few 1024 px maps, with mipmaps) |
| GLB download | at most 6 MB for a full outfit | avatar 1 to 2 MB, cape 0.3 to 0.8 MB |
| JS bundle (3D chunk) | at most 250 KB gzipped, lazy | Three core and loaders about 170 KB gzipped |
| Pixel ratio | `min(devicePixelRatio, 1.5)` | |
| Canvas size | up to 1280x720 effective | |
| Frame rate | 30 fps minimum, 60 fps goal | 60 fps expected at this budget, unmeasured |
| Shadows, post-processing | None | |
| Render loop | On demand (render on input or animation only) | Idle CPU near zero |
| Load time | Under 3 s on local disk, under 8 s on a 10 Mbit link | |
| Peak RAM added by the 3D tab | About 150 to 300 MB | |

Loss of margin comes from fill rate: transparent sheer layers (tulle, chiffon) cost overdraw, so they use few large quads, and body zones under opaque garments are hidden.

Budget definitions: the triangle limit is 80,000 for every Curated_Outfit and the median of per-outfit triangle counts across Curated_Outfits is at most 40,000. Target hardware must average at least 30 fps over 60 s of orbit and zoom, with no 1-second window below 24 fps. Rendering stops (0 fps) after 1 s without input or animation. Every figure in this document is labelled "measured" (with method and hardware) or "estimated"; all figures above are currently estimated.

Fallbacks: if the average frame time over the 3 seconds starting 3 seconds after load exceeds 33 ms, the quality controller applies one step at a time in this order: lower pixel ratio, simpler material (`MeshLambertMaterial`), disable sway, Legacy_Preview. It re-measures for 3 seconds after each step and stops once the average is at or below 33 ms.

## Security Considerations

Assets load only from same-origin local paths (the existing validator already rejects remote URLs; the 3D validator does the same). No GLB from user upload is accepted in this phase. Credit and licence metadata is mandatory for each asset. No network calls other than static files.

## Incremental Migration Plan

The gates below are project process (Requirement 18), applied through review and recorded decisions, not runtime behaviour. Phases run in order with none skipped. Phase 1 to 2 requires every PoC criterion to pass. Phase 4 to 5 requires 0 test failures, 0 Fit_Checker failures and 0 budget violations on the Reference_Outfits (`nocturne-count`, Rook play, Rook sacrificed). Phase 7 requires every performance criterion on Target_Hardware plus recorded owner approval, and the Legacy_Preview stays selectable by turning the flag off. A Coverage_Tool reports, per outfit, items with and without a manifest3d entry and the count of each.

| Phase | Deliverable | Gate to continue |
|---|---|---|
| 0. Spec approval | This document approved | User sign-off |
| 1. Proof of concept | `dev/3d-poc.html`, avatar, cape, orbit, zoom, light and material | PoC acceptance below |
| 2. Pipeline | `manifest3d.js`, `resolve-scene.js`, `material-map.js`, validator, property tests, asset checklist | Tests pass; budget script green |
| 3. Reference outfits | Dress and one more garment; `nocturne-count` fully in 3D; Rook in play and sacrificed | Fit check and budget pass on all |
| 4. Interaction | Selection, colour override, view buttons, live region, keyboard | jsdom tests pass; manual accessibility check |
| 5. Flagged integration | Create page and outfit detail show 3D when flag is on, with 2D fallback | Target laptop meets frame target |
| 6. Catalogue coverage | Remaining garments, structures and accessories authored | Per-outfit coverage report |
| 7. Default switch | Flag defaults on; 2D stays as fallback and thumbnails | User decision. Retiring 2D code is a separate later decision |

Existing renderer, tests and build stay untouched through phases 1 to 5.

Authoring effort (rough, per garment, for someone comfortable in Blender): simple cape or dress 2 to 4 hours; structured or layered garment 6 to 10 hours; the Rook tower 4 to 8 hours. About 60 catalogue items implies an authoring campaign of weeks, so phase 6 should be prioritised by the reference outfits and by theme.

## Proof-of-Concept Specification

**Location:** `dev/3d-poc.html` plus `dev/3d-poc.js` (the repo already has a `dev/` folder with standalone pages). Assets in `public/assets/3d/`. `three` added as a dependency. No edit to `src/` files in the PoC, other than optional read-only imports of `colours.js` and `materials.js`.

**Contents**
1. One avatar GLB, 12k to 20k triangles, skinned, A-pose, with the bone names in the manifest.
2. One garment GLB: `cape-black-floor` as a shaped, floor-length cape with shoulder seams, crimson lining on the inside face, skinned to the avatar armature. Stretch: `dress-violet-lace`.
3. Material and colour from `materials.js` (`velvet`) and `colours.js` (`black`, `crimson`) through a prototype of `mapMaterial`.
4. Lights: one directional, one hemisphere. Neutral background and floor disc.
5. Controls: orbit 360 degrees, zoom 1x to 3x, preset view buttons, reduced-motion respected.
6. An overlay showing FPS, draw calls, triangles, texture count and JS heap use, refreshed at least once per second. JS heap shows "n/a" when `performance.memory` is missing, and the page keeps running.
7. Cape edge thickness of at least 2 mm and the lining visible from inside when orbited. Imports under `src/` are limited to read-only `colours.js` and `materials.js`.

**Acceptance criteria**
- The geometry is real 3D: orbiting shows true side and back views, with the cape's thickness and lining visible.
- The cape contacts the body only in the shoulder and neck attachment region, clears the body by at least 3 mm everywhere else at every orbit angle, and the hem sits within 20 mm of the floor.
- Orbit and zoom stay smooth: 30 fps or better sustained for 60 seconds on the target laptop, with the measured numbers recorded in the PoC report.
- Draw calls at most 10, triangles at most 40,000, total GLB size at most 3 MB, peak page memory increase at most 300 MB.
- The 2D app, its 202 tests and `npm run build` are unaffected (the PoC page adds no change to existing files).
- The report lists, for fps, draw calls, triangles, texture count, JS heap, GLB size, peak memory increase and cape clearance, whether each was measured, with value, device and browser for measured values.

## Risks and Technical Limitations

| Risk | Impact | Mitigation |
|---|---|---|
| Authoring cost: 3D assets are far slower to make than SVG templates | High | Prioritise reference outfits; reuse one avatar; garment kit-bashing from a shared base |
| Skin weight artefacts at shoulders, hips and under the cape | Medium | Limit poses to a few clips; test at each pose; add weight cleanup to the checklist |
| Loose garments (cape, gown) intersect legs or arms in poses | Medium | Baked drape fits only the authored pose; limit pose set; extra hem bones for sway |
| Z-fighting and layering between close garments | Medium | Authoring offsets per layer, `polygonOffset`, hide covered body zones |
| Sheer fabrics overdraw and sort badly | Medium | Few large planes, `depthWrite false`, fixed render order by layer |
| HD 520 performance below estimates | Medium | Budgets, on-demand rendering, quality steps, 2D fallback. PoC measures this first |
| Licence of avatar or tools | Medium | Check CC0 text at download; keep licence files; Blender output is the author's |
| Heavy garments such as the Rook tower hide arm movement | Low | Rigid mesh with arm slots or fixed arm clip |
| Canvas inaccessible to screen readers | Medium | DOM component list, live region, keyboard orbit |
| Bundle growth | Low | Dynamic import, separate chunk |
| WebGL2 unavailable or blocked | Low | Detect and keep 2D |
| Photorealism expectation | Medium | The target is a stylised PBR render like a Blender viewport, not photorealism. No hair, face or skin shading in this phase |

**Limitations accepted:** no real-time cloth; one body shape in the first release; no user-uploaded models; drape is baked, so changing pose does not re-drape loose fabric.

## Dependencies

- Runtime: `three` (MIT), including the `GLTFLoader` and `OrbitControls` addons. Optional: `meshoptimizer` decoder.
- Dev: `@gltf-transform/core` (MIT) for offline GLB checks. Existing `fast-check`, `jsdom`, `vite`.
- Tools (free): Blender (GPL; exported files are the author's), MakeHuman (CC0 exports) or Quaternius CC0 base meshes, gltf-transform CLI for optimisation, glTF Sample Viewer or Blender for inspection.
- Nothing paid, no hosted services.

