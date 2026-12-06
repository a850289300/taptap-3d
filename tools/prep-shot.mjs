// tools/prep-shot.mjs — 备菜台（选料 → 切菜 → 下锅）实机截图 + 断言
// 用法: node tools/prep-shot.mjs <tag>
// 产物: .run/scene/<tag>-prep1.png（选料）/ prep2（切菜）/ prep3（切完）/ prep4（下锅后）
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'p';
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
await new Promise((r) => server.listen(8797, r));
const URL_BASE = 'http://localhost:8797/';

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
// 备菜只在非教程夜开：把教程标记成走完，免得被跳过
await page.evaluate(() => { window.Game.S.tutDone = 1; });
if (page.evaluate) await page.evaluate(() => { try { window.Game.S.day = 3; } catch (e) {} });
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(3200);

// 造一位客人并点他的单
const want = await page.evaluate(() => {
  const W = window.World, ST = W.ST;
  W.spawnCustomer(0, ST.queueZ - 1.8, 'normal');
  return true;
});
await page.waitForTimeout(2200);
const dishId = await page.evaluate(() => {
  const D = window.Game.day();
  const f = D && D.queue && D.queue[0];
  return f && f.dish ? f.dish.id : 'rice';
});
console.log('订单', dishId);

console.log('prepOn', await page.evaluate(() => !!(window.Game.prepOn && window.Game.prepOn())));
await page.click(`#shelf .dish[data-dish="${dishId}"]`).catch(async () => {
  await page.click(`#shelf .dish[data-dish="rice"]`);
});
await page.waitForTimeout(500);
console.log('prep', JSON.stringify(await page.evaluate(() => { const s = window.Game.prepState(); return s && { step: s.step, mat: s.mat, pool: s.pool }; })));
await shot('prep1');

// 先故意点错一格
await page.evaluate(() => {
  const s = window.Game.prepState();
  const wrong = s.pool.find((k) => k !== s.mat);
  document.querySelector(`.mat[data-mat="${wrong}"]`).click();
});
await page.waitForTimeout(450);
// 再点对的
await page.evaluate(() => {
  const s = window.Game.prepState();
  document.querySelector(`.mat[data-mat="${s.mat}"]`).click();
});
await page.waitForTimeout(420);
await shot('prep2');

// 切三刀：第一刀等指针进绿区，第二刀随便，第三刀等绿区
async function chopAtGreen() {
  await page.waitForFunction(() => {
    const s = window.Game.prepState();
    return s && s.step === 'cut' && s.needle >= 0.44 && s.needle <= 0.57;
  }, { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => document.getElementById('btnChop').click());
}
await chopAtGreen();
await page.waitForTimeout(120);
await page.evaluate(() => document.getElementById('btnChop').click());   // 随手一刀（大概率不准）
await page.waitForTimeout(120);
await chopAtGreen();
await page.waitForTimeout(350);
console.log('after cuts', JSON.stringify(await page.evaluate(() => { const s = window.Game.prepState(); return s && { step: s.step, judges: s.judges, perfect: s.perfect }; })));
await shot('prep3');

// 下锅
await page.evaluate(() => document.getElementById('btnPrepOk').click());
await page.waitForTimeout(900);
const after = await page.evaluate(() => {
  const D = window.Game.day();
  return { prep: !!D.prep, dish: D.dish && D.dish.id, doneness: +D.doneness.toFixed(1), prepWin: D.prepWin };
});
console.log('下锅后', JSON.stringify(after));
await shot('prep4');

console.log(errs.length ? 'PAGE ERRORS: ' + errs.length : 'no page errors');
await browser.close();
server.close();
