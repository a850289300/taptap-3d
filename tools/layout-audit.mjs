// 出摊界面布局体检：量一遍关键 HUD 的矩形，算出「菜单是不是居中」「谁压住谁」
// 用法：W=812 H=372 node tools/layout-audit.mjs      （默认 780x360）
//      GAME_URL=http://localhost:8791/ W=812 H=372 node tools/layout-audit.mjs
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'fs';
import path from 'path';

const URL_BASE = process.env.GAME_URL || 'http://localhost:8788/';
const W = +(process.env.W || 780);
const H = +(process.env.H || 360);
const OUT = '.run/layout';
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

// 跳过教程（只量干净界面），出发 → 选地点 → 骑车到摊上
const dbg = async (tag) => {
  const s = await page.evaluate(() => ({
    phase: window.Game && Game.S ? Game.S.phase : null,
    scr: window.UI && UI.__tut ? UI.__tut().scr : null,
    tut: window.UI && UI.__tut ? UI.__tut().active : null,
    go: !!document.querySelector('#btnGo'),
    cards: document.querySelectorAll('#pickCards .card').length,
  }));
  console.log('[dbg]', tag, JSON.stringify(s));
};
await dbg('booted');
await page.click('#tutSkip').catch(() => {});
await page.waitForTimeout(200);
await dbg('skip');
await page.click('#btnGo').catch(() => {});
await page.waitForTimeout(400);
await dbg('go');
await page.click('#pickCards .card').catch(() => {});
await page.waitForTimeout(400);
await dbg('pick');
await page.evaluate(() => window.Game.holdRide(true));
for (let i = 0; i < 200; i++) {
  const ph = await page.evaluate(() => window.Game.S.phase);
  if (ph !== 'ride') break;
  await page.waitForTimeout(100);
}
await page.evaluate(() => window.Game.holdRide(false));
await page.waitForTimeout(600);
await dbg('arrived');
// 支摊进度（setup）→ serve
for (let i = 0; i < 120; i++) {
  const ph = await page.evaluate(() => window.Game.S.phase);
  if (ph === 'serve') break;
  await page.waitForTimeout(150);
}
await dbg('serve');

// 最挤的状态：锅里有菜（撒料罐 + 颠锅键都出来）
await page.evaluate(() => { try { window.Game.startDish(0); } catch (e) {} });
await page.waitForTimeout(700);

const info = await page.evaluate(() => {
  const ids = ['flameValve', 'serveDock', 'shelf', 'btnToss', 'btnPack', 'seasonRow', 'orderBubble', 'tutTip', 'patrolBig', 'cashPile', 'wokPill', 'potHint'];
  const r = {};
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const b = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    const hidden = st.display === 'none' || st.visibility === 'hidden' || (b.width < 2 && b.height < 2);
    r[id] = hidden ? null : { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) };
  });
  const shelf = document.getElementById('shelf');
  const kx = shelf ? Array.prototype.map.call(shelf.children, (c) => { const b = c.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; }) : [];
  const dock = document.getElementById('serveDock');
  const db = dock ? dock.getBoundingClientRect() : null;
  const scroll = shelf ? { sw: shelf.scrollWidth, cw: shelf.clientWidth, overflow: shelf.scrollWidth - shelf.clientWidth } : null;
  return { W: innerWidth, H: innerHeight, r, dishes: kx, dock: db ? { l: Math.round(db.left), r: Math.round(db.right) } : null, scroll };
});

const { r, dishes, dock, scroll } = info;
const rows = [];
rows.push(`视口 ${info.W}x${info.H}`);
for (const [k, v] of Object.entries(r)) rows.push(`${k.padEnd(13)} ${v ? `l=${v.l} t=${v.t} r=${v.r} b=${v.b}  ${v.w}x${v.h}` : '(隐藏)'}`);
if (dishes.length) {
  const first = dishes[0][0], last = dishes[dishes.length - 1][1];
  rows.push(`菜架 ${dishes.length} 道：合计左 ${first} → 右 ${last}（宽 ${last - first}）`);
  if (dock) rows.push(`dock ${dock.l} → ${dock.r}；菜单左边距 ${first - dock.l}，右边距 ${dock.r - last}`);
  rows.push(`屏幕中心 ${Math.round(info.W / 2)}，菜单中心 ${Math.round((first + last) / 2)}，偏差 ${Math.round((first + last) / 2 - info.W / 2)}`);
  if (scroll && scroll.overflow > 0) rows.push(`菜架溢出 ${scroll.overflow}px（可横滑）`);
}
// 碰撞检查
const pairs = [['flameValve', 'serveDock'], ['flameValve', 'btnToss'], ['flameValve', 'seasonRow'], ['flameValve', 'btnPack'], ['serveDock', 'btnToss'], ['serveDock', 'seasonRow'], ['serveDock', 'btnPack'], ['btnToss', 'serveDock'], ['seasonRow', 'btnPack'], ['orderBubble', 'tutTip'], ['flameValve', 'patrolBig'], ['btnToss', 'seasonRow']];
const hit = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
pairs.forEach(([a, b]) => {
  if (r[a] && r[b] && hit(r[a], r[b])) {
    const ox = Math.min(r[a].r, r[b].r) - Math.max(r[a].l, r[b].l);
    const oy = Math.min(r[a].b, r[b].b) - Math.max(r[a].t, r[b].t);
    rows.push(`重叠 ${a} × ${b} → ${ox}x${oy}px`);
  }
});
const out = rows.join('\n');
console.log(out);
fs.writeFileSync(path.join(OUT, `audit-${W}x${H}.txt`), out);
await page.screenshot({ path: path.join(OUT, `serve-${W}x${H}.png`) });
// CLIP="x,y,w,h" 只拍一块（看局部用，比如左下火候阀）
if (process.env.CLIP) {
  const [x, y, w, h] = process.env.CLIP.split(',').map(Number);
  await page.screenshot({ path: path.join(OUT, `clip-${W}x${H}.png`), clip: { x, y, width: w, height: h } });
}
await browser.close();
