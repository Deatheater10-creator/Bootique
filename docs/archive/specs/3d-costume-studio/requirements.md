# Requirements Document

## Introduction

Kiroween will gain a 3D costume preview: a human avatar wearing real garment meshes that the user can orbit through 360 degrees, zoom, select and recolour. The 3D viewer is added beside the existing 2D layered-SVG renderer, behind a feature flag, and is loaded lazily. These requirements are derived from the approved design document (`design.md`) and use its defaults for open questions: a MakeHuman CC0 avatar (pending licence check), a faceless avatar, one body shape, 2D thumbnails kept on cards, and garments authored by the user or a contributor.

Every 3D garment, accessory and structure is a real 3D mesh. Drawings, SVG layers, photographs and textured flat planes standing in for garments are out of scope. The 2D construction guide is a separate system. Prompt generation is out of scope. The project budget is zero.

Defaults recorded here: preset view azimuths are front 0, right π/2, back π, left 3π/2 and three-quarter π/4, and every preset uses a polar angle of π/2 (horizontal). Requirement 18 describes project process gates, not runtime software behaviour.

## Glossary

- **Studio**: The 3D costume feature as a whole, including the Viewer, the scene pipeline and the assets.
- **Viewer**: The `viewer3d` component that renders the 3D scene in a container element.
- **Feature_Flag**: A configuration switch that enables or disables the Viewer.
- **Legacy_Preview**: The existing 2D preview built from `garment-preview.js`, `renderer.js` and `placeholders.js`.
- **Avatar**: The faceless, single-body-shape human model stored as `avatar.glb` with a skeleton.
- **Skeleton**: The bone hierarchy of the Avatar, which skinned garments share.
- **Body_Zone**: One of `head`, `neck`, `torso`, `armL`, `armR`, `handL`, `handR`, `legL`, `legR`, `footL`, `footR`, a separately hideable part of the Avatar body mesh.
- **Garment_Mesh**: A GLB triangle mesh for one catalogue item, either skinned to the Skeleton or attached to one bone.
- **Rigid_Piece**: A Garment_Mesh whose catalogue item satisfies `isRigid`, attached to a single bone without deformation.
- **Sacrificed_Rook**: The `tower-rook` structure, with its `headpiece-rook` and the `sacrificed` outfit state that uses the `lying-side` pose and `effect-rook-debris`.
- **Manifest3D**: The data file `manifest3d.js` mapping each existing `assetId` to an Asset3D record.
- **Asset3D**: A record holding file path, attach mode, bone, hidden Body_Zones, layer, material slot map, rigid flag and credit.
- **Scene_Resolver**: The pure function `resolveScene` that turns an outfit record and a state id into a SceneSpec or an error result.
- **SceneSpec**: The output of the Scene_Resolver, holding the avatar, parts, hidden zones and warnings.
- **Material_Mapper**: The pure function `mapMaterial` that turns a material record and a colour hex into standard material parameters.
- **Material_Slot**: One of `primary`, `secondary`, `trim`, `lining`.
- **Asset_Loader**: The component that loads, caches and disposes GLB files.
- **Scene_Builder**: The component that assembles the Three.js scene graph from a SceneSpec.
- **Placeholder_Box**: A labelled box that the Scene_Builder places at a part's attach point when the part's GLB file is unavailable.
- **Camera_Controller**: The component wrapping orbit, zoom and preset view behaviour.
- **Selection_Manager**: The component that selects parts by raycast or by the component list.
- **Component_List**: The DOM list of outfit components that gives an accessible path to selection.
- **Live_Region**: The single DOM region that announces selection, view, state and zoom changes to assistive technology.
- **ColourOverride**: A record `{componentId, slot, colourId}` that stores one colour change made in the Viewer.
- **Asset_Validator**: The tool that checks Manifest3D entries and GLB files against the rules in this document.
- **Fit_Checker**: The offline script that measures garment-to-body clearance and landmark contact.
- **Coverage_Tool**: The tool that produces the per-outfit coverage report of items with and without a Manifest3D entry.
- **PoC_Page**: The proof-of-concept page `dev/3d-poc.html` with `dev/3d-poc.js`.
- **Target_Hardware**: A Windows laptop with 8 GB RAM and an Intel HD 520 integrated GPU.
- **Curated_Outfit**: An outfit record that the project owner has selected for 3D support and performance budgets.
- **Reference_Outfits**: The three outfits used for phase gates: `nocturne-count`, Rook play and Rook sacrificed.
- **Test_Suite**: The 202 existing automated tests plus tests added by this feature.
- **Construction_Guide**: The separate 2D guide that uses illustrations, diagrams and photographs.
- **Project**: The Kiroween development effort and its owner, to which the phase gates of Requirement 18 apply.

