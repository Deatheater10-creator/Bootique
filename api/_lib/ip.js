// Visitor IP and local-request helpers.
//
// On Vercel the platform sets x-forwarded-for and x-real-ip itself, so they can be
// trusted there. On other hosts a client could forge them; that only matters for
// the per-IP limits, which are a second line of defence after the per-visitor ones.

const MAX_IP_LENGTH = 64;
export const UNKNOWN_IP = 'unknown';

function headerValue(req, name) {
  const h = req && req.headers;
  if (!h || typeof h !== 'object') return '';
  const v = h[name] ?? h[name.toLowerCase()];
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === 'string' ? s.trim() : '';
}

/**
 * Normalises an address for use inside a counter key: strips a port and IPv6
 * brackets, lowercases, replaces any character outside [a-z0-9.:-] and caps the
 * length. Empty or unusable input gives 'unknown'.
 */
export function normalizeIp(raw) {
  if (typeof raw !== 'string') return UNKNOWN_IP;
  let s = raw.trim().toLowerCase();
  if (s.startsWith('[')) {
    const end = s.indexOf(']');
    s = end > 0 ? s.slice(1, end) : s.slice(1);
  } else if (/^[^:]+:\d+$/.test(s)) {
    s = s.slice(0, s.lastIndexOf(':')); // IPv4 (or name) with a port
  }
  s = s.replace(/[^a-z0-9.:-]/g, '_').slice(0, MAX_IP_LENGTH);
  return s === '' ? UNKNOWN_IP : s;
}

function rawClientIp(req) {
  const xff = headerValue(req, 'x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0].trim();
    if (first) return first;
  }
  const real = headerValue(req, 'x-real-ip');
  if (real) return real;
  const sock = req && req.socket && req.socket.remoteAddress;
  return typeof sock === 'string' ? sock : '';
}

/** Client IP: first x-forwarded-for entry, else x-real-ip, else the socket, else 'unknown'. */
export function getVisitorIp(req) {
  return normalizeIp(rawClientIp(req));
}

const LOCAL_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function hostName(req) {
  const host = headerValue(req, 'host');
  if (!host) return '';
  const h = host.toLowerCase();
  if (h.startsWith('[')) {
    const end = h.indexOf(']');
    return end > 0 ? h.slice(1, end) : h;
  }
  return h.replace(/:\d+$/, '');
}

/**
 * True when the client IP is a loopback address or the Host header is
 * localhost / 127.0.0.1 (port stripped). On Vercel the Host header is the
 * deployment host, so deployed traffic is not treated as local.
 */
export function isLocalRequest(req) {
  const ip = getVisitorIp(req);
  if (LOCAL_IPS.has(ip)) return true;
  return LOCAL_HOSTS.has(hostName(req));
}
