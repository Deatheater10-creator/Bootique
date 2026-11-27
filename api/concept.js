// POST /api/concept: { wish, current?, alteration? } -> { concept, paintToken } or { refused }.
// The visitor id is read from the `x-visitor-id` header. The flow lives in _lib/concept-service.js.
import { createConcept, MAX_BODY_BYTES } from './_lib/concept-service.js';
import { getVisitorIp } from './_lib/ip.js';
import { FriendlyError, CODES, sendFriendlyError } from './_lib/errors.js';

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

const badBody = () => new FriendlyError(CODES.BAD_REQUEST, 'Please send a small JSON body.', 400);

// Vercel parses JSON bodies; accept an already-parsed object or a raw string.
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
    const result = await createConcept({ body, visitorId, ip: getVisitorIp(req) });
    send(res, 200, result);
  } catch (e) {
    sendFriendlyError(res, e);
  }
}
