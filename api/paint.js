// POST /api/paint: { concept, paintToken, view, frontImage?, alteration? } ->
// { view, dataUrl, jpeg, bytes }. The flow lives in _lib/paint-service.js.
// The visitor id and IP are not counted here (Requirement 6.6).
import { paintView, MAX_BODY_BYTES } from './_lib/paint-service.js';
import { FriendlyError, CODES, sendFriendlyError } from './_lib/errors.js';

const badBody = () => new FriendlyError(CODES.BAD_REQUEST, 'Please send a JSON body under 4 MB.', 400);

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
  } else if (!(b && typeof b === 'object')) {
    throw badBody();
  }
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
    send(res, 200, await paintView({ body: readBody(req) }));
  } catch (e) {
    sendFriendlyError(res, e);
  }
}
