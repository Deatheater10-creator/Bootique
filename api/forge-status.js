// GET /api/forge-status?taskId=... or ?balance=1. The logic is in _lib/forge-status-service.js.
import { getForgeStatus } from './_lib/forge-status-service.js';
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

function getQuery(req) {
  if (req && req.query && typeof req.query === 'object') return req.query;
  try {
    return Object.fromEntries(new URL(req.url || '/', 'http://localhost').searchParams);
  } catch {
    return {};
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const method = req && req.method ? String(req.method).toUpperCase() : 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      throw new FriendlyError(CODES.BAD_REQUEST, 'This door only opens with a GET.', 405);
    }
    send(res, 200, await getForgeStatus({ query: getQuery(req) }));
  } catch (e) {
    sendFriendlyError(res, e);
  }
}
