// shoot.mjs — Render the 4 ROVING FLAG GP screenshots via headless Chromium (CDP).
// Standard per PROTOCOL.md §11: file:// + --allow-file-access-from-files (no HTTP
// server — localhost is blocked by the LNA check), CDP over WebSocket (Node 24
// global WebSocket, no puppeteer), wait for window.__shotReady, capture JPEG.
// Each shot loads game/index.html?shot=<name>&seed=7, one frozen frame at a fixed
// time, so pixels are identical on every run.
//
// Usage: node work/shoot.mjs [shot-name ...]   (no args = all four shots)
// Output: screenshots/01-roving-flag.jpg, 02-start.jpg, 03-slipstream.jpg, 04-finish.jpg
// Chrome is launched and killed by this script; its PID is recorded in work/chrome.pid.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENTRY = join(HERE, '..');
const GAME = join(ENTRY, 'game', 'index.html');
const OUT = join(ENTRY, 'screenshots');
const POLICY = join(process.env.HOME, 'workspace', 'makefun', 'hatch-webgl-policy.txt');
const PROFILE = join('/tmp', `racing-chrome-profile-${process.pid}`);
const PID_FILE = join(HERE, 'chrome.pid');
const PORT = 9333;
const CDP = `http://127.0.0.1:${PORT}`;

const SHOTS = [
  { name: '01-roving-flag.jpg', query: '?shot=01-roving-flag&seed=7' },
  { name: '02-start.jpg', query: '?shot=02-start&seed=7' },
  { name: '03-slipstream.jpg', query: '?shot=03-slipstream&seed=7' },
  { name: '04-finish.jpg', query: '?shot=04-finish&seed=7' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForCdp(timeoutMs = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const res = await fetch(`${CDP}/json/version`);
      if (res.ok) return await res.json();
    } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error('CDP did not come up in 60 s');
}

async function main() {
  const wanted = process.argv.slice(2);
  const shots = wanted.length
    ? SHOTS.filter((s) => wanted.includes(s.name.replace('.jpg', '')) || wanted.includes(s.name))
    : SHOTS;
  if (shots.length === 0) {
    console.log('no matching shots; known:', SHOTS.map((s) => s.name).join(' '));
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });
  const policySha = createHash('sha256').update(readFileSync(POLICY)).digest('hex');

  const chrome = spawn(
    '/opt/meta-chromium/chrome',
    [
      '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests',
      '--allow-insecure-localhost', '--allow-file-access-from-files',
      `--hatch-webgl-allowed-domains-file=${POLICY}`,
      `--hatch-webgl-allowed-domains-sha256=${policySha}`,
      `--remote-debugging-port=${PORT}`, '--window-size=1280,720',
      `--user-data-dir=${PROFILE}`,
      'about:blank',
    ],
    { detached: true, stdio: 'ignore' },
  );
  writeFileSync(PID_FILE, String(chrome.pid));
  console.log('chrome pid', chrome.pid);
  chrome.unref();

  try {
    const ver = await waitForCdp();
    console.log('connected to', ver.Browser);
    const ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    };
    const send = (method, params = {}, sessionId) => new Promise((resolve) => {
      const i = ++id;
      pending.set(i, resolve);
      ws.send(JSON.stringify({ id: i, method, params, sessionId }));
    });
    const evalJs = async (sessionId, expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId);
      if (r.result?.exceptionDetails) return `EVAL-ERR: ${String(r.result.exceptionDetails.text || r.result.exceptionDetails.exception?.description || '').slice(0, 200)}`;
      return r.result?.result?.value;
    };

    const report = [];
    for (const shot of shots) {
      const url = `file://${GAME}${shot.query}`;
      const t = await send('Target.createTarget', { url });
      const targetId = t.result.targetId;
      const a = await send('Target.attachToTarget', { targetId, flatten: true });
      const sessionId = a.result.sessionId;
      console.log(`--- ${shot.name} (${shot.query})`);
      // Force the viewport to the canvas size so the capture is 1280x720.
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Page.enable', {}, sessionId);
      const t0 = Date.now();
      let ready = false;
      let lastErr = '';
      while (Date.now() - t0 < 60000) {
        const v = await evalJs(sessionId, 'window.__shotReady === true');
        if (v === true) { ready = true; break; }
        const e = await evalJs(sessionId, 'window.__shotErr || (window.__shotName ? "" : "")');
        if (typeof e === 'string' && e) lastErr = e;
        await sleep(500);
      }
      const shotName = await evalJs(sessionId, 'window.__shotName || null');
      console.log('ready:', ready, 'shotName:', shotName, 'err:', lastErr, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
      if (ready) {
        await evalJs(sessionId, `document.documentElement.style.cursor = 'none'`);
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1279, y: 719 }, sessionId);
        const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }, sessionId);
        if (!r.result?.data) {
          console.log(shot.name, 'CAPTURE FAILED', JSON.stringify(r).slice(0, 200));
          report.push({ name: shot.name, ok: false, error: 'capture failed' });
        } else {
          const buf = Buffer.from(r.result.data, 'base64');
          const isJpeg = buf.length > 2 && buf[0] === 0xff && buf[1] === 0xd8;
          writeFileSync(join(OUT, shot.name), buf);
          console.log(shot.name, buf.length, 'bytes', 'jpeg:', isJpeg);
          report.push({ name: shot.name, ok: true, bytes: buf.length, jpeg: isJpeg, shotName });
        }
      } else {
        report.push({ name: shot.name, ok: false, error: 'not ready', lastErr });
      }
      await send('Target.closeTarget', { targetId });
    }
    ws.close();
    console.log(JSON.stringify(report, null, 2));
    const failed = report.filter((r) => !r.ok);
    if (failed.length) process.exitCode = 1;
  } finally {
    try { process.kill(-chrome.pid, 'SIGTERM'); } catch { try { process.kill(chrome.pid, 'SIGTERM'); } catch { /* already gone */ } }
    await sleep(1000);
    try { rmSync(PROFILE, { recursive: true, force: true }); } catch { /* best effort */ }
  }
}

main().catch((err) => {
  console.error('shoot failed:', err);
  process.exit(1);
});
