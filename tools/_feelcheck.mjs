// tools/_feelcheck.mjs — 手感自检：备菜四类动作的真点击命中率 / 连点节流 / 按钮尺寸 / 两种朝向的遮挡
// 用法: node tools/_feelcheck.mjs [tag]   输出 .run/local/shots/feel-*.png
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const TAG = process.argv[2] || 'a';
const URL_BASE = process.env.GAME_URL || 'http://localhost:8788/';
const OUT = '.run/local/shots';
fs.mkdirSync(OUT, { recursive: true });

const lines = [];
const P = (k, v) => lines.push('  ' + String(k).padEnd(24) + ' ' + v);

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion',
    '--hide-scrollbars', '--use-gl=angle', '--use-angle=d3d11'],
});
const errs = [];
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0, 140)));

await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const g = window.Game;
  g.S.tutDone = 1;
  g.S.day = 10;                 // 解锁全部菜，备菜动作才能逐类测
  document.querySelectorAll('.modal.show, #tut.show').forEach((m) => m.classList.remove('show'));
  document.body.classList.remove('tut-lock');
});
await page.waitForTimeout(200);

const shot = (n) => page.screenshot({ path: path.join(OUT, `feel-${TAG}-${n}.png`) });
const vp = () => page.evaluate(() => ({ w: innerWidth, h: innerHeight }));

await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(2600);

/* 屏幕坐标：板面（板中心往上偏一点） / 板外偏 90px */
async function boardPx() {
  return page.evaluate(() => {
    const p = window.World.prepScreen();
    return p ? { x: p.x * innerWidth, y: p.y * innerHeight } : null;
  });
}

/* 当前进度；备菜被收掉（客人走/串场）返回 -1 */
function progOf() {
  return page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -1; });
}

async function startDishKeep() {
  const st = await page.evaluate(() => {
    const g = window.Game, q = g.day().queue[0];
    return q ? (q.dish ? q.dish.id : q.want) : null;
  });
  return st;
}

/* 开一道指定菜（sandbox 里直接 tapDish），挑对主料，返回备菜状态 */
async function openPrep(dishId, nth) {
  // 先清场：上一次备菜（或前一节残留）没收的话，tapDish 不会生效
  await page.evaluate(() => { try { window.Game.prepCancel(); } catch (e) {} });
  await page.waitForTimeout(260);
  const idx = await page.evaluate((id) => window.Game.DISHES.findIndex((d) => d.id === id), dishId);
  // tapDish 需要队首有客人
  const hasQ = await page.evaluate(() => (window.Game.day().queue || []).length);
  if (!hasQ) {
    await page.evaluate(() => { const W = window.World; W.spawnCustomer(0, W.ST.queueZ - 1.8, 'normal'); });
    await page.waitForTimeout(1400);
  }
  await page.evaluate((i) => window.Game.tapDish(i), idx);
  // tapDish 可能要等队首坐下才生效：轮询到 prep 真的开起来
  let st = null;
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(180);
    st = await page.evaluate(() => JSON.parse(JSON.stringify(window.Game.prepState() || null)));
    if (st) break;
  }
  if (!st) {
    const diag = await page.evaluate(() => {
      const d = window.Game.day();
      const q = (d.queue || [])[0];
      return { phase: window.Game.S.phase, q: (d.queue || []).length, qs: q && q.state, want: q && (q.dish ? q.dish.id : q.want), inPan: !!d.dish };
    });
    P('tapDish 失败', dishId + ' → ' + JSON.stringify(diag));
    return null;
  }
  if (st.step === 'pick') {
    await page.evaluate(() => {
      const s = window.Game.prepState();
      const b = document.querySelector('.pb-mat[data-mat="' + s.mat + '"]');
      if (b) b.click();
    });
    await page.waitForTimeout(700);
  }
  return page.evaluate(() => JSON.parse(JSON.stringify(window.Game.prepState() || {})));
}

