// Cloudflare Workers AI image client (FLUX.2 [klein] 4B). Default image provider.
// Docs: https://developers.cloudflare.com/workers-ai/models/flux-2-klein-4b/
//       https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/
//
// Request: POST https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/{MODEL}
//   Authorization: Bearer {TOKEN}; body multipart/form-data (a FormData; fetch sets the
//   boundary, we never set Content-Type). Fields: prompt, width, height, optional
//   input_image_0 (binary). `steps` is fixed at 4 by the model and is never sent.
// Interface (paint-service): paint({ prompt, referenceImage, signal }) -> { data, mimeType }.
//
// Size: every view is 384x512 (3:4). The docs say reference images must be smaller than
//   512x512, so the painted front view can be passed back as input_image_0 for the side views
//   and for the alteration edit. UNCONFIRMED until the real-call check: that exactly 512 on the
//   long side is accepted (fallback: 336x448).
// Response: `{ image: "<base64>" }` per the model schema. The REST API normally wraps it as
//   `{ result: { image }, success, errors: [{ code, message }], messages }`; both shapes are read.
//   UNCONFIRMED: the image format (JPEG/PNG/WebP). It is detected from the magic bytes.
// Errors (heuristics, to be checked against real answers):
//   - HTTP 429, error codes 3036 / 3040, or a message about quota, daily limit, neurons, rate
//     limit or capacity -> images_unavailable (503). paint-service releases the counters.
//   - a message containing nsfw / safety / flagged -> error with code 'safety' (refused).
//   - anything else -> internal_error. Only the HTTP status and error codes are logged;
//     the token and account id never appear in logs or errors.
import {
  FriendlyError, CODES, internalError, imagesUnavailableError, missingEnvError, makeDetail, withDetail,
} from './errors.js';
import { jpegDimensions } from './jpeg.js';

export const CF_REQUIRED_ENV = ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'CF_IMAGE_MODEL'];
export const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
export const CF_WIDTH = 384;
export const CF_HEIGHT = 512;
export const CF_MAX_REFERENCE_SIDE = 512; // documented limit is "smaller than 512x512"

const QUOTA_CODES = new Set([3036, 3040]);
const QUOTA_WORDS = /quota|daily limit|neurons|rate.?limit|capacity|too many requests/i;
const SAFETY_WORDS = /nsfw|safety|flagged/i;

const isSet = (v) => typeof v === 'string' && v.trim() !== '';

/** Detects the image format from its first bytes. Returns a mime type or null. */
export function detectImageMime(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function checkReference(data) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const dims = jpegDimensions(buf);
  if (!dims) {
    throw new FriendlyError(CODES.BAD_REQUEST, 'The reference image could not be read.', 400);
  }
  if (dims.width > CF_MAX_REFERENCE_SIDE || dims.height > CF_MAX_REFERENCE_SIDE) {
    throw new FriendlyError(CODES.BAD_REQUEST, 'The reference image is too large for the painter.', 400);
  }
  return buf;
}

function errorList(body) {
  return Array.isArray(body && body.errors) ? body.errors.filter((e) => e && typeof e === 'object') : [];
}

/** Maps a failed answer to a thrown error. Never includes the token or account id. */
function failFrom(status, body) {
  const errors = errorList(body);
  const codes = errors.map((e) => e.code).filter((c) => c !== undefined);
  const text = errors.map((e) => String(e.message ?? '')).join(' ');
  const detail = makeDetail('cloudflare', {
    status,
    code: codes[0],
    message: errors.length && errors[0].message != null ? errors[0].message : null,
  });
  if (status === 429 || codes.some((c) => QUOTA_CODES.has(Number(c))) || QUOTA_WORDS.test(text)) {
    return withDetail(imagesUnavailableError(), detail);
  }
  if (SAFETY_WORDS.test(text)) {
    const err = new Error('image model blocked');
    err.code = 'safety';
    return withDetail(err, detail);
  }
  console.error(`[api] image provider failed (HTTP ${status}, error codes: ${codes.join(',') || 'none'})`);
  return withDetail(internalError(), detail);
}

/**
 * @param {{ env?: object, fetch?: typeof fetch }} [opts]
 */
export function createCloudflareImageClient({ env = process.env, fetch: fetchFn, onDebug } = {}) {
  // Optional hook for the real-call check only. Receives non-secret metadata, never throws into
  // the paint flow, and is unused by the app.
  const debug = (info) => {
    if (typeof onDebug !== 'function') return;
    try { onDebug(info); } catch { /* ignore */ }
  };
  return {
    async paint({ prompt, referenceImage, signal } = {}) {
      const missing = CF_REQUIRED_ENV.filter((n) => !isSet(env[n]));
      if (missing.length) throw missingEnvError(missing);

      const reference = referenceImage && referenceImage.data ? checkReference(referenceImage.data) : null;

      const form = new FormData();
      form.append('prompt', String(prompt ?? ''));
      form.append('width', String(CF_WIDTH));
      form.append('height', String(CF_HEIGHT));
      if (reference) {
        form.append('input_image_0', new Blob([reference], { type: 'image/jpeg' }), 'reference.jpg');
      }

      const url = `${CF_API_BASE}/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID.trim())}`
        + `/ai/run/${env.CF_IMAGE_MODEL.trim()}`;
      const doFetch = fetchFn || globalThis.fetch;

      let res;
      let text;
      try {
        res = await doFetch(url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN.trim()}` },
          body: form,
          ...(signal ? { signal } : {}),
        });
        text = await res.text();
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        console.error(`[api] image provider unreachable (${e && e.name ? e.name : 'error'})`);
        throw internalError();
      }

      let body = null;
      try { body = JSON.parse(text); } catch { body = null; }

      if (!res.ok || (body && body.success === false)) throw failFrom(res.status, body);

      const b64 = body && ((body.result && body.result.image) ?? body.image);
      if (typeof b64 !== 'string' || b64 === '') {
        console.error(`[api] image provider returned no image (HTTP ${res.status})`);
        throw internalError();
      }
      const data = Buffer.from(b64.replace(/^data:[^,]*,/, '').replace(/\s+/g, ''), 'base64');
      const mimeType = detectImageMime(data);
      debug({
        status: res.status,
        wrapper: body.result && body.result.image !== undefined ? 'result.image' : 'image',
        referenceSent: !!reference,
        width: CF_WIDTH,
        height: CF_HEIGHT,
        mimeType,
        bytes: data.length,
      });
      if (!mimeType) {
        console.error('[api] image provider returned an unrecognised image format');
        throw internalError();
      }
      return { data, mimeType };
    },
  };
}
