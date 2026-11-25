# scripts

Offline tools (run with Node, not bundled into the app), e.g. glTF asset generation and optimization using @gltf-transform/core.

Run all commands from the project root. No npm script is needed.

## Placeholder avatar

```
node scripts/gen-avatar.mjs
node scripts/inspect-glb.mjs public/assets/models/avatar.glb
```

`gen-avatar.mjs` writes `public/assets/models/avatar.glb`: a faceless, hairless mannequin (about 1.76 m, Y-up, facing +Z, A-pose) built from lofted oval cross-sections in `lib/mesh.mjs`. It has 16,368 triangles, a 30-joint skin (includes `head`, `spine`, `handL`, `handR`), one material, and two clips, `stand` and `lying`.

Each Body_Zone is its own skinned mesh node named `body_<zone>` (for example `body_head`, `body_handL`) with `extras.bodyZone` set to the exact zone id. The prefix keeps node names distinct from the bone names `head`, `handL` and `handR`. Adjacent zones overlap by several centimetres.

`inspect-glb.mjs` prints triangle counts per mesh node, joints, animations, materials and file size, and exits with code 1 if any vertex has skin weights that do not sum to 1 or a joint index out of range.

Pass `--primitives` to also print one line per primitive (material name, triangles, extras). Meshes with more than one primitive always print them.

## PoC cape

```
node scripts/gen-cape.mjs
node scripts/verify-cape.mjs
node scripts/inspect-glb.mjs public/assets/3d/garments/cape-black-floor.glb --primitives
```

`gen-cape.mjs` reads the avatar and writes `public/assets/3d/garments/cape-black-floor.glb` (the folder named in design.md). It is a floor-length cape, open at the front, built from a 48 x 48 grid: a yoke over the neck and shoulders, then elliptical arcs down to the hem with baked flutes. The yoke is shrinkwrapped onto the real avatar surface and every vertex is pushed out to the layer offset (4 mm per taxonomy layer, so 16 mm for outerwear). The fitted grid is the crimson `lining` mesh (normals toward the body). The black `primary` outer shell sits 3.5 mm further out, and a rim band joins the two along the neckline, front edges and hem. Colours come from `src/data/colours.js` (`black`, `crimson`), read-only.

The file carries a copy of the avatar armature (same 30 joint names, order and inverse bind matrices). The scene builder is expected to rebind the cape to the avatar's skeleton by joint name. Weights run from `neck`/`upperChest` at the neckline, through `chest`, `spine1` and `spine`, to `hips` below the waist, with `shoulderL`/`shoulderR` blended in over the shoulders.

`verify-cape.mjs` (shared code in `lib/cape-checks.mjs`, limits in `lib/cape-spec.mjs`) reports triangles, file size, dimensions, hem height, edge thickness, clearance against the avatar (signed distance from `lib/clearance.mjs`), joint names and weights. It exits with code 1 if a limit fails. `tests/cape-asset.test.js` asserts the same limits under `npm test`.

## Fit checker

```
node scripts/fit-check.mjs            # readable table
node scripts/fit-check.mjs --json     # machine-readable
node scripts/fit-check.mjs cape-black-floor
```

Checks every garment in `lib/fit-profiles.mjs` against `public/assets/models/avatar.glb` in rest pose (logic in `lib/fit-check.mjs`, distances from `lib/clearance.mjs`). Exits with code 1 if a check fails.

- Avatar: 12,000 to 20,000 triangles, 25 to 40 bones including `head`, `spine`, `handL`, `handR`, and exactly the clips `stand` and `lying`.
- Penetration: a garment vertex more than 3 mm inside the body fails, with the depth in mm (exactly 3 mm passes).
- Landmarks: the closest garment-to-body distance near each declared landmark, in mm, against its tolerance.
- Hem: the hem band height in mm against the target and tolerance.
- PoC cape (`rule: 'poc-cape-clearance'`, requirement 6.9 / 14.8): at least 3 mm outside the body everywhere below the shoulder/neck contact region (y < 1.40 m). Penetration is then shown for information only.
- Every garment mesh has a bounding-box extent of at least 0.001 m on all three axes.

`tests/fit-check-3d.test.js` holds the property tests (design Property 16, fit and avatar part) and one run on the real avatar and cape.

## PoC report

```
node scripts/poc-report.mjs [bench.json ...] [--memory-mb N] [--out docs/3d-poc-report.md]
```

Writes `docs/3d-poc-report.md`: every Requirement 14 value, marked measured (with device, GPU and browser), measured offline, estimated or not measured, with pass/fail. It runs the fit check and reads the GLB sizes and triangle counts itself. Benchmark JSON comes from `/dev/3d-poc.html?bench=60` (owner steps in `docs/hd520-benchmark.md`). Software-rendered runs (SwiftShader, llvmpipe, Microsoft Basic Render) are labelled "software rendering — not target hardware" and never count as the HD 520 result. `--memory-mb` is the owner's Edge Task Manager reading (peak during the run minus before); a `pageMemoryIncreaseMB` field in the JSON is used otherwise. Classification helpers are in `lib/poc-report.mjs`, tested by `tests/poc-report.test.js`.
