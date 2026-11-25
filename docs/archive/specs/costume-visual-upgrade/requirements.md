# Requirements Document

## Introduction

Kiroween renders costumes as layered procedural SVG on a shared canvas. `src/engine/renderer.js` resolves outfits from the catalogue (`src/data/*`) and the asset manifest (`src/data/manifest.js`), and `src/components/garment-preview.js` displays them. This feature raises the visual quality and usability of that pipeline in seven areas:

1. Rebuild the Witch reference costume (`coven-witch`) with properly constructed garment illustrations.
2. Make the cape back panel opaque and improve the velvet surface.
3. Add a Vampire reference costume and a Superhero reference costume with distinctive assets.
4. Improve the Mannequin proportions and garment alignment.
5. Keep unconventional structures, such as the Sacrificed Rook, working.
6. Provide real side and back poses, drawn and aligned per pose, only where the artwork can be properly aligned.
7. Improve touch interaction and keyboard accessibility of the Viewer.

The work is bounded by these constraints: zero budget, no heavyweight 3D or WebGL libraries, no frontend redesign, preserved public interfaces, and honest reporting. Procedural illustration is an illustration technique, not photorealism. The Asset_Manifest stays ready for genuine photographic or rendered raster assets, which this feature does not supply.

Partial edits already exist and have not been tested: a `velvet` finish, per-material `foldStyle` and `rim` flags in `materials.js`, a velvet light model and lace cut-work pattern in `paint.js`, and fold-style and rim rendering in `renderer.js`. Requirements 2 and 3 cover verifying and completing them.

## Glossary

- **Kiroween**: The vanilla-JS and Vite web application in the workspace root.
- **Renderer**: The module `src/engine/renderer.js`, exporting `resolveOutfit`, `renderOutfitMarkup`, `layerMarkup`, `describeOutfit`, `renderOutfit` and `BANDS`.
- **Viewer**: The component `src/components/garment-preview.js`, created with `createGarmentPreview(outfit, options)` and updated with `update(outfit)`.
- **Motion_Engine**: The module `src/engine/motion.js`, which applies GSAP fabric motion.
- **Catalogue**: The item, outfit and theme data in `src/data/*`, accessed through `src/data/catalogue.js`.
- **Asset_Manifest**: The file `src/data/manifest.js`, mapping catalogue items to procedural templates or raster image parts.
- **Manifest_Validator**: The module `src/engine/asset-validation.js`, exporting `validateManifest`.
- **Template_Library**: The module `src/engine/placeholders.js`, which holds procedural SVG templates.
- **Painter**: The module `src/engine/paint.js`, which produces gradients, textures and clip paths.
- **Mannequin**: The neutral faceless base figure defined in `src/engine/mannequin.js` and drawn by the `mannequin` and `mannequin-lying` templates.
- **Pose_Set**: A pose and view combination declared in `src/data/poses.js`, with its own canvas, model and anchors. Its `status` is either `ready` or `planned`.
- **Anchor**: A named point in a Pose_Set's `anchors` object, in canvas units.
- **Reference_Costume**: An outfit marked as a proof of the renderer. The existing ones are `coven-witch` and `sacrificed-rook`. This feature adds one Vampire and one Superhero Reference_Costume.
- **Component**: One catalogue item (garment, structure or accessory) in an outfit, drawn as one or more layers.
- **Layer**: One rendered element, either an SVG or an image, belonging to a Band.
- **Band**: A named render depth in `BANDS`, ordered back to front: back, base, main, overlay, secondary, outerwear, structure, accessories, effects.
- **Occlusion**: A nearer Layer hiding the part of a farther Layer that lies behind it.
- **Back_Panel**: The `back`-band Layer of a cape or coat, drawn behind the Mannequin.
- **Opaque_Fill**: A fill whose effective opacity is 1 at every point of the shape and which shows no background or Mannequin through it.
- **Velvet_Finish**: The `velvet` material finish with its pile gradient, rim light and `velvet` fold style.
- **Construction_Detail**: A seam, fold, hem, collar, cuff or panel line drawn as a distinct shape. Template shapes carry the kind `'seam'`, `'fold'` or `'hem'` where those apply.
- **Closure**: A button, buckle, clasp, lacing, zip or fastening drawn on a garment. Template shapes for a Closure carry the kind `'closure'`.
- **Material_Signature**: The combination of surface texture, finish, fold style and edge thickness that identifies a material, apart from its colour.
- **Thumbnail_Size**: A rendered stage 120 px wide by 180 px tall for a 400 × 600 canvas, or the same width with the aspect ratio of the Pose_Set's canvas.
- **Tap**: A pointer down followed by a pointer up with a total movement of at most 10 CSS px and a duration of at most 300 ms.
- **Silhouette_Marker**: A named outline feature that identifies a costume. The markers are defined in Requirements 1, 4 and 5.
- **Fit_Check**: An automated check that compares the geometry of a garment's shapes against Mannequin outlines and Anchors.
- **Touch_Target**: An interactive control in the Viewer.
- **Live_Region**: A DOM element with `aria-live` used to announce Viewer changes.
- **Reduced_Motion_Preference**: The user's `prefers-reduced-motion: reduce` setting.
- **Procedural_Illustration**: Artwork drawn in code from SVG shapes, as opposed to a raster photograph or render.
- **Final_Report**: The closing summary of this feature's work.
- **Test_Suite**: The tests run by `npm test` (`node --test`).
- **Production_Build**: The output of `npm run build` (Vite).

