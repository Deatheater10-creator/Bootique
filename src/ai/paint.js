// Paint client: POST /api/paint, one request per view.
// Flow: paintFront first (throws on failure, so the caller never asks for sides),
// then paintSides for the views still missing. To retry one failed view, call paintSides
// again with `missing: [view]` and the same Paint_Token.
import { AiError, isAbortError, postJSON } from './client.js';
import { ensureJpeg } from './jpeg.js';

export const SIDE_VIEWS = ['right', 'back', 'left'];

const abortError = () => new AiError('aborted', 'Cancelled.');
const toAiError = (e) => (e instanceof AiError ? e : new AiError('network', 'The spirits are not answering. Please try again.'));

function safe(fn, ...args) {
  try {
    fn?.(...args);
  } catch {
    // a failing callback must not break the other views
  }
}

/**
 * The server wants the front view as a data URL string. Callers may pass the string or the
 * image object returned by paintFront/paintSides ({ dataUrl, ... }). Returns '' for anything else.
 */
export function toDataUrl(frontImage) {
  const v = typeof frontImage === 'string' ? frontImage : frontImage && frontImage.dataUrl;
  return typeof v === 'string' ? v : '';
}

async function paintOne({ concept, paintToken, view, frontImage, alteration, convert, signal, fetch }) {
  const body = { concept, paintToken, view };
  if (frontImage) {
    const url = toDataUrl(frontImage);
    if (!url) throw new AiError('bad_request', 'The front image is not usable. Paint the front view first.');
    body.frontImage = url;
  }
  if (alteration) body.alteration = alteration;
  const raw = await postJSON('/api/paint', body, { signal, fetch });
  return ensureJpeg(raw, convert);
}

/**
 * Paints the front view only (new, or an edit when `alteration` and `frontImage` are both given).
 * Calls onView('front', image) and returns the image. Throws an AiError on any failure
 * (no onView call); after abort it throws code `aborted` and never calls onView.
 */
export async function paintFront({ concept, paintToken, frontImage, alteration, onView, convert, signal, fetch } = {}) {
  const edit = !!(alteration && frontImage);
  const image = await paintOne({
    concept, paintToken, view: 'front',
    frontImage: edit ? frontImage : undefined,
    alteration: edit ? alteration : undefined,
    convert, signal, fetch,
  });
  if (signal?.aborted) throw abortError();
  safe(onView, 'front', image);
  return image;
}

/**
 * Paints the `missing` side views in parallel (Promise.allSettled) with `frontImage` as reference.
 * Each view settles on its own: onView(view, image) or onViewError(view, AiError), in any order.
 * Resolves `{ views, errors }`. After abort no callback fires and the promise rejects with code `aborted`.
 */
export async function paintSides({
  concept, paintToken, frontImage, missing = SIDE_VIEWS, onView, onViewError, convert, signal, fetch,
} = {}) {
  const valid = Array.isArray(missing) && missing.length > 0
    && new Set(missing).size === missing.length && missing.every((v) => SIDE_VIEWS.includes(v));
  if (!valid) throw new AiError('bad_request', 'Choose which views to paint.');
  if (!toDataUrl(frontImage)) throw new AiError('bad_request', 'Paint the front view first.');

  const views = {};
  const errors = {};
  await Promise.allSettled(missing.map(async (view) => {
    try {
      const image = await paintOne({ concept, paintToken, view, frontImage, convert, signal, fetch });
      if (signal?.aborted) return;
      views[view] = image;
      safe(onView, view, image);
    } catch (e) {
      if (signal?.aborted || isAbortError(e)) return;
      const err = toAiError(e);
      errors[view] = err;
      safe(onViewError, view, err);
    }
  }));
  if (signal?.aborted) throw abortError();
  return { views, errors };
}
