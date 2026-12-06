// tools/reel-store.mjs — 商店用实机演示，严格 18 秒
// 用法: node tools/reel-store.mjs
// 产物: .run/store/demo.webm / demo.mp4
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const W = 1280, H = 720;
import http from 'node:http';
const ROOT = path.resolve('tieguo');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const srv = await new Promise((r) => {
  const s2 = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const f = path.join(ROOT, rel);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  s2.listen(8799, () => r(s2));
});
const URL_BASE = 'http://127.0.0.1:8799/';
const OUT = path.resolve('.run/store');
const RAW = path.join(OUT, 'rawvid');
fs.mkdirSync(RAW, { recursive: true });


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

await page.addInitScript(() => {
  try { if (!sessionStorage.getItem('clr')) { localStorage.clear(); sessionStorage.setItem('clr', '1'); } } catch (e) {}
});
const t0 = Date.now();
let markCustomer = 0;
const mark = (label) => { const t = (Date.now() - t0) / 1000; if (label === 'customer') markCustomer = t; console.log(`[${t.toFixed(1)}s] ${label}`); };

// ── 0.0–0.9 首页
await page.goto(URL_BASE, { waitUntil: 'load' });
await wait(900);
mark('home');

// ── 0.9–2.2 进摊位，顾客走过来
await page.click('#tutSkip').catch(() => {});
await page.evaluate(() => window.Game.enterCookSandbox());
await wait(500);
await page.evaluate(() => {
  // 沙盒巡检条涨得快，按住它，别让 18 秒里被逮住
  window.__clamp = setInterval(() => {
    const D = window.Game.__D();
    if (D && window.Game.S.phase === 'serve') D.patrol = Math.min(D.patrol, 6);
  }, 100);
  const Wd = window.World, ST = Wd.ST;
  Wd.spawnCustomer(0, ST.queueZ - 1.4, 'normal');
});
await wait(800);
mark('customer');

// ── 2.2–5.0 备菜：选河粉 → 切两刀（1→2→4→8 段）
await page.evaluate(() => window.Game.tapDish(2));
await wait(700);
await page.evaluate(() => { const st = window.Game.prepState(); if (st) window.Game.prepPick(st.mat); });
await wait(650);
await page.evaluate(() => window.Game.prepCut());
await wait(600);
await page.evaluate(() => window.Game.prepCut());
await wait(700);
mark('prep');

// ── 5.0–5.6 下锅
await page.evaluate(() => { const b = document.getElementById('btnPrepOk'); if (b) b.click(); });
await wait(600);

// ── 5.6–11.2 颠锅 + 撒料（核心玩法画面，够 10 秒以上）
await page.evaluate(() => window.Game.setHeat('mid'));
await wait(400);
for (let i = 0; i < 4; i++) { await page.evaluate(() => window.Game.toss()); await wait(650); }
await page.evaluate(() => { const c = document.getElementById('spiceChili') || document.querySelector('[data-spice="chili"]'); if (c) c.click(); });
await wait(1200);
mark('cooking');

// ── 11.2–13.4 出锅 → 交付 → 收钱
await page.evaluate(() => { const D = window.Game.__D(); if (D && D.dish) { D.doneness = 88; D.burned01 = 0.04; } });
await wait(500);
await page.evaluate(() => window.Game.plate());
await wait(2200);
mark('served');

// ── 13.4–16.6 第二单（炒饭免备菜）快炒出锅，展示节奏
await page.evaluate(() => window.Game.tapDish(0));
await wait(900);
await page.evaluate(() => window.Game.setHeat('high'));
await wait(400);
for (let i = 0; i < 2; i++) { await page.evaluate(() => window.Game.stir()); await wait(650); }
await page.evaluate(() => { const D = window.Game.__D(); if (D && D.dish) { D.doneness = 90; D.burned01 = 0.03; } });
await wait(400);
await page.evaluate(() => window.Game.plate());
await wait(1600);
mark('second');

// ── 16.6–18.0 夜街收尾
await page.evaluate(() => window.World.debugView([3.0, 1.7, -47], [2.0, 1.05, -60]));
await wait(1400);
mark('street');

await page.evaluate(() => clearInterval(window.__clamp));
const video = page.video();
await ctx.close();
const webm = await video.path();
const webmDst = path.join(OUT, 'demo.webm');
fs.copyFileSync(webm, webmDst);
await browser.close();
fs.rmSync(RAW, { recursive: true, force: true });

const FF = path.resolve('node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe');
const mp4 = path.join(OUT, 'demo.mp4');
try {
  execFileSync(FF, ['-y', '-i', webmDst, '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-crf', '20', '-preset', 'medium', '-r', '30', '-movflags', '+faststart', '-an',
    '-ss', String(Math.max(0, markCustomer - 0.4).toFixed(2)), '-t', '18', mp4], { stdio: ['ignore', 'pipe', 'pipe'] });
} catch (e) { console.log('ffmpeg failed:', String(e.stderr || e.message).slice(-600)); process.exit(1); }
console.log('mp4', mp4, (fs.statSync(mp4).size / 1e6).toFixed(2) + 'MB');
srv.close();
