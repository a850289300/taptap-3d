// tools/prep3d-shot.mjs — 3D 砧板备菜（干煮豆角：一刀两半 / 两刀四段 / 三刀八段）
// 用法: node tools/prep3d-shot.mjs <tag>
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'b';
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
await new Promise((r) => server.listen(8799, r));
const URL_BASE = 'http://localhost:8799/';

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars',
    '--use-gl=angle', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('PAGE ERROR', e.message); });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });

await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(2400);

const shot = async (name) => {
  const file = path.join(OUT, `${TAG}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('shot', file);
};

await page.click('#tutSkip').catch(() => {});
await page.waitForTimeout(200);
await page.evaluate(() => { window.Game.S.tutDone = 1; try { window.Game.S.day = 3; } catch (e) {} });
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(3200);
await page.evaluate(() => {
  const W = window.World, ST = W.ST;
  W.spawnCustomer(0, ST.queueZ - 1.8, 'normal');
});
await page.waitForTimeout(1800);

// 干煮豆角 = DISHES[5]
const r = await page.evaluate(() => {
  window.Game.tapDish(5);
  return window.Game.prepState && JSON.parse(JSON.stringify(window.Game.prepState() || {}));
});
console.log('prep state', JSON.stringify(r && { step: r.step, mat: r.mat, spec: r.spec }));
await shot('pick');

// 挑主料（豆角）
await page.evaluate(() => {
  const s = window.Game.prepState();
  document.querySelector(`.pb-mat[data-mat="${s.mat}"]`).click();
});
await page.waitForTimeout(900);
await shot('one');

// 点砧板切一刀（不点按钮）：算板子近边在屏幕上的位置，往上偏一点肯定是板面
const bpos = await page.evaluate(() => window.World.prepScreen());
const before = await page.evaluate(() => window.Game.prepState().pieces);
await page.mouse.click(bpos.x * 1180, (bpos.y - 0.10) * 720);
await page.waitForTimeout(700);
const afterTap = await page.evaluate(() => window.Game.prepState().pieces);
console.log('点板子切:', before, '→', afterTap);
await shot('tap');

for (let i = 2; i <= 8; i *= 2) {
  const j = await page.evaluate(() => window.Game.prepCut());
  await page.waitForTimeout(650);
  console.log('cut →', i, 'judge', j);
  await shot('n' + i);
  if (i === 4) {
    await page.evaluate(() => window.Game.setBub(0));
    await page.waitForTimeout(450);
    console.log('bub-clean', await page.evaluate(() => document.body.classList.contains('bub-clean')));
    await shot('clean');
    await page.evaluate(() => window.Game.setBub(1));
    await page.waitForTimeout(450);
    await shot('bubon');
  }
}
const max = await page.evaluate(() => window.Game.prepCut());
console.log('over-cut →', max);

await page.evaluate(() => document.getElementById('btnPrepOk').click());
await page.waitForTimeout(700);
await shot('fling');
await page.waitForTimeout(1200);
const after = await page.evaluate(() => {
  const D = window.Game.day();
  return { prep: !!D.prep, dish: D.dish && D.dish.id, doneness: +D.doneness.toFixed(1), prepWin: +(D.prepWin || 1).toFixed(3), txt: D.prepBonusText || '' };
});
console.log('下锅后', JSON.stringify(after));
await shot('pan');

console.log(errs.length ? 'PAGE ERRORS: ' + errs.length : 'no page errors');
await browser.close();
server.close();