## Requirements

### Requirement 1: Feature-Flagged, Lazy-Loaded Viewer

**User Story:** As a developer, I want the 3D viewer behind a feature flag and loaded on demand, so that the existing app is unaffected until the viewer passes its acceptance gates.

#### Acceptance Criteria

1. WHILE the Feature_Flag is disabled, THE Studio SHALL render only the Legacy_Preview on every page and mount zero Viewer instances.
2. WHILE the Feature_Flag is enabled and WebGL2 is available, WHEN a page designated for 3D is opened, THE Studio SHALL mount exactly one Viewer on that page and begin rendering within 3 seconds.
3. IF the Feature_Flag is enabled and WebGL2 is unavailable, THEN THE Studio SHALL render the Legacy_Preview, mount no Viewer, and make no request for Three.js chunks or GLB files.
4. IF the dynamic import of `src/three/` code fails or does not complete within 10 seconds, THEN THE Studio SHALL render the Legacy_Preview, display an error indication that the 3D viewer could not be loaded, and preserve the current outfit and colour selection.
5. THE Studio SHALL load all code under `src/three/` through dynamic `import()` so that the default bundle contains 0 bytes of Three.js code.
6. WHILE the Feature_Flag is disabled, THE Studio SHALL issue 0 network requests for GLB files or Three.js chunks.
7. THE Viewer SHALL expose `setOutfit`, `setColour`, `setView`, `select` and `destroy` operations.
8. WHEN `destroy` is called, THE Viewer SHALL dispose all of its geometries, materials and textures, remove all event listeners it registered, and cancel its render loop, so that no Viewer-owned GPU resource, listener or animation frame callback remains active.
9. WHEN `destroy` is called more than once on the same Viewer, THE Viewer SHALL complete without throwing an error on every call after the first.

### Requirement 2: Graceful Degradation and Error Handling

**User Story:** As a user, I want the preview to keep working when 3D fails, so that I can still see my outfit.

#### Acceptance Criteria

1. IF WebGL2 is unavailable, THEN THE Studio SHALL display the Legacy_Preview within 1 second of detection, ignore the Feature_Flag for that session, and create no Viewer.
2. IF a GLB file fails to load because of a network error, an HTTP failure, a parse error, or no response within 15 seconds, THEN THE Asset_Loader SHALL skip that part, add one warning per failed file to the SceneSpec warnings, and retain all other parts that loaded successfully.
3. WHEN the Asset_Loader skips a part after a load failure, THE Scene_Builder SHALL place a Placeholder_Box at the part's attach point, labelled with the part's id truncated to a maximum of 32 characters.
4. IF a catalogue item has no Manifest3D entry, THEN THE Scene_Resolver SHALL omit the item, add the warning "No 3D asset for <item id>", and return a SceneSpec containing all remaining items without throwing an error.
5. IF the WebGL context is lost, THEN THE Viewer SHALL pause rendering within 1 frame, display a notice indicating that the 3D view is unavailable, and retain the current SceneSpec and the user's outfit selection.
6. WHEN the WebGL context is restored, THE Viewer SHALL rebuild the scene from the current SceneSpec, resume rendering, and remove the context-lost notice within 5 seconds.
7. IF the WebGL context is not restored within 10 seconds of being lost, THEN THE Viewer SHALL offer the Legacy_Preview.
8. IF a memory allocation fails, THEN THE Viewer SHALL dispose all cached assets, lower the texture size tier by one level (or keep the lowest tier if already at the lowest), display a notice indicating reduced quality, and offer the Legacy_Preview.
9. WHEN the user requests a retry after a load failure, THE Asset_Loader SHALL attempt to load the failed file again, up to 3 retries per file per session, and on success THE Asset_Loader SHALL remove that file's warning and THE Scene_Builder SHALL replace the Placeholder_Box with the loaded part.
10. IF a retry fails, THEN THE Asset_Loader SHALL keep the Placeholder_Box and the warning for that file and indicate that the retry failed.

### Requirement 3: Avatar

**User Story:** As a user, I want a human avatar that wears my outfit, so that I can judge how garments look on a body.

#### Acceptance Criteria

