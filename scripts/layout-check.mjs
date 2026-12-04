// Layout check (task 18.5). Builds the site, serves it with `vite preview`, drives the Edge or
// Chrome already installed on this machine through the DevTools protocol (no new dependency) and
// checks Home, Create (path chooser and wish steps) and Wardrobe at 1366x768 and 1920x1080.
//   (a) no horizontal overflow  (b) nothing hidden behind another layer  (c) no inner scrolling,
//   and pinned text fits below the navbar. Screenshots go to layout-check-output/ (git-ignored).
// Mock mode: no wish is submitted and no /api call is made (vite preview has no /api).
import { spawn, execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { collectLayout, judgeState, countIgnored } from './layout-check-lib.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'layout-check-output');
const VIEWPORTS = [{ w: 1366, h: 768 }, { w: 1920, h: 1080 }];
const BROWSERS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((res, rej) => {
    const s = createServer();
    s.once('error', rej);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); });
  });
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  try { execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { try { child.kill(); } catch { /* gone */ } }
}

/** Minimal DevTools protocol client over Node's built-in WebSocket. */
async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('websocket failed')); });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(`${msg.error.message}`)) : res(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    pending.set(n, { res, rej });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  return { send, close: () => ws.close() };
}

async function main() {
  const browserPath = process.env.BROWSER_PATH || BROWSERS.find((p) => existsSync(p));
  if (!browserPath) throw new Error('No Edge or Chrome found. Set BROWSER_PATH.');
  console.log(`Browser: ${browserPath}`);

  console.log('Building the site...');
  execSync('npm run build', { cwd: ROOT, stdio: 'ignore' });

  const sitePort = await freePort();
  const debugPort = await freePort();
  const profile = mkdtempSync(join(tmpdir(), 'layout-check-'));
  let server = null;
  let browser = null;
  let cdp = null;
  const rows = [];
  const allDetails = [];
  const ignoredTotals = {};

  try {
    server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(sitePort), '--strictPort'],
      { cwd: ROOT, shell: true, stdio: 'ignore' });
    const base = `http://127.0.0.1:${sitePort}`;
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(base)).ok) break; } catch { /* not up yet */ }
      await sleep(500);
      if (i === 59) throw new Error('vite preview did not start');
    }

    browser = spawn(browserPath, [
      '--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`,
      '--window-size=1920,1080', '--no-first-run', '--no-default-browser-check', '--disable-gpu',
      '--hide-scrollbars=false', 'about:blank',
    ], { stdio: 'ignore' });
    let wsUrl = '';
    for (let i = 0; i < 60 && !wsUrl; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
        wsUrl = list.find((x) => x.type === 'page')?.webSocketDebuggerUrl || '';
      } catch { /* not up yet */ }
      if (!wsUrl) await sleep(500);
    }
    if (!wsUrl) throw new Error('browser did not start');
    cdp = await connect(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const evaluate = async (expression) => {
      const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'evaluate failed');
      return r.result.value;
    };
    const waitFor = async (expression, ms = 15000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        try { if (await evaluate(expression)) return true; } catch { /* page still loading */ }
        await sleep(150);
      }
      throw new Error(`timeout waiting for: ${expression}`);
    };
    const click = (sel) => evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const scrollTo = (y) => evaluate(`window.scrollTo(0, ${Math.round(y)})`);
    const frames = (n = 2) => evaluate(`new Promise((r) => { let n = ${n}; const f = () => (--n <= 0 ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);

    let vp = VIEWPORTS[0];
    const setViewport = async (v) => {
      vp = v;
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: v.w, height: v.h, deviceScaleFactor: 1, mobile: false,
      });
    };
    const open = async (hash) => {
      await cdp.send('Page.navigate', { url: 'about:blank' });
      await sleep(150);
      await cdp.send('Page.navigate', { url: `${base}/${hash}` });
      await waitFor(`document.readyState === 'complete' && !!document.querySelector('.page')`);
      await sleep(400);
    };

    async function check(name, { scope = '', fit = '', note = '' } = {}) {
      await frames(2);
      const m = await evaluate(`(${collectLayout.toString()})(${JSON.stringify({ scopeSel: scope, fitSel: fit })})`);
      const j = judgeState(m);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      mkdirSync(OUT, { recursive: true });
      const file = `${vp.w}x${vp.h}-${name}.png`;
      writeFileSync(join(OUT, file), Buffer.from(shot.data, 'base64'));
      for (const [k, v] of Object.entries(countIgnored(j.ignored))) ignoredTotals[k] = (ignoredTotals[k] || 0) + v;
      rows.push({ vp: `${vp.w}x${vp.h}`, state: name, a: j.a, b: j.b, c: j.c, page: m.pageScrollable ? 'scrolls' : 'one screen', note });
      for (const line of j.details) allDetails.push(`${vp.w}x${vp.h} ${name}: ${line}`);
    }

    for (const v of VIEWPORTS) {
      await setViewport(v);

      // Home: hero, then the Gate and How it works at several scroll positions.
      await open('#/');
      await waitFor(`!!document.querySelector('.bt-hero') && !!document.querySelector('.gate') && !!document.querySelector('.how')`);
      await sleep(1500);
      await check('home-hero', { fit: '.bt-hero' });

      const section = (sel) => evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
        return { top: r.top + scrollY, h: r.height }; })()`);
      for (const [sel, name, stops] of [
        ['.gate', 'home-gate', [0, 0.12, 0.28, 0.38, 0.5, 0.62, 0.75, 0.88, 1]],
        ['.how', 'home-how', [0.02, 0.1, 0.3, 0.5, 0.7, 0.9, 0.99]],
      ]) {
        for (const f of stops) {
          const s = await section(sel);
          await scrollTo(s.top + f * (s.h - v.h));
          await sleep(1300); // scrub smoothing is 0.6 s
          await frames(2);
          await check(`${name}-${String(Math.round(f * 100)).padStart(3, '0')}`, { fit: sel });
        }
      }
      await scrollTo(99999);
      await sleep(900);
      await check('home-footer', { fit: '.bt-home-footer', scope: '.bt-home-footer' });

      // Create: path chooser, then both wish steps (nothing is submitted).
      await open('#/create');
      await waitFor(`!!document.querySelector('.overlay .path-choice-tailor')`);
      await sleep(500);
      await check('create-chooser', { scope: '.overlay' });

      await click('.path-choice-tailor');
      await waitFor(`!!document.querySelector('.tailor-skip')`);
      await sleep(600);
      await check('create-tailor-scene', { note: 'establishing scene' });
      await click('.tailor-skip');
      await waitFor(`!!document.querySelector('.wish-form textarea')`);
      await sleep(900);
      await check('create-tailor-wish');

      await open('#/create');
      await waitFor(`!!document.querySelector('.overlay .path-choice-scientist')`);
      await click('.path-choice-scientist');
      await waitFor(`!!document.querySelector('.scientist-skip')`);
      await click('.scientist-skip');
      await waitFor(`!!document.querySelector('.wish-form textarea')`);
      await sleep(900);
      await check('create-scientist-wish');

      // Wardrobe: front (after the dust clears), then the Display_Case behind the knob.
      await open('#/wardrobe');
      await waitFor(`!!document.querySelector('.wardrobe-knob')`);
      await sleep(5500);
      await check('wardrobe-front', { scope: '.wardrobe-board__front' });
      await click('.wardrobe-knob');
      await waitFor(`!!document.querySelector('.display-case .niche')`);
      await sleep(3000);
      await check('wardrobe-case', { scope: '.display-case' });
    }
  } finally {
    try { cdp?.send('Browser.close').catch(() => {}); } catch { /* ignore */ }
    try { cdp?.close(); } catch { /* ignore */ }
    await sleep(500);
    killTree(browser);
    killTree(server);
    await sleep(800);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) {
      console.log(`(could not remove temp profile ${profile}: ${e.code})`);
    }
  }

  const mark = (ok) => (ok ? 'pass' : 'FAIL');
  console.log('\nviewport   state                     (a) overflow  (b) hidden  (c) scroll/fit  page');
  for (const r of rows) {
    console.log(`${r.vp.padEnd(10)} ${r.state.padEnd(25)} ${mark(r.a).padEnd(13)} ${mark(r.b).padEnd(11)} ${mark(r.c).padEnd(15)} ${r.page}`);
  }
  if (allDetails.length) {
    console.log('\nProblems:');
    for (const d of allDetails) console.log(`  ${d}`);
  }
  console.log('\nIgnored for (a) (outside the window but intentional):');
  for (const [k, v] of Object.entries(ignoredTotals)) console.log(`  ${v} x ${k}`);
  if (!Object.keys(ignoredTotals).length) console.log('  none');
  writeFileSync(join(OUT, 'report.json'), JSON.stringify({ rows, problems: allDetails, ignored: ignoredTotals }, null, 2));
  const failed = rows.filter((r) => !(r.a && r.b && r.c)).length;
  console.log(`\n${rows.length - failed}/${rows.length} states pass. Screenshots: layout-check-output/`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e.message); process.exitCode = 2; });
