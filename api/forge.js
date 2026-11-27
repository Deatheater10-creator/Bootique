// POST /api/forge. Two shapes, told apart by the body:
//   { view, image }                        -> upload one view to Tripo -> { view, uploadRef }
//   { uploads: { front, right, back, left } } -> start the 3D task      -> { taskId }
// The flow lives in _lib/forge-service.js.
import { uploadView, startForge, MAX_BODY_BYTES } from './_lib/forge-service.js';
import { getVisitorIp } from './_lib/ip.js';
import { FriendlyError, CODES, sendFriendlyError } from './_lib/errors.js';

const badBody = () => new FriendlyError(CODES.BAD_REQUEST, 'Please send a JSON body under 1.5 MB.', 400);

function send(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  if (typeof res.status === 'function') {
    res.status(status).json(body);
  } else {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  }
}

// Size is checked before any JSON.parse of a raw string.
function readBody(req) {
  const len = Number(req.headers && req.headers['content-length']);
  if (Number.isFinite(len) && len > MAX_BODY_BYTES) throw badBody();
  let b = req.body;
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') {
    if (Buffer.byteLength(b) > MAX_BODY_BYTES) throw badBody();
    try { b = JSON.parse(b); } catch { throw badBody(); }
  } else if (b && typeof b === 'object') {
    if (Buffer.byteLength(JSON.stringify(b)) > MAX_BODY_BYTES) throw badBody();
  } else {
    throw badBody();
  }
  if (b === null || typeof b !== 'object' || Array.isArray(b)) throw badBody();
  return b;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const method = req && req.method ? String(req.method).toUpperCase() : 'GET';
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      throw new FriendlyError(CODES.BAD_REQUEST, 'This door only opens with a POST.', 405);
    }
    const body = readBody(req);
    const h = req.headers && req.headers['x-visitor-id'];
    const visitorId = Array.isArray(h) ? h[0] : h;
    const args = { body, visitorId, ip: getVisitorIp(req) };
    if ('uploads' in body) send(res, 200, await startForge(args));
    else if ('view' in body || 'image' in body) send(res, 200, await uploadView(args));
    else throw new FriendlyError(CODES.BAD_REQUEST, 'Send either { view, image } or { uploads }.', 400);
  } catch (e) {
    sendFriendlyError(res, e);
  }
}
