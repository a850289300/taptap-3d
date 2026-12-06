// tools/_preplist.mjs - 列出备菜台上可见物件（找“多出来的黑条”）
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
await new Promise((r) => srv.listen(8810, r));
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
await page.goto('http://localhost:8810/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8810/', { waitUntil: 'load' });
await page.waitForTimeout(2400);
await page.click('#tutSkip').catch(() => {});
await page.evaluate(() => { window.Game.S.tutDone = 1; window.Game.S.day = 3; window.Game.enterCookSandbox(); });
await page.waitForTimeout(3000);
await page.evaluate(() => {
  const ds = window.Game.DISHES;
  let i = 0; for (let k = 0; k < ds.length; k++) if (ds[k].id === 'squid') i = k;
  window.Game.tapDish(i);
});
await page.waitForTimeout(300);
await page.evaluate(() => { const st = window.Game.prepState(); window.Game.prepPick(st.mat); });
await page.waitForTimeout(600);
const list = await page.evaluate(() => {
  const out = [];
  const sp = window.World.stallPartsForDebug && window.World.stallPartsForDebug();
  if (!sp) return ['no accessor'];
  const walk = (o, d) => {
    if (!o.visible) return;
    const g = o.geometry;
    if (g) {
      const p = o.getWorldPosition(new (o.position.constructor)());
      out.push({
        name: o.name || '(unnamed)',
        geo: g.type,
        pos: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)],
        size: g.parameters ? [g.parameters.width, g.parameters.height, g.parameters.depth] : null
      });
    }
    for (const c of o.children) walk(c, d + 1);
  };
  walk(sp.prep, 0);
  return out;
});
for (const o of list) console.log(o.geo.slice(0,3), o.pos.join(","), o.size ? o.size.join("x") : "");
await browser.close();
srv.close();
