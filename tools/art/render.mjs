// Renders the store art with headless Chrome.
//   node tools/art/render.mjs scene     → tools/art/scene.png (game view without HUD)
//   node tools/art/render.mjs art       → app/store/poster_1920.jpg, app/store/feature_graphic.png, app/store/icon_*.png
//   node tools/art/render.mjs shots     → app/store/screenshot_*.png (from the app build)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STORE = path.join(ROOT, 'app', 'store');
fs.mkdirSync(STORE, { recursive: true });
const mode = process.argv[2];
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = 9100 + Math.floor(Math.random() * 300);
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(os.tmpdir(), 'dg-art-' + Date.now())}`,
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--allow-file-access-from-files', '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pend = new Map(); const errs = [];
for (let i = 0; i < 150 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const p = l.find(t => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch (e) {} if (!ws) await sleep(200); }
if (ws.readyState !== 1) await new Promise(r => ws.addEventListener('open', r, { once: true }));
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description); });
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); return r.result?.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result?.result?.value; };
const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const open = async url => { await send('Page.navigate', { url }); await sleep(600); for (let i = 0; i < 40; i++) { if (await ev('document.readyState') === 'complete') break; await sleep(150); } await ev('document.fonts.ready.then(() => 1)'); await sleep(300); };
const shot = async (file, format = 'png', transparent = false) => {
  await send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
  const r = await send('Page.captureScreenshot', { format, quality: format === 'jpeg' ? 88 : undefined });
  fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); console.log('wrote', path.relative(ROOT, file));
};
const startGame = async () => {
  for (let i = 0; i < 240; i++) { if (await ev(`!!document.querySelector('#loading-screen.is-ready')`) === true) break; await sleep(250); }
  await ev(`document.getElementById('ls-go').click()`); await sleep(500);
  await ev(`document.getElementById('btn-play').click()`); await sleep(2500);
};
const art = (f, q = '') => pathToFileURL(path.join(ROOT, 'tools', 'art', f)).href + q;

try {
  await send('Runtime.enable'); await send('Page.enable');
  if (mode === 'scene') {
    await size(1920, 1080);
    await open(pathToFileURL(path.join(ROOT, 'index.html')).href + '?vc-test');
    await startGame();
    await ev(`(() => { SoundFX.muted = true; document.body.querySelectorAll('*').forEach(e => e.style.visibility = 'hidden');
      document.getElementById('three-canvas').style.visibility = 'visible'; })()`);
    await sleep(1500);
    await shot(path.join(ROOT, 'tools', 'art', 'scene.png'));
  } else if (mode === 'art') {
    await size(1920, 1080); await open(art('poster.html')); await shot(path.join(STORE, 'poster_1920.jpg'), 'jpeg');
    await size(1024, 500); await open(art('poster.html')); await shot(path.join(STORE, 'feature_graphic.png'));
    await size(1024, 1024); await open(art('icon.html')); await shot(path.join(STORE, 'icon_1024.png'));
    await open(art('icon.html', '?fg=1')); await shot(path.join(STORE, 'icon_foreground.png'), 'png', true);
  } else if (mode === 'loading') {
    // small phone in landscape (e.g. 720p phone: 760×340 CSS px): is the start button visible without clicking?
    const [w, h] = (process.argv[3] || '760x340').split('x').map(Number);
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await open(pathToFileURL(path.join(ROOT, 'app', 'assets', 'game', 'index.html')).href + '?vc-test');
    for (let i = 0; i < 240; i++) { if (await ev(`!!document.querySelector('#loading-screen.is-ready')`) === true) break; await sleep(250); }
    await sleep(500);
    console.log('button:', JSON.stringify(await ev(`(() => { const r = document.getElementById('ls-go').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), screenH: innerHeight, visible: r.bottom <= innerHeight && r.top >= 0 && r.height > 0 }; })()`)));
    await shot(path.join(os.tmpdir(), 'dg-loading.png'));
  } else if (mode === 'onfoot') {
    // phone in landscape: start the game, get out of the car, check the joystick
    await send('Emulation.setDeviceMetricsOverride', { width: 891, height: 411, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await open(pathToFileURL(path.join(ROOT, 'app', 'assets', 'game', 'index.html')).href + '?vc-test');
    await startGame();
    await ev(`(() => { SoundFX.muted = true; if (player.inVehicle) toggleEnterExitVehicle(); })()`); await sleep(1500);
    console.log('joystick:', JSON.stringify(await ev(`(() => { const q = s => document.querySelector(s); const box = el => { if (!el) return null; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, vis: cs.visibility, op: cs.opacity }; };
      return { inVehicle: player.inVehicle, htmlClass: document.documentElement.className, touch: box(q('#touch-controls')), dpad: box(q('#dpad')), joy: box(q('.joy-base')), steer: box(q('#steer-pad')) }; })()`)));
    await shot(path.join(os.tmpdir(), 'dg-onfoot.png'));
  } else if (mode === 'touchtest') {
    // phone app: buy button next to Mama's shop, hold-to-rob with the touch E button, no PC buttons
    await send('Emulation.setDeviceMetricsOverride', { width: 891, height: 411, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await open(pathToFileURL(path.join(ROOT, 'app', 'assets', 'game', 'index.html')).href + '?vc-test');
    await startGame();
    const vis = id => `(() => { const e = document.getElementById('${id}'); if (!e) return 'missing'; const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).display !== 'none' ? 'visible' : 'hidden'; })()`;
    console.log('pc buttons:', JSON.stringify({ mouselock: await ev(vis('btn-mouselock')), touchToggle: await ev(vis('btn-touch-toggle')), isApp: await ev(`document.documentElement.classList.contains('is-app')`) }));
    await ev(`(() => { SoundFX.muted = true; if (player.inVehicle) toggleEnterExitVehicle(); const s = shops[0]; player.x = s.x; player.z = s.z + 3; player.cash = 5000; })()`); await sleep(1200);
    console.log('at Mama:', JSON.stringify({ buy: await ev(vis('t-buy')), label: await ev(`document.getElementById('t-buy').textContent`), prompt: await ev(`document.getElementById('interact-prompt').textContent.trim()`) }));
    await shot(path.join(os.tmpdir(), 'dg-touch-mama.png'));
    await ev(`(() => { const b = document.getElementById('t-buy'); b.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true })); })()`); await sleep(300);
    console.log('after tea: cash', await ev('player.cash'));
    // rob a normal shop by holding the touch E button
    const robIdx = await ev(`(() => { discoMission.stage = 3; const i = shops.findIndex((s, k) => k >= 2 && s.cooldown <= 0); const s = shops[i]; player.x = s.x; player.z = s.z + 3; return i; })()`);
    await sleep(800);
    const before = await ev('player.cash');
    await ev(`document.getElementById('t-interact').dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true }))`);
    for (let i = 0; i < 4; i++) { await sleep(800); console.log('  hold', JSON.stringify(await ev(`({ E: keys['KeyE'], robbing: player.robbingShop && player.robbingShop.name, t: player.robberyTimer, paused: isPaused, near: shops.map(s => Math.round(Math.hypot(player.x - s.x, player.z - s.z))), inV: player.inVehicle })`))); }
    await ev(`document.getElementById('t-interact').dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true }))`);
    console.log('rob shop', robIdx, ': cash', before, '→', await ev('player.cash'), 'wanted', await ev('player.wanted'));
  } else if (mode === 'mobile') {
    // phone in landscape (Pixel-like 915×412, touch) → start screen check
    await send('Emulation.setDeviceMetricsOverride', { width: 915, height: 412, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await open(pathToFileURL(path.join(ROOT, 'app', 'assets', 'game', 'index.html')).href + '?vc-test');
    for (let i = 0; i < 240; i++) { if (await ev(`!!document.querySelector('#loading-screen.is-ready')`) === true) break; await sleep(250); }
    await ev(`document.getElementById('ls-go').click()`); await sleep(1200);
    await shot(path.join(os.tmpdir(), 'dg-mobile-start.png'));
  } else if (mode === 'shots') {
    await size(1920, 1080);
    await open(pathToFileURL(path.join(ROOT, 'app', 'assets', 'game', 'index.html')).href + '?vc-test');
    await shot(path.join(STORE, 'screenshot_1_loading.png'));
    await startGame(); await ev('SoundFX.muted = true'); await sleep(1500);
    await shot(path.join(STORE, 'screenshot_2_drive.png'));
    await ev(`(() => { keys['KeyW'] = true; keys['ShiftLeft'] = true; })()`); await sleep(2500);
    await ev(`(() => { keys['KeyW'] = false; keys['ShiftLeft'] = false; })()`);
    await shot(path.join(STORE, 'screenshot_3_nitro.png'));
    await ev(`(() => { const b = document.getElementById('btn-story') || [...document.querySelectorAll('button')].find(b => b.textContent.includes('স্টোরি')); b && b.click(); })()`); await sleep(800);
    await shot(path.join(STORE, 'screenshot_4_story.png'));
  }
} finally { console.log('errors:', errs.join(' | ') || 'none'); ws.close(); proc.kill(); process.exit(0); }