1. THE Studio SHALL provide exactly one Avatar, stored in a single GLB file, with a Skeleton of 25 to 40 bones inclusive.
2. THE Avatar body mesh SHALL contain between 12,000 and 20,000 triangles inclusive.
3. THE Avatar SHALL have no hair geometry, no facial feature geometry (eyes, nose, mouth, ears), and a single uniform neutral material colour on the body mesh.
4. THE Avatar body mesh SHALL be divided into the Body_Zones, and adjacent zones SHALL overlap along their shared border by at least 1 cm so that no gap is visible when any single zone is hidden.
5. THE Avatar GLB SHALL include a rest pose in A-pose or T-pose, and exactly two animation clips named `stand` and `lying`.
6. WHEN the Scene_Builder builds a scene, THE Scene_Builder SHALL set the body sub-meshes of every zone listed in `hiddenZones` to invisible and leave the sub-meshes of all other zones visible.
7. IF `hiddenZones` contains a zone name that is not a defined Body_Zone, THEN THE Scene_Builder SHALL ignore that name, build the scene with the remaining zones applied, and report a warning identifying the unknown zone name.
8. THE Avatar source SHALL be a CC0-licensed body, and THE Studio SHALL store the licence text under `public/licenses/`.

### Requirement 4: Genuine 3D Garment Meshes

**User Story:** As a user, I want garments that are real 3D objects, so that orbiting shows true side and back views.

#### Acceptance Criteria

1. THE Studio SHALL represent every garment, accessory and structure in the Viewer as a triangle mesh in a GLB file, except the mist and starlight effects defined in Requirement 8.9, which MAY be alpha-textured quads.
2. IF a Manifest3D entry's file value is not a local relative path ending in `.glb` (case-insensitive), or begins with a URL scheme such as `http:`, `https:` or `data:`, THEN THE Asset_Validator SHALL reject the entry, exclude it from the Viewer, and report an error that identifies the entry and the violated rule.
3. IF a GLB file contains a garment, accessory or structure mesh whose bounding-box extent is below 0.001 scene units along any axis, THEN THE Asset_Validator SHALL reject the file, exclude it from the Viewer, and report an error that identifies the file and the offending mesh, except for the effects exempted in criterion 1.
4. IF a GLB file cannot be parsed or contains no triangle mesh, THEN THE Asset_Validator SHALL reject the file, exclude it from the Viewer, and report an error that identifies the file.
5. WHEN the user orbits the Viewer camera to any azimuth from 0 to 360 degrees and any elevation from 0 to 80 degrees above the horizontal, THE Viewer SHALL render the garment's own mesh geometry for that view, including thickness and lining, without substituting a billboard or mirrored front-face image.
6. THE Studio SHALL run no cloth simulation at runtime.
7. THE Garment_Mesh for a garment whose catalogue `drape` is not `rigid` SHALL contain its drape as baked vertex geometry in the GLB file.
8. WHERE a catalogue item has `drape` other than `rigid`, THE Viewer SHALL offer sway of that Garment_Mesh as a user-toggleable motion with a maximum vertex displacement of 5% of the garment's bounding-box height.
9. WHILE the user's system reports `prefers-reduced-motion: reduce`, THE Viewer SHALL disable sway, camera damping and auto-rotate until the preference is cleared.

### Requirement 5: Scene Resolution from Existing Data

**User Story:** As a developer, I want 3D scenes built from the existing catalogue and outfit data, so that the current data stays the single source of truth.

#### Acceptance Criteria

1. WHEN an outfit record and an optional state id are passed to the Scene_Resolver, THE Scene_Resolver SHALL return a SceneSpec containing one part for each item referenced by the outfit after the state is applied that has a Manifest3D entry, and SHALL omit each item without a Manifest3D entry with a warning as defined in Requirement 2.4.
2. THE Scene_Resolver SHALL obtain outfit normalisation, state application, item references, item lookup and rigidity from `normalizeOutfit`, `applyOutfitState`, `outfitRefs`, `getItem` and `isRigid` of the existing data modules, and SHALL duplicate none of their logic.
3. THE Scene_Resolver SHALL sort SceneSpec parts by non-decreasing layer, then by item id in ascending code-unit order, so that identical input always yields an identical part order.
4. THE Scene_Resolver SHALL set `hiddenZones` to the duplicate-free union of the `hides` lists of all included parts, and to an empty list if no part has `hides`.
5. IF the outfit record is missing or an item id cannot be found through `getItem`, THEN THE Scene_Resolver SHALL return an error result identifying the offending id or input, return no partial SceneSpec, leave the outfit record unmodified, and throw no exception.
6. IF the state id is not defined for the outfit, THEN THE Scene_Resolver SHALL resolve the outfit without applying any state and throw no exception.
7. THE Scene_Resolver SHALL contain zero import statements that reference a Three.js module, directly or transitively.
8. THE Studio SHALL provide Manifest3D as a new file, and `manifest.js` SHALL remain byte-identical to its content before this feature.
9. IF a Manifest3D `assetId` does not exist in the 2D manifest, THEN THE Asset_Validator SHALL report a violation naming the entry and the `assetId`.
10. IF a Manifest3D `rigid` value differs from `isRigid` of the owning item, THEN THE Asset_Validator SHALL report a violation naming the entry and both values.
11. IF a Manifest3D entry with `attach` equal to `bone` names a bone that is not in the Avatar Skeleton, THEN THE Asset_Validator SHALL report a violation naming the entry and the bone.
12. IF a Manifest3D `slots` value is not a Material_Slot or a `hides` value is not a Body_Zone, THEN THE Asset_Validator SHALL report a violation naming the entry, the field and the value.
13. IF a Manifest3D `credit` record lacks a non-empty author or licence, or a `licensed` asset lacks a non-empty source, THEN THE Asset_Validator SHALL report a violation naming the entry and the missing field.
14. WHEN the Asset_Validator finishes, THE Asset_Validator SHALL return pass only if it found zero violations, and otherwise SHALL return fail with the list of all violations instead of stopping at the first.

