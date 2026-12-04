# Requirements Document

## Introduction

This spec builds the real BOOtique website on top of the finished `ai-pipeline` spec. The browser helpers in `src/ai/` (`client.js`, `concept.js`, `paint.js`, `forge.js`, `jpeg.js`, `costs.js`) and the `/api/*` functions already exist and are not changed here. The site is one haunted world drawn with original art (CSS, SVG, canvas, Three.js) and has three main experiences: a **Home** page with a hero video and a scroll journey (gate, pop-up book, how it works), a **Create** page told as a story (tailor's shop or mad scientist's workshop), and a **Wardrobe** page with a dusty wardrobe that hides the showcase.

Facts found in the repository (inspected before writing):

- Installed: `gsap` 3.15.0 (ScrollTrigger ships with it), `lenis` 1.3.27, `three` ^0.187.0. No new dependency is needed.
- Existing site: `index.html` (hash router in `src/main.js`: `#/`, `#/discover`, `#/create`, `#/wardrobe`, `#/about`), `src/pages/{home,discover,create,wardrobe,about}.js`, `src/styles/*.css`, `src/animations.js` (Lenis setup, reveal helpers, `killPageAnimations`), `src/components/navbar.js`. `create.js` and `wardrobe.js` are stubs. `home.js` is the legacy costume-creator home (slideshow, themes marquee, upload zones).
- Existing hero wording to reuse: label "Halloween 2026 Collection", headline "Tonight, you / become / someone else.", sub copy "Pick a mood, set your taste or leave it to the spirits, and we will conjure a full Halloween outfit you can actually wear.", buttons "Conjure my outfit" and "Peek at the looks".
- `public/showcase/` holds five videos of about 6.1 to 6.8 MB each: `o-algo.mp4`, `doomscroller.mp4`, `howliday-spirit.mp4`, `out-of-office.mp4`, `stress-ball.mp4`. It holds no GLB models. `showcase.json` is created by the website spec with TODO placeholder names and taglines that the owner fills in. Poster images (`.jpg`, same file name as the video) are supplied by the owner.
- `src/content/copy.js` does not exist.
- The content rule change (visitors may ask for any fictional character, faithful to the character; character emblems allowed, no real brand logos) is **already satisfied**: `SYSTEM_INSTRUCTION` and the image prompts in `api/_lib/prompts.js` and the steering files `product.md` and `ai-pipeline.md` already say so. This spec adds no work for it.

Delivery order follows the owner's plan: Home hero and pop-ups, Create tailor path, Wardrobe, sorry moment, Create scientist path, loading particles, polish. The scientist path is built only after the tailor path is complete. The owner has approved the visual choices described in `design.md` (navbar, 300 ms page fade, art direction, Display_Case, Fitting_Mirror, "Done" button, Skip button, skeleton count, `showcase.json` shape). The brand name on the site is "BOOtique".

Owner decision: the Hero_Video plays for every visitor, including visitors with Reduced_Motion, with no opt-out and no still-image fallback. This differs from the general rule in `.kiro/steering/tech.md` ("respect prefers-reduced-motion"); the Flash_Warning is the only safeguard.

## Glossary

