// 镜头构图体检（只读，不改游戏代码）：量铁锅在屏幕上的位置/大小、顾客头顶、被 DOM 遮挡情况
// 用法：GAME_URL=http://localhost:8791/ W=1024 H=470 node tools/cam-audit.mjs
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'fs';
import path from 'path';

const URL_BASE = process.env.GAME_URL || 'http://localhost:8788/';
const W = +(process.env.W || 1024);
const H = +(process.env.H || 470);
const OUT = '.run/cam';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: false,
  channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR || 1) });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(1600);
await page.click('#tutSkip').catch(() => {});
await page.waitForTimeout(200);
await page.click('#btnGo').catch(() => {});
await page.waitForTimeout(400);
await page.click('#pickCards .card').catch(() => {});
await page.waitForTimeout(400);
await page.evaluate(() => window.Game.holdRide(true));
for (let i = 0; i < 200; i++) {
  const ph = await page.evaluate(() => window.Game.S.phase);
  if (ph !== 'ride') break;
  await page.waitForTimeout(100);
}
await page.evaluate(() => window.Game.holdRide(false));
for (let i = 0; i < 120; i++) {
  const ph = await page.evaluate(() => window.Game.S.phase);
  if (ph === 'serve') break;
  await page.waitForTimeout(150);
}
await page.evaluate(() => { try { window.Game.startDish(0); } catch (e) {} });
await page.waitForTimeout(900);

const m = await page.evaluate(() => {
  const d = window.World.cameraDebug ? World.cameraDebug() : null;
  const ws = window.World.wokScreen ? World.wokScreen() : null;
  const heads = [];
  for (let i = 0; i < 4; i++) { const h = World.custHead && World.custHead(i); if (h) heads.push([i, +h.x.toFixed(3), +h.y.toFixed(3)]); }
  const box = (id) => { const el = document.getElementById(id); if (!el) return null; const b = el.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
  return {
    W: innerWidth, H: innerHeight, aspect: +(innerWidth / innerHeight).toFixed(3),
    cam: d, wok: ws && { nx: +ws.x.toFixed(4), ny: +ws.y.toFixed(4), r: Math.round(ws.r) },
    heads,
    dom: { toss: box('btnToss'), dock: box('serveDock'), season: box('seasonRow'), pack: box('btnPack'), flame: box('flameValve'), bubble: box('orderBubble') },
  };
});

const { W: vw, H: vh } = m;
const rows = [];
rows.push(`视口 ${vw}x${vh} (${m.aspect}:1)  fov=${m.cam && m.cam.fov}  cam=${JSON.stringify(m.cam && m.cam.pos)}  rotX=${m.cam && m.cam.rot[0]}  rotY=${m.cam && m.cam.rot[1]}`);
if (m.wok) {
  const cx = m.wok.nx * vw, cy = m.wok.ny * vh, r = m.wok.r;
  rows.push(`锅心 (${Math.round(cx)}, ${Math.round(cy)}) = 宽 ${(m.wok.nx * 100).toFixed(1)}% / 高 ${(m.wok.ny * 100).toFixed(1)}%`);
  rows.push(`锅口半径 ${r}px（直径 ${r * 2}px = 屏高 ${((r * 2) / vh * 100).toFixed(1)}%、屏宽 ${((r * 2) / vw * 100).toFixed(1)}%）`);
  rows.push(`锅偏移：左 ${Math.round(cx)} / 右 ${Math.round(vw - cx)}（+右 −左 = ${Math.round(cx - vw / 2)}）  上 ${Math.round(cy)} / 下 ${Math.round(vh - cy)}`);
  if (m.dom.dock) rows.push(`锅底到菜架顶：${Math.round(m.dom.dock.t - (cy + r))}px`);
  if (m.dom.toss) rows.push(`锅与颠锅键：锅低沿 ${Math.round(cy + r)} vs 键顶 ${m.dom.toss.t}（${Math.round(m.dom.toss.t - (cy + r))}px 间隔）`);
  if (m.dom.season) rows.push(`锅右沿 ${Math.round(cx + r)} vs 撒料栏左 ${m.dom.season.l}（${Math.round(m.dom.season.l - (cx + r))}px 间隔）`);
  if (m.dom.flame) rows.push(`锅左沿 ${Math.round(cx - r)} vs 火候阀右 ${m.dom.flame.r}`);
}
if (m.heads.length) rows.push(`顾客头顶(归一化 x,y)：${m.heads.map((h) => `${h[0]}:(${h[1]},${h[2]})`).join('  ')}`);
if (m.dom.bubble) rows.push(`气泡框 t=${m.dom.bubble.t} b=${m.dom.bubble.b} l=${m.dom.bubble.l} r=${m.dom.bubble.r}`);
const out = rows.join('\n');
console.log(out);
fs.writeFileSync(path.join(OUT, `cam-${vw}x${vh}.txt`), out);
await page.screenshot({ path: path.join(OUT, `cam-${vw}x${vh}.png`) });
await browser.close();
