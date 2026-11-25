// Test helper for the AI pipeline: import in every tests/ai-pipeline/*.test.js.
// Any fetch / http(s).request / http(s).get to a host other than localhost throws an
// error that names the host, so a test can never reach a real service by accident.

import http from 'node:http';
import https from 'node:https';

const ALLOWED_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function cleanHost(host) {
  return String(host || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/:\d+$/, '');
}

/** Best-effort host name from a URL string, URL, Request, or http options object. */
export function hostOf(input) {
  if (input == null) return '';
  if (typeof input === 'string') {
    try {
      return new URL(input).hostname.replace(/^\[|\]$/g, '').toLowerCase();
    } catch {
      return cleanHost(input);
    }
  }
  if (input instanceof URL) return input.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (typeof input.url === 'string') return hostOf(input.url); // fetch Request
  if (input.hostname || input.host) return cleanHost(input.hostname || input.host);
  return '';
}

/** Throws a clear error naming the host unless it is a local one. */
export function assertHostAllowed(host) {
  if (ALLOWED_HOSTS.has(host)) return;
  throw new Error(
    `Network blocked in tests: attempted call to "${host || 'unknown host'}". ` +
      'Tests must run in mock mode and never reach a real service.',
  );
}

/** Wraps a fetch-like function; the guard error is returned as a rejected promise. */
export function guardFetch(original) {
  return function guardedFetch(input, init) {
    try {
      assertHostAllowed(hostOf(input));
    } catch (e) {
      return Promise.reject(e);
    }
    return original(input, init);
  };
}

/** Wraps an http(s).request / get style function; the guard error is thrown synchronously. */
export function guardRequest(original) {
  return function guardedRequest(...args) {
    const first = args[0];
    let host = hostOf(first);
    // request(url, options): options may supply the host when the first arg is not a URL
    if (!host && args[1] && typeof args[1] === 'object') host = hostOf(args[1]);
    // request(options) without host defaults to localhost in Node
    if (!host && first && typeof first === 'object' && !(first instanceof URL)) host = 'localhost';
    assertHostAllowed(host);
    return original.apply(this, args);
  };
}

if (typeof globalThis.fetch === 'function' && !globalThis.fetch.__noNetworkGuard) {
  globalThis.fetch = Object.assign(guardFetch(globalThis.fetch), { __noNetworkGuard: true });
}

for (const mod of [http, https]) {
  for (const fn of ['request', 'get']) {
    if (!mod[fn].__noNetworkGuard) {
      mod[fn] = Object.assign(guardRequest(mod[fn]), { __noNetworkGuard: true });
    }
  }
}
