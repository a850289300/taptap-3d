// tools/_inspectorshot.mjs - 把巡检员立牌摆到镜头前看一眼（验美术/尺寸/落地）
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
await new Promise((r) => srv.listen(8813, r));
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 900, height: 520 } });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8813/', { waitUntil: 'load' });
await page.waitForTimeout(2600);

await page.evaluate(() => window.Game.goPick());
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const bs = [...document.querySelectorAll('button,div,a')].filter((e) => /^摆摊/.test((e.textContent || '').trim()) && !e.disabled && e.offsetParent);
  if (bs[0]) bs[0].click();
  return bs.length;
});

// 等骑到摊位（serve）
let phase = '';
for (let i = 0; i < 60; i++) {
  phase = await page.evaluate(() => window.Game.S.phase);
  if (phase === 'alert') break;
  await page.waitForTimeout(500);
}
console.log('phase', phase);
await page.waitForTimeout(4500);
const out = '.run/local/shots/inspector.png';
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out });
console.log('shot', out, await page.evaluate(() => window.Game.S.phase));
await browser.close();
srv.close();

const place = () => page.evaluate(() => {
  // 场景里的那个巡检员节点（Art.chaser() 每次调用都是新建的，不能直接拿来摆）
  let g = null;
  window.World.scene().traverse((o) => { if (!g && o.userData && o.userData.fig === 'inspector_chase') g = o; });
  if (!g) return { err: 'no inspector in scene' };
  const cd = window.World.cameraDebug();
  const ry = cd.rot[1];
  const fx = -Math.sin(ry);
  const fz = -Math.cos(ry);
  g.position.set(3.2, 0, -58.5);
  g.visible = true;
  g.updateMatrixWorld(true);
  window.World.debugPose(3.2, 1.35, -55.4, 3.2, 0.95, -58.5);
  return { cam: cd.pos, placed: [+g.position.x.toFixed(2), +g.position.y.toFixed(2), +g.position.z.toFixed(2)] };
});