- **Site**: The BOOtique browser application (Vite, vanilla JavaScript modules).
- **Copy_File**: `src/content/copy.js`, the single module holding all visible wording.
- **Hero**: The first section of the Home_Page.
- **Home_Page**: The page at `#/`.
- **Hero_Video**: `public/showcase/o-algo.mp4` (12 seconds, three turns with bright face flashes) used as the background of the Hero only. It is not a Showcase_Costume and is not draggable.
- **Flash_Warning**: The short notice on the first screen that warns that the Hero_Video contains flashing images (wording TODO in the Copy_File).
- **Showcase_Costume**: One pre-made costume with a video in `public/showcase/` and a name and tagline from `public/showcase/showcase.json`.
- **Gate_Section**: The pinned, scroll-scrubbed Home section with the night gate that opens onto a giant paper pop-up book of classic costumes.
- **How_Section**: The pinned, scroll-revealed "How it works" steps on the Home_Page.
- **Turn_Control**: The interaction on a Showcase_Costume video in the Wardrobe_Page (each one is exactly one full 360° turn per loop) where a horizontal drag (pointer or touch) or the Left and Right arrow keys scrub the video so the costume turns.
- **Create_Page**: The page at `#/create`.
- **Path**: The visitor's choice on the Create_Page: Tailor_Path (abandoned tailor's shop, sketchbook) or Scientist_Path (mad scientist's workshop, workbench).
- **Wish_Box**: The text field and submit button where the visitor writes a wish.
- **Live_Drawing**: The real-time drawing of the painted costume: pencil with graphite-dust particles on the Tailor_Path, hammer and tools with sparks on the Scientist_Path.
- **Line_Art**: The edge-detected version of a painted View drawn on a canvas, revealed along the Live_Drawing path before the colour fades in.
- **Turntable**: The four Views (front, right, back, left) shown as sketchbook pages or bench plates that the visitor drags to rotate.
- **Sorry_Moment**: The apology overlay shown when the visitor finishes or presses "Forge in 3D".
- **Wardrobe_Page**: The page at `#/wardrobe`.
- **Dust_Layer**: The particle layer that fills the wardrobe interior and then clears.
- **Skeleton_Row**: The row of bare skeletons hanging in the wardrobe.
- **Hidden_Button**: The small worn knob in the top-most inner right-hand corner of the wardrobe.
- **Display_Case**: The approved candle-lit case with arched niches that the back board reveals, one Showcase_Costume per niche.
- **Fitting_Mirror**: The approved full-screen viewer that opens when the visitor picks a niche.
- **Loading_Scene**: The floating ectoplasm particles (Three.js Points) and rotating tips text shown while AI work is in progress.
- **Audio_Engine**: The Site module that makes all sounds with the Web Audio API or `speechSynthesis`.
- **Mute_Toggle**: The global button that turns all Audio_Engine output on or off.
- **Reduced_Motion**: The state where the browser reports `prefers-reduced-motion: reduce`.
- **Mock_Mode**: The state where `MOCK_AI` equals `1`; every `/api` function returns fixture data and calls no external service.
- **Legacy_Files**: Files built for the previous plan, listed in Requirement 11.

## Requirements

### Requirement 1: All wording lives in one copy file

**User Story:** As the owner, I want every visible word in one file, so that I can rewrite the text without touching the code.

#### Acceptance Criteria

1. THE Site SHALL read every visible string (headings, buttons, labels, tips, messages, alt text, spoken text) from the Copy_File, with no visible string written directly in page code.
2. THE Copy_File SHALL reuse the existing Hero wording listed in the Introduction character for character, without changes.
3. THE Copy_File SHALL mark every string that is not existing wording with the comment `TODO` on the same line or the line directly above it, so that the owner can find every string to rewrite by searching for `TODO`.
4. WHEN a Showcase_Costume is shown, THE Site SHALL read its name and tagline from `public/showcase/showcase.json`.
5. IF `public/showcase/showcase.json` is missing, cannot be parsed, or has no entry for a costume, THEN THE Site SHALL show the video file name without its extension as the costume name, show no tagline for that costume, and keep every other page and costume working.
6. IF a string key requested by the Site is missing from the Copy_File, THEN THE Site SHALL show an empty string for that text instead of the key name or the word "undefined", and SHALL keep the page working.
7. WHEN the owner edits a string in the Copy_File and reloads the page, THE Site SHALL show the edited text in every place that string is used, with no code change.
8. THE Site SHALL show the brand name "BOOtique" in the navbar, the footer and every page title.

### Requirement 2: Shared motion, touch, accessibility and mock-mode rules

**User Story:** As a visitor on any device, I want the site to work with touch, keyboard and reduced motion, so that I can use every part of it.

#### Acceptance Criteria

1. WHILE Reduced_Motion is active, THE Site SHALL show every animation in its final state with no movement, no flashing, except the Hero_Video, which plays for every visitor (Requirement 4.10), and SHALL keep every function reachable.
2. THE Site SHALL handle every drag, hover and press interaction with pointer events so that touch input on a phone-sized screen (width 360 to 430 px) behaves the same as mouse input.
3. WHERE an interaction uses horizontal dragging (Turn_Control, Turntable, Skeleton_Row), THE Site SHALL also accept the Left and Right arrow keys on the focused element, with each key press moving the same way as a small drag in that direction.
4. THE Site SHALL use real `button` and `a` elements for every clickable control, each with visible text or an `aria-label`, and SHALL give every image an `alt` text.
5. WHEN an overlay (Sorry_Moment, Fitting_Mirror, path chooser) opens, THE Site SHALL move keyboard focus into the overlay and keep Tab and Shift+Tab focus inside it until it closes.
6. WHEN the Escape key is pressed while an overlay is open, THE Site SHALL close the overlay and return keyboard focus to the element that opened it.
7. WHILE Mock_Mode is on, THE Site SHALL complete every flow in this spec (Create, alteration, Turntable, Sorry_Moment, Wardrobe) using only fixture data and no real service call.
8. THE Site SHALL make a real (paid or limited) `/api` call only WHEN the owner has turned Mock_Mode off.
9. WHEN a page is left, THE Site SHALL stop that page's animations, audio, Three.js scenes and video playback, and release their resources.
10. IF an animation, audio or video asset fails to load or play, THEN THE Site SHALL keep the page usable, show the static final state or nothing in its place, and not show an error to the visitor.
11. THE Site SHALL show a navbar with the links Home, Create and Wardrobe and the Mute_Toggle, and SHALL keep the Discover and About routes and files in place without linking them from the navbar.
12. WHEN the visitor moves to another page, THE Site SHALL fade the page in over 300 ms, and WHILE Reduced_Motion is active THE Site SHALL show the page with no fade.

### Requirement 3: Sound with a global mute

**User Story:** As a visitor, I want sounds that I can switch off, so that the site never surprises me with noise.

#### Acceptance Criteria

1. THE Audio_Engine SHALL create every sound with the Web Audio API or `speechSynthesis` and SHALL load no audio file.
2. WHEN the page loads and until the visitor has clicked or tapped once on the Site, THE Audio_Engine SHALL play no sound.
3. THE Site SHALL show the Mute_Toggle on every page as a real button with an `aria-pressed` state that is `true` while sound is muted and `false` while sound is allowed.
4. WHEN the visitor presses the Mute_Toggle while sound is allowed, THE Audio_Engine SHALL stop all sounds that are playing, including speech, and SHALL play no new sound until the Mute_Toggle is pressed again.
5. WHEN the visitor presses the Mute_Toggle while sound is muted, THE Audio_Engine SHALL allow sound again for later sounds.
6. WHEN the visitor moves to another page in the same browser session, THE Audio_Engine SHALL keep the mute state it had on the previous page, and the Mute_Toggle on the new page SHALL show that state.
7. WHILE Reduced_Motion is active, THE Audio_Engine SHALL play only sounds the visitor triggers directly (button click, Hidden_Button click, Sorry_Moment voice) and SHALL NOT play the gate creak, the boing or other motion-dependent sounds.
8. IF the browser does not support the Web Audio API or `speechSynthesis`, THEN THE Audio_Engine SHALL play no sound for the unsupported feature, and THE Site SHALL keep working with no error shown to the visitor.

### Requirement 4: Home hero with the spinning "O Algo" background

**User Story:** As a visitor, I want a striking first screen, so that I understand the site and want to scroll.

#### Acceptance Criteria

1. THE Hero SHALL show the existing Hero words in front of the Hero_Video.
2. THE Hero_Video SHALL play muted, looping and full-bleed behind the words with a dark overlay applied.
3. THE Hero SHALL keep the Hero words at a contrast ratio of at least 4.5:1 against the darkened video.
4. WHILE Reduced_Motion is active, THE Hero SHALL play the Hero_Video as it does for every other visitor, and SHALL use the poster `public/showcase/o-algo.jpg` only as the image shown until the video starts playing, or the dark static background if that poster does not exist.
5. IF the Hero_Video cannot load, THEN THE Hero SHALL show a dark static background and the Hero words.
6. THE Hero SHALL keep a button that links to `#/create` using the existing wording "Conjure my outfit".
7. WHEN the Hero first renders, THE Hero SHALL show the Hero words and the "Conjure my outfit" button without waiting for the Hero_Video to finish loading, using the poster frame or the dark static background until the video starts playing.
8. THE "Conjure my outfit" button SHALL be reachable and activatable with the keyboard, and THE Hero_Video SHALL be hidden from screen readers as decorative.
9. WHEN the Hero first renders, THE Hero SHALL show the Flash_Warning to every visitor, and THE Hero SHALL remove the Flash_Warning with a fade after 5 seconds or on the visitor's first click, whichever comes first, and WHILE Reduced_Motion is active THE Hero SHALL remove the Flash_Warning without the fade.
10. THE Hero SHALL play the Hero_Video for every visitor, including while Reduced_Motion is active (owner's decision), and THE Hero_Video SHALL have no Turn_Control and no drag or arrow-key scrubbing.

### Requirement 5: Home scroll journey (Gate, pop-up book, How it works)

**User Story:** As a visitor, I want the Home page to be one immersive scroll journey, so that scrolling walks me through a haunted gate, a pop-up book of classic costumes and how BOOtique works.

#### Acceptance Criteria

1. THE Home_Page SHALL show, after the Hero, the Gate_Section, the How_Section and the footer, in that order, with each section filling the viewport while it is pinned and scrubbed by scroll using GSAP ScrollTrigger and Lenis.
2. WHEN the visitor scrolls the Gate_Section (about 400vh of scroll), THE Gate_Section SHALL open the gate doors with a 3D rotation, push the camera through the gap while the fog parts, and reveal a full-screen open paper pop-up book.
3. WHEN the pop-up book is revealed, THE Gate_Section SHALL spring up the costumes one after another in this order: witch on a broomstick (which also swoops across), vampire, mummy, werewolf, skeleton, stitched monster, ghost, each with a spring squash, a launch with overshoot and a wobble settle.
4. THE Gate_Section SHALL show the title "BOOtique" over the gate and one short line about BOOtique for each costume, all read from the Copy_File (wording TODO).
5. THE Gate_Section SHALL use the image `public/assets/popups/{gate,witch,vampire,mummy,werewolf,skeleton,monster,ghost}.png` for each piece, and IF an image does not exist or fails to load, THEN THE Gate_Section SHALL show inline SVG art for that piece.
6. WHEN the gate opens and each costume springs up, THE Audio_Engine SHALL play a creak and a boing, subject to the Mute_Toggle and Requirement 3.7.
7. THE How_Section SHALL show the "How it works" steps, each step pinned and revealed by scroll, in the BOOtique palette.
8. THE Home_Page SHALL end with a footer that shows the brand name "BOOtique" and the credit line "Showcase models made with Tripo Studio" (wording from the Copy_File).
9. THE Home_Page SHALL NOT show Showcase_Costume cards or Scares; the showcase and Turn_Control stay in the Wardrobe_Page (Requirement 7).
10. WHILE Reduced_Motion is active, THE Home_Page SHALL show the Gate_Section as a static full-screen frame (gate open, book open, all costumes up) and the How_Section with all steps visible, with no scrub animation and no motion-dependent sound.
### Requirement 6: Create page, tailor path

**User Story:** As a visitor, I want to describe my wish inside an old tailor's shop and watch my costume being drawn, so that the wait feels like part of the story.

#### Acceptance Criteria

1. WHEN the visitor opens the Create_Page, THE Create_Page SHALL show a path chooser with the Tailor_Path and the Scientist_Path as two buttons that can be reached and activated with the keyboard.
2. WHEN the visitor chooses the Tailor_Path, THE Create_Page SHALL play a short establishing scene of an abandoned tailor's shop (dust, flickering light, creaks) lasting no more than 6 seconds, and then move in close to an old sketchbook that fills the screen, with the Wish_Box on it.
3. WHEN the visitor submits a wish, THE Create_Page SHALL call the existing `createConcept` helper and, as soon as the concept arrives, write the concept name, tagline and "why this is you" text as handwriting or typewriter text, one character group at a time rather than all at once.
4. WHEN the concept arrives, THE Create_Page SHALL call `paintFront` and, WHILE the image is being painted, SHALL play the Live_Drawing (animated pencil with graphite-dust particles drawing stroke by stroke) so that the sketchbook area shows animation until the image arrives or an error is shown.
5. WHEN the front image arrives, THE Create_Page SHALL convert it to Line_Art on a canvas with edge detection, reveal the Line_Art along the pencil path, and then fade in the colour image.
6. WHEN the visitor submits an alteration, THE Create_Page SHALL call the existing `alterConcept` and `paintFront` helpers, show the change as the pencil erasing and redrawing, and keep every earlier version available so the visitor can select any of them to go back to it.
7. WHEN the visitor presses "Paint 360°", THE Create_Page SHALL call `paintSides`, show each view as a sketchbook page as it arrives, and let the visitor rotate through the Turntable by dragging or by pressing the Left and Right arrow keys.
8. WHILE the Tailor_Path draws, THE Audio_Engine SHALL play a pencil-scratching sound made with the Web Audio API, and the sound SHALL stop when drawing stops.
9. IF `createConcept` returns a refusal, THEN THE Create_Page SHALL show the refusal reason and the alternative wish as written text, keep the Wish_Box available, and keep the visitor's wish text in it.
10. IF a limit, timeout, busy or images-unavailable error comes from an `src/ai` helper, THEN THE Create_Page SHALL show the helper's friendly message in the story style, keep everything already drawn, and keep the controls for retrying or continuing available.
11. WHILE Reduced_Motion is active, THE Create_Page SHALL skip the establishing scene, show concept text at once, and show the Line_Art and the colour image without the pencil animation.
12. IF the browser cannot play Web Audio, THEN THE Create_Page SHALL continue without sound and show no error to the visitor.

### Requirement 7: Wardrobe with hidden button and showcase

**User Story:** As a visitor, I want to explore a dusty wardrobe and find a hidden button, so that discovering the showcase feels like a small adventure.

#### Acceptance Criteria

1. WHEN the visitor opens the Wardrobe_Page, THE Wardrobe_Page SHALL show an old dusty wardrobe interior filled by the Dust_Layer, and the Dust_Layer SHALL then clear with particles settling or blowing away within 5 seconds.
2. WHEN the Dust_Layer has cleared, THE Wardrobe_Page SHALL show the Skeleton_Row of original bare skeletons hanging inside, with at least 5 skeletons so that the row is wider than the visible area and the visitor can swipe through it.
3. WHEN the visitor moves the pointer or drags with a finger over the Skeleton_Row, THE Wardrobe_Page SHALL make the skeletons sway, swing and slide with momentum, and the skeletons SHALL keep moving for a short time after the pointer or finger is released and then come to rest.
4. WHEN the Skeleton_Row is shown, THE Wardrobe_Page SHALL show the text "Find and push the hidden button" (wording TODO in the Copy_File).
5. THE Hidden_Button SHALL sit in the top-most inner right-hand corner of the wardrobe as a small worn knob, be reachable with the Tab key, be activated with the Enter or Space key as well as by pointer or touch, and have an `aria-label`.
6. IF 15 seconds pass after the text appears and the Hidden_Button has not been pressed, THEN THE Wardrobe_Page SHALL start a faint glow on the Hidden_Button.
7. WHEN the visitor presses the Hidden_Button, THE Wardrobe_Page SHALL play a click sound, rotate the back board in 3D, and reveal the showcase.
8. WHEN the showcase is revealed, THE Wardrobe_Page SHALL show every Showcase_Costume video turning in its place; the approved showcase layout is the Display_Case with one arched niche per costume, dim until hovered, described in `design.md`.
9. WHEN the visitor picks a Showcase_Costume in the approved layout, THE Wardrobe_Page SHALL open it full screen (the approved Fitting_Mirror) with a video that keeps turning, drag and arrow-key spinning, the name and tagline, and a close button that returns to the showcase.
10. WHILE Reduced_Motion is active, THE Wardrobe_Page SHALL skip the dust, the sway and the board rotation, show the Skeleton_Row and the Hidden_Button in place, and reveal the showcase at once when the Hidden_Button is pressed.
11. THE Wardrobe_Page SHALL leave visitor-saved costumes (IndexedDB) out of this spec.
12. IF a Showcase_Costume video fails to load, THEN THE Wardrobe_Page SHALL show that costume's name and tagline in its place, keep the other costumes working, and show no broken-video icon.
13. IF the click sound cannot be played (for example the browser blocks audio), THEN THE Wardrobe_Page SHALL still rotate the back board and reveal the showcase without showing an error.
14. THE Wardrobe_Page SHALL show the credit line "Showcase models made with Tripo Studio" (wording from the Copy_File) under the Display_Case.
15. THE Wardrobe_Page SHALL show a "Back to the wardrobe" button in the Display_Case that rotates the back board back to the wardrobe interior.

### Requirement 8: Sorry moment instead of 3D forging

**User Story:** As a visitor who asks for a 3D model, I want a kind explanation and a place to see 3D examples, so that I am not left with an error.

#### Acceptance Criteria

1. WHEN the visitor presses "Forge in 3D" or finishes the Create flow, THE Create_Page SHALL open the Sorry_Moment overlay (the "Done" button is the approved way to finish).
2. THE Create_Page SHALL NOT call `/api/forge`, `/api/forge-status` or the `forgeCostume` helper for visitors in this spec.
3. WHEN the Sorry_Moment opens, 「ごめんなさい！」 has not yet been spoken in the current browser session (`sessionStorage` flag), a Japanese voice is available and the Mute_Toggle is off, THE Audio_Engine SHALL speak only 「ごめんなさい！」 once with `speechSynthesis`, language `ja-JP`, a high pitch and a cheerful rate, and SHALL set the session flag; WHEN the Sorry_Moment is opened again in the same browser session, THE Sorry_Moment SHALL show the text only and THE Audio_Engine SHALL NOT speak.
4. IF no Japanese voice is available or the Mute_Toggle is on, THEN THE Sorry_Moment SHALL show 「ごめんなさい！」 as text only and THE Audio_Engine SHALL NOT speak.
5. THE Sorry_Moment SHALL show 「ごめんなさい！」 as text in all cases, followed by the rest of the message as a written pop-up (wording TODO in the Copy_File) saying that real 3D models cannot be made for visitors yet, with an invitation to see the 3D showcase in the Wardrobe.
6. THE Sorry_Moment SHALL contain a button that links to `#/wardrobe` and a button that closes the overlay and returns to the costume, and both buttons SHALL be reachable and activatable with the keyboard.
7. WHEN the visitor closes the Sorry_Moment, THE Create_Page SHALL keep the current costume, its views and its versions unchanged.
8. WHILE Reduced_Motion is active, THE Sorry_Moment SHALL appear without animation.

### Requirement 9: Create page, scientist path

**User Story:** As a visitor, I want a mad scientist's workshop as the second way to create, so that I can choose the tone that suits me.

#### Acceptance Criteria

1. WHEN the visitor chooses the Scientist_Path, THE Create_Page SHALL play a short establishing scene of a mad scientist's workshop lasting no more than 6 seconds and then move in close to a cluttered workbench or blueprint table with the Wish_Box on it.
2. WHEN the visitor submits a wish, THE Create_Page SHALL show the concept text as in Requirement 6, criterion 3, in a typewriter style.
3. WHILE the front image is being painted, THE Create_Page SHALL play the Live_Drawing as a hammer and tool animation with sparks assembling the costume.
4. WHEN the front image arrives, THE Create_Page SHALL reveal the Line_Art along the hammer path and then fade in the colour image, as in Requirement 6, criterion 5.
5. WHEN the visitor submits an alteration, THE Create_Page SHALL show the change as a rebuild on the bench and keep every earlier version available.
6. WHEN the visitor presses "Paint 360°", THE Create_Page SHALL show each view as a bench plate as soon as it arrives, and SHALL let the visitor rotate through the views by dragging or by pressing the Left and Right arrow keys.
7. WHILE the Scientist_Path builds, THE Audio_Engine SHALL play hammering and spark sounds made with the Web Audio API, and the sounds SHALL stop when building stops.
8. IF the Scientist_Path meets a refusal, an error, a Sorry_Moment or a Reduced_Motion setting, THEN THE Create_Page SHALL handle it the same way as the Tailor_Path (Requirement 6, criteria 9 to 12, and Requirement 8).
9. THE Scientist_Path SHALL be built after the Tailor_Path is complete.

### Requirement 10: Loading scene with ectoplasm

**User Story:** As a visitor, I want something to look at while the AI works, so that waiting never feels empty.

#### Acceptance Criteria

1. WHILE an `src/ai` helper call is in progress and no Live_Drawing is playing, THE Site SHALL show the Loading_Scene.
2. WHEN the Loading_Scene is first needed in a page session, THE Site SHALL load Three.js with a dynamic `import()` and draw floating ectoplasm particles with Three.js Points.
3. WHEN the pointer or a finger moves over the Loading_Scene, THE Loading_Scene SHALL scatter the particles near the pointer or finger away from it.
4. WHILE the Loading_Scene is shown, THE Loading_Scene SHALL show one tip from the Copy_File at a time and replace it with the next tip every 4 seconds (wording TODO).
5. WHILE Reduced_Motion is active, THE Loading_Scene SHALL show static particles and SHALL change the tip every 4 seconds without animation.
6. WHEN the AI call finishes or fails, THE Site SHALL remove the Loading_Scene and release its Three.js resources.
7. IF Three.js fails to load, THEN THE Site SHALL show the tips text without particles and SHALL keep the AI call running.
8. WHEN a new AI call starts after the Loading_Scene was removed, THE Site SHALL show a new Loading_Scene without reloading the page.

### Requirement 11: Performance and legacy files

**User Story:** As the owner, I want fast pages and a clear list of old files, so that the site stays light and nothing is deleted by surprise.

#### Acceptance Criteria

1. THE Site SHALL give every `video` element `preload="none"` and a poster image.
2. WHEN a `video` element comes within one viewport height of the visible area, THE Site SHALL start loading that video.
3. IF a poster image does not exist, THEN THE Site SHALL show a plain dark placeholder in its place and SHALL keep the page working until the owner supplies the image (posters are `.jpg` files next to each video, for example `public/showcase/doomscroller.jpg` and `o-algo.jpg`).
4. THE Site SHALL load Three.js only on the pages and scenes that use it, with a dynamic `import()`, and no other page SHALL request the Three.js code when it loads.
5. THE `design.md` SHALL list every Legacy_File that the new site replaces or archives, including at least `src/pages/home.js`, `src/pages/discover.js`, `src/pages/about.js`, `src/components/garment-preview.js`, `src/components/viewer-logic.js`, `src/engine/*`, `src/data/*`, `src/styles/{costume,garment-preview,smoke,home}.css`, `dev/3d-poc*`, `dev/catalogue*` and `scripts/gen-*`, and the tests that cover only them.
6. IF a file or test is on the Legacy_Files list, THEN THE Site SHALL keep it in the repository until the owner approves its removal in a dedicated cleanup task.
7. THE Site SHALL use the five videos in `public/showcase/` at their current size, and no task SHALL create smaller copies or poster frames with ffmpeg or any other tool; the owner supplies posters and any smaller videos under the same file names.
8. WHEN a task is finished, THE Site SHALL pass `npm test` and `npm run build`, and the owner SHALL review the result before the next task starts.

## Open Questions for the Owner

Answered by the owner:

1. **Showcase data.** `showcase.json` is created with TODO placeholder names and taglines for the four costumes; the owner fills them in. Videos only, no GLB in the site's showcase.
2. **Poster images.** The owner supplies them as `.jpg` next to each video (same file name). No ffmpeg. The dark placeholder stays until a poster exists.
3. **Video size.** The owner supplies smaller videos under the same names if wanted. No ffmpeg.
4. **Video format.** Each showcase video is exactly one full 360° turn per loop. `o-algo.mp4` is 12 s with three turns and bright face flashes; it is the hero background only and is not draggable.
5. **Navbar.** Home, Create, Wardrobe and the Mute_Toggle. The path chooser stays inside `#/create`.
6. **Discover and About.** Removed from the navbar; their files and routes are kept, not deleted.
7. **What "finishes" means.** A "Done" button (or "Forge in 3D") opens the Sorry_Moment.
8. **Number of skeletons.** 7.
9. **Brand name.** "BOOtique" in the navbar, footer and page titles.
10. **Footer.** The credit line "Showcase models made with Tripo Studio" appears in the Home footer and under the Wardrobe Display_Case.

Still open:

11. **Wording.** Wording for the path chooser, pop-up pieces, tips, Sorry_Moment message, wardrobe hint and Flash_Warning is TODO until the owner writes it.