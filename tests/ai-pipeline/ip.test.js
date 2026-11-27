import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getVisitorIp, isLocalRequest, normalizeIp } from '../../api/_lib/ip.js';

const req = (headers = {}, remoteAddress) => ({ headers, socket: remoteAddress ? { remoteAddress } : undefined });

test('getVisitorIp prefers the first x-forwarded-for entry', () => {
  assert.equal(getVisitorIp(req({ 'x-forwarded-for': ' 203.0.113.5 , 10.0.0.1', 'x-real-ip': '9.9.9.9' })), '203.0.113.5');
});

test('getVisitorIp falls back to x-real-ip, then the socket, then unknown', () => {
  assert.equal(getVisitorIp(req({ 'x-real-ip': '198.51.100.7' })), '198.51.100.7');
  assert.equal(getVisitorIp(req({}, '192.0.2.9')), '192.0.2.9');
  assert.equal(getVisitorIp(req({})), 'unknown');
  assert.equal(getVisitorIp({}), 'unknown');
});

test('normalizeIp strips ports and brackets, lowercases and removes odd characters', () => {
  assert.equal(normalizeIp('1.2.3.4:5678'), '1.2.3.4');
  assert.equal(normalizeIp('[2001:DB8::1]:443'), '2001:db8::1');
  assert.equal(normalizeIp('a:b*c/d'), 'a:b_c_d');
  assert.equal(normalizeIp('x'.repeat(500)).length, 64);
  assert.equal(normalizeIp(''), 'unknown');
});

test('isLocalRequest is true for each local client IP form', () => {
  for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
    assert.equal(isLocalRequest(req({ 'x-forwarded-for': ip, host: 'app.example.com' })), true, ip);
  }
  assert.equal(isLocalRequest(req({}, '::1')), true);
});

test('isLocalRequest is true for localhost hosts with the port stripped', () => {
  assert.equal(isLocalRequest(req({ host: 'localhost:3000', 'x-forwarded-for': '203.0.113.5' })), true);
  assert.equal(isLocalRequest(req({ host: 'localhost' })), true);
  assert.equal(isLocalRequest(req({ host: '127.0.0.1:5173' })), true);
  assert.equal(isLocalRequest(req({ host: '[::1]:3000' })), true);
});

test('isLocalRequest is false for a remote caller', () => {
  assert.equal(isLocalRequest(req({ host: 'boutique.example.com', 'x-forwarded-for': '203.0.113.5' })), false);
  assert.equal(isLocalRequest(req({})), false);
});
