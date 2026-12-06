// tools/figure-shot.mjs — 立绘纸片人实机截图（本地起静态服务 + playwright 截屏）
// 用法: node tools/figure-shot.mjs [tag]
// 产物: .run/figure/<tag>-serve.png / -crowd.png
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'now';
const ROOT = path.resolve('tieguo');
const OUT = path.resolve('.run/figure');
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('nope'); return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8795, r));
const URL_BASE = 'http://localhost:8795/';

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars',
    '--use-gl=angle', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });

await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(1200);
await page.click('#tutSkip').catch(() => {});
await page.waitForTimeout(250);

// 进炒菜实操（摆摊视角，锅 + 摊位都在）
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(2600);

// 把三个顾客位坐满，三种身份各来一个，好看清纸片人 + 头顶标识
const info = await page.evaluate(() => {
  const W = window.World;
  const ST = W.ST;
  const out = { ST: ST, figs: Object.keys(window.FIGURES || {}), sprites: 0 };
  W.spawnCustomer(0, ST.queueZ - 1.6, 'normal');
  W.spawnCustomer(1, ST.queueZ - 2.8, 'regular');
  W.spawnCustomer(2, ST.queueZ - 3.6, 'picky');
  // 统计一下场景里有多少 Sprite
  const walk = (o) => { if (o.isSprite) out.sprites++; (o.children || []).forEach(walk); };
  if (W.scene()) walk(W.scene());
  return out;
});
console.log('scene fig 数', info.figs.length, '| Sprite 节点', info.sprites);

await page.waitForTimeout(2600);   // 等顾客走到位、立绘贴图解码
const shot = async (name) => {
  const file = path.join(OUT, `${TAG}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('shot', file);
};
await shot('serve');

// 近景：把相机推到 1 号顾客面前（含脚底），看尺度与贴地
const pos = await page.evaluate(() => {
  const W = window.World;
  const c = W.customerSlot(1);
  const p = c.position;
  window.World.debugView([p.x - 2.6, 1.42, p.z + 0.9], [p.x, 0.92, p.z]);
  return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), fig: c.userData.fig, h: c.userData.h };
});
console.log('顾客 1 位置', pos);
await page.waitForTimeout(700);
await shot('crowd');
await page.waitForTimeout(300);

// 街面：看背景摊位上的立绘摊主 + 路人
await page.evaluate(() => window.World.debugView([3.2, 1.9, -44], [2.0, 1.15, -66]));
await page.waitForTimeout(800);
await shot('street');

// 骑车出摊：街上的路人 / 背景摊主都是立绘，看它们在运动中崩不崩
await page.evaluate(() => window.Game.depart('store'));
await page.waitForTimeout(2600);
await shot('ride');

await browser.close();
server.close();
