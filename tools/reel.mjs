// tools/reel.mjs — 录一段实机演示视频（网页录制 → 浏览器内转码成 mp4）
// 用法: node tools/reel.mjs [tag]
// 产物: .run/reel/<tag>.mp4（+ 同名 .webm 原始、<tag>-t*.png 校验帧）
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'reel';
const ROOT = path.resolve('tieguo');
const REEL = path.resolve('.run/reel');
const RAW = path.join(REEL, 'raw');
fs.mkdirSync(RAW, { recursive: true });
const W = 1180, H = 720;
const BITRATE = 2400000;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webm': 'video/webm', '.mp4': 'video/mp4' };
function serve(root, port) {
  const s = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const file = path.join(root, rel);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('x'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'accept-ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => s.listen(port, () => r(s)));
}
const sGame = await serve(ROOT, 8797);

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars',
    '--use-gl=angle', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({
  viewport: { width: W, height: H }, deviceScaleFactor: 1,
  recordVideo: { dir: RAW, size: { width: W, height: H } },
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
const wait = (ms) => page.waitForTimeout(ms);

// 只清一次存档（不 reload，不然录像开头会多出一段白屏）
await page.addInitScript(() => {
  try { if (!sessionStorage.getItem('clr')) { localStorage.clear(); sessionStorage.setItem('clr', '1'); } } catch (e) {}
});
await page.goto('http://localhost:8797/', { waitUntil: 'load' });
await wait(1200);

// ── 1. 首页 ───────────────────────────────────────────
await page.mouse.move(600, 380);
await wait(2000);

// ── 2. 出摊 ───────────────────────────────────────────
await page.click('#tutSkip').catch(() => {});
await wait(350);
await page.evaluate(() => window.Game.enterCookSandbox());
await wait(1800);
await page.evaluate(() => {
  const Wd = window.World, ST = Wd.ST;
  Wd.spawnCustomer(0, ST.queueZ - 1.6, 'normal');
  Wd.spawnCustomer(1, ST.queueZ - 2.8, 'regular');
  Wd.spawnCustomer(2, ST.queueZ - 3.6, 'picky');
});
await wait(2200);

// ── 3. 备菜：河粉 选料 → 切两刀 → 下锅 ─────────────────
await page.evaluate(() => window.Game.tapDish(2));
await wait(1200);
await page.evaluate(() => { const st = window.Game.prepState(); if (st) window.Game.prepPick(st.mat); });
await wait(1200);
await page.evaluate(() => window.Game.prepCut());
await wait(1000);
await page.evaluate(() => window.Game.prepCut());
await wait(1200);
await page.evaluate(() => { const b = document.getElementById('btnPrepOk'); if (b) b.click(); });
await wait(1500);

// ── 4. 下锅：中火 + 翻炒 + 出锅 ────────────────────────
await page.evaluate(() => window.Game.setHeat(1));
await wait(800);
for (let i = 0; i < 3; i++) { await page.evaluate(() => window.Game.toss()); await wait(800); }
await page.evaluate(() => { const D = window.Game.__D(); if (D && D.dish) { D.doneness = 86; D.burned01 = 0.06; } });
await wait(800);
await page.evaluate(() => window.Game.plate());
await wait(1900);

// ── 5. 第二单：铁锅炒饭（免备菜）──────────────────────
await page.evaluate(() => window.Game.tapDish(0));
await wait(1300);
await page.evaluate(() => window.Game.setHeat(2));
await wait(600);
for (let i = 0; i < 2; i++) { await page.evaluate(() => window.Game.stir()); await wait(700); }
await page.evaluate(() => { const D = window.Game.__D(); if (D && D.dish) { D.doneness = 88; D.burned01 = 0.05; } });
await wait(700);
await page.evaluate(() => window.Game.plate());
await wait(1500);

// ── 6. 夜街 ──────────────────────────────────────────
await page.evaluate(() => window.World.debugView([3.2, 1.9, -44], [2.0, 1.15, -66]));
await wait(2400);
await page.evaluate(() => window.World.debugView([2.4, 1.5, -50.5], [1.4, 0.9, -58]));
await wait(2200);

// ── 7. 收摊结算 ──────────────────────────────────────
await page.evaluate(() => window.Game.__settle('escape'));
await wait(3000);

// ── 8. 骑车 ──────────────────────────────────────────
await page.evaluate(() => window.Game.depart('store'));
await wait(5000);

const video = page.video();
await ctx.close();
const webm = await video.path();
const webmDst = path.join(REEL, `${TAG}.webm`);
fs.copyFileSync(webm, webmDst);
console.log('webm', webmDst, (fs.statSync(webmDst).size / 1e6).toFixed(2) + 'MB');

// ── 转码：<video> → canvas → captureStream → MediaRecorder(mp4/avc1) ──
const sReel = await serve(REEL, 8798);
const page2 = await browser.newPage({ viewport: { width: W, height: H } });
await page2.goto('http://localhost:8798/blank.html').catch(() => {});
const dur = await page2.evaluate(async (url) => {
  const v = document.createElement('video');
  v.src = url; v.muted = true; v.playsInline = true;
  await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error('load fail')); });
  return v.duration;
}, `http://localhost:8798/${TAG}.webm`);
console.log('时长', dur.toFixed(2) + 's');