## Requirements

### Requirement 1: Witch Reference Costume Construction

**User Story:** As a user previewing the Witch, I want the garments to look like constructed clothing, so that the costume reads as a believable witch outfit.

#### Acceptance Criteria

1. THE Template_Library SHALL draw each Component of the `coven-witch` outfit (dress, corset, cape, boots, hat and broom) as a set of separate shapes covering silhouette, Construction_Details and Closures.
2. THE dress template SHALL draw a bodice with a neckline facing, bust and waist shaping, at least two skirt folds that radiate from the waist seam, and a hem showing material thickness.
3. THE corset template SHALL draw at least four panel seams, boning channels on both sides of the lacing gap, grommets along the opening, and crossed lacing.
4. THE witch hat template SHALL draw a brim with a visible underside, a crown with a bend and stitched seam, a hat band and a buckle.
5. THE boots template SHALL draw a shaft with a turned top edge, a side seam, ankle creases, a toe cap, a sole edge and a heel.
6. THE broom template SHALL draw a handle with wood grain, a bristle bundle with individual twigs, and at least two binding bands.
7. WHEN the `coven-witch` outfit is rendered at standing-front, THE Renderer SHALL show every one of these Silhouette_Markers: a hat apex above the Mannequin crown, a brim wider than the Mannequin head, a cape edge wider than the shoulders, a skirt hem wider than the hips, and a broom extending above the right hand.
8. WHEN the `coven-witch` outfit is rendered at Thumbnail_Size, THE Renderer SHALL keep each Silhouette_Marker from criterion 7 present as a distinct outline in the output markup.
9. THE Renderer SHALL render the `coven-witch` outfit with zero warnings in the `resolveOutfit` result, because a correct render contains every Silhouette_Marker from criterion 7.
10. IF a Silhouette_Marker required by criterion 7 is missing from the rendered `coven-witch` output, THEN THE Renderer SHALL add a warning that names the missing Silhouette_Marker to the `resolveOutfit` result.

### Requirement 2: Opaque Cape Back Panel

**User Story:** As a user previewing a caped costume, I want the cape's inner back panel to look solid, so that the background and Mannequin do not show through the cloth.

#### Acceptance Criteria

1. THE Template_Library SHALL draw the Back_Panel of every cape template whose material finish is not `sheer` with an Opaque_Fill.
2. THE Renderer SHALL emit a base fill-opacity of 1 for each Back_Panel fabric shape whose material finish is not `sheer`.
3. THE Painter SHALL draw a texture overlaid on a Back_Panel over an Opaque_Fill base, so that a texture with transparent gaps never reveals the stage background.
4. WHEN a cape material has the Velvet_Finish, THE Renderer SHALL draw the Back_Panel lining with an Opaque_Fill and the lining's own pile shading.
5. WHEN the `velvet-countess`, `coven-witch`, `night-sorcerer` and `last-heir` outfits are rendered, THE Renderer SHALL emit a Back_Panel shape for each cape or coat without a sub-1 opacity on its base fill.
6. THE Test_Suite SHALL include a test that fails when any non-sheer cape Back_Panel base fill has an opacity other than 1, and a test that fails when any sheer cape Back_Panel base fill has an opacity other than 0.72.
7. WHEN a cape Back_Panel is drawn, THE Template_Library SHALL include folds that radiate from the shoulders and a hem on the lower edge.
8. IF a Back_Panel material finish is `sheer`, THEN THE Renderer SHALL emit a base fill-opacity of exactly 0.72 for that Back_Panel fabric shape (the sheer exception to criteria 1 and 2).