### Requirement 6: Fitting and Layering

**User Story:** As a user, I want garments to sit on the body and over each other without poking through, so that the preview looks believable.

#### Acceptance Criteria

1. THE Scene_Builder SHALL bind each skinned Garment_Mesh to the Avatar Skeleton so that one pose drives all parts.
2. THE Scene_Builder SHALL attach each bone-attached Garment_Mesh to the bone named in its Asset3D record.
3. IF any garment vertex lies inside the Avatar body surface by more than 3 mm, THEN THE Fit_Checker SHALL report the garment as failing and state the maximum penetration depth in millimetres, where penetration depth is measured inward from the body surface and a vertex at exactly 3 mm passes.
4. IF a declared contact landmark (neckline, shoulders, waist or hips) lies further from the body surface than its declared tolerance, THEN THE Fit_Checker SHALL report the garment as failing and name the landmark and the measured distance in millimetres.
5. IF a garment's hem lies further from its declared target than its declared tolerance, THEN THE Fit_Checker SHALL report the garment as failing and state the measured distance in millimetres.
6. THE Garment_Mesh authoring offset from the body surface SHALL be at least 4 mm greater for each taxonomy layer than for the next lower taxonomy layer.
7. WHERE a part is a decal or trim, THE Scene_Builder SHALL set `polygonOffset` to true on that part's material.
8. WHEN the Scene_Builder renders sheer parts, THE Scene_Builder SHALL draw them in ascending taxonomy layer order and set `depthWrite` to false on their materials.
9. WHEN the Fit_Checker checks the PoC `cape-black-floor` Garment_Mesh, THE Fit_Checker SHALL apply the clearance limit of Requirement 14.8 (at least 3 mm outside the body surface, except in the shoulder and neck contact region) in place of criterion 3, and SHALL report the cape as failing IF any cape vertex outside that region lies less than 3 mm outside the body surface.

### Requirement 7: Materials and Colours from Existing Data

**User Story:** As a user, I want fabrics and colours to look like their catalogue definitions, so that the 3D preview matches my choices.

#### Acceptance Criteria

1. WHEN a material record from `materials.js` and a colour hex `#RRGGBB` are supplied, THE Material_Mapper SHALL return standard material parameters consisting of base colour, roughness, metalness, opacity, `transparent`, `depthWrite` and side.
2. IF the hex is not a valid `#RRGGBB` string or the material has an unrecognised finish, THEN THE Material_Mapper SHALL return an error indication, return no partial parameters, and throw no exception.
3. THE Material_Mapper SHALL return roughness and metalness values from 0 to 1 inclusive for every material and valid hex.
4. WHEN the material finish is `matte`, THE Material_Mapper SHALL return roughness 0.9 and metalness 0.
5. WHEN the material finish is `sheen`, THE Material_Mapper SHALL return roughness equal to 1 − 0.7 × the material's sheen value and metalness 0.
6. WHEN the material finish is `velvet`, THE Material_Mapper SHALL return roughness 0.95, metalness 0 and a physical sheen layer.
7. WHEN the material finish is `textured`, THE Material_Mapper SHALL return roughness 0.8 and metalness 0.
8. WHEN the material finish is `rigid`, THE Material_Mapper SHALL return roughness 0.7 and metalness 0.
9. WHEN the material finish is `metallic`, THE Material_Mapper SHALL return metalness 0.9 and roughness equal to 1 − the material's sheen value, clamped to the range 0.15 to 0.6.
10. WHEN the material finish is `sheer`, THE Material_Mapper SHALL return roughness 0.7, metalness 0, `transparent` true, opacity 0.55, `depthWrite` false and double-sided rendering.
11. WHEN the material finish is not `sheer`, THE Material_Mapper SHALL return `transparent` false and opacity 1.
12. THE Material_Mapper SHALL return a base colour that differs from the input hex by at most 1/255 per channel after conversion back to hex.
13. THE Scene_Builder SHALL apply the mapped parameters to each mesh according to the Asset3D `slots` map.
14. WHEN an item lists fewer colours than Material_Slots, THE Scene_Resolver SHALL assign the `secondary` colour to the `trim` and `lining` slots, or the `primary` colour when the item lists only one colour.
15. THE Material_Mapper SHALL import only data modules and colour helpers and SHALL run without a WebGL context.

