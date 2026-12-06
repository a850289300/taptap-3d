// tools/scenes-shot.mjs — 各场景实机截图（首页 / 出摊 / 摆摊炒菜 / 夜街 / 骑车）
// 用法: node tools/scenes-shot.mjs <tag>
// 产物: .run/scene/<tag>-{home,cook,crowd,street,ride}.png
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'now';
const ROOT = path.resolve('tieguo');
const OUT = path.resolve('.run/scene');
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('nope'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8796, r));
const URL_BASE = 'http://localhost:8796/';

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars',
    '--use-gl=angle', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('[tex]')) console.log('CONSOLE', m.text()); });

await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(2600);

const shot = async (name) => {
  const file = path.join(OUT, `${TAG}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('shot', file);
};

// 1) 首页（不点跳过教程，直接拍标题页）
await shot('home');

// 2) 摆摊炒菜台面视角
await page.click('#tutSkip').catch(() => {});
await page.waitForTimeout(300);
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(3200);
await page.evaluate(() => {
  const W = window.World, ST = W.ST;
  W.spawnCustomer(0, ST.queueZ - 1.6, 'normal');
  W.spawnCustomer(1, ST.queueZ - 2.8, 'regular');
  W.spawnCustomer(2, ST.queueZ - 3.6, 'picky');
});
await page.waitForTimeout(2600);
await shot('cook');

// 2.5) 近景：摊前顾客 + 摊位贴图（必须还在炒菜沙箱里，顾客才存在）
const pos = await page.evaluate(() => {
  const W = window.World, c = W.customerSlot(1), p = c.position;
  window.World.debugView([p.x - 2.9, 1.55, p.z + 1.1], [p.x, 0.95, p.z]);
  return { x: +p.x.toFixed(2), z: +p.z.toFixed(2) };
});
console.log('顾客位', pos);
await page.waitForTimeout(800);
await shot('crowd');

// 3) 夜街（背景摊位 + 卷帘门 + 路面）——还在同一张街道场景里，只挪调试机位
await page.evaluate(() => window.World.debugView([3.2, 1.9, -44], [2.0, 1.15, -66]));
await page.waitForTimeout(900);
await shot('street');

// 4) 设置页（单独拍；拍完必须 setBack 关掉，否则后面几步全被弹窗盖住）
await page.evaluate(() => window.Game.enterHome && window.Game.enterHome());
await page.waitForTimeout(900);
await page.evaluate(() => { const b = document.getElementById('btnSet'); if (b) b.click(); });
await page.waitForTimeout(700);
console.log('bubBtn:', await page.evaluate(() => { const b = document.getElementById('bubBtn'); return b ? b.textContent + '/' + (b.dataset.bub || '') : 'MISSING'; }));
await shot('set');
await page.evaluate(() => { const b = document.getElementById('setBack'); if (b) b.click(); });
await page.waitForTimeout(600);

// 5) 骑车出摊
await page.evaluate(() => window.Game.depart('store'));
await page.waitForTimeout(2800);
await shot('ride');

await browser.close();
server.close();
