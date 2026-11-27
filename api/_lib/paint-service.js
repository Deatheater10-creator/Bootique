// Paint service: the whole /api/paint flow as one injectable function.
//
// Order (design.md, api/paint.js):
//   validate (400) -> token check (403, no counter change) -> env check -> reserveImageCall
//   (429 scope global, no counter change) -> claim one token call -> image model call.
//
// Choices:
// - Token calls are counted with an atomic `token:{id}:used` counter (incrWithLimit, limit
//   TOKEN_CALLS = 6), not by reading and decrementing `token:{id}:remaining`. The side views
//   are requested in parallel, so a read-then-decrement could let two requests both see
//   remaining = 1. verifyToken still gets remaining = 6 - used for the early 403, and the
//   claim (incrWithLimit) is the real gate: a refused claim releases the image reservation
//   and returns invalid_token. The `remaining` key seeded by concept-service is unused here.
// - Alteration requires view 'front' and a frontImage (the current front is edited).
//   A non-front view requires a frontImage (reference). Both give 400 and no model call.
//   A front view without alteration ignores any frontImage.
// - Safety refusal: 422 `refused` "the spirits won't sew that one". The model was called, so
//   neither the image reservation nor the token call is refunded.
// - Timeout (60 s): 504 `timeout`; image reservation and token call are released (nothing
//   was produced). Google 429: 429 `busy`, both released, no retry. Other errors: 500
//   internal_error, both released.
// - Returned image bigger than 1 MB: the server never converts. An oversized JPEG, or a
//   non-JPEG over 3.2 MB (base64 would break the 4.5 MB response cap), gives 502
//   internal_error "image too large" and both are released. A non-JPEG up to 3.2 MB is
//   returned with jpeg:false and the client converts it (src/ai/jpeg.js).
// - The real image client (image.js, task 10.1) does not exist yet; the default real client
//   throws internal_error with no network call.
import { FriendlyError, CODES, busyError, internalError, missingEnvError } from './errors.js';
import { parseNonNegativeInt } from './env.js';
import { VIEWS, buildFrontPrompt, buildSidePrompt, buildAlterationImagePrompt } from './prompts.js';
import { validateConcept } from './schema.js';
import { verifyToken, resolveTokenSecret, TOKEN_CALLS } from './token.js';
import { TOKEN_TTL_SECONDS, getStore } from './store.js';
import { getLimiter, limitError } from './limiter.js';
import { mockDelay, loadFixture, viewFixtureName } from './mock.js';

export const MAX_ALTERATION = 500;
export const MAX_REFERENCE_BYTES = 1024 * 1024;
export const MAX_BODY_BYTES = 4 * 1024 * 1024;
export const MAX_NON_JPEG_BYTES = 3_200_000;
export const IMAGE_TIMEOUT_MS = 60_000;
const REAL_ENV = ['TOKEN_SECRET', 'GOOGLE_CLOUD_PROJECT', 'GOOGLE_SERVICE_ACCOUNT_JSON', 'IMAGE_MODEL'];

const bad = (message) => new FriendlyError(CODES.BAD_REQUEST, message, 400);
const invalidToken = () =>
  new FriendlyError(CODES.INVALID_TOKEN, 'This costume ticket is no longer valid. Please design the costume again.', 403);

export const isJpeg = (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

/** Decodes a JPEG data URL or bare base64 string. Throws 400 for anything else. */
export function decodeJpegReference(value) {
  if (typeof value !== 'string' || value === '') throw bad('The reference image must be a JPEG.');
  let b64 = value;
  const m = /^data:image\/jpeg;base64,/i.exec(value);
  if (m) b64 = value.slice(m[0].length);
  else if (value.startsWith('data:')) throw bad('The reference image must be a JPEG.');
  if (b64.length > Math.ceil((MAX_REFERENCE_BYTES * 4) / 3) + 4) throw bad('The reference image is too large.');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw bad('The reference image must be a JPEG.');
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_REFERENCE_BYTES) throw bad('The reference image is too large.');
  if (!isJpeg(buf)) throw bad('The reference image must be a JPEG.');
  return buf;
}

/** Validates the body. Returns { view, concept, alteration, reference } or throws 400. */
export function validatePaintRequest(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw bad('Please send a JSON object.');
  }
  const { view, concept, paintToken, alteration, frontImage } = body;
  if (!VIEWS.includes(view)) throw bad('The view must be front, right, back or left.');
  const v = validateConcept(concept);
  if (!v.valid || v.concept.refused) throw bad('The costume is not valid.');
  let alt = null;
  if (alteration !== undefined && alteration !== null) {
    if (typeof alteration !== 'string') throw bad('The alteration must be text.');
    alt = alteration.trim();
    if (alt.length < 1 || alt.length > MAX_ALTERATION) {
      throw bad(`The alteration must be between 1 and ${MAX_ALTERATION} characters.`);
    }
  }
  const hasRef = frontImage !== undefined && frontImage !== null && frontImage !== '';
  if (alt !== null && view !== 'front') throw bad('An alteration repaints the front view first.');
  if ((alt !== null || view !== 'front') && !hasRef) {
    throw bad('This view needs the front image as a reference.');
  }
  const reference = hasRef && (alt !== null || view !== 'front') ? decodeJpegReference(frontImage) : null;
  return { view, concept: v.concept, alteration: alt, reference, paintToken };
}

/** Mock image client: mock delay, then the matching fixture (front for an alteration). */
export function createMockImageClient() {
  return {
    async paint({ view, alteration }) {
      await mockDelay('view');
      const name = viewFixtureName(alteration ? 'front' : view);
      return { data: loadFixture(name), mimeType: 'image/jpeg' };
    },
  };
}