### Requirement 8: Accessories and Rigid Structures

**User Story:** As a user, I want hats, props, effects and large structures like the Rook to appear in 3D, so that complete outfits can be previewed.

#### Acceptance Criteria

1. THE Studio SHALL represent a hat or headpiece as a static Garment_Mesh attached to the `head` bone.
2. THE Studio SHALL represent a mask, choker or glove as a skinned Garment_Mesh.
3. THE Studio SHALL represent a handheld prop (broom or staff) as a static Garment_Mesh attached to the `handL` or `handR` bone with a grip offset defined for that prop.
4. THE Studio SHALL represent each Rigid_Piece as a non-deforming Garment_Mesh attached to exactly one bone.
5. THE Studio SHALL represent the Sacrificed_Rook tower as a Rigid_Piece attached to the `spine` bone, with `hides` containing `torso`, `legL` and `legR`.
6. THE Studio SHALL represent the Rook headpiece as a Rigid_Piece attached to the `head` bone.
7. WHEN the `sacrificed` state is selected for the Rook outfit, THE Viewer SHALL play the `lying` clip and add the `effect-rook-debris` meshes at their authored offsets.
8. WHILE the `bodysuit-phantom` base layer is part of the outfit, THE Scene_Builder SHALL render it as a skinned mesh beneath the tower.
9. WHERE an effect is mist or starlight, THE Studio SHALL represent it with 1 to 10 alpha-textured quads or point sprites.
10. WHILE the Rook tower is part of the outfit, THE Studio SHALL either pass each arm through a slot modelled into the tower or play a lowered-arm clip, so that no `armL`, `armR`, `handL` or `handR` geometry is hidden by the tower's `hides` list.
11. IF a Garment_Mesh references a bone that does not exist in the Skeleton, THEN THE Studio SHALL skip that Garment_Mesh, render the remaining outfit, and show an error indication naming the affected item.
12. IF the `effect-rook-debris` meshes fail to load when `sacrificed` is selected, THEN THE Viewer SHALL still play the `lying` clip and show an error indication that the debris is unavailable.
13. THE Avatar Skeleton SHALL use bone names `head`, `spine`, `handL` and `handR`, and every Asset3D `bone` value SHALL use these same names.

### Requirement 9: Orbit, Zoom and Preset Views

**User Story:** As a user, I want to rotate and zoom around the avatar, so that I can inspect every side of the outfit.

#### Acceptance Criteria

1. WHEN the user drags with a mouse or one finger, THE Camera_Controller SHALL change azimuth in proportion to horizontal drag distance, with no limit on total rotation.
2. WHEN the user presses Arrow Left or Arrow Right while the Viewer has focus, THE Camera_Controller SHALL orbit the camera by exactly 15 degrees of azimuth in that direction.
3. WHEN the user uses the mouse wheel or a pinch gesture, THE Camera_Controller SHALL set zoom to the value returned by `clampZoom`, within 1x to 3x inclusive.
4. WHEN the user presses `+` or `-` while the Viewer has focus, THE Camera_Controller SHALL set zoom to the value returned by `zoomStep` with direction +1 or −1, a change of 0.25x clamped to 1x to 3x.
5. WHEN the user presses `0` while the Viewer has focus, THE Camera_Controller SHALL set zoom to 1x.
6. THE Camera_Controller SHALL compute camera distance as `distanceForZoom(z, dMin, dMax) = dMax − (z − 1) / (3 − 1) × (dMax − dMin)`, so that distance equals dMax at 1x, equals dMin at 3x, and strictly decreases as zoom increases.
7. THE Camera_Controller SHALL clamp the polar angle so that the camera height stays at or above the floor plane.
8. THE Camera_Controller SHALL clamp pan so that the Avatar bounding box stays at least partly inside the viewport at every zoom.
9. WHEN the user activates a preset view button (`front`, `back`, `left`, `right` or `three-quarter`), THE Camera_Controller SHALL move the camera within 500 ms to that view's azimuth (front 0, right π/2, back π, left 3π/2, three-quarter π/4) and polar angle π/2, and keep zoom within 1x to 3x.
10. THE Camera_Controller SHALL normalise azimuth to the range 0 up to but excluding 2π, and normalising an already normalised angle SHALL return the same angle.

