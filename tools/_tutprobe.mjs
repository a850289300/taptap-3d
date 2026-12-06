// tools/_tutprobe.mjs - reproduce tutorial step 11 (upgrade, no money) and check it can be left
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'tut';
const ROOT = path.resolve('tieguo');
const OUT = path.resolve('.run/scene');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(8805, r));
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--hide-scrollbars', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8805/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8805/', { waitUntil: 'load' });
await page.waitForTimeout(2600);

// 造出“教程第 11 步 + 手上只有一千多”的真实处境
const s0 = await page.evaluate(() => {
  window.Game.S.tutDone = 0;
  window.Game.S.money = 1252;
  window.UI.__tutGo(10);
  return window.UI.__tut();
});
console.log('step', JSON.stringify({ i: s0.i, n: s0.n, sel: s0.sel, text: s0.text.slice(0, 40) }));

await page.evaluate(() => document.getElementById('btnUp').click());
await page.waitForTimeout(700);
const s1 = await page.evaluate(() => {
  const t = window.UI.__tut();
  const b = document.getElementById('upBack').getBoundingClientRect();
  const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return {
    sel: t.sel, text: t.text.slice(0, 60),
    back: [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)],
    hitIsBack: !!(el && (el.id === 'upBack' || el.closest('#upBack'))),
    hitId: el ? (el.id || el.className) : null,
    locked: document.body.classList.contains('tut-lock'),
  };
});
console.log('shop', JSON.stringify(s1));
await page.screenshot({ path: path.join(OUT, `${TAG}-up-locked.png`) });

// 点“回屋”：应该解锁并让教程结束
const ok = await page.evaluate(() => {
  const b = document.getElementById('upBack');
  b.click();
  return true;
});
await page.waitForTimeout(900);
const s2 = await page.evaluate(() => ({ scr: window.UI.__tut().scr, active: window.UI.__tut().active, i: window.UI.__tut().i, tutDone: window.Game.S.tutDone }));
console.log('afterBack', JSON.stringify(s2));
await page.screenshot({ path: path.join(OUT, `${TAG}-after-back.png`) });

await browser.close();
server.close();
