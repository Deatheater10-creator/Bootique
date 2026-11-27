// GET /api/health: Mock_Mode and store kind, with more detail for local callers.
import { buildHealth } from './_lib/health.js';
import { isLocalRequest } from './_lib/ip.js';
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

export default async function handler(req, res) {
  try {
    const method = req && req.method ? String(req.method).toUpperCase() : 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      throw new FriendlyError(CODES.BAD_REQUEST, 'This door only opens with a GET.', 405);
    }
    send(res, 200, buildHealth({ local: isLocalRequest(req) }));
  } catch (e) {
    sendFriendlyError(res, e);
  }
}
