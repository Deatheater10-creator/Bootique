// Shared JPEG check for every image the server accepts from the browser
// (paint reference image, forge upload).
import { FriendlyError, CODES } from './errors.js';

/**
 * True when the buffer looks like a complete JPEG: starts with FF D8 FF (SOI plus the first
 * marker) and the last two bytes are FF D9 (EOI). Trailing padding after EOI is not accepted,
 * so a truncated file is rejected.
 */
export function isValidJpeg(buf) {
  return !!buf && buf.length >= 5
    && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    && buf[buf.length - 2] === 0xff && buf[buf.length - 1] === 0xd9;
}

/**
 * Decodes a `data:image/jpeg;base64,...` data URL (`image/jpg` also accepted, case-insensitive)
 * or a bare standard base64 string (whitespace and newlines are stripped).
 * Throws a 400 FriendlyError for non-strings, other data: types, bad base64, files over
 * `maxBytes`, and anything that is not a complete JPEG. Returns the Buffer.
 * @param {unknown} value
 * @param {{ maxBytes: number, label?: string, tooLargeMessage?: string }} opts
 */
export function decodeJpeg(value, { maxBytes, label = 'image', tooLargeMessage } = {}) {
  const notJpeg = () => new FriendlyError(CODES.BAD_REQUEST, `The ${label} must be a JPEG.`, 400);
  const tooLarge = () => new FriendlyError(CODES.BAD_REQUEST, tooLargeMessage || `The ${label} is too large.`, 400);
  if (typeof value !== 'string' || value === '') throw notJpeg();
  let b64 = value;
  const m = /^data:image\/jpe?g;base64,/i.exec(value);
  if (m) b64 = value.slice(m[0].length);
  else if (/^data:/i.test(value)) throw notJpeg();
  b64 = b64.replace(/\s+/g, '');
  if (b64.length > Math.ceil((maxBytes * 4) / 3) + 4) throw tooLarge();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw notJpeg();
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > maxBytes) throw tooLarge();
  if (!isValidJpeg(buf)) throw notJpeg();
  return buf;
}
