import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDom } from '../helpers/dom.mjs';
import { createHomePage } from '../../src/pages/home.js';

let env;
beforeEach(() => {
  env = setupDom();
  const proto = env.window.HTMLMediaElement.prototype;
  proto.play = () => Promise.reject(new Error('refused'));
  proto.pause = () => {};
  proto.load = () => {};
});
afterEach(() => env.teardown());

test('hero video CSS uses contain and max-height 70vh, not cover', () => {
  const css = readFileSync('src/styles/home-hero.css', 'utf8');
  const rule = css.match(/\.bt-hero-video\s*\{([^}]*)\}/)[1];
  assert.match(rule, /object-fit:\s*contain/);
  assert.match(rule, /max-height:\s*70vh/);
  assert.doesNotMatch(rule, /cover/);
});

test('exactly one <footer> after mounting Home in the page shell', () => {
  document.body.innerHTML = '<header id="site-header"></header><main id="main-content"></main>';
  const page = createHomePage();
  document.getElementById('main-content').append(page);
  assert.equal(document.querySelectorAll('footer').length, 1);
  assert.ok(document.querySelector('footer.bt-home-footer'));
  page.dispose();
});

test('legacy footer is gone from index.html and main.js', () => {
  assert.doesNotMatch(readFileSync('index.html', 'utf8'), /<footer/i);
  const main = readFileSync('src/main.js', 'utf8');
  assert.doesNotMatch(main, /_buildFooter|site-footer/);
});
