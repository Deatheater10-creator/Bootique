// JPEG guard for painted views. The server never converts (Req 4.5); when it returns a
// non-JPEG image (`jpeg: false`) the client converts it here before storing or sending it.
// The client never stores or sends an image above 1 MB (Req 7.11), so a `jpeg: true` image
// over the limit is rejected too.
import { AiError } from './client.js';

export const MAX_JPEG_BYTES = 1048576;
const JPEG_URL = /^data:image\/jpe?g;base64,/i;
const FAIL_MESSAGE = 'The spirits could not prepare that picture. Please try again.';

const fail = () => new AiError('conversion_failed', FAIL_MESSAGE);

/**
 * image = { view, dataUrl, jpeg, bytes }. `convert(dataUrl)` resolves `{ dataUrl, bytes }` (a JPEG).
 * - jpeg === true: returns the same object (throws conversion_failed if bytes > 1 MB); convert is not called.
 * - jpeg === false: calls convert once; throws conversion_failed if it throws, does not return a
 *   JPEG data URL, or is larger than 1 MB.
 */
export async function ensureJpeg(image, convert = canvasToJpeg) {
  if (image.jpeg === true) {
    if (!(image.bytes <= MAX_JPEG_BYTES)) throw fail();
    return image;
  }
  let out;
  try {
    out = await convert(image.dataUrl);
  } catch {
    throw fail();
  }
  if (!out || typeof out.dataUrl !== 'string' || !JPEG_URL.test(out.dataUrl)
    || !Number.isFinite(out.bytes) || out.bytes > MAX_JPEG_BYTES) {
    throw fail();
  }
  return { view: image.view, dataUrl: out.dataUrl, jpeg: true, bytes: out.bytes };
}

const byteLength = (dataUrl) => {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
};

/** Browser converter: draws the image on a canvas and lowers JPEG quality until it is <= 1 MB. */
export async function canvasToJpeg(dataUrl, { quality = 0.92, minQuality = 0.6 } = {}) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('No canvas available');
  }
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error('decode failed'));
    img.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  let q = quality;
  for (;;) {
    const out = canvas.toDataURL('image/jpeg', q);
    const bytes = byteLength(out);
    if (bytes <= MAX_JPEG_BYTES || q <= minQuality) return { dataUrl: out, bytes };
    q = Math.max(minQuality, q - 0.08);
  }
}