/** Placeholder until image.js exists (task 10.1). Makes no network call. */
export function createUnwiredImageClient() {
  return {
    async paint() {
      console.error('[api] paint: the real image model is not wired yet (image.js, task 10.1)');
      throw internalError();
    },
  };
}

const isRateLimit = (e) => e && (e.status === 429 || e.code === 429);
const isSafety = (e) => e && (e.code === 'safety' || e.refused === true);

async function callWithTimeout(client, args, timeoutMs) {
  const ctrl = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new FriendlyError(CODES.TIMEOUT, 'The spirits took too long. Please try again.', 504));
    }, timeoutMs);
  });
  try {
    return await Promise.race([client.paint({ ...args, signal: ctrl.signal }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function storeUnavailable() {
  return new FriendlyError(
    CODES.STORE_UNAVAILABLE,
    'The boutique ledger is unavailable right now. Please try again later.',
    503,
  );
}

function toBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof Uint8Array) return Buffer.from(data);
  if (typeof data === 'string') return Buffer.from(data, 'base64');
  return null;
}

/**
 * @param {{ body: unknown, deps?: object }} args
 * deps: { limiter, store, image, now, env, timeoutMs }
 * @returns {Promise<{ view: string, dataUrl: string, jpeg: boolean, bytes: number }>}
 */
export async function paintView({ body, deps = {} }) {
  const env = deps.env || process.env;
  const now = deps.now || (() => Date.now());
  const timeoutMs = deps.timeoutMs ?? parseNonNegativeInt(env.IMAGE_TIMEOUT_MS, IMAGE_TIMEOUT_MS);
  const mock = env.MOCK_AI === '1';

  // 1. Validate (400). Nothing is counted or called on failure.
  const req = validatePaintRequest(body);

  // 2. Env (real mode) and token (403). No counter changes.
  if (!mock) {
    const missing = REAL_ENV.filter((n) => typeof env[n] !== 'string' || env[n].trim() === '');
    if (missing.length) throw missingEnvError(missing);
  }
  const secret = resolveTokenSecret(env);
  const store = deps.store || getStore();
  const limiter = deps.limiter || getLimiter();
  const guard = async (fn) => {
    try { return await fn(); } catch (e) {
      if (e instanceof FriendlyError) throw e;
      throw storeUnavailable();
    }
  };
  const first = verifyToken(req.paintToken, req.concept, { secret, now: now(), env });
  if (!first.valid) throw invalidToken();
  const usedKey = `token:${first.payload.id}:used`;
  const used = await guard(() => store.get(usedKey));
  const check = verifyToken(req.paintToken, req.concept, {
    secret, now: now(), env, remaining: TOKEN_CALLS - used,
  });
  if (!check.valid) throw invalidToken();

  // 3. Global image caps before the token is touched.
  const reserved = await limiter.reserveImageCall();
  if (!reserved.ok) throw limitError(reserved, { kind: 'image' });

  // 4. Claim one token call atomically (guards parallel requests).
  let claimed;
  try {
    claimed = await guard(() => store.incrWithLimit(usedKey, TOKEN_CALLS, TOKEN_TTL_SECONDS));
  } catch (e) {
    try { await limiter.releaseImageCall(); } catch { /* best effort */ }
    throw e;
  }
  if (!claimed.allowed) {
    try { await limiter.releaseImageCall(); } catch { /* best effort */ }
    throw invalidToken();
  }
  const releaseAll = async () => {
    try { await limiter.releaseImageCall(); } catch { /* best effort */ }
    try { await store.decr(usedKey); } catch { /* best effort */ }
  };

  // 5. Model call.
  try {
    const client = deps.image || (mock ? createMockImageClient() : createUnwiredImageClient());
    let prompt;
    if (req.alteration) prompt = buildAlterationImagePrompt(req.concept, req.alteration);
    else if (req.view === 'front') prompt = buildFrontPrompt(req.concept);
    else prompt = buildSidePrompt(req.concept, req.view);
    const args = {
      view: req.view,
      concept: req.concept,
      prompt,
      referenceImage: req.reference ? { data: req.reference, mimeType: 'image/jpeg' } : null,
      alteration: req.alteration,
    };

    let result;
    try {
      result = await callWithTimeout(client, args, timeoutMs);
    } catch (e) {
      if (e instanceof FriendlyError) throw e;
      if (isSafety(e)) {
        throw new FriendlyError(CODES.REFUSED, "The spirits won't sew that one.", 422, { refunded: false });
      }
      if (isRateLimit(e)) throw busyError();
      console.error('[api] paint: model call failed');
      throw internalError();
    }

    const buf = result && toBuffer(result.data);
    if (!buf || buf.length === 0) throw internalError();
    const jpeg = result.mimeType === 'image/jpeg' && isJpeg(buf);
    const limit = jpeg ? MAX_REFERENCE_BYTES : MAX_NON_JPEG_BYTES;
    if (buf.length > limit) {
      throw new FriendlyError(CODES.INTERNAL_ERROR, 'The painted image came out too large. Please try again.', 502);
    }
    const mime = typeof result.mimeType === 'string' && /^image\/[a-z0-9.+-]+$/i.test(result.mimeType)
      ? result.mimeType : 'application/octet-stream';
    return {
      view: req.view,
      dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      jpeg,
      bytes: buf.length,
    };
  } catch (e) {
    // A safety refusal is not refunded: the model was called.
    if (!(e instanceof FriendlyError && e.code === CODES.REFUSED)) await releaseAll();
    throw e;
  }
}