### Requirement 3: Velvet and Material Distinction

**User Story:** As a user, I want velvet, satin, lace, leather, felt and tulle to look different from each other by surface and construction, so that materials are not told apart by colour alone.

#### Acceptance Criteria

1. THE Painter SHALL give the Velvet_Finish a pile gradient that is deeper where the surface faces the light and lighter and greyer where the surface turns away, with no narrow specular band.
2. WHEN a shape uses a material with `rim: true`, THE Renderer SHALL draw a light rim along the silhouette edge, clipped inside the shape.
3. WHEN a fold is drawn on a material, THE Renderer SHALL use that material's `foldStyle` (`velvet`, `specular`, `hard`, `soft`, `creased` or `none`) to choose the fold's stroke widths, opacities and offsets.
4. WHEN a fold is drawn on a material whose `drape` is `rigid`, THE Renderer SHALL emit no fold markup.
5. THE Renderer SHALL emit a distinct Material_Signature for each of velvet, satin, lace, leather, wool, tulle and vinyl, differing in at least two of: finish, texture, fold style, edge thickness and opacity.
6. WHEN two materials render the same colour, THE Renderer SHALL produce different markup for them.
7. THE Painter SHALL draw lace with cut-work openings over an opaque backing, with raised cord outlines.
8. THE Test_Suite SHALL include a test that renders one swatch per material in the Catalogue at one fixed colour and asserts that the markup of every pair of materials with different Material_Signatures differs.
9. THE Test_Suite SHALL include tests for the existing untested partial edits: the velvet gradient, the velvet rim, each `foldStyle` branch and the lace cut-work pattern.

### Requirement 4: Mannequin Proportions and Garment Alignment

**User Story:** As a user, I want garments to sit properly on the Mannequin, so that no edges float, hems clip or limbs poke through clothing.

#### Acceptance Criteria

1. THE Mannequin SHALL have standing-front proportions of 7.5 to 8 head heights from crown to floor, measured against the head height in `BODY.head`.
2. THE Mannequin SHALL have shoulder width, waist width and hip width consistent with the standing-front Anchors for `shoulderL`, `shoulderR`, `waist` and `hip`.
3. WHEN the Mannequin outlines in `src/engine/mannequin.js` change, THE `poses.js` module SHALL update the standing-front Anchors so that each Anchor lies on or inside the matching outline region.
4. WHEN the Mannequin outlines change, THE Template_Library SHALL update every template that reuses `BODY` so that each garment follows the new outline.
5. THE Fit_Check SHALL verify that the neckline, waistline and hem of each standing-front garment template in the Reference_Costumes lie within 6 canvas units of the matching Anchor or outline.
6. THE Fit_Check SHALL verify that no standing-front main garment edge leaves a gap wider than 6 canvas units between the garment and the Mannequin at the shoulder, waist and hip Anchors.
7. THE Fit_Check SHALL verify that every Reference_Costume garment hem lies inside the Pose_Set canvas bounds.
8. WHEN footwear is rendered under a gown, THE Renderer SHALL place the footwear Layer behind the gown Layer, and WHEN footwear is rendered with tucked-in legwear, THE Renderer SHALL place the footwear Layer in front of the legwear Layer.
9. WHEN a Component's Band changes, THE Test_Suite SHALL verify that its layers still sort back to front by `BANDS` index.
10. THE Mannequin SHALL keep its lying-side model with its own drawing, never derived by rotating the standing model.
11. WHEN footwear is rendered with legwear that is not tucked in, THE Renderer SHALL place the footwear Layer in the Band order that the garment template declares for that legwear, because criterion 8 specifies footwear ordering only for gowns and tucked-in legwear.

### Requirement 5: Vampire Reference Costume

**User Story:** As a user previewing the Vampire theme, I want a distinctive Vampire costume, so that the theme has its own recognisable look.

#### Acceptance Criteria

