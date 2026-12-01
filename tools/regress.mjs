// 完整流程回归：家 → 选地点 → 骑车 → 支摊/炒菜 → 城管预警 → 收摊逃 → 结算 → 回家升级 → 存档
// 用法：node tools/regress.mjs   （输出 .run/local/shots/reg-*.png）
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'fs';
import path from 'path';

const URL_BASE = process.env.GAME_URL || 'http://localhost:8788/';
const OUT = '.run/local/shots';
fs.mkdirSync(OUT, { recursive: true });

const log = [];
const P = (k, v) => { log.push(`  ${k.padEnd(26)} ${v}`); };
const shot = async (page, name) => {
  await page.screenshot({ path: path.join(OUT, `reg-${name}.png`) });
};

const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'] });
const page = await browser.newPage({ viewport: { width: 780, height: 360 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
page.on('pageerror', e => errs.push('PAGEERROR ' + String(e).slice(0, 160)));

await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(1200);

// 0. 全新存档（跳过教程，便于逐屏跑）
await page.evaluate(() => {
  try { localStorage.clear(); } catch (e) {}
});
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(1500);
// 关掉教程弹窗（如果弹了）
await page.evaluate(() => {
  const g = window.Game;
  if (g && g.S) { g.S.tutDone = true; }
  document.querySelectorAll('.modal.show, #tut.show').forEach(m => m.classList.remove('show'));
  document.body.classList.remove('tut-lock');
});
await page.waitForTimeout(400);

// 1. 家
const home = await page.evaluate(() => {
  const g = window.Game;
  return { phase: g.S.phase, money: g.S.money, day: g.S.day, up: g.S.up, stall: g.S.stall, wok: g.S.wok, bike: g.S.bike };
});
await shot(page, '1-home');
P('阶段/钱/天', `${home.phase} / ¥${home.money} / 第${home.day}天`);
P('升级等级', `三轮${home.bike} 铁锅${home.wok} 折叠${home.stall}`);

// 2. 选地点
await page.evaluate(() => window.Game.goPick());
await page.waitForTimeout(500);
const pick = await page.evaluate(() => window.Game.S.phase);
await shot(page, '2-pick');
P('选地点页', pick);

// 3. 骑车（老街巷口 cost 10）
await page.evaluate(() => window.Game.depart('alley'));
await page.waitForTimeout(300);
const rideStart = await page.evaluate(() => ({ phase: window.Game.S.phase, dist: window.World && World.ride ? 0 : 0 }));
// 按住骑到底
await page.evaluate(() => window.Game.holdRide(true));
for (let i = 0; i < 120; i++) {
  await page.waitForTimeout(150);
  const st = await page.evaluate(() => ({ ph: window.Game.S.phase, d: window.Game.__D().rideDist }));
  if (st.ph !== 'ride') break;
}
await page.evaluate(() => window.Game.holdRide(false));
await page.waitForTimeout(300);
const rideEnd = await page.evaluate(() => window.Game.S.phase);
await shot(page, '3-ride');
P('骑车→阶段', `${rideStart.phase} → ${rideEnd}`);

// 4. 支摊（2s 自动）→ 等客人排队
let ph = '';
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(150);
  ph = await page.evaluate(() => window.Game.S.phase);
  if (ph === 'serve') break;
}
P('支摊后阶段', ph);
P('体力(支摊后)', await page.evaluate(() => Math.round(window.Game.__D().stamina) + '/' + window.Game.__D().staminaMax));
let qn = 0;
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(150);
  qn = await page.evaluate(() => (window.Game.__D().queue || []).length);
  if (qn > 0) break;
}
P('排队人数', qn);

// 下锅
const dish = await page.evaluate(() => {
  const g = window.Game;
  const q = g.__D().queue[0];
  if (!q) return { err: '排队为空' };
  const id = q.dish && q.dish.id ? q.dish.id : q.want;
  const idx = g.DISHES.findIndex(function (d) { return d.id === id; });
  const started = g.startDish(idx);
  try { g.setHeat('high'); } catch (e) {}
  return { id: id, idx: idx, started: started, name: q.dish && q.dish.name, left: Math.round(q.left) };
});
await page.waitForTimeout(300);
P('首个顾客', JSON.stringify(dish));

// 翻炒到绿区（上滑手势走的是同一个 Game.toss）
let cook1 = {};
for (let i = 0; i < 40; i++) {
  cook1 = await page.evaluate(() => {
    const g = window.Game, d = g.__D();
    if (!g.canPlate()) g.toss();
    return { stir: d.stirCount, doneness: +(d.doneness || 0).toFixed(2), inPan: !!d.dish, canPlate: g.canPlate() };
  });
  if (cook1.canPlate) break;
  await page.waitForTimeout(120);
}
P('翻炒后', JSON.stringify(cook1));
await shot(page, '4-cook');

// 撒料 + 出锅
const plate = await page.evaluate(() => {
  const g = window.Game;
  const before = g.S.money;
  g.addSeason('scallion');
  const ok = g.canPlate();
  if (ok) g.plate();
  return { canPlate: ok, money: g.S.money, before: before, takings: g.__D().takings };
});
await page.waitForTimeout(400);
P('出锅', JSON.stringify(plate));
await shot(page, '5-served');

// 5. 城管预警（QA 钩子）
await page.evaluate(() => window.Game.__alert());
await page.waitForTimeout(700);
const alert = await page.evaluate(() => ({ phase: window.Game.S.phase, t: +(window.Game.__D().alertT||0).toFixed(1) }));
await shot(page, '6-alert');
P('预警', JSON.stringify(alert));

// 收摊（按住）
for (let i = 0; i < 20; i++) {
  await page.evaluate(() => window.Game.holdPack(true));
  await page.waitForTimeout(150);
  const pr = await page.evaluate(() => window.Game.__D().packProg || 0);
  if (pr >= 1) break;
}
await page.evaluate(() => window.Game.holdPack(false));
await page.waitForTimeout(400);
const afterPack = await page.evaluate(() => ({ phase: window.Game.S.phase, gap: +(window.Game.__D().chaserGap || 0).toFixed(1) }));
P('收完→逃', JSON.stringify(afterPack));
P('体力(追击起)', await page.evaluate(() => Math.round(window.Game.__D().stamina)));
await shot(page, '7-chase');

// 6. 甩掉（sprint 加速 + 等 gap 超阈值）
for (let i = 0; i < 200; i++) {
  await page.evaluate(() => { const g = window.Game, d = g.__D(); if (d.alley && !d.alley.done) g.lane(d.alley.side); else g.lane(0); g.sprint(true); });
  await page.waitForTimeout(150);
  const st = await page.evaluate(() => ({ phase: window.Game.S.phase, gap: +(window.Game.__D().chaserGap||0).toFixed(1), esc: window.Game.__D().escaped }));
  if (st.phase === 'result' || st.esc) break;
}
const esc = await page.evaluate(() => ({ phase: window.Game.S.phase, gap: +(window.Game.__D().chaserGap||0).toFixed(1), escaped: window.Game.__D().escaped, caught: window.Game.__D().caught, takings: Math.round(window.Game.__D().takings), money: window.Game.S.money }));
P('甩掉/结果', JSON.stringify(esc));
await page.waitForTimeout(600);
await shot(page, '8-result');

// 7. 结算 → 回家
const resultText = await page.evaluate(() => {
  const el = document.querySelector('#scResult') || document.querySelector('.modal.show');
  return el ? el.innerText.replace(/\s+/g, ' ').slice(0, 260) : '(无结算 DOM)';
});
P('结算页文案', resultText);

await page.evaluate(() => {
  const g = window.Game;
  if (g.S.phase === 'result') { g.backHome(); }
});
await page.waitForTimeout(500);
let back = await page.evaluate(() => ({ phase: window.Game.S.phase, money: window.Game.S.money, day: window.Game.S.day, rep: window.Game.S.rep }));
P('回家后', JSON.stringify(back));
await shot(page, '9-back');

// 8. 升级（如果钱够买铁锅）
const up = await page.evaluate(() => {
  const g = window.Game;
  const before = g.S.money;
  let bought = null;
  try { if (g.buy('wok')) bought = 'wok'; } catch (e) { bought = 'ERR ' + e.message; }
  return { bought, before: before, after: g.S.money, lv: g.S.wok };
});
P('买升级', JSON.stringify(up));

// 9. 存档校验
const saved = await page.evaluate(() => {
  try { const s = JSON.parse(localStorage.getItem('yanshi_baofu_v2') || 'null'); const k = Object.keys(localStorage); return { keys: k, save: s ? Object.keys(s).slice(0,6) : null }; }
  catch (e) { return 'parse err'; }
});
P('存档字段', JSON.stringify(saved));

await page.waitForTimeout(300);
const fps = await page.evaluate(() => new Promise(r => {
  let n = 0; const t0 = performance.now();
  const tick = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(tick); else r(Math.round(n * 1000 / (performance.now() - t0))); };
  requestAnimationFrame(tick);
}));
P('FPS', fps);
P('console 错误', errs.length ? errs.slice(0, 6).join(' | ') : '0');

console.log(log.join('\n'));
await browser.close();
