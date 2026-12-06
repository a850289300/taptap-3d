// tools/_squid.mjs - why can't 铁板鱿鱼 be plated? watch doneness/burned/canPlate over time
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve('tieguo');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(8807, r));
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--hide-scrollbars'] });
const page = await browser.newPage({ viewport: { width: 1180, height: 720 } });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8807/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8807/', { waitUntil: 'load' });
await page.waitForTimeout(2400);
await page.click('#tutSkip').catch(() => {});
await page.evaluate(() => { window.Game.S.tutDone = 1; window.Game.S.day = 5; });
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(2600);

const idx = await page.evaluate(() => window.Game.DISHES.findIndex((d) => d.id === 'squid'));
const start = await page.evaluate((i) => {
  const G = window.Game;
  G.tapDish(i);
  const st = G.prepState();
  if (st) { G.prepPick(st.mat); for (let k = 0; k < 2; k++) G.prepCut(); document.getElementById('btnPrepOk').click(); }
  return { idx: i, prepSt: st ? st.act : null, prepWin: G.__D() && G.__D().prepWin };
}, idx);
console.log('start', JSON.stringify(start));
await page.waitForTimeout(400);

// 用玩家最快的手速点翻炒（每 120ms 一次），跑 14 秒，采样
for (let t = 0; t < 14; t++) {
  const s = await page.evaluate(() => {
    const G = window.Game;
    G.stir();
    const D = G.__D();
    if (!D || !D.dish) return { gone: true };
    return {
      verb: D.verb, done: +D.doneness.toFixed(1), burn: +D.burned01.toFixed(2),
      can: G.canPlate(),
      flip: vis('btnFlip'), toss: vis('btnToss'), tossLbl: lbl('btnToss'), flipLbl: lbl('btnFlip'),
    };
    function vis(id) { var e = document.getElementById(id); return e ? (e.classList.contains('hide') ? 'hidden' : 'shown') : 'missing'; }
    function lbl(id) { var e = document.getElementById(id); return e ? e.innerText.replace(/\s+/g, ' ').trim() : '-'; }
  });
  console.log('t=' + t, JSON.stringify(s));
  if (s.gone) break;
  await page.waitForTimeout(800);
}
const tail = await page.evaluate(() => {
  const D = window.Game.__D();
  if (!D) return 'noD';
  const toss = document.getElementById('btnToss');
  const before = { done: +D.doneness.toFixed(1), can: window.Game.canPlate(), tossHidden: toss.classList.contains('hide') };
  toss.click();
  return { before: before, afterDish: window.Game.__D() ? (window.Game.__D().dish && window.Game.__D().dish.id) : null, served: window.Game.__D() ? window.Game.__D().served : null };
});
console.log('tail', JSON.stringify(tail));
await browser.close();
server.close();