1. THE Catalogue SHALL contain a Vampire Reference_Costume outfit with `themeId: 'vampire'` and `reference: true`.
2. THE Vampire Reference_Costume SHALL include a high-collared cape with a contrasting lining, a tailored coat or satin gown with Closures, and a pale pair of gloves.
3. THE Template_Library SHALL draw a standing collar on the Vampire cape as a separate shape rising above the shoulder Anchors, with an inner lining shape in the lining colour.
4. THE Template_Library SHALL draw the Vampire cape lining with the Velvet_Finish and an Opaque_Fill.
5. THE Vampire Reference_Costume SHALL show these Silhouette_Markers at Thumbnail_Size: a collar apex higher than the neck Anchor, a cape edge wider than the shoulders, and a hem reaching below the knee Anchor.
6. THE Vampire Reference_Costume SHALL use at least two different materials from the Catalogue whose Material_Signatures differ.
7. THE Vampire Reference_Costume SHALL render with zero warnings in the `resolveOutfit` result.
8. THE Vampire Reference_Costume SHALL pass `validateOutfitRecord()` in `src/data/catalogue.js`.
9. THE Vampire Reference_Costume SHALL list its Silhouette_Markers and the elements that remain Procedural_Illustration in its outfit description or its test fixtures.
10. IF a Silhouette_Marker required by criterion 5 is missing from the rendered Vampire Reference_Costume output, THEN THE Renderer SHALL add a warning that names the missing Silhouette_Marker to the `resolveOutfit` result.

### Requirement 6: Superhero Reference Costume

**User Story:** As a user previewing the Superhero theme, I want a distinctive Superhero costume, so that the theme has its own recognisable look.

#### Acceptance Criteria

1. THE Catalogue SHALL contain a Superhero Reference_Costume outfit with `themeId: 'superhero'` and `reference: true`.
2. THE Superhero Reference_Costume SHALL include a fitted bodysuit with panel seams, a chest emblem, a mask, gloves, boots and a cape.
3. THE Template_Library SHALL draw the chest emblem as its own shape group centred on the `bust` Anchor, in an Opaque_Fill with an outline.
4. THE Template_Library SHALL draw a belt or panel division on the bodysuit using Construction_Details.
5. THE Superhero Reference_Costume SHALL show these Silhouette_Markers at Thumbnail_Size: a cape edge visible on both sides of the torso, a chest emblem inside the torso outline, and a mask over the upper face.
6. THE Superhero Reference_Costume SHALL use materials from the Catalogue whose Material_Signatures differ (for example vinyl, satin and metallic).
7. THE Superhero Reference_Costume SHALL render with zero warnings in the `resolveOutfit` result.
8. THE Superhero Reference_Costume SHALL pass `validateOutfitRecord()` in `src/data/catalogue.js`.
9. WHEN new Catalogue items are added for the Vampire or Superhero costume, THE Catalogue SHALL give each item an asset id that exists in the Asset_Manifest.
10. IF a Silhouette_Marker required by criterion 5 is missing from the rendered Superhero Reference_Costume output, THEN THE Renderer SHALL add a warning that names the missing Silhouette_Marker to the `resolveOutfit` result.
11. THE Theme records SHALL remove a gap from `visualGaps` only when all Catalogue items needed to close that gap are present in the Catalogue.

### Requirement 7: Wearable Structure Support

**User Story:** As a user who builds unconventional costumes, I want rigid structures like the Sacrificed Rook to keep working, so that the visual upgrade does not break non-garment costumes.

#### Acceptance Criteria

1. THE Renderer SHALL keep rendering the `sacrificed-rook` outfit in both its `in-play` (standing-front) and `sacrificed` (lying-side) states with zero warnings.
2. THE Renderer SHALL keep drawing the rook tower in the `structure` Band, above the base-layer bodysuit and below the headpiece.
3. THE Renderer SHALL keep the structure's Layers flagged `data-rigid="true"` and SHALL emit no fabric fold markup and no fabric animation for them.
4. WHEN the Mannequin outlines or Anchors change, THE rook-tower template SHALL be adjusted so that the tower still covers the Mannequin from the neck Anchor to below the knee Anchor.
5. WHEN the Mannequin outlines or Anchors change, THE rook headpiece SHALL stay placed on the `crown` Anchor in both the standing-front and lying-side Pose_Sets.
6. WHEN a new Pose_Set becomes `ready`, THE Test_Suite SHALL verify that the `sacrificed-rook` outfit either has a drawing for each of its Components in that Pose_Set or renders a labelled outline with a warning for each Component without a drawing, and that the Renderer does not throw.
7. THE Template_Library SHALL accept new structure templates without changes to the Renderer's public exports.
8. WHEN a `sacrificed-rook` Component has no drawing in a new `ready` Pose_Set and the Renderer renders a labelled outline with a warning for that Component, THE Test_Suite SHALL count that result as passing.
9. IF the Renderer throws, or a `sacrificed-rook` Component has neither a drawing nor a labelled outline in a new `ready` Pose_Set, THEN THE Test_Suite SHALL fail.