const nparts = await page2.evaluate(async ({ url, w, h, br }) => {
  const v = document.createElement('video');
  v.src = url; v.muted = true; v.playsInline = true;
  await new Promise((r) => { v.onloadedmetadata = r; });
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d');
  const stream = cv.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: 'video/mp4;codecs=avc1.42E01E', videoBitsPerSecond: br });
  window.__parts = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) window.__parts.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  rec.start(1000);
  await v.play();
  const t0 = performance.now();
  await new Promise((done) => {
    const tick = () => {
      cx.drawImage(v, 0, 0, cv.width, cv.height);
      if (v.ended || performance.now() - t0 > (v.duration * 1000) + 800) return done();
      requestAnimationFrame(tick);
    };
    tick();
  });
  rec.stop();
  await stopped;
  return window.__parts.length;
}, { url: `http://localhost:8798/${TAG}.webm`, w: W, h: H, br: BITRATE });

const bufs = [];
for (let i = 0; i < nparts; i++) {
  const b64 = await page2.evaluate(async (i2) => {
    const b = window.__parts[i2];
    const u8 = new Uint8Array(await b.arrayBuffer());
    let s = '';
    for (let k = 0; k < u8.length; k += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(k, k + 0x8000));
    return btoa(s);
  }, i);
  bufs.push(Buffer.from(b64, 'base64'));
}
const mp4 = Buffer.concat(bufs);
const mp4Dst = path.join(REEL, `${TAG}.mp4`);
fs.writeFileSync(mp4Dst, mp4);
console.log('mp4', mp4Dst, (mp4.length / 1e6).toFixed(2) + 'MB', 'parts', nparts);

// ── 校验：从成片里抽 4 帧，确认时间轴对了 ─────────────
const dur2 = await page2.evaluate(async (url) => {
  const v = document.createElement('video');
  v.src = url; v.muted = true;
  await new Promise((r) => { v.onloadedmetadata = r; });
  window.__v = v;
  return v.duration;
}, `http://localhost:8798/${TAG}.mp4`);
for (const f of [0.08, 0.3, 0.55, 0.82]) {
  const b64 = await page2.evaluate(async ({ t, w, h }) => {
    const v = window.__v;
    await new Promise((r) => { v.onseeked = r; v.currentTime = Math.max(0, Math.min(v.duration - 0.1, t)); });
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(v, 0, 0, w, h);
    return cv.toDataURL('image/jpeg', 0.82).split(',')[1];
  }, { t: dur2 * f, w: W, h: H });
  const p = path.join(REEL, `${TAG}-t${Math.round(f * 100)}.png`);
  fs.writeFileSync(p, Buffer.from(b64, 'base64'));
  console.log('frame', p);
}

await browser.close();
sReel.close();
sGame.close();
fs.rmSync(RAW, { recursive: true, force: true });
