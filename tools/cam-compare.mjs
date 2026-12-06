// 镜头对照（不改任何游戏源码：只调 World.debugPose 临时机位）
// 每个变体单独开一次游戏，保证「同一锅菜、同一个客人、同一时刻」，四张图可直接对比。
// 输出：.run/cam/A-now.png / D-mid.png / B-nearpose.png / C-tight.png + compare.png
// 用法：GAME_URL=http://localhost:8791/ W=1024 H=470 node tools/cam-compare.mjs
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'fs';
import path from 'path';

const URL_BASE = process.env.GAME_URL || 'http://localhost:8788/';
const W = +(process.env.W || 1024);
const H = +(process.env.H || 470);
const OUT = '.run/cam';
fs.mkdirSync(OUT, { recursive: true });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a) => { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const browser = await chromium.launch({
  headless: false,
  channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'],
});

/* ---------------- 一次干净的出摊现场 ---------------- */
async function bootServe() {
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
  await page.evaluate(() => { try { window.Game.startDish(0); } catch (e) {} });
  // 等第一位客人really到场，否则 A 那张会拍到“空攤”，与后三张（跑算法花了十几秒、客人早已就位）不可比
  for (let i = 0; i < 60; i++) {
    const n = await page.evaluate(() => { const d = window.Game.__D && Game.__D(); return d && d.queue ? d.queue.length : 0; });
    if (n > 0) break;
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(500);
  return page;
}

/* 量锅：用场景里真实相机的投影。不用 World.wokScreen().r（相机几乎沿 +X 看时它会把锅沿投影塌成几 px） */
const metrics = (page) => page.evaluate(() => {
  const d = window.World.cameraDebug();
  const scene = window.__activeScene;
  let cam = null; if (scene) scene.traverse((o) => { if (o.isPerspectiveCamera) cam = o; });
  if (!d || !cam) return null;
  cam.updateMatrixWorld(true);
  const W3 = new THREE.Vector3(d.wokWorld[0], d.wokWorld[1], d.wokWorld[2]);
  const fwd = W3.clone().sub(cam.position).normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  const up2 = new THREE.Vector3().crossVectors(right, fwd).normalize();
  const R = 0.40;                                     // = world.js 的 WOK_R 默认值
  const proj = (v) => { const p = v.clone().project(cam); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
  const c0 = proj(W3);
  const px = proj(W3.clone().addScaledVector(right, R));
  const py = proj(W3.clone().addScaledVector(up2, R));
  return {
    nx: c0[0] / innerWidth, ny: c0[1] / innerHeight,
    r: (Math.abs(px[0] - c0[0]) + Math.abs(py[1] - c0[1])) / 2,
    fov: d.fov, pos: d.pos, wok: d.wokWorld,
    dir: cam.getWorldDirection(new THREE.Vector3()).toArray(),
  };
});
const setPose = (page, p, l) => page.evaluate(([p, l]) => window.World.debugPose(p[0], p[1], p[2], l[0], l[1], l[2]), [p, l]);

/* 推镜 + 转动：把锅口推到 targetRpx、锅心落到 (tx, ty) */
async function solve(page, base, targetRpx, tx, ty) {
  const m0 = await metrics(page);
  const k = m0.r / targetRpx;                          // 距离缩放（锅口半径 ∝ 1/距离）
  const P = add(m0.wok, mul(sub(base.p, m0.wok), k));
  const f = norm(sub(base.l, base.p));
  const right = norm(cross(f, [0, 1, 0]));
  const up2 = norm(cross(right, f));
  const LEN = Math.hypot(...sub(base.l, base.p));
  let lastLook = base.l;
  const applyRot = async (al, be) => {
    const nf = norm(add(add(f, mul(right, al)), mul(up2, be)));
    lastLook = add(P, mul(nf, LEN));
    await setPose(page, P, lastLook);
    await page.waitForTimeout(600);
    return metrics(page);
  };
  const ndc = (m) => [m.nx * 2 - 1, m.ny * 2 - 1];
  let mm = await applyRot(0, 0);
  const [x0, y0] = ndc(mm);
  const eps = 0.05;
  const [x1] = ndc(await applyRot(eps, 0));
  const [, y1] = ndc(await applyRot(0, eps));
  const gx = (x1 - x0) / eps, gy = (y1 - y0) / eps;
  let al = (tx * 2 - 1 - x0) / gx, be = (ty * 2 - 1 - y0) / gy;
  mm = await applyRot(al, be);
  for (let i = 0; i < 3; i++) {
    const [cx, cy] = ndc(mm);
    const ex = tx * 2 - 1 - cx, ey = ty * 2 - 1 - cy;
    if (Math.abs(ex) < 0.006 && Math.abs(ey) < 0.006) break;
    al += ex / gx; be += ey / gy;
    mm = await applyRot(al, be);
  }
  await page.waitForTimeout(650);
  const fin = await metrics(page);
  const rd = (a) => a.map((v) => +v.toFixed(2));
  console.log(`    → debugPose(${rd(P).concat(rd(lastLook)).join(', ')})`);
  return { m: fin, dollyPct: 100 / k };
}

/* ---------------- 四个变体 ---------------- */
const V = [];
{
  // A：现状（远景机位，炒菜时也是它）
  const page = await bootServe();
  const m = await metrics(page);
  await page.screenshot({ path: path.join(OUT, 'A-now.png') });
  V.push({ file: 'A-now.png', label: 'A · 现在正式线的机位（远景；菜下锅也不切镜头）', m });
  await page.close();
}
{
  // D：折中——在 A 的机位上前推，锅口 ≈30% 屏高、锅心 (50%, 64%)
  const page = await bootServe();
  const m0 = await metrics(page);
  const r = await solve(page, { p: m0.pos, l: add(m0.pos, mul(m0.dir, 6)) }, 0.15 * H, 0.5, 0.64);
  await page.screenshot({ path: path.join(OUT, 'D-mid.png') });
  V.push({ file: 'D-mid.png', label: `D · 折中：前推 ${r.dollyPct.toFixed(0)}%，锅心 50%/64%，锅口 ≈30% 屏高`, m: r.m });
  await page.close();
}
let nearPose = null;
{
  // B：代码里写了、但一次也没跑到的「炒菜近景」，原样
  const page = await bootServe();
  const anchor = await page.evaluate(() => window.World.anchor());
  const wz = anchor.z + 0.35;
  nearPose = { p: [anchor.x + 1.15, 2.42, wz + 0.02], l: [anchor.x - 1.05, 0.97, wz] };
  await setPose(page, nearPose.p, nearPose.l);
  await page.waitForTimeout(900);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(OUT, 'B-nearpose.png') });
  V.push({ file: 'B-nearpose.png', label: 'B · 代码里已有的「炒菜近景」（原样，一次没生效过）', m });
  await page.close();
}
{
  // C：上限对照——从 A 的机位直接推到锅口 ≈37% 屏高、锅心 (50%, 58%)
  const page = await bootServe();
  const m0 = await metrics(page);
  const r = await solve(page, { p: m0.pos, l: add(m0.pos, mul(m0.dir, 6)) }, 0.185 * H, 0.5, 0.58);
  await page.screenshot({ path: path.join(OUT, 'C-tight.png') });
  V.push({ file: 'C-tight.png', label: 'C · 上限对照：锅口 ≈37% 屏高、锅心 50%/58%', m: r.m });
  await page.close();
}

V.forEach(({ label, m }) => {
  console.log(`${label}\n    锅心 ${(m.nx * 100).toFixed(1)}% / ${(m.ny * 100).toFixed(1)}%   锅口 ${Math.round(m.r * 2)}px = 屏高 ${((m.r * 2 / H) * 100).toFixed(1)}% / 屏宽 ${((m.r * 2 / W) * 100).toFixed(1)}%   cam ${JSON.stringify(m.pos)}`);
});

/* ---------------- 拼一张对照图 ---------------- */
const uri = (n) => 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, n)).toString('base64');
const row = ({ file, label, m }) => `<div class="row">
  <div class="cap"><b>${label}</b><span>锅心 ${(m.nx * 100).toFixed(1)}% / ${(m.ny * 100).toFixed(1)}% · 锅口 ${Math.round(m.r * 2)}px · 占屏高 ${((m.r * 2 / H) * 100).toFixed(1)}%</span></div>
  <div class="shot"><img src="${uri(file)}"><i class="v50"></i><i class="h58"></i></div></div>`;