### Requirement 8: Real Side and Back Poses

**User Story:** As a user inspecting a costume, I want true side and back views, so that I can see the costume from other angles.

#### Acceptance Criteria

1. THE Pose_Set `standing-side` and THE Pose_Set `standing-back` SHALL each have their own Mannequin drawing, Anchors and canvas before their `status` is changed to `ready`.
2. THE Mannequin drawings for `standing-side` and `standing-back` SHALL be drawn as separate shapes, never produced by mirroring the standing-front shapes or by rotating them.
3. WHEN the Mannequin and every Component of at least one Reference_Costume have aligned drawings for a Pose_Set and the Fit_Check passes with the limits of Requirement 4, THE Pose_Set `status` SHALL be set to `ready`.
4. IF a Pose_Set does not meet criterion 3, THEN THE Pose_Set SHALL remain `planned`, THE Renderer SHALL show a single labelled outline for it, and THE Viewer SHALL mark its view button `aria-disabled="true"` with an accessible reason.
5. THE Asset_Manifest SHALL declare side and back drawings through the existing `poses` variants, with the same entry shape.
6. WHEN a Component has no drawing for a `ready` Pose_Set, THE Renderer SHALL show a labelled outline for that Component and add a warning to `resolveOutfit`, as it does today for lying-side.
7. THE Viewer SHALL show the view buttons for a pose's views, enabled when `viewAvailability` reports the view as available.
8. THE Test_Suite SHALL verify that every Pose_Set with `status: 'ready'` has non-null Anchors, a Mannequin drawing and at least one Reference_Costume whose Components all have drawings for it.
9. THE Test_Suite SHALL verify that no drawing for a side or back Pose_Set is geometrically identical to the standing-front drawing or to its mirror image.
10. IF the available drawing effort does not allow aligned side and back artwork for the Reference_Costumes, THEN THE Pose_Sets SHALL remain `planned`, and THE Final_Report SHALL state this.
11. THE Renderer SHALL keep the viewBox for each Pose_Set equal to that Pose_Set's canvas.

### Requirement 9: Touch Interaction

**User Story:** As a user on a phone or tablet, I want to tap, pinch and drag the Viewer, so that I can inspect a costume without a keyboard or mouse.

#### Acceptance Criteria

1. WHEN a user performs a Tap on a Component's Layer in layered mode, THE Viewer SHALL select that Component and show its details.
2. WHEN a user performs a Tap on the stage background or on the selected Component, THE Viewer SHALL clear the selection.
3. WHEN a user moves two touch points apart or together on the Viewer, THE Viewer SHALL change the zoom between 100% and 300% in proportion to the change in distance between the touch points.
4. WHILE the zoom is above 100%, WHEN a user drags with one touch point, THE Viewer SHALL pan the content, limited to the zoomed bounds.
5. WHILE the zoom is 100%, THE Viewer SHALL leave single-finger vertical scrolling of the page available.
6. WHILE the zoom is above 100%, THE Viewer SHALL set `touch-action: none` on the viewport, and WHILE the zoom is 100%, THE Viewer SHALL set `touch-action: pan-y`, so that the Viewer captures two-finger pinch while single-finger vertical page scrolling stays available.
7. WHEN a pointer is cancelled or lost, THE Viewer SHALL end the active drag or pinch and keep the zoom and pan within bounds.
8. THE Viewer SHALL give each Touch_Target a hit area of at least 44 × 44 CSS pixels.
9. THE Viewer SHALL handle touch input with Pointer Events and SHALL NOT depend on mouse-only events.
10. WHILE the Reduced_Motion_Preference is set, THE Viewer SHALL change zoom and pan without animated transitions.

### Requirement 10: Keyboard Accessibility

