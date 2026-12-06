// tools/_resultshot.mjs — 拍结算页（含刀工行）：走 3 单不同的备菜再直接结算
// 用法: node tools/_resultshot.mjs <tag>
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'res';
const ROOT = path.resolve('tieguo');
const OUT = path.resolve('.run/scene');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('x'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8803, r));
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--hide-scrollbars', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8803/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8803/', { waitUntil: 'load' });
await page.waitForTimeout(2400);
await page.click('#tutSkip').catch(() => {});
await page.evaluate(() => { window.Game.S.tutDone = 1; window.Game.S.day = 3; });
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(3000);

for (const idx of [2, 3, 4]) {
  const r = await page.evaluate(async (i) => {
    const G = window.Game;
    G.tapDish(i);
    const st = G.prepState();
    if (st) {
      G.prepPick(st.mat);
      for (let k = 0; k < 2; k++) G.prepCut();
      document.getElementById('btnPrepOk').click();
    }
    await new Promise((r2) => setTimeout(r2, 500));
    const D = G.__D();
    if (!D || !D.dish) return { skip: true };
    D.doneness = 85; D.burned01 = 0.1; D.readySince = performance.now() - 1200;
    const dishId = D.dish.id;
    const diag = { doneness: D.doneness, burned: D.burned01, prepWin: D.prepWin, win: D.dish.win, can: G.canPlate() };
    const ok = G.plate();
    return { dish: dishId, prep: diag.prepWin, ok: ok, diag: diag };
  }, idx);
  console.log('plate', JSON.stringify(r));
  await page.waitForTimeout(900);
}

const pre = await page.evaluate(() => {
  const D = window.Game.__D();
  return { tally: D && D.prepTally, served: D && D.served, takings: D && Math.round(D.takings) };
});
console.log('tally', JSON.stringify(pre));
await page.evaluate(() => window.Game.__settle('escape'));
await page.waitForTimeout(1600);
await page.screenshot({ path: path.join(OUT, `${TAG}-result.png`) });
const txt = await page.evaluate(() => {
  const el = document.getElementById('scResult');
  return el ? el.innerText.replace(/\s+/g, ' ').slice(0, 400) : 'MISSING';
});
console.log('结算文案', txt);
await browser.close();
server.close();
