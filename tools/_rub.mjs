// tools/_rub.mjs - 验证“抹膜要按住搓”：轻点不算、搓够行程才算一下
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'rub';
const ROOT = path.resolve('tieguo');
const OUT = path.resolve('.run/scene');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(8809, r));
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--hide-scrollbars', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8809/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8809/', { waitUntil: 'load' });
await page.waitForTimeout(2400);
await page.click('#tutSkip').catch(() => {});
await page.evaluate(() => { window.Game.S.tutDone = 1; window.Game.S.day = 3; window.Game.enterCookSandbox(); });
await page.waitForTimeout(3000);

// 找鱿鱼的档位并开单
const idx = await page.evaluate(() => {
  const ds = window.Game.DISHES;
  for (let i = 0; i < ds.length; i++) if (ds[i].id === 'squid') return i;
  return -1;
});
console.log('squid idx', idx);
await page.evaluate((i) => { window.Game.tapDish(i); }, idx);
await page.waitForTimeout(400);
const pick = await page.evaluate(() => {
  const st = window.Game.prepState();
  window.Game.prepPick(st.mat);
  return { act: st.act, mat: st.mat, spec: st.spec };
});
console.log('prep', JSON.stringify(pick));
await page.waitForTimeout(300);

// 砧板在屏幕上的位置（归一化 → 像素）
const pt = await page.evaluate(() => {
  const p = window.World.prepScreen();
  return { x: Math.round(p.x * innerWidth), y: Math.round(p.y * innerHeight) - 40 };
});
console.log('board pt', JSON.stringify(pt));

async function state() {
  return page.evaluate(() => {
    const st = window.Game.prepState();
    const br = window.World && window.World.scene ? null : null;
    return { prog: st.prog, rub: +(st.rub || 0).toFixed(2), hint: (document.getElementById('pbHint') || {}).textContent };
  });
}

// ① 轻点一下：不应该完成
await page.mouse.move(pt.x, pt.y);
await page.mouse.down();
await page.mouse.up();
await page.waitForTimeout(250);
console.log('tap only →', JSON.stringify(await state()));

// ② 按住来回搓：三趟
for (let p = 0; p < 3; p++) {
  await page.mouse.move(pt.x - 60, pt.y);
  await page.mouse.down();
  await page.mouse.move(pt.x + 60, pt.y, { steps: 8 });
  await page.screenshot({ path: path.join(OUT, `${TAG}-press${p + 1}.png`) });   // 按着的时候：看刷子是否压在鱼身上
  await page.mouse.move(pt.x - 60, pt.y, { steps: 8 });
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.waitForTimeout(220);
  console.log('pass', p + 1, JSON.stringify(await state()));
  await page.screenshot({ path: path.join(OUT, `${TAG}-p${p + 1}.png`) });
}

const fin = await page.evaluate(() => {
  const st = window.Game.prepState();
  const okBtn = document.getElementById('btnPrepOk');
  const br = window.World.scene && window.World.scene().getObjectByName ? null : null;
  return { prog: st.prog, spec: st.spec, okLabel: okBtn.textContent };
});
console.log('final', JSON.stringify(fin));
await page.screenshot({ path: path.join(OUT, `${TAG}-done.png`) });
await browser.close();
srv.close();
