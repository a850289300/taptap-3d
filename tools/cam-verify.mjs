// 验收：游戏自己的机位（不调 debugPose）是否已经到了 D 方案，环是否贴住锅沿
// 用法：GAME_URL=http://localhost:8791/ W=1024 H=470 node tools/cam-verify.mjs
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
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.click('#tutSkip').catch(() => {});
await page.waitForTimeout(150);
await page.click('#btnGo').catch(() => {});
await page.waitForTimeout(350);
await page.click('#pickCards .card').catch(() => {});
await page.waitForTimeout(350);
await page.evaluate(() => window.Game.holdRide(true));
for (let i = 0; i < 200; i++) {
  if ((await page.evaluate(() => window.Game.S.phase)) !== 'ride') break;
  await page.waitForTimeout(90);
}
await page.evaluate(() => window.Game.holdRide(false));
for (let i = 0; i < 120; i++) {
  if ((await page.evaluate(() => window.Game.S.phase)) === 'serve') break;
  await page.waitForTimeout(120);
}
await page.waitForTimeout(900);

const probe = () => page.evaluate(() => {
  const d = window.World.cameraDebug();
  const scene = window.__activeScene;
  let cam = null; if (scene) scene.traverse((o) => { if (o.isPerspectiveCamera) cam = o; });
  if (!d || !cam) return null;
  cam.updateMatrixWorld(true);
  const W3 = new THREE.Vector3(d.wokWorld[0], d.wokWorld[1], d.wokWorld[2]);
  const fwd = W3.clone().sub(cam.position).normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  const proj = (v) => { const p = v.clone().project(cam); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
  const c0 = proj(W3);
  const rx = Math.abs(proj(W3.clone().addScaledVector(right, 0.40))[0] - c0[0]);
  const hud = document.getElementById('wokHud');
  const size = hud ? hud.getBoundingClientRect().width : 0;
  const svgEl = hud ? hud.querySelector('svg') : null;
  const bg = document.querySelector('.wr-bg');
  // viewBox 单位 → 屏幕像素：用 CTM，绕开 rotate 后 bbox 变大的坑
  let vbScale = 0;
  if (svgEl) { const c = svgEl.getScreenCTM(); vbScale = Math.hypot(c.a, c.b); }
  const svgR = svgEl ? svgEl.getBoundingClientRect() : { width: 0, height: 0, left: 0, top: 0 };
  const bgR = bg ? bg.getBoundingClientRect() : null;
  const w = window.World.wokScreen();
  return {
    nx: c0[0] / innerWidth, ny: c0[1] / innerHeight,
    trueR: rx, potDiaPx: rx * 2,
    worldR: w ? w.r : -1,
    hudSize: size,
    ringR: 96 * vbScale,                 // SVG 里圈 r=96 × viewBox→屏幕比例
    zoneR: 104 * vbScale,
    vbScale: vbScale,
    layoutW: svgEl ? svgEl.clientWidth : -1,
    svgW: svgR.width, svgLeft: svgR.left, svgTop: svgR.top,
    bgW: bgR ? bgR.width : -1, bgLeft: bgR ? bgR.left : -1, bgTop: bgR ? bgR.top : -1,
    cam: d.pos,
  };
});
const fmt = (tag, m) => `${tag}
    锅心 ${(m.nx * 100).toFixed(1)}% / ${(m.ny * 100).toFixed(1)}%   锅口直径 ${m.potDiaPx.toFixed(0)}px = 屏高 ${((m.potDiaPx / H) * 100).toFixed(1)}%
    World.wokScreen().r=${m.worldR.toFixed(1)}  #wokHud ${m.hudSize.toFixed(0)}px → 里圈半径 ${m.ringR.toFixed(0)}px / 外圈 ${m.zoneR.toFixed(0)}px   锅沿半径 ${m.trueR.toFixed(0)}px
    svg 实宽 ${m.svgW.toFixed(0)}px @(${m.svgLeft.toFixed(0)},${m.svgTop.toFixed(0)})  wrBg 实宽 ${m.bgW.toFixed(0)}px @(${m.bgLeft.toFixed(0)},${m.bgTop.toFixed(0)})
    svg layout ${m.layoutW}px  vbScale ${m.vbScale.toFixed(3)}
    cam ${JSON.stringify(m.cam)}`;

// 1) 空锅（应有顾客但没下菜 → 远景）
const idle = await probe();
console.log(fmt('空锅机位', idle));
await page.screenshot({ path: path.join(OUT, 'V1-idle.png') });

// 2) 菜下锅（应自动推近到 D）
await page.evaluate(() => { try { window.Game.startDish(0); } catch (e) {} });
await page.waitForTimeout(1400);
const cook = await probe();
console.log(fmt('炒菜机位', cook));
await page.screenshot({ path: path.join(OUT, 'V2-cook.png') });

// 3) 出锅（dish 清空 → 应退回远景）
await page.evaluate(() => { const d = window.Game.__D(); if (d) { d.dish = null; d.doneness = 0; d.burned01 = 0; } });
await page.waitForTimeout(1400);
const after = await probe();
console.log(fmt('出锅后机位', after));
await page.screenshot({ path: path.join(OUT, 'V3-after.png') });

await browser.close();

// 判据
const ok = (c) => Math.abs(c.nx - 0.50) < 0.03 && Math.abs(c.ny - 0.64) < 0.03 && c.potDiaPx / H > 0.26 && c.potDiaPx / H < 0.32;
const ringOk = (m) => Math.abs(m.ringR / m.trueR - 1.056) < 0.08;
console.log(`\n断言：炒菜机位到位 ${ok(cook) ? 'PASS' : 'FAIL'}（期望 50%/64%、锅口 ≈29% 屏高）`);
console.log(`断言：熟度环贴锅沿 ${ringOk(cook) ? 'PASS' : 'FAIL'}（里圈/锅沿 = ${(cook.ringR / cook.trueR).toFixed(3)}，设计值 1.056）`);
console.log(`断言：空锅/出锅后是远景 ${cook.potDiaPx > idle.potDiaPx * 1.1 ? 'PASS' : 'FAIL'}（空锅锅口 ${idle.potDiaPx.toFixed(0)}px）`);