### Requirement 10: Selection and Customisation

**User Story:** As a user, I want to select a garment part and change its colour, so that I can customise my costume in 3D.

#### Acceptance Criteria

1. WHEN the user clicks or taps with a pointer movement of 5 px or less between press and release, THE Selection_Manager SHALL select the nearest selectable part under the pointer using a raycast.
2. WHEN the pointer moves more than 5 px between press and release, THE Selection_Manager SHALL treat the gesture as an orbit drag and leave the selection unchanged.
3. WHEN the user clicks or taps empty space or the Avatar body, THE Selection_Manager SHALL clear the selection.
4. WHEN the user presses Escape, THE Selection_Manager SHALL clear the selection.
5. WHEN a part is selected, THE Viewer SHALL apply an emissive tint to that part and remove the tint from the previously selected part, so that at most one part is tinted.
6. THE Scene_Builder SHALL store the component id of each mesh in `userData.componentId`, equal to the component id in the SceneSpec.
7. WHEN selection is cleared, THE Viewer SHALL remove the emissive tint and restore the emissive colour and intensity to their pre-selection values within 100 ms.
8. WHEN `setColour` is called with a valid component id, Material_Slot and colour id, THE Viewer SHALL update the material of that slot on the matching mesh without rebuilding the scene and leave all other slots and components unchanged.
9. IF `setColour` is called with an unknown component id, a slot the component does not have, or an invalid colour id, THEN THE Viewer SHALL leave the scene and all ColourOverride records unchanged and return an error naming the invalid argument.
10. WHEN `setColour` succeeds, THE Studio SHALL store a ColourOverride `{componentId, slot, colourId}`, replacing any existing record with the same componentId and slot.
11. THE Studio SHALL keep outfit records valid for the Legacy_Preview with or without ColourOverride data.

### Requirement 11: Accessibility

**User Story:** As a keyboard or screen-reader user, I want to operate the viewer without a pointer, so that the feature is usable by everyone.

#### Acceptance Criteria

1. THE Component_List SHALL provide exactly one button for each outfit component.
2. WHEN the user activates a Component_List button by click, Enter or Space, THE Selection_Manager SHALL select that component, and THE Component_List SHALL set `aria-pressed="true"` on that button and `aria-pressed="false"` on all others.
3. WHILE a Component_List button has focus, THE Component_List SHALL move focus using `nextIndex` from `viewer-logic.js` for ArrowRight, ArrowDown, ArrowLeft, ArrowUp, Home and End, wrapping on the arrow keys.
4. THE Component_List SHALL use `tabStops` from `viewer-logic.js` so that exactly one button has `tabindex="0"` and all others have `tabindex="-1"`.
5. IF the outfit has 0 components, THEN THE Component_List SHALL render no buttons and leave keyboard focus unmoved.
6. WHEN selection, view, state or zoom changes, THE Live_Region SHALL set its text to the result of `announcementFor` within 250 ms.
7. IF `announcementFor` returns an empty string, THEN THE Live_Region SHALL leave its text unchanged.
8. THE Studio SHALL provide every orbit, zoom, view and selection action by keyboard alone, using Tab, Shift+Tab or a documented key binding.
9. WHEN the `prefers-reduced-motion` preference changes while the Viewer is mounted, THE Viewer SHALL apply the new preference within 250 ms without a reload.

### Requirement 12: Performance Budgets on Target Hardware

**User Story:** As a user with a modest laptop, I want the 3D preview to run smoothly, so that it is usable on my hardware.

#### Acceptance Criteria

1. THE Studio SHALL keep the triangle count of every Curated_Outfit at or below 80,000, and the median of per-outfit triangle counts across Curated_Outfits at or below 40,000.
2. THE Studio SHALL keep the mesh count of every Curated_Outfit at or below 30.
3. THE Viewer SHALL use at most 25 draw calls per rendered frame for every Curated_Outfit.
4. THE Viewer SHALL use at most 6 skinned meshes per Curated_Outfit, each with at most 64 bones.
5. THE Studio SHALL keep GPU texture memory at or below 64 MB per Curated_Outfit and each texture at or below 1024 × 1024 px.
6. THE Studio SHALL keep the GLB download for a full outfit at or below 6 MB.
7. THE Studio SHALL keep the lazy 3D JavaScript chunk at or below 250 KB gzipped.
8. THE Viewer SHALL set the pixel ratio to the lesser of `devicePixelRatio` and 1.5.
9. WHILE no input or animation has occurred for 1 second, THE Viewer SHALL render 0 frames per second.
10. THE Viewer SHALL render with shadows disabled and 0 post-processing passes.
11. WHILE running on Target_Hardware during 60 consecutive seconds of orbit and zoom, THE Viewer SHALL sustain an average of at least 30 frames per second with no 1-second window below 24 frames per second.
12. IF the average frame time over the 3 seconds starting 3 seconds after load exceeds 33 ms, THEN THE Viewer SHALL apply one quality step at a time in this order: lower pixel ratio, simpler material, disabled sway, Legacy_Preview, re-measuring for 3 seconds after each step and stopping once the average frame time is at or below 33 ms.
13. THE Studio SHALL document each figure in criteria 1 to 12 as either "measured" (with method and hardware) or "estimated".

