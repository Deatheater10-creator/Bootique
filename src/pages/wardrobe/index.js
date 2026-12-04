// Wardrobe page (task 9.3). A wooden interior: dust first, then the skeletons, then the hint once
// the dust has cleared. The Hidden_Button turns the back board (Display_Case comes in task 10).
// Everything the environment provides is injectable for tests.
import { t } from '../../content/copy.js';
import { reducedMotion as realReducedMotion } from '../../lib/motion.js';
import { createScope } from '../../lib/page-scope.js';
import { audio as realAudio } from '../../lib/audio.js';
import { createDust as realCreateDust } from './dust.js';
import { createSkeletons as realCreateSkeletons } from './skeletons.js';
import { createHiddenButton } from './hidden-button.js';
import { createBoard } from './board.js';
import { createDisplayCase } from './display-case.js';
import { createFittingMirror } from './fitting-mirror.js';

export function createWardrobePage(opts = {}) {
  const {
    audio = realAudio,
    loadGsap,
    isReduced = realReducedMotion,
    makeDust = realCreateDust,
    makeSkeletons = realCreateSkeletons,
    setTimeoutFn,
    clearTimeoutFn,
    makeCase = createDisplayCase,
    loadShowcase,
    mountVideo,
    onOpen, // optional override of the Fitting_Mirror hook (tests)
    makeMirror = createFittingMirror,
  } = opts;

  const scope = createScope();
  let mirror = null;
  const openMirror = onOpen || ((entry, nicheEl) => {
    mirror ??= makeMirror({ isReduced });
    mirror.open(entry, nicheEl);
  });
  scope.add(() => mirror?.dispose());
  const el = document.createElement('div');
  el.className = 'page page-wardrobe';

  const title = document.createElement('h1');
  title.className = 'visually-hidden';
  title.textContent = t('nav.wardrobe');

  const room = document.createElement('div');
  room.className = 'wardrobe-room';

  let hint = null;     // declared before the dust: onCleared may run synchronously
  let disposed = false;
  let dustDone = false;
  let skeletonsMounted = false;
  const board = createBoard({ loadGsap, isReduced });
  scope.add(() => board.dispose());

  // 1. dust
  const dust = makeDust(board.front, {
    reducedMotion: isReduced,
    onCleared: () => { dustDone = true; if (skeletonsMounted) showHint(); },
  });
  scope.add(() => dust?.dispose?.());

  // 2. skeletons
  const skeletons = makeSkeletons(board.front, { reducedMotion: isReduced });
  scope.add(() => skeletons?.dispose?.());
  skeletonsMounted = true;

  // 3. hint (appears once the dust has cleared)
  function showHint() {
    if (hint || disposed) return;
    hint = document.createElement('p');
    hint.className = 'wardrobe-hint';
    hint.textContent = t('wardrobe.hint');
    board.front.append(hint);
  }
  scope.add(() => { disposed = true; hint?.remove(); });
  if (dustDone) showHint(); // dust already gone (Reduced_Motion)

  // Display_Case on the back face: built on the first press so the page opens without extra work.
  let displayCase = null;
  function ensureCase() {
    if (displayCase) return displayCase;
    displayCase = makeCase({
      isReduced,
      loadShowcase,
      mountVideo,
      onOpen: openMirror,
      onBack() {
        board.hide();
        knob.el.focus?.({ preventScroll: true });
      },
    });
    board.setBackContent(displayCase.el);
    scope.add(() => displayCase?.dispose());
    return displayCase;
  }

  // Hidden_Button
  const knob = createHiddenButton({
    isReduced,
    setTimeoutFn,
    clearTimeoutFn,
    onPress() {
      try { audio?.play?.click?.(); } catch { /* sound must never block the reveal */ }
      const dc = ensureCase();
      board.reveal();
      dc.focusHeading(); // the back face is no longer inert; focus moves to the case heading
      try { audio?.play?.creak?.(); } catch { /* ignore */ }
    },
  });
  board.front.append(knob.el);
  scope.add(() => knob.dispose());

  room.append(board.el);
  el.append(title, room);
  el.dispose = () => scope.dispose();
  el.board = board;
  el.knob = knob;
  return el;
}