async function tapBoard(dx = 0, dy = -14) {
  const b = await boardPx();
  if (!b) return null;
  await page.mouse.click(b.x + dx, b.y + dy);
  return b;
}

/* ---- 1. 四类动作：真点击能不能推进度 ---- */
const types = [
  ['cut', 'noodle', 4],       // 爆炒河粉 spec 4
  ['egg', 'coldnoodle', 2],   // 烤冷面
  ['rinse', 'chowmein', 2],   // 豉油炒面
  ['peel', 'squid', 1],       // 铁板鱿鱼
];
for (const [act, dish, spec] of types) {
  const st0 = await openPrep(dish);
  await shot(act + '-0');
  const b = await boardPx();
  let ok = 0, tries = 0;
  for (let i = 0; i < 8; i++) {
    const cur = await page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -1; });
    if (cur < 0) break;   // 备菜被收掉了（客人走/串场），不要在空状态上硬切
    if (cur >= 8) break;
    tries++;
    const before = cur;
    await tapBoard();
    await page.waitForTimeout(180);
    const after = await page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -1; });
    if (after < 0) break;
    if (after > before) ok++;
    if (after === before && i === 0) P(act + ' 首下未命中', `prog=${after} 板屏幕位=${b && Math.round(b.x) + ',' + Math.round(b.y)}`);
  }
  const st1 = await page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -9; });
  P(act + ' 动作', `${dish} 命中 ${ok}/${tries} → prog ${st0 ? st0.prog : '-'}→${st1}（spec ${spec}）`);
  await shot(act + '-done');
  // 收尾：硬重置锅（只用于自检脚本，真实玩法靠 plate/washPan）
  await page.evaluate(() => {
    const g = window.Game, d = g.day();
    try { g.prepCancel(); } catch (e) {}
    d.dish = null; d.doneness = 0; d.stirCount = 0; d.prepBonus = null;
    d.washNeeded = false; d.plateLock = 0;
  });
  await page.waitForTimeout(400);
}

/* ---- 2. 点食材（不是板面）算不算：玩家多半对着菜戳 ---- */
{
  const ok0 = await openPrep('stinky');   // 臭豆腐 cut
  if (!ok0) { P('点菜面测试', '跳过（备菜没开起来）'); } else {
  const b = await boardPx();
  const before = await progOf();
  await (async () => {
    await page.mouse.click(b.x, b.y - 34);            // 菜面上方 34px
    await page.waitForTimeout(200);
    const mid = await progOf();
    await page.mouse.click(b.x + 74, b.y - 10);       // 板右外侧 74px
    await page.waitForTimeout(200);
    const far = await progOf();
    P('点菜面/点板外', `开始 ${before} → 菜面 ${mid} → 板外 ${far}`);
  })();
  await page.evaluate(() => { window.Game.prepCancel(); });
  await page.waitForTimeout(300);
  }
}

