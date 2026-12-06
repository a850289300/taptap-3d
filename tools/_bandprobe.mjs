// tools/_bandprobe.mjs — 定位“雨棚红带”：找出压住画面上沿的网格，逐个隐藏并截图
// 用法: node tools/_bandprobe.mjs [W] [H] [phase]
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const VW = +(process.argv[2] || 390), VH = +(process.argv[3] || 844);
const PHASE = process.argv[4] || 'serve';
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
await new Promise((r) => server.listen(8802, r));
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--hide-scrollbars', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8802/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8802/', { waitUntil: 'load' });
await page.waitForTimeout(2400);
await page.click('#tutSkip').catch(() => {});
await page.evaluate(() => { window.Game.S.tutDone = 1; window.Game.S.day = 3; });
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(3000);
await page.evaluate((ph) => window.World.setPhase(ph), PHASE);
await page.waitForTimeout(2400);
await page.screenshot({ path: path.join(OUT, `band-${VW}x${VH}-0.png`) });

const cands = await page.evaluate(() => {
  const cam = window.World.cam();
  const scene = window.World.scene();
  const camP = cam.position.clone();
  const list = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry) return;
    let vis = true, p = o;
    while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
    if (!vis) return;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    if (!bb) return;
    // 八个角投影
    let minSy = 9, maxSy = -9, anyFront = false, minSx = 9, maxSx = -9;
    const v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
      v.applyMatrix4(o.matrixWorld).project(cam);
      if (v.z < 1) anyFront = true;
      const sy = 0.5 - v.y * 0.5, sx = v.x * 0.5 + 0.5;
      if (sy < minSy) minSy = sy; if (sy > maxSy) maxSy = sy;
      if (sx < minSx) minSx = sx; if (sx > maxSx) maxSx = sx;
    }
    if (!anyFront) return;
    const wp = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    const dist = wp.distanceTo(camP);
    // 只关心“压住画面上沿”的
    if (maxSy < 0.10) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    list.push({
      uuid: o.uuid, name: o.name || o.type, dist: +dist.toFixed(2),
      y0: +minSy.toFixed(3), y1: +maxSy.toFixed(3), x0: +minSx.toFixed(2), x1: +maxSx.toFixed(2),
      color: mat && mat.color ? mat.color.getHexString() : '-',
      geo: o.geometry.type, params: JSON.stringify(o.geometry.parameters || {}).slice(0, 90)
    });
  });
  list.sort((a, b) => a.dist - b.dist);
  return list.slice(0, 8);
});
console.log('candidates:');
cands.forEach((c, i) => console.log(' ', i, JSON.stringify(c)));

for (let i = 0; i < Math.min(cands.length, 4); i++) {
  await page.evaluate((u) => {
    const scene = window.World.scene();
    scene.traverse((o) => { if (o.uuid === u) o.visible = false; });
  }, cands[i].uuid);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, `band-${VW}x${VH}-hide${i + 1}.png`) });
  await page.evaluate((u) => {
    const scene = window.World.scene();
    scene.traverse((o) => { if (o.uuid === u) o.visible = true; });
  }, cands[i].uuid);
}
console.log('shots done');
await browser.close();
server.close();
