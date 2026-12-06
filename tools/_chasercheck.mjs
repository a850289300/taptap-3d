// tools/_chasercheck.mjs - 只查接线：Art.chaser() 是否返回立牌，以及立牌材质是否拿到了图
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve('tieguo');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(8812, r));
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8812/', { waitUntil: 'load' });
await page.waitForTimeout(2500);
const r = await page.evaluate(() => {
  const has = !!(window.FIGURES && window.FIGURES.inspector_chase);
  const g = window.Art.chaser();
  return {
    figuresHasId: has,
    isBillboard: !!(g && g.userData && g.userData.isBillboard),
    fig: g && g.userData ? g.userData.fig || null : null,
    hasMap: !!(g && g.userData && g.userData.figure && g.userData.figure.material.map),
    childCount: g ? g.children.length : -1,
  };
});
console.log(JSON.stringify(r));
await browser.close();
srv.close();