**User Story:** As a keyboard user, I want to reach and operate every Viewer control, so that I can inspect a costume without a pointer.

#### Acceptance Criteria

1. THE Viewer SHALL make every control reachable with the Tab key, and SHALL expose each control as a native `button`, `input` or equivalent element with an accessible name.
2. THE Viewer SHALL implement a roving tabindex in the view, state, display and zoom groups, so that one control in each group is in the Tab order.
3. WHEN focus is in a group and the user presses ArrowRight or ArrowDown, THE Viewer SHALL move focus to the next control in that group, including controls marked `aria-disabled="true"`, wrapping from last to first.
4. WHEN focus is in a group and the user presses ArrowLeft or ArrowUp, THE Viewer SHALL move focus to the previous control in that group, including controls marked `aria-disabled="true"`, wrapping from first to last.
5. WHEN focus is in a group and the user presses Home or End, THE Viewer SHALL move focus to the first or last control in that group, including controls marked `aria-disabled="true"`.
6. WHEN the user presses the Enter or Space key on a focused Component button, THE Viewer SHALL select that Component.
7. WHEN the user presses Escape while a Component is selected, THE Viewer SHALL clear the selection and keep focus on the control that had focus.
8. WHEN the viewport has focus and the user presses `+`, `-` or `0`, THE Viewer SHALL zoom in, zoom out or reset, and WHEN the zoom is above 100% and an arrow key is pressed, THE Viewer SHALL pan.
9. THE Viewer SHALL show a visible focus indicator on every focusable element, with a contrast ratio of at least 3:1 against adjacent colours.
10. WHEN a control is unavailable, THE Viewer SHALL mark it `aria-disabled="true"` instead of the native `disabled` attribute so that the control stays focusable, SHALL expose the reason through `title` or `aria-describedby`, and SHALL perform no action when the control is activated.
11. WHEN a re-render replaces the toolbar or panel, THE Viewer SHALL restore focus to the control that had focus when the same control exists after the render.
12. THE Viewer SHALL keep `createGarmentPreview(outfit, options)` and `update(outfit)` with their existing signatures, option names and return members.

### Requirement 11: Live Announcements and Reduced Motion

**User Story:** As a screen reader user, I want the Viewer to announce changes, so that I know what changed when I use a control.

#### Acceptance Criteria

1. THE Viewer SHALL contain exactly one Live_Region, with `aria-live="polite"` and `aria-atomic="true"`.
2. WHEN the view, costume state or display mode changes, THE Viewer SHALL announce the new value in the Live_Region.
3. WHEN a Component is selected, THE Viewer SHALL announce the Component's name and class in the Live_Region.
4. WHEN a Component is hidden or shown, THE Viewer SHALL announce the change in the Live_Region.
5. WHEN the zoom changes, THE Viewer SHALL announce the new percentage in the Live_Region.
6. WHEN a Component has no drawing for the current view, THE Viewer SHALL announce that the Component is not drawn for this view.
7. WHILE the Reduced_Motion_Preference is set, THE Motion_Engine SHALL not start fabric animation.
8. WHEN the Reduced_Motion_Preference changes while a Viewer is open, THE Motion_Engine SHALL start or stop animation without a page reload.
9. WHEN the Viewer is destroyed, THE Viewer SHALL remove its listeners, its Live_Region updates and its motion, as `destroy()` does today.
10. THE Viewer SHALL omit `aria-live` from the details panel and from the zoom percentage element.

### Requirement 12: Raster Asset Readiness and Fallbacks

**User Story:** As a maintainer, I want the asset system to accept genuine photographic or rendered raster assets later, so that procedural art can be replaced without code changes.

#### Acceptance Criteria

1. THE Asset_Manifest SHALL keep its entry shape: `id`, `category`, `source`, `renderMode`, `baseModel`, `poseSet`, `template`, `params`, `transform`, `parts`, `fallback`, `poses`, `alt`, `file` and `credit`.
2. WHEN an Asset_Manifest entry changes `source` from `procedural` to `image` and lists `parts`, THE Renderer SHALL draw those parts without changes to Renderer code.
3. IF an image part fails to load and a procedural fallback is defined for it, THEN THE Renderer SHALL replace the image part with the procedural fallback.
4. THE Manifest_Validator SHALL keep checking that each image file exists locally, that each asset has credit metadata, and that licensed assets have `source` and `licence`.
5. THE Asset_Manifest SHALL list every new asset added by this feature with `credit` metadata of ownership `original`.
6. THE Kiroween SHALL store any added visual asset in `public/assets/` and SHALL NOT load it from a remote URL.
7. THE Final_Report SHALL list each asset that is still Procedural_Illustration and would need external photographic or rendered raster artwork to look photorealistic.
8. IF an image part fails to load and no procedural fallback is defined for it, THEN THE Renderer SHALL replace the image part with a labelled outline.

