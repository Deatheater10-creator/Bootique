/**
 * BOOtique wording. Every visible string lives here.
 * Hero strings are the existing wording from the legacy home page, unchanged.
 * Every other string must carry a TODO comment on its line or the line above.
 */

export const copy = {
  'hero.label': 'Halloween 2026 Collection',
  'hero.headline.1': 'Tonight, you',
  'hero.headline.2': 'become',
  'hero.headline.3': 'someone else.',
  'hero.sub': 'Pick a mood, set your taste or leave it to the spirits, and we will conjure a full Halloween outfit you can actually wear.',
  'hero.cta': 'Conjure my outfit',
  'hero.cta2': 'Peek at the looks',

  // TODO wording: Flash_Warning on the first screen and the Home footer credit
  'hero.flashWarning': '⚠ Contains flashing images',
  // TODO
  'home.credit': 'Showcase models made with Tripo Studio',

  // Brand name: owner decision (not a placeholder). Exempt from the TODO test on purpose.
  'brand.name': 'BOOtique',

  // TODO wording: navbar, mute toggle, titles, footer
  'nav.label': 'Main navigation',
  // TODO
  'nav.home': 'Home',
  // TODO
  'nav.create': 'Create',
  // TODO
  'nav.wardrobe': 'Wardrobe',
  // TODO
  'nav.homeLink': 'BOOtique, go to the home page',
  // TODO
  'nav.menuOpen': 'Open navigation menu',
  // TODO
  'nav.menuClose': 'Close navigation menu',
  // TODO
  'nav.drawerLabel': 'Navigation menu',
  // TODO
  'mute.label': 'Mute sound',
  // TODO
  'title.discover': 'Discover',
  // TODO
  'title.about': 'About',
  // TODO
  'footer.tagline': 'Halloween haute couture, engineered in your browser.',
  // TODO
  'footer.nav': 'Footer navigation',
  // TODO
  'footer.copy': 'All costumes are fictional fashion concepts.',

  // TODO wording: Turn_Control label
  'turn.label': 'Turn the costume: drag, or use the left and right arrow keys',

  // TODO wording: pop-up book
  'popup.heading': 'The pop-up book',
  // TODO
  'popup.cover.title': 'The Book of Costumes',
  // TODO
  'popup.cover.sub': 'Scroll to open',
  // TODO
  'popup.house.label': 'A paper haunted house with one lit window',
  // TODO
  'popup.bats.label': 'A swarm of paper bats',
  // TODO
  'popup.moon.label': 'A paper moon with a cat arching in front of it',
  // TODO
  'popup.pumpkin.label': 'A paper pumpkin in a box',
  // TODO
  'popup.scare1.label': 'A paper ghost popping up',
  // TODO
  'popup.scare2.label': 'A paper spider dropping on a thread',
  // TODO wording: final page button
  'popup.final.cta': 'Conjure my costume',

  // TODO wording: Home gate section
  'gate.heading': 'The gate to the costume book',
  // TODO
  'gate.hint': 'Scroll to open the gate',
  // TODO
  'gate.gate.alt': 'A tall iron gate under the moon, with the word BOOtique arched over it',
  // TODO
  'gate.witch.alt': 'A paper witch on a broomstick',
  // TODO
  'gate.witch.line': 'Witches have trusted BOOtique since 1692.',
  // TODO
  'gate.vampire.alt': 'A paper vampire rising with his cape spread',
  // TODO
  'gate.vampire.line': 'Vampires love our capes. They never show up in the mirror, so they never complain about the fit.',
  // TODO
  'gate.mummy.alt': 'A paper mummy wrapped in bandages',
  // TODO
  'gate.mummy.line': 'Mummies get free wrapping on every order.',
  // TODO
  'gate.werewolf.alt': 'A paper werewolf with sharp ears and fangs',
  // TODO
  'gate.werewolf.line': 'Werewolves book their fittings a week before the full moon.',
  // TODO
  'gate.skeleton.alt': 'A paper skeleton waving a bony hand',
  // TODO
  'gate.skeleton.line': 'Skeletons say we are the only shop that gets them.',
  // TODO
  'gate.monster.alt': 'A paper stitched monster with bolts in its neck',
  // TODO
  'gate.monster.line': 'Our tailors can stitch anything. Ask the monster.',
  // TODO
  'gate.ghost.alt': 'A paper ghost in a white sheet',
  // TODO
  'gate.ghost.line': 'Ghosts walk through our door. We have stopped asking them to use the handle.',

  // TODO (old Home wording, reused unchanged)
  'how.label': 'How the spell works.',
  // TODO (old Home wording, reused unchanged)
  'how.heading': 'Keep scrolling.',
  // TODO (changed: the old line said "Four steps. One full outfit.")
  'how.sub': 'Five steps. One costume that is yours.',
  // TODO
  'how.step.1.title': 'Describe who you want to be',
  // TODO
  'how.step.1.body': 'Write a wish in your own words. Nothing is off limits, as long as it stays spooky and kind.',
  // TODO
  'how.step.2.title': 'We understand the wish',
  // TODO
  'how.step.2.body': 'BOOtique reads between the lines and designs a costume with a name and a reason it fits you.',
  // TODO
  'how.step.3.title': 'We paint it',
  // TODO
  'how.step.3.body': 'The costume is painted on a faceless mannequin, front first, then the other sides.',
  // TODO
  'how.step.4.title': 'Turn it, then change it',
  // TODO
  'how.step.4.body': 'Spin it all the way round. Ask for a taller collar or a darker lining and it is repainted. Every version is kept.',
  // Owner-approved wording (no TODO), see EXEMPT_KEYS in tests/website/copy.test.js.
  'how.step.5.title': 'Keep it',
  'how.step.5.body': 'Every costume we make joins the wardrobe, ready to try on again.',
  // TODO
  'how.step.1.alt': 'A person writing a wish in a notebook by candlelight.',
  // TODO
  'how.step.2.alt': 'A tailor reading the wish and sketching a costume idea.',
  // TODO
  'how.step.3.alt': 'A costume being painted on a faceless mannequin.',
  // TODO
  'how.step.4.alt': 'A finished costume turning on a stand, with notes for changes.',
  // TODO
  'how.step.5.alt': 'A wardrobe full of costumes waiting to be tried on again.',
  // TODO
  'err.story.limit': 'The shop has closed its doors for today. Come back tomorrow, the spirits will be rested.',
  // TODO
  'err.story.timeout': 'The spirits dozed off halfway through. Wake them and try again.',
  // TODO
  'err.story.busy': 'The shop is crowded with ghosts right now. Give it a moment and try again.',
  // TODO
  'err.story.images': 'The painters are away tonight. Your costume is safe, only the painting has to wait.',
  // TODO
  'err.story.network': 'The message got lost in the fog. Check the connection and try again.',
  // TODO
  'err.story.generic': 'Something creaked in the shadows. Please try again.',
  // TODO
  'overlay.close': 'Close',
  // TODO wording: Create page and path chooser
  'create.heading': 'Create your costume',
  // TODO
  'create.chooser.title': 'Who will make your costume?',
  // TODO
  'create.chooser.tailor': 'The Tailor',
  // TODO
  'create.chooser.scientist': 'The Mad Scientist',
  // TODO wording: scientist establishing scene and bench (task 12.1)
  'scientist.skip': 'Skip',
  // TODO
  'scientist.scene.label': 'The mad scientist\'s workshop, a cluttered bench with bubbling vials. Green lightning crackles overhead.',
  // TODO
  'scientist.wish.label': 'Tell the scientist who you want to be',
  // TODO
  'scientist.wish.placeholder': 'I run on coffee and never sleep',
  // TODO
  'scientist.wish.submit': 'Start building',
  // TODO
  'scientist.wait': 'The scientist is thinking. Something is bubbling.',
  // TODO
  'scientist.refused.title': 'The scientist will not build that one',
  // TODO wording: scientist painting, alterations, versions, sides and finish buttons (task 12.2)
  'scientist.retry': 'Try again',
  // TODO
  'scientist.paint.wait': 'The scientist is welding your costume together.',
  // TODO
  'scientist.art.alt': 'Welded and colour drawing of the costume:',
  // TODO
  'scientist.alter.label': 'Ask the scientist for a change',
  // TODO
  'scientist.alter.placeholder': 'Taller collar, black cherry lining',
  // TODO
  'scientist.alter.submit': 'Rebuild it',
  // TODO
  'scientist.alter.wait': 'The scientist is taking the costume apart to rebuild it.',
  // TODO
  'scientist.versions.label': 'Earlier builds',
  // TODO
  'scientist.version': 'Build',
  // TODO
  'scientist.sides.paint': 'Paint 360°',
  // TODO
  'scientist.sides.wait': 'The scientist is building the other sides.',
  // TODO
  'scientist.sides.retry': 'Build this side again',
  // TODO
  'scientist.make3d': 'Make it 3D',
  // TODO
  'scientist.done': 'Done',
  // TODO wording: tailor establishing scene and sketchbook (task 6.3)
  'tailor.skip': 'Skip',
  // TODO
  'tailor.scene.label': 'The tailor shop, a dim room with hanging dress forms. A light flickers in the window.',
  // TODO
  'tailor.wish.label': 'Tell the tailor who you want to be',
  // TODO
  'tailor.wish.placeholder': 'I run on coffee and never sleep',
  // TODO
  'tailor.wish.submit': 'Sketch my costume',
  // TODO
  'tailor.wait': 'The tailor is thinking. Pencils are moving.',
  // TODO
  'tailor.why': 'Why this is you',
  // TODO
  'tailor.refused.title': 'The tailor will not sew that one',
  // TODO
  'tailor.refused.alt': 'Try this wish instead:',
  // TODO
  'tailor.refused.use': 'Use this wish',
  // TODO
  'tailor.retry': 'Try again',
  // TODO wording: painting, alterations and versions (task 7.5)
  'tailor.paint.wait': 'The tailor is sketching your costume.',
  // TODO
  'tailor.art.alt': 'Pencil and colour drawing of the costume:',
  // TODO
  'tailor.alter.label': 'Ask the tailor for a change',
  // TODO
  'tailor.alter.placeholder': 'Taller collar, black cherry lining',
  // TODO
  'tailor.alter.submit': 'Alter it',
  // TODO
  'tailor.alter.wait': 'The tailor is unpicking a few stitches.',
  // TODO
  'tailor.versions.label': 'Earlier sketches',
  // TODO
  'tailor.version': 'Sketch',

  // TODO wording: 360 sides (task 8.2)
  'tailor.sides.paint': 'Paint 360°',
  // TODO
  'tailor.sides.wait': 'The tailor is sketching the other sides.',
  // TODO
  'tailor.sides.retry': 'Sketch this side again',

  // TODO wording: Turntable (task 8.1)
  'turntable.label': 'Turn the costume sketchbook: drag, or use the left and right arrow keys',
  // TODO
  'turntable.status': 'View {n} of {total}',
  // TODO
  'turntable.pending': 'This page is still being sketched.',
  // TODO
  'turntable.view.front': 'Front',
  // TODO
  'turntable.view.right': 'Right',
  // TODO
  'turntable.view.back': 'Back',
  // TODO
  'turntable.view.left': 'Left',
  // TODO
  'turntable.alt': 'Costume sketch, {view} view',
  // TODO wording: wardrobe skeleton row (task 9.2)
  'wardrobe.skeletons.label': 'Skeletons hanging in the wardrobe. Move the pointer or use the left and right arrow keys to make them swing.',
  // TODO wording: wardrobe hint, knob label and back board placeholder (task 9.3)
  'wardrobe.hint': 'Something here is not quite right. Look closely.',
  // TODO
  'wardrobe.knob.label': 'Small knob in the top right corner of the wardrobe. Press to turn the back board.',
  // TODO
  'wardrobe.back.placeholder': 'Nothing on the other side yet.',
  // TODO wording: Display_Case heading and back button (task 10.1)
  'wardrobe.case.title': 'The Display Case',
  // TODO
  'wardrobe.case.back': 'Back to the wardrobe',
  // TODO wording: 3D and Done buttons on the Create page (task 11.2)
  'tailor.make3d': 'Make it 3D',
  // TODO
  'tailor.done': 'Done',
  // TODO wording: Sorry_Moment (task 11.2); the Japanese phrase is also spoken once per session
  'sorry.title': 'ごめんなさい！',
  // TODO
  'sorry.body': 'Real 3D models cannot be made for visitors yet. The Wardrobe has a 3D showcase of costumes made earlier. Come and have a look.',
  // TODO
  'sorry.wardrobe': 'Go to the Wardrobe',
  // TODO wording: Loading_Scene tips (task 13.1)
  'loading.tip.1': 'The tailor is sharpening the scissors. Nobody has asked why they are so sharp.',
  // TODO
  'loading.tip.2': 'A ghost is holding the tape measure. It keeps slipping through.',
  // TODO
  'loading.tip.3': 'Stitching the hem with moonlight. It takes a while to dry.',
  // TODO
  'loading.tip.4': 'The mannequin has no face, so it will never tell anyone about your wish.',
  // TODO
  'loading.tip.5': 'Somewhere in the shop a bat is hanging the wrong way up. It is fine.',
  // TODO
  'loading.tip.6': 'Dusting the cobwebs off the buttons. The spiders are being very understanding.',
  // TODO
  'loading.tip.7': 'Good costumes take time. Great ones take a full moon.',
};

const has = Object.prototype.hasOwnProperty;

/** Returns the string for key, or '' when the key is missing or not an own string. */
export function t(key) {
  if (typeof key !== 'string' || !has.call(copy, key)) return '';
  const value = copy[key];
  return typeof value === 'string' ? value : '';
}

/** Returns existing `${prefix}.1`, `${prefix}.2`, ... entries in numeric order (gaps are skipped). */
export function tList(prefix) {
  if (typeof prefix !== 'string') return [];
  const start = `${prefix}.`;
  const found = [];
  for (const key of Object.keys(copy)) {
    if (!key.startsWith(start)) continue;
    const suffix = key.slice(start.length);
    if (!/^[1-9]\d*$/.test(suffix)) continue;
    const value = t(key);
    if (value !== '') found.push([Number(suffix), value]);
  }
  return found.sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}
