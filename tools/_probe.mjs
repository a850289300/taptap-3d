// tools/_probe.mjs — 只进一次 cook 场景，抓 pageerror + 一张图（改材质后快速验证用）
// 用法: node tools/_probe.mjs <tag>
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
await new Promise((r) => server.listen(8801, r));
const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars',
    '--use-gl=angle', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', (e) => { if (!errs.includes(e.message)) { errs.push(e.message); console.log('PAGE ERROR', e.message); } });
await page.goto('http://localhost:8801/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8801/', { waitUntil: 'load' });
await page.waitForTimeout(2400);
await page.click('#tutSkip').catch(() => {});
await page.evaluate(() => { window.Game.S.tutDone = 1; try { window.Game.S.day = 3; } catch (e) {} });
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(3600);
await page.evaluate(() => {
  const W = window.World, ST = W.ST;
  W.spawnCustomer(0, ST.queueZ - 1.8, 'normal');
});
await page.waitForTimeout(1400);
await page.screenshot({ path: path.join(OUT, `${TAG}-cook.png`) });
const dbg = await page.evaluate(() => {
  const r = { seen: 0, bad: [], oddMats: [] };
  try {
    const s = window.World.scene();
    const mats = new Map();
    s.traverse((o) => {
      if (!o.isMesh && !o.isSprite) return;
      r.seen++;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m) => {
        if (!m || mats.has(m.uuid)) return;
        mats.set(m.uuid, 1);
        const bad = [];
        ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach((k) => {
          const t = m[k];
          if (t && !t.matrix) bad.push(k + ':no-matrix(' + (t.constructor && t.constructor.name) + ')');
          if (t && !t.isTexture) bad.push(k + ':notTexture(' + Object.prototype.toString.call(t) + ')');
        });
        if (bad.length) {
          var chain = [];
          var p = o;
          while (p && chain.length < 6) { chain.push(p.name || p.type); p = p.parent; }
          r.bad.push({
            type: m.type, obj: o.name || o.type, bad: bad,
            color: m.color ? m.color.getHexString() : '-',
            rough: m.roughness, metal: m.metalness,
            chain: chain.join('<'),
            pos: [+o.matrixWorld.elements[12].toFixed(2), +o.matrixWorld.elements[13].toFixed(2), +o.matrixWorld.elements[14].toFixed(2)]
          });
        }
      });
    });
    r.matCount = mats.size;
  } catch (e) { r.probeErr = e.message; }
  return r;
});
console.log('probe', JSON.stringify(dbg).slice(0, 600));
console.log('errors', errs.length ? errs : 'none');
await browser.close();
server.close();