### Requirement 13: Free Assets, Tools and Licence Tracking

**User Story:** As the project owner, I want everything free and correctly licensed, so that the project has zero cost and no legal risk.

#### Acceptance Criteria

1. THE Studio SHALL depend only on no-cost open-source dependencies and tools: Three.js (MIT) at runtime, `@gltf-transform/core` (MIT) for development-only offline fit checks, an optional meshopt decoder (MIT), and Blender for authoring.
2. THE Studio SHALL use zero paid services, zero paid assets and no hosted backend, and every runtime request SHALL be same-origin.
3. THE Studio SHALL record in each Asset3D credit the ownership (`original` or `licensed`), an author of 1 to 100 characters, and a licence identifier of 1 to 50 characters.
4. WHERE an asset's ownership is `licensed`, THE Studio SHALL record in its credit a source URL of 1 to 500 characters.
5. WHEN a third-party asset is added, THE Studio SHALL store its full licence text under `public/licenses/` before the asset counts as part of the Studio.
6. IF an Asset3D credit lacks ownership, author or licence, or a `licensed` asset lacks a source or a licence file under `public/licenses/`, THEN THE Asset_Validator SHALL fail validation and report the asset id and the missing item.
7. THE Asset_Loader SHALL load assets only from same-origin local paths.
8. IF an asset path resolves to a different origin, THEN THE Asset_Loader SHALL refuse to load it, leave the scene unchanged, and THE Scene_Builder SHALL show a Placeholder_Box.
9. THE Studio SHALL provide no control for uploading or importing user-supplied GLB files.
10. THE Studio SHALL document that each licence named in the design is to be re-verified at download time.

### Requirement 14: Proof of Concept

**User Story:** As the project owner, I want a proof-of-concept page, so that I can judge 3D quality and performance before committing to full authoring.

#### Acceptance Criteria

1. THE PoC_Page SHALL reside in `dev/3d-poc.html` and `dev/3d-poc.js`, modify zero files under `src/`, and import only `src/data/colours.js` and `src/data/materials.js` read-only if it imports any file under `src/`.
2. THE PoC_Page SHALL show the Avatar wearing a `cape-black-floor` Garment_Mesh with a crimson lining and velvet material, a visible thickness of at least 2 mm at the cape edges, and the lining visible from inside when orbited.
3. THE PoC_Page SHALL provide horizontal orbit through 360 degrees, zoom from 1x to 3x, and one preset button each for front, back, left, right and three-quarter views.
4. WHILE the PoC_Page is running, THE PoC_Page SHALL show an overlay with frames per second, draw calls, triangles and texture count, refreshed at least once per second.
5. WHILE the browser exposes `performance.memory`, THE PoC_Page SHALL show JavaScript heap use in the overlay.
6. IF the browser does not expose `performance.memory`, THEN THE PoC_Page SHALL show "n/a" for JavaScript heap use and keep running.
7. THE PoC_Page SHALL use exactly one directional light and one hemisphere light.
8. THE PoC cape SHALL clear the body surface by at least 3 mm at every orbit angle, except in the shoulder and neck attachment region where contact is permitted, and SHALL have a hem within 20 mm of the floor.
9. THE PoC_Page SHALL use at most 10 draw calls, at most 40,000 triangles and at most 3 MB of GLB files.
10. WHILE running on the Target_Hardware for 60 seconds, THE PoC_Page SHALL sustain an average of at least 30 frames per second.
11. THE PoC_Page SHALL limit the peak page memory increase to 300 MB, measured from page load to the end of a 60-second run.
12. WHEN the PoC measurements are complete, THE Project SHALL publish a report that lists, for each of frames per second, draw calls, triangles, texture count, JavaScript heap use, GLB size, peak memory increase and cape clearance, whether the value was measured, and for each measured value the value and the device and browser used.
13. WHERE the stretch goal is pursued, THE PoC_Page SHALL also show a `dress-violet-lace` Garment_Mesh.