/* ---- 3. 连点节流：40ms 一下连敲 8 下，能进几段 ---- */
{
  const okB = await openPrep('beef');   // 铁板牛柳 spec 8
  if (!okB) { P('连点测试', '跳过（备菜没开起来）'); } else {
  const b = await boardPx();
  const t0 = Date.now();
  for (let i = 0; i < 8; i++) {
    await page.mouse.click(b.x, b.y - 14);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(260);
  const prog = await progOf();
  P('8 连点(40ms)', `prog=${prog} 用时${Date.now() - t0}ms`);
  await page.evaluate(() => { window.Game.prepCancel(); });
  await page.waitForTimeout(300);
  }
}

/* ---- 4. 按钮尺寸 / 气泡与砧板相对位置 ---- */
{
  const st = await openPrep('tofu');
  const info = await page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y) }; };
    const p = window.World.prepScreen();
    return {
      chop: r('#btnChop'), ok: r('#btnPrepOk'), bub: r('#prepBub'),
      board: p ? { x: Math.round(p.x * innerWidth), y: Math.round(p.y * innerHeight) } : null,
      vw: innerWidth, vh: innerHeight,
    };
  });
  P('切/下锅按钮', `${info.chop ? info.chop.w + 'x' + info.chop.h : '无'} / ${info.ok ? info.ok.w + 'x' + info.ok.h : '无'}`);
  P('气泡/砧板', `气泡 ${info.bub && info.bub.x + ',' + info.bub.y + ' ' + info.bub.w + 'x' + info.bub.h} · 板 ${info.board && info.board.x + ',' + info.board.y}`);

  // 横屏：气泡尾巴应指着板子且不压锅
  const overlap = await page.evaluate(() => {
    const hit = (a, b) => a && b && !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
    const R = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    return { pan: hit(R('#prepBub'), R('#heatRow')), heat: hit(R('#prepBub'), R('#heatRow')), hud: hit(R('#prepBub'), R('#hud')) };
  });
  P('气泡压到谁', `锅飘字=${overlap.pan} 火候条=${overlap.heat} 顶栏=${overlap.hud}`);
  await shot('layout-landscape');
  await page.evaluate(() => { window.Game.prepCancel(); });
  await page.waitForTimeout(300);
}

/* ---- 5. 竖屏 390x844 ---- */
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  const st = await openPrep('noodle');
  await shot('portrait');
  const b = await boardPx();
  const before = await progOf();
  if (b && b.y > 0 && b.y < 844 && before >= 0) {
    await page.mouse.click(b.x, b.y - 10);
    await page.waitForTimeout(250);
  }
  const after = await progOf();
  P('竖屏点击板', `板屏幕位 ${b ? Math.round(b.x) + ',' + Math.round(b.y) : '不在屏内'} · prog ${before}→${after}`);
  const fit = await page.evaluate(() => {
    const R = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), out: b.x < 0 || b.y < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 }; };
    return { bub: R('#prepBub'), chop: R('#btnChop'), ok: R('#btnPrepOk') };
  });
  P('竖屏气泡越界', JSON.stringify(fit.bub));
  P('竖屏按钮越界', `切=${fit.chop && fit.chop.out} 下锅=${fit.ok && fit.ok.out}`);
}

/* ---- 6. 上锅 / 出锅手感：从「下锅」到「能出锅」要几下 ---- */
{
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(600);
  const okC = await openPrep('bean');
  const b = okC ? await boardPx() : null;
  if (!b) { P('下锅测试', '跳过（板子不在屏上）'); } else {
  for (let i = 0; i < 4; i++) { await page.mouse.click(b.x, b.y - 14); await page.waitForTimeout(150); }
  await page.evaluate(() => { window.Game.prepFinish(); });
  await page.waitForTimeout(900);
  const inPan = await page.evaluate(() => { const d = window.Game.day(); return { dish: d.dish && d.dish.id, doneness: +(d.doneness || 0).toFixed(2), prepWin: +(d.prepWin || 1).toFixed(3) }; });
  P('备菜→下锅', JSON.stringify(inPan));
  const stirs = await page.evaluate(async () => {
    const g = window.Game;
    let n = 0;
    for (let i = 0; i < 60; i++) {
      if (g.canPlate()) break;
      g.toss(); n++;
      await new Promise((r) => setTimeout(r, 90));
    }
    const d = g.day();
    return { hops: n, doneness: +(d.doneness || 0).toFixed(2), canPlate: g.canPlate() };
  });
  P('翻炒到可出锅', JSON.stringify(stirs));
  await shot('pan-ready');
  const pl = await page.evaluate(() => { const g = window.Game; const m0 = g.S.money; g.addSeason('scallion'); g.plate(); return { money0: m0, money1: g.S.money, txt: g.day().lastPlateTxt || '' }; });
  P('出锅', JSON.stringify(pl));
  await page.waitForTimeout(600);
  await shot('served');
  }
}

P('console 错误', errs.length ? errs.slice(0, 5).join(' | ') : '0');
console.log(lines.join('\n'));
await browser.close();
