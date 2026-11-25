# Pose status (task 16.4)

| Pose set | Status | Reason |
|---|---|---|
| standing-front | ready | Reference pose. |
| lying-side | ready | Passes the gate through `sacrificed-rook`. |
| standing-back | ready | `poseReadiness('standing-back')` returned `ready: true` via `nocturne-count` on committed data. Back variants added for mannequin-standard, cape-high-collar, gown-satin-buttoned, heels-satin, gloves-white and choker-garnet. |
| standing-side | planned | No separately drawn mannequin or anchors; not attempted (optional task 17.1). |
| sitting-front | planned | No separately drawn mannequin or anchors; not attempted. |
| crouching-front | planned | No separately drawn mannequin or anchors; not attempted. |

## Viewer behaviour for standing-back

`viewAvailability` enables a view only when every component of the outfit has a drawing for it (existing design, same as lying-side). Only `nocturne-count` has a full back set, so Back is enabled for it. Other outfits keep Back `aria-disabled` with "No drawing for N components". If forced through `resolveOutfit`, undrawn pieces become labelled outlines with warnings.

Planned views are `aria-disabled` with the reason "Not drawn yet" and render a single labelled outline.

## Test changes caused by the status change

Tests that used `standing-back` as the example of a planned pose now use `standing-side` (renderer.test.js, back-body.test.js, pose-readiness.test.js). The candidate-fails test now uses `assetFor` to drop the choker drawing, since the real manifest already supplies it.