const html = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;background:#0d0b09;color:#f6e7d0;font:13px/1.35 "Microsoft YaHei",system-ui}
  .row{margin:0 0 8px}
  .cap{display:flex;gap:14px;align-items:baseline;padding:7px 12px}
  .cap b{font-size:15px;color:#ffd88a}.cap span{color:#b7a894}
  .shot{position:relative;line-height:0}
  .shot img{width:100%;display:block}
  .shot i{position:absolute;background:rgba(255,70,50,.5);pointer-events:none}
  .v50{left:50%;top:0;bottom:0;width:1px}
  .h58{top:58%;left:0;right:0;height:1px}
</style>${V.map(row).join('')}
<div class="cap"><span>红线 = 屏幕中线 50% / 高度 58%（仅作图参考）· 四张各自独立开局，同一份初始场景、同一锅炒饭</span></div>`;
const cmpPath = path.join(OUT, 'compare.html');
fs.writeFileSync(cmpPath, html);
const p2 = await browser.newPage({ viewport: { width: 1000, height: 900 } });
await p2.goto('file:///' + path.resolve(cmpPath).replace(/\\/g, '/'));
await p2.waitForTimeout(800);
await p2.screenshot({ path: path.join(OUT, 'compare.png'), fullPage: true });
await browser.close();
console.log('compare →', path.join(OUT, 'compare.png'));
