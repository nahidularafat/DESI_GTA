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
  } else if (mode === 'webcheck') {
    // the web build in dist/: PC (keyboard + mouse) and phone (touch), full start → play
    const url = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href + '?vc-test';
    const vis = id => `(() => { const e = document.getElementById('${id}'); if (!e) return 'missing'; const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).display !== 'none' ? 'visible' : 'hidden'; })()`;
    for (const dev of [{ name: 'pc', w: 1366, h: 768, mobile: false }, { name: 'phone', w: 891, h: 411, mobile: true }]) {
      await send('Emulation.setDeviceMetricsOverride', { width: dev.w, height: dev.h, deviceScaleFactor: 1, mobile: dev.mobile });
      await send('Emulation.setTouchEmulationEnabled', { enabled: dev.mobile, maxTouchPoints: dev.mobile ? 5 : 0 });
      errs.length = 0;
      await open(url);
      const t0 = Date.now(); await startGame();
      const r = await ev(`(() => ({ loadSec: 0, started: gameStarted, title: document.querySelector('#start-card h1').textContent.trim(), op: (document.getElementById('start-op') || {}).textContent,
        song: audioSourceType, cars: vehicles.length, three: THREE.REVISION, isApp: document.documentElement.classList.contains('is-app'),
        help: document.getElementById('controls-help') ? document.getElementById('controls-help').textContent.slice(0, 60) : null }))()`);
      r.loadSec = Math.round((Date.now() - t0) / 1000);
      r.mouselock = await ev(vis('btn-mouselock')); r.touchPad = await ev(vis('touch-controls'));
      // drive with nitro for a moment
      await ev(`(() => { SoundFX.muted = true; keys['KeyW'] = true; keys['ShiftLeft'] = true; })()`); await sleep(2000);
      r.afterDrive = await ev(`(() => { keys['KeyW'] = false; keys['ShiftLeft'] = false; return { speedKmh: Math.round(Math.abs(player.vehicle.speed) * 3.4), nitro: Math.round(player.nitro), lock: player.nitroLock }; })()`);
      if (dev.mobile) {
        await ev(`(() => { if (player.inVehicle) toggleEnterExitVehicle(); const s = shops[0]; player.x = s.x; player.z = s.z + 3; })()`); await sleep(1200);
        r.joystick = await ev(`(() => { const e = document.querySelector('.joy-base'); return e && e.getBoundingClientRect().width > 0 ? 'visible' : 'hidden'; })()`);
        r.buyBtn = await ev(`document.getElementById('t-buy').textContent + ' / ' + (${vis('t-buy')})`);
      }
      r.errors = errs.slice();
      console.log(dev.name + ':', JSON.stringify(r));
      await shot(path.join(os.tmpdir(), `dg-web-${dev.name}.png`));
    }
  } else if (mode === 'lbtest') {
    // leaderboard flow on a phone-sized screen, with a fake Firestore (mock=1) or the real one (mock=0)
    const mock = process.argv[3] !== 'real';
    const failing = process.argv[3] === 'fail';   // database unreachable → score must be kept on the device
    await send('Emulation.setDeviceMetricsOverride', { width: 891, height: 411, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (mock) await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      const db = [{ name: 'রাজু', score: 250000, diff: 'hard', mission: 7 }, { name: 'Sakib', score: 90000, diff: 'medium', mission: 4 }, { name: 'মিম', score: 30000, diff: 'easy', mission: 2 }];
      const realFetch = window.fetch.bind(window); let n = 0;
      window.fetch = async (url, opt) => {
        if (String(url).includes('firestore.googleapis.com')) {
          if (${failing}) return new Response('{"error":{"code":403}}', { status: 403 });
          if (String(url).endsWith(':runQuery')) { const rows = db.slice().sort((a, b) => b.score - a.score).map(r => ({ document: { name: r.id || ('d' + r.name), fields: { name: { stringValue: r.name }, score: { integerValue: String(r.score) }, diff: { stringValue: r.diff }, mission: { integerValue: String(r.mission) } } } }));
            return new Response(JSON.stringify(rows), { status: 200 }); }
          const f = JSON.parse(opt.body).fields; const id = 'mine' + (++n);
          db.push({ id, name: f.name.stringValue, score: +f.score.integerValue, diff: f.diff.stringValue, mission: +f.mission.integerValue });
          window.__posted = f; return new Response(JSON.stringify({ name: id }), { status: 200 });
        }
        return realFetch(url, opt);
      };
    })();` });
    await open(pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href + '?vc-test');
    await startGame();
    const helpVisible = await ev(`(() => { const e = document.getElementById('controls-help'); return !!e && !e.classList.contains('hidden') && e.getBoundingClientRect().width > 0; })()`);
    console.log('mobile controls tip visible after start:', helpVisible, '| start best:', await ev(`document.getElementById('start-best').textContent`));
    await ev(`(() => { SoundFX.muted = true; player.cash = 120000; updateHUD(); player.cash = 60000; updateHUD(); })()`);
    const bills = [];
    for (let k = 1; k <= 6; k++) {
      const r = await ev(`(() => { isPaused = false; player.armor = 0; damagePlayer(9999);
        const m = document.getElementById('gameover-modal');
        const out = { title: document.getElementById('gameover-title').textContent, bill: document.getElementById('go-bill').textContent, form: !document.getElementById('go-lb').classList.contains('hidden'), final: !!m.dataset.final };
        if (!m.dataset.final) document.getElementById('btn-respawn').click();
        return out; })()`);
      bills.push(r); if (r.final) break;
    }
    console.log('deaths:', JSON.stringify(bills));
    console.log('score shown:', await ev(`document.getElementById('go-score').textContent`));
    await sleep(1800);
    console.log('submit button on screen:', await ev(`(() => { const r = document.getElementById('go-submit').getBoundingClientRect(); const b = document.getElementById('btn-respawn').getBoundingClientRect(); return { submitBottom: Math.round(r.bottom), restartBottom: Math.round(b.bottom), screenH: innerHeight }; })()`));
    await shot(path.join(os.tmpdir(), 'dg-lb-gameover.png'));
    await ev(`(() => { document.getElementById('go-name').value = 'আরাফ টেস্ট'; document.getElementById('go-submit').click(); })()`);
    await sleep(2500);
    console.log('status:', await ev(`document.getElementById('go-lb-status').textContent`), '| posted:', JSON.stringify(await ev('window.__posted || null')));
    console.log('board:', await ev(`document.getElementById('lb-you').textContent`), '|', await ev(`[...document.querySelectorAll('.lb-row')].map(r => r.textContent).join(' / ')`));
    await shot(path.join(os.tmpdir(), 'dg-lb-board.png'));
    console.log('pending (offline queue):', await ev(`localStorage.getItem('dg6_lb_pending')`), '| local best:', await ev(`Leaderboard.best()`));
  } else if (mode === 'tiptest') {
    // phone: the controls tip shows for ~1 s after PLAY, then hides
    await send('Emulation.setDeviceMetricsOverride', { width: 891, height: 411, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await open(pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href + '?vc-test');
    for (let i = 0; i < 240; i++) { if (await ev(`!!document.querySelector('#loading-screen.is-ready')`) === true) break; await sleep(250); }
    await ev(`document.getElementById('ls-go').click()`); await sleep(500);
    const samples = await ev(`new Promise(res => { document.getElementById('btn-play').click(); const t0 = performance.now(), out = [];
      const tick = () => { const e = document.getElementById('controls-help'); out.push([Math.round(performance.now() - t0), !!e && !e.classList.contains('hidden')]);
        if (performance.now() - t0 < 4000) setTimeout(tick, 250); else res(out); }; tick(); })`);
    const on = samples.filter(s => s[1]).map(s => s[0]);
    console.log('tip visible from', on[0], 'ms to', on[on.length - 1], 'ms after PLAY; visible at end:', samples[samples.length - 1][1]);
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
  } else if (mode === 'cmpstart') {
    // start screen + race lobby from the source page (Tailwind engine) and from dist (pre-built CSS), phone and PC
    for (const [w, h, mob] of [[891, 411, true], [1440, 900, false]]) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: mob });
      for (const [tag, file] of [['src', 'index.html'], ['dist', 'dist/index.html']]) {
        await open(pathToFileURL(path.join(ROOT, file)).href + '?vc-test');
        for (let i = 0; i < 240; i++) { if (await ev(`!!document.querySelector('#loading-screen.is-ready')`) === true) break; await sleep(250); }
        await shot(path.join(os.tmpdir(), `dg-cmp-${w}-${tag}-0load.png`));
        await ev(`document.getElementById('ls-go').click()`); await sleep(1500);
        await ev(`(() => { document.querySelectorAll('[data-online-wrap]').forEach(e => e.hidden = false); document.querySelectorAll('[data-online-count]').forEach(e => e.textContent = '২৭'); })()`);
        await shot(path.join(os.tmpdir(), `dg-cmp-${w}-${tag}-1start.png`));
        await ev(`document.getElementById('btn-race').click()`); await sleep(600);
        await shot(path.join(os.tmpdir(), `dg-cmp-${w}-${tag}-2lobby.png`));
        console.log(tag, w, JSON.stringify(await ev(`({ hidden: getComputedStyle(document.getElementById('hud')).display, sheet: [...document.styleSheets].length })`)));
      }
    }
  } else if (mode === 'adshot') {
    // save the code-drawn billboard ads as PNGs (after fonts load)
    await size(1280, 720);
    await open(pathToFileURL(path.join(ROOT, 'index.html')).href + '?vc-test');
    for (let i = 0; i < 240; i++) { if (await ev(`!!document.querySelector('#loading-screen.is-ready')`) === true) break; await sleep(250); }
    await ev('document.fonts.ready.then(() => { AdSystem.redrawBuiltins(); return 1; })');
    for (const k of ['ondrobit', 'barqix']) {
      const url = await ev(`AdSystem.entries.find(e => e.builtinKey === '${k}').canvas.toDataURL('image/png')`);
      const f = path.join(os.tmpdir(), `dg-ad-${k}.png`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', f);
    }
    console.log('ad entries:', JSON.stringify(await ev('AdSystem.entries.map(e => e.key)')));
  } else if (mode === 'raceeval') {
    // start a computer race on a phone screen and print the value of an expression (argv[3])
    await send('Emulation.setDeviceMetricsOverride', { width: 891, height: 411, deviceScaleFactor: 1, mobile: true });
    await open(pathToFileURL(path.join(ROOT, 'index.html')).href + '?vc-test');
    for (let i = 0; i < 240; i++) { if (await ev(`!!document.querySelector('#loading-screen.is-ready')`) === true) break; await sleep(250); }
    await ev(`document.getElementById('ls-go').click()`); await sleep(500);
    await ev(`(() => { SoundFX.muted = true; document.getElementById('btn-race').click(); document.getElementById('rl-ai').click(); })()`); await sleep(5500);
    console.log(JSON.stringify(await ev(process.argv[3]), null, 1));
    await shot(path.join(os.tmpdir(), 'dg-raceeval.png'));
  } else if (mode === 'racetest') {
    // ময়ূরী উদ্ধার রেস with a fake Realtime Database (never touches the real one).
    //   ai      → computer opponent, autopilot drives a whole race          offline → no server → falls back to computer
    //   host    → we wait in the queue, a bot joins and wins                join    → a bot is waiting, we join and win
    //   friend  → we open a room code, the bot joins with that code        add "pc" for a desktop screen
    const sub = process.argv[3] || 'ai', pc = process.argv.includes('pc'), file = process.argv.includes('app');
    if (pc) await size(1600, 900);
    else { await send('Emulation.setDeviceMetricsOverride', { width: 891, height: 411, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      const store = {}, listeners = [], DB = 'firebasedatabase.app';
      const norm = u => decodeURIComponent(new URL(u).pathname).replace(/\\.json$/, '').replace(/^\\//, '');
      const get = p => p.split('/').filter(Boolean).reduce((o, k) => (o == null || o[k] === undefined) ? null : o[k], store);
      const setP = (p, v) => { const ks = p.split('/').filter(Boolean); let o = store; for (let i = 0; i < ks.length - 1; i++) { if (!o[ks[i]] || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } if (v === null) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = v; };
      const sv = v => JSON.parse(JSON.stringify(v), (k, x) => (x && typeof x === 'object' && x['.sv']) ? Date.now() : x);
      // same rules as database.rules.json
      const allowed = (p, v) => { const ks = p.split('/'); if (ks[0] === 'online') return /^[0-9]{8,9}$/.test(ks[1] || '') && (v === null || typeof v === 'number'); if (ks[0] !== 'race') return false; if (ks[1] === 'queue') return /^[A-Z2-9]{4}$/.test(ks[2]);
        if (ks[1] !== 'rooms' || !/^[A-Z2-9]{4}$/.test(ks[2])) return false; const room = get('race/rooms/' + ks[2]);
        if (ks.length === 3) return !room || v === null; if (ks[3] === 'p2') return !!(room && room.p1) && !room.p2; if (ks[3] === 'win') return !!room && !!room.go && !room.win && (v === 'p1' || v === 'p2');
        if (ks[3] === 'go') return !!room && !!room.p2; return !!room && !!room.go && ['s1', 's2'].includes(ks[3]); };
      const notify = p => listeners.forEach(l => { if (p === l.path || p.startsWith(l.path + '/')) { const rel = p.slice(l.path.length) || '/'; const d = get(p); setTimeout(() => l.emit({ path: rel, data: d }), 40); }
        else if (l.path.startsWith(p + '/')) { const d = get(l.path); setTimeout(() => l.emit({ path: '/', data: d }), 40); } });
      const R = window.__rtdb = { store, get, setP, offline: false, log: [] };
      const realFetch = window.fetch.bind(window);
      window.fetch = async (url, opt = {}) => {
        if (!String(url).includes(DB)) return realFetch(url, opt);
        if (R.offline) throw new TypeError('Failed to fetch');
        const p = norm(url), m = (opt.method || 'GET').toUpperCase();
        await new Promise(r => setTimeout(r, 50));
        if (m === 'GET') return new Response(JSON.stringify(get(p)), { status: 200 });
        const raw = m === 'DELETE' ? null : JSON.parse(opt.body); const v = raw && raw['.sv'] && raw['.sv'].increment ? (get(p) || 0) + raw['.sv'].increment : (raw === null ? null : sv(raw));
        if (!allowed(p, v)) { R.log.push('DENY ' + m + ' ' + p); return new Response('{"error":"Permission denied"}', { status: 401 }); }
        if (!/\\/s[12]$/.test(p)) R.log.push(m + ' ' + p);
        setP(p, v); notify(p); return new Response(null, { status: 204 });
      };
      const RealES = window.EventSource;
      window.EventSource = function (url) {
        if (!String(url).includes(DB)) return new RealES(url);
        const h = {}, l = { path: norm(url), emit: d => { if (!l.closed) (h.put || []).forEach(f => f({ data: JSON.stringify(d) })); } };
        listeners.push(l); setTimeout(() => l.emit({ path: '/', data: get(l.path) }), 50);
        return { addEventListener: (t, f) => (h[t] = h[t] || []).push(f), close: () => { l.closed = true; listeners.splice(listeners.indexOf(l), 1); } };
      };
      // a second player living in the same page
      window.__bot = {
        put: (p, v) => window.fetch('https://x-default-rtdb.' + DB + '/' + p + '.json?print=silent', { method: 'PUT', body: JSON.stringify(v) }),
        run(code, key, speed) { const t0 = performance.now() + 3000; let won = false;
          this.iv = setInterval(() => { const t = (performance.now() - t0) / 1000; if (t < 0) return; const z = Math.min(5300, t * speed);
            this.q = (this.q || 0) + 1; this.put('race/rooms/' + code + '/' + key, { z, x: 2, v: speed, b: 0, q: this.q });
            if (z >= 5200 && !won) { won = true; this.put('race/rooms/' + code + '/win', key === 's1' ? 'p1' : 'p2').then(r => { window.__botWin = r.status; }); } }, 160); },
        host(speed) { setP('race/rooms/BBBB', { p1: { n: 'বট নায়ক', at: Date.now() }, seed: 777, kind: 'random' }); setP('race/queue/BBBB', { at: Date.now() });
          const es = new EventSource('https://x-default-rtdb.' + DB + '/race/rooms/BBBB.json'); let go = false;
          es.addEventListener('put', () => { const r = get('race/rooms/BBBB'); if (r && r.p2 && !go) { go = true; this.put('race/rooms/BBBB/go', true); this.run('BBBB', 's1', speed); } }); },
        async join(code, speed) { const r = await this.put('race/rooms/' + code + '/p2', { n: 'বট নায়ক', at: Date.now() }); window.__botJoin = r.status;
          const wait = setInterval(() => { const room = get('race/rooms/' + code); if (room && room.go) { clearInterval(wait); this.run(code, 's2', speed); } }, 100); }
      };
    })();` });
    const url = file ? pathToFileURL(path.join(ROOT, 'app', 'assets', 'game', 'index.html')).href : pathToFileURL(path.join(ROOT, process.argv.includes('dist') ? 'dist/index.html' : 'index.html')).href;
    await open(url + '?vc-test' + (sub === 'invite' ? '&room=K7QM' : ''));
    await ev(`window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; try { delete Navigator.prototype.share; } catch (e) {}`);
    for (let i = 0; i < 240; i++) { if (await ev(`!!document.querySelector('#loading-screen.is-ready')`) === true) break; await sleep(250); }
    await ev(`document.getElementById('ls-go').click()`); await sleep(800);
    await ev('SoundFX.muted = true');
    const tag = `race-${sub}${pc ? '-pc' : ''}`;
    await shot(path.join(os.tmpdir(), `dg-${tag}-0start.png`));
    if (sub !== 'invite') await ev(`document.getElementById('btn-race').click()`); await sleep(500);
    if (sub !== 'invite') await ev(`document.getElementById('rl-name').value = 'আরাফ'`);
    await shot(path.join(os.tmpdir(), `dg-${tag}-1lobby.png`));
    const state = () => ev(`({ active: RaceMode.active, phase: RaceMode.phase, op: RaceMode.opName, tag: document.getElementById('rc-optag').textContent, online: RaceMode.online && { code: RaceMode.online.code, role: RaceMode.online.role, dropped: !!RaceMode.online.dropped },
      me: RaceMode.me && Math.round(RaceMode.me.z), opz: RaceMode.op && Math.round(RaceMode.op.z), T: Math.round(RaceMode.T), status: document.getElementById('rl-status').textContent.trim().slice(0, 90) })`);
    if (sub === 'offline') { await ev('__rtdb.offline = true'); await ev(`document.getElementById('rl-random').click()`); await sleep(600); console.log('offline status:', JSON.stringify(await state())); await sleep(2200); }
    else if (sub === 'host') { await ev(`document.getElementById('rl-random').click()`); await sleep(1500); console.log('waiting:', JSON.stringify(await state()), JSON.stringify(await ev('__rtdb.store'))); await ev(`__bot.join(Object.keys(__rtdb.get('race/queue') || {})[0], 2000)`); await sleep(1500); }
    else if (sub === 'drop') { await ev(`document.getElementById('rl-random').click()`); await sleep(1500); await ev(`__bot.join(Object.keys(__rtdb.get('race/queue') || {})[0], 30)`);
      await sleep(6000); await ev('clearInterval(__bot.iv)'); console.log('bot stopped sending:', JSON.stringify(await state())); await sleep(9000); console.log('9 s later:', JSON.stringify(await state())); }
    else if (sub === 'join') { await ev('__bot.host(12)'); await ev(`document.getElementById('rl-random').click()`); await sleep(2500); }
    else if (sub === 'invite') { await sleep(1500); console.log('invite lobby:', JSON.stringify(await ev(`({ open: !document.getElementById('race-lobby').classList.contains('hidden'), code: document.getElementById('rl-code').value, status: document.getElementById('rl-status').textContent.trim(), online: document.querySelector('[data-online-count]').textContent })`)));
      await shot(path.join(os.tmpdir(), `dg-${tag}-2invite.png`)); console.log("errors:", errs.join(" | ") || "none"); ws.close(); proc.kill(); process.exit(0); }
    else if (sub === 'friend') { await ev(`document.getElementById('rl-create').click()`); await sleep(1200); const code = await ev(`document.querySelector('.rl-codebig') && document.querySelector('.rl-codebig').textContent`);
      await ev(`document.getElementById('rl-share').click()`); console.log('share link:', JSON.stringify(await ev('window.__opened')));
      console.log('room code:', code); await shot(path.join(os.tmpdir(), `dg-${tag}-2code.png`)); await ev(`__bot.join('${code}', 12)`); await sleep(1500); }
    else if (sub === 'timeout') { await ev(`document.getElementById('rl-random').click()`); for (let i = 0; i < 5; i++) { await sleep(5000); console.log('  t+' + (i + 1) * 5 + 's', JSON.stringify(await state())); } }
    else { await ev(`document.getElementById('rl-ai').click()`); await sleep(1200); }
    console.log('after match:', JSON.stringify(await state()));
    await shot(path.join(os.tmpdir(), `dg-${tag}-3count.png`));
    await sleep(4200);
    await ev(`(() => { keys['ArrowLeft'] = true; setTimeout(() => keys['ArrowLeft'] = false, 500); })()`);
    await sleep(1800);
    await shot(path.join(os.tmpdir(), `dg-${tag}-4race.png`));
    console.log('racing:', JSON.stringify(await state()));
    // fast-forward: the autopilot drives, rendering is skipped, chunks keep the page responsive
    await ev(`(() => { RaceMode.autopilot = true; window.__hits = []; const msg = RaceMode.msg.bind(RaceMode); RaceMode.msg = (t, ms) => { window.__hits.push(t.slice(0, 14)); msg(t, ms); }; })()`);
    let shotMid = false;
    for (let c = 0; c < 80; c++) {
      const st = await ev(`(() => { const rr = renderer.render; renderer.render = () => {}; for (let i = 0; i < 120 && RaceMode.phase !== 'end' && RaceMode.active; i++) RaceMode.frame(0.05); renderer.render = rr; return RaceMode.phase; })()`);
      if (!shotMid && await ev('RaceMode.me.z') > 2500) { shotMid = true; await sleep(300); await shot(path.join(os.tmpdir(), `dg-${tag}-5mid.png`)); }
      if (st === 'end' || st === 'idle') break;
      await sleep(60);
    }
    const hits = await ev('window.__hits');
    const counts = {}; hits.forEach(h => { counts[h] = (counts[h] || 0) + 1; });
    console.log('finished:', JSON.stringify(await state()), 'race seconds:', await ev('Math.round(RaceMode.finishTime)'), 'won:', await ev('RaceMode.won'));
    console.log('events:', JSON.stringify(counts));
    await sleep(1800);
    await shot(path.join(os.tmpdir(), `dg-${tag}-6ending.png`));
    await sleep(3000);
    console.log('result:', await ev(`document.getElementById('rr-title').textContent + ' | ' + document.getElementById('rr-sub').textContent + ' | ' + document.getElementById('rr-time').textContent + ' | ' + document.getElementById('rr-stats').textContent`));
    await shot(path.join(os.tmpdir(), `dg-${tag}-7result.png`));
    console.log('db log:', JSON.stringify(await ev('__rtdb.log')), '| bot win write:', await ev('window.__botWin || null'), '| store:', JSON.stringify(await ev('__rtdb.store')));
    await ev(`document.getElementById('rr-menu').click()`); await sleep(500);
    console.log('back at menu:', await ev(`!document.getElementById('start-screen').classList.contains('hidden') && !RaceMode.active`));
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