### Requirement 13: Illustration Method

**User Story:** As a project owner, I want real garment construction instead of decoration, so that the improvement is genuine and not a layer of effects.

#### Acceptance Criteria

1. THE Template_Library SHALL build each upgraded garment from a silhouette shape, Construction_Details, Closures where the garment has them, a hem, folds and Occlusion by nearer Layers.
2. THE upgrade SHALL NOT count additional gradients, patterns or decorative effects alone as an improvement to a garment.
3. THE Test_Suite SHALL verify for each upgraded Reference_Costume Component that its template output contains at least one shape of each Construction_Detail kind that applies to it (`'seam'`, `'fold'`, `'hem'`) and at least one shape of kind `'closure'` where Requirement 1, 5 or 6 asks for a Closure.
7. THE Template_Library SHALL mark every Closure shape with the template shape kind `'closure'`, alongside the existing kinds `'seam'`, `'fold'` and `'hem'`.
4. WHEN two Layers overlap on the Mannequin, THE Renderer SHALL draw the Layer with the higher Band index in front.
5. THE Template_Library SHALL keep each template a pure function that returns parts of plain data, without DOM access.
6. THE Painter SHALL produce string output without DOM access.

### Requirement 14: Constraints, Performance and Compatibility

**User Story:** As a developer on a zero-budget project, I want the upgrade to stay light and compatible, so that it stays light and does not break existing work.

#### Acceptance Criteria

1. THE Kiroween SHALL use no paid API, subscription, paid asset or paid service for this feature.
2. THE Kiroween SHALL add no 3D or WebGL library for this feature.
3. THE Kiroween SHALL keep the existing frontend layout, pages and styling system, and SHALL change `src/styles/*` only for Viewer focus, touch and live-region styles.
4. THE Renderer SHALL keep its public exports (`resolveOutfit`, `renderOutfitMarkup`, `layerMarkup`, `describeOutfit`, `renderOutfit`, `BANDS`, `RENDER_MODES`) with their existing signatures.
5. THE Catalogue SHALL keep its existing public API, and THE Asset_Manifest SHALL keep its entry shape.
6. WHEN the feature is complete, THE Test_Suite SHALL pass with all existing tests keeping their assertions, except that expected values derived from changed Anchors (for example the broom transform `translate(274 345) rotate(6)`) MAY be updated to the new derived values, and with no assertion loosened or removed.
7. WHEN the feature is complete, THE Production_Build SHALL succeed.
8. THE Renderer SHALL produce unique SVG definition ids within one rendered outfit, and no `undefined` or `NaN` text in the markup, for every curated outfit.
9. WHEN one curated outfit is rendered in layered mode with `renderOutfitMarkup` in Node, THE Renderer SHALL have a median render time under 100 ms over 20 consecutive runs after one warm-up run.
10. THE Renderer SHALL keep the total SVG markup of one standing-front curated outfit under 400 KB.
11. THE Motion_Engine SHALL animate only transform and opacity properties.
12. THE work SHALL proceed in increments, each leaving the Test_Suite and Production_Build passing.

### Requirement 15: Honest Reporting

**User Story:** As a project owner, I want an accurate account of what was delivered, so that I know what is finished and what needs outside art.

#### Acceptance Criteria

1. THE Final_Report SHALL describe procedural artwork as illustration and SHALL NOT call it photorealistic.
2. THE Final_Report SHALL contain one section listing improvements implemented and verified by tests or by build, and a separate section listing improvements that still need external visual assets.
3. THE Final_Report SHALL state for each of the Standing-side, Standing-back, Sitting-front and Crouching-front Pose_Sets whether its `status` is `ready` or `planned`, and why.
4. THE Final_Report SHALL state the test count before and after the feature, and the Production_Build result.
5. IF a requirement in this document is not met, THEN THE Final_Report SHALL list it as not met with the reason.
