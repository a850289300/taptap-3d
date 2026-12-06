// tools/_mirrorshot.mjs - 跑到追逃阶段，拍一张后视镜的图 + 打印镜像相机参数
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PROBE = process.argv.includes('--probe');
const ROOT = path.resolve('tieguo');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(8814, r));
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8814/', { waitUntil: 'load' });
await page.waitForTimeout(2600);
if (PROBE) await page.evaluate(() => { window.__MIRROR_PROBE = true; });
await page.evaluate(() => { window.Game.S.tut = 0; window.Game.goPick(); });
await page.waitForTimeout(900);
await page.evaluate(() => {
  const bs = [...document.querySelectorAll('button,div,a')].filter((e) => /^摆摊/.test((e.textContent || '').trim()) && !e.disabled && e.offsetParent);
  if (bs[0]) bs[0].click();
});
for (let i = 0; i < 60; i++) { if (await page.evaluate(() => window.Game.S.phase) === 'serve') break; await page.waitForTimeout(400); }
await page.evaluate(() => window.Game.__alert());
await page.waitForTimeout(500);
await page.evaluate(() => { window.Game.__D().packHeld = true; });
for (let i = 0; i < 120; i++) {
  const ph = await page.evaluate(() => window.Game.S.phase);
  if (ph === 'chase') break;
  await page.waitForTimeout(100);
}
console.log('phase', await page.evaluate(() => window.Game.S.phase));
console.log('mirror', JSON.stringify(await page.evaluate(() => window.World.mirrorDbg())));
if (process.argv.includes('--big')) {
  await page.evaluate(() => {
    const d = document.getElementById('mirror');
    d.style.right = 'auto';
    d.style.left = '10px';
    d.style.top = '40px';
    d.style.width = '420px';
    d.style.height = '260px';
    d.style.zIndex = '99';
  });
  await page.waitForTimeout(400);
}
fs.mkdirSync('.run/local/shots', { recursive: true });
await page.screenshot({ path: PROBE ? '.run/local/shots/mirror-probe.png' : '.run/local/shots/mirror.png' });
console.log('shot ok');
await browser.close();
srv.close();