### Requirement 15: Preservation of the Existing 2D System

**User Story:** As the project owner, I want the existing 2D renderer, frontend and tests to keep working, so that the 3D work causes no regression.

#### Acceptance Criteria

1. THE Studio SHALL leave the exported signatures, and the return values for identical inputs, of `renderer.js`, `placeholders.js`, `paint.js`, `mannequin.js`, `geometry.js`, `hit-test.js`, `silhouette.js`, `pose-readiness.js`, `motion.js`, `garment-preview.js` and `manifest.js` unchanged.
2. WHEN a migration phase completes, THE Test_Suite SHALL pass all 202 existing tests with 0 failures and 0 skipped.
3. WHEN `npm run build` runs with Studio code present, THE build SHALL exit with code 0 and produce the same set of entry pages as before, with additional pages allowed only if they are development-only.
4. IF the build or any existing test fails after a Studio change, THEN THE Project SHALL treat the phase as incomplete and keep the change out of the main branch until the failure is resolved.
5. THE Studio SHALL show a 2D thumbnail on every catalogue card and wardrobe grid item in both Feature_Flag states.
6. WHILE the Feature_Flag is disabled, THE Studio SHALL produce page DOM output byte-identical to the output before the Studio was added, for the home, create, discover, wardrobe and about pages.
7. THE Studio SHALL add new tests for pure modules in the Node `--test` style, with `fast-check` property tests of at least 100 runs each, and run them without WebGL.

### Requirement 16: Separation from the Construction Guide

**User Story:** As a content author, I want the 2D construction guide to remain separate, so that guide illustrations are not constrained by the 3D pipeline.

#### Acceptance Criteria

1. THE Construction_Guide SHALL remain a separate system that uses illustrations, diagrams and photographs, and THE Studio SHALL require no guide asset to be 3D, to match a Studio format, or to pass Studio validation.
2. WHEN the Studio loads a catalogue entry that has `construction`, THE Studio SHALL read and expose the `construction` text byte-for-byte unchanged.
3. IF `construction` is missing, empty or not a string, THEN THE Studio SHALL load the entry without error, treat the value as empty, and leave the data unmodified.
4. THE Studio SHALL contain no code that renders guide illustrations, diagrams or photographs and no code that writes to `construction`.

### Requirement 17: Scope Exclusions

**User Story:** As the project owner, I want the scope held to the 3D viewer, so that effort is not spent on unrelated work.

#### Acceptance Criteria

1. THE Studio SHALL contain no prompt-generation code.
2. THE Studio SHALL leave `generator.js` and `compatibility.js` byte-identical to their content before this feature.
3. THE Studio SHALL provide exactly one Avatar body shape and no control to select another.
4. THE Studio SHALL leave `storage/wardrobe.js` and `storage/database.js` byte-identical to their content before this feature.
5. WHEN a user saves a 3D screenshot, THE Studio SHALL store it through `storage/media.js` as an image blob.
6. IF storing a 3D screenshot fails, THEN THE Studio SHALL display an error that the screenshot was not saved and keep the Viewer state unchanged.

### Requirement 18: Phased Migration Gates

**User Story:** As the project owner, I want each migration phase gated, so that the 3D viewer replaces nothing until it is proven.

This requirement describes project process gates. The Project applies them through review and recorded decisions, not through runtime software.

#### Acceptance Criteria

1. THE Project SHALL move from phase 1 (PoC) to phase 2 (pipeline) only if every criterion of Requirement 14 passes, and otherwise SHALL remain in phase 1 and record each failing criterion.
2. THE Project SHALL move from phase 4 (interaction) to phase 5 (flagged integration) only if the Test_Suite has 0 failures, the Fit_Checker reports 0 failures and the budget checks report 0 violations for every one of the Reference_Outfits.
3. THE Project SHALL set the Feature_Flag default to on (phase 7) only if the Viewer meets every criterion of Requirement 12 on Target_Hardware and the project owner has recorded explicit approval, and otherwise SHALL keep the default off.
4. WHILE the Feature_Flag default is on, THE Project SHALL keep the Legacy_Preview available as a fallback that is selectable by setting the flag off and that renders the same outfit without data loss.
5. WHEN a coverage report is requested, THE Coverage_Tool SHALL produce, for each outfit, the items with a Manifest3D entry, the items without one, and the count of each.
6. THE Project SHALL proceed through the phases in this order, with none skipped: 0 spec approval, 1 PoC, 2 pipeline, 3 reference outfits, 4 interaction, 5 flagged integration, 6 catalogue coverage, 7 default switch.
