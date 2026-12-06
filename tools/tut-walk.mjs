// 新手教程逐步骤走查：像玩家一样点真 DOM，每步核对「高亮是不是指在对的东西」
// 用法：node tools/tut-walk.mjs  （需先 node tools/serve.js 8788）
//       GAME_URL=http://localhost:8788/ node tools/tut-walk.mjs
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'fs';
import path from 'path';

const URL_BASE = process.env.GAME_URL || 'http://localhost:8788/';
const OUT = '.run/tut';
fs.mkdirSync(OUT, { recursive: true });

const rows = [];
const P = (step, hl, note) => rows.push(`${String(step).padEnd(6)} hl=${String(hl).padEnd(30)} ${note || ''}`);

const browser = await chromium.launch({
  headless: false,
  channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'],
});
const page = await browser.newPage({ viewport: { width: +(process.env.W || 780), height: +(process.env.H || 360) }, deviceScaleFactor: +(process.env.DPR || 1) });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0, 200)));

await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto(URL_BASE, { waitUntil: 'load' });
await page.waitForTimeout(1800);

const tut = () => page.evaluate(() => (window.UI && UI.__tut ? UI.__tut() : null));
const shot = (n) => page.screenshot({ path: path.join(OUT, `tut-${n}.png`) });
const stepNo = async () => { const t = await tut(); return t ? t.i : -1; };

// 等到教程进入第 n 步（异步切换，比如换屏后渲染）
async function waitStep(n, ms = 9000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await tut();
    if (t && t.active && t.i >= n) return t;
    await page.waitForTimeout(120);
  }
  const t = await tut();
  throw new Error(`等第 ${n} 步超时，当前 ${t ? JSON.stringify(t) : 'null'}`);
}
async function expectHl(n, needle, note) {
  const t = await waitStep(n);
  await page.waitForTimeout(160);
  const t2 = await tut();
  // hl = '#btnGo' / '.dish.want'；dish = 高亮元素的 data-dish（菜架按钮靠它区分菜）
  const hl = (t2.hl || '') + '';
  const dish = (t2.dish || '') + '';
  const ok = needle === null ? !hl : (hl.includes(needle) || dish === needle);
  P(n + 1, hl + (dish ? '[' + dish + ']' : ''), (ok ? 'OK  ' : 'FAIL') + ' 期待 ' + (needle === null ? '(无高亮)' : needle) + ' | sel=' + t2.sel + (note ? ' | ' + note : ''));
  if (!ok) throw new Error(`第 ${n + 1} 步高亮不对：${hl}(${dish}) 不含 ${needle}`);
  return t2;
}

try {
  // 1 出摊
  await expectHl(0, 'btnGo');
  await shot('01-go');
  await page.click('#btnGo');
  // 2 选地点
  await expectHl(1, 'card');
  await shot('02-pick');
  await page.click('#pickCards .card');
  // 3 骑车
  await expectHl(2, 'btnBoost');
  await shot('03-ride');
  await page.evaluate(() => window.Game.holdRide(true));
  for (let i = 0; i < 160; i++) {
    const ph = await page.evaluate(() => window.Game.S.phase);
    if (ph !== 'ride') break;
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => window.Game.holdRide(false));

  // 4 看单下锅：第一位客人应该是「铁锅炒饭·微辣」，高亮菜架里的炒饭
  let t4 = null;
  for (let i = 0; i < 80; i++) {
    t4 = await tut();
    if (t4 && t4.i === 3 && t4.dish === 'rice') break;
    await page.waitForTimeout(200);
  }
  const front = await page.evaluate(() => {
    const q = window.Game.__D() && window.Game.__D().queue && window.Game.__D().queue[0];
    return q ? { dish: q.dish.id, want: q.want } : null;
  });
  if (!front || front.dish !== 'rice' || front.want.chili !== 2) throw new Error('首客没有固定成炒饭·多辣：' + JSON.stringify(front));
  await expectHl(3, 'rice', '首客=' + JSON.stringify(front));
  await shot('04-order');
  await page.click('#shelf .dish[data-dish="rice"]');

  // 5 撒辣：必须指真正的辣罐，而且“多辣”要撒两下（撒料有 0.35s 冷却）
  await expectHl(4, 'sc-chili');
  await shot('05-chili');
  await page.click('#seasonRow .sc-chili');
  await page.waitForTimeout(450);
  await shot('05b-chili-one');        // 只撒一下：“微辣”还不够，“多辣”还得再来一下
  await page.click('#seasonRow .sc-chili');
  await page.waitForTimeout(350);
  const t5 = await tut();
  P('4b', '(撒完两下)', 'i=' + t5.i + ' 高亮=' + t5.hl + ' · 文案=' + (t5.text || '').slice(0, 28));

  // 6 颠锅 → 8 下
  await expectHl(5, 'btnToss');
  await shot('06-toss');
  // 颠锅 8 下：键和动作合成一个 tick，避免“刚进绿区又点了一下”把第 7 步（出锅）直接跳过去
  for (let i = 0; i < 40; i++) {
    const st = await page.evaluate(() => {
      const G = window.Game, D = G.__D();
      const need = G.CFG.stirNeed || 8;
      const can = !!(G.canPlate && G.canPlate());
      if ((D.stirCount || 0) < need && !can) G.toss();
      return { i: (window.UI.__tut() || {}).i, stir: D.stirCount || 0, need: need, can: can };
    });
    if (st.i > 5) break;
    if (st.stir >= st.need) break;
    await page.waitForTimeout(180);
  }
  // 7 出锅：高亮还在同一个键上（它已经变成「出锅」）
  await expectHl(6, 'btnToss');
  // 同一个键：熟了才变「✅ 出锅」，没熟前仍写「🔥 颠锅」——高亮不该跑、文字要能指导
  const lbl0 = await page.evaluate(() => (document.getElementById('btnToss') || {}).textContent.replace(/\s+/g, ''));
  P(6.5, '(抵达第7步时的键)', lbl0);
  let plated = false, waited = 0;
  for (let i = 0; i < 80; i++) {
    const st = await page.evaluate(() => ({
      can: !!(window.Game.canPlate && Game.canPlate()),
      lbl: (document.getElementById('btnToss') || {}).textContent.replace(/\s+/g, ''),
    }));
    if (st.can || /出锅/.test(st.lbl)) {
      P('6.6', '(熟了)', 'canPlate=true · 键=' + st.lbl + ' · 等了 ' + waited + 'ms');
      await page.waitForTimeout(150);
      await shot('07-plate');            // 第 7 步该是这样：键已变「✅ 出锅」
      await page.click('#btnToss');
      plated = true;
      break;
    }
    await page.evaluate(() => window.advanceTime(250));
    await page.waitForTimeout(100);
    waited += 250;
  }
  if (!plated) throw new Error('颠够 8 下后一直没能出锅（canPlate 永远 false）');
  await page.waitForTimeout(400);
  await page.click('#btnToss');
  await page.waitForTimeout(400);

  // 出锅结算必须对得上“多辣两下”这件事：口味刚好 + 小费到手
  const lp = await page.evaluate(() => {
    const p = window.Game.__D().lastPlate;
    return p ? { score: p.score, price: Math.round(p.price), note: p.demandNote, match: p.match, wantChili: p.want && p.want.chili } : null;
  });
  P('7b', '(出锅结算)', JSON.stringify(lp));
  if (!lp || !/口味刚好/.test(lp.note || '')) throw new Error('首单口味没对上：' + JSON.stringify(lp));

  // 8 收钱
  await expectHl(7, 'cashPile');
  await shot('08-cash');
  await page.click('#cashPile');
  await page.waitForTimeout(300);


  // 9 巡检收摊：收完钱就直接吹哨（不再磨 8 单）
  const t10 = await expectHl(8, 'btnPack');
  await page.waitForTimeout(500);
  const ph10 = await page.evaluate(() => ({ phase: window.Game.S.phase, served: window.Game.__D().served, goal: (window.Game.__D().dgoal || {}).need }));
  P(9.5, '(phase)', JSON.stringify(ph10) + ' scr=' + t10.scr);
  if (ph10.phase !== 'alert') throw new Error('收完第一单没吹哨，phase=' + ph10.phase);
  await shot('09-pack');
  // 按住收摊
  await page.evaluate(() => {
    const b = document.getElementById('btnPack');
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true }));
  });
  for (let i = 0; i < 40; i++) {
    await page.evaluate(() => window.advanceTime(200));
    const ph = await page.evaluate(() => window.Game.S.phase);
    if (ph !== 'alert') break;
  }
  await page.evaluate(() => {
    const b = document.getElementById('btnPack');
    b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true }));
  });
  await page.waitForTimeout(400);
  const phRun = await page.evaluate(() => window.Game.S.phase);
  P(9.7, '(收摊后)', phRun);
  await shot('09b-chase');

  // 追逃：一直按住冲刺（Game.sprint，不是骑车那个 holdRide）→ 应该能脱逃
  if (phRun === 'chase') {
    await page.evaluate(() => window.Game.sprint(true));
    for (let i = 0; i < 120; i++) {
      await page.evaluate(() => window.advanceTime(300));
      const ph = await page.evaluate(() => window.Game.S.phase);
      if (ph !== 'chase') break;
    }
    await page.evaluate(() => window.Game.sprint(false));
    const res = await page.evaluate(() => ({ caught: !!window.Game.__D().caught, escaped: !!window.Game.__D().escaped, gap: window.Game.__D().chaserGap }));
    P(9.8, '(追逃结果)', JSON.stringify(res));
    if (!res.escaped) throw new Error('教程期按住冲刺没逃掉：' + JSON.stringify(res));
  }
  await waitStep(9, 20000);
  await expectHl(9, 'btnNext');
  await shot('10-result');
  await page.click('#btnNext');
  await page.waitForTimeout(600);

  // 11 回屋升级
  const t12 = await expectHl(10, 'btnUp');
  P(10.5, '(scr)', t12.scr);
  await shot('11-home');

  // 收尾：直接出门 = 结束教程
  const ends = await page.evaluate(async () => {
    window.Game.goPick();
    await new Promise((r) => setTimeout(r, 300));
    window.Game.depart('alley');
    // 出门偶尔要等两帧才结算完，多给几次机会，别把拖动当成失败
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (!window.UI.__tut().active) break;
    }
    return { active: window.UI.__tut().active, i: window.UI.__tut().i };
  });
  P('end', '(tutorial)', JSON.stringify(ends));
  if (ends.active) throw new Error('教程没有在出门后结束');

  /* ---- 场景 2：客人「不要辣」时绝不能指辣椒（用户报的那个 bug）---- */
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.waitForTimeout(1800);
  await expectHl(0, 'btnGo'); await shot('20-go'); await page.click('#btnGo');
  await expectHl(1, 'card'); await page.click('#pickCards .card');
  await expectHl(2, 'btnBoost');
  await page.evaluate(() => window.Game.holdRide(true));
  for (let i = 0; i < 160; i++) {
    const ph = await page.evaluate(() => window.Game.S.phase);
    if (ph !== 'ride') break;
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => window.Game.holdRide(false));
  let tB = null;
  for (let i = 0; i < 80; i++) { tB = await tut(); if (tB && tB.i === 3) break; await page.waitForTimeout(200); }
  // 等首位客人排队完毕，再把他的要求改成「不放辣」
  for (let i = 0; i < 40; i++) {
    const n = await page.evaluate(() => ((window.Game.__D() || {}).queue || []).length);
    if (n > 0) break;
    await page.waitForTimeout(200);
  }
  await page.evaluate(() => { const q = window.Game.__D().queue[0]; q.want = { chili: 0, extra: null }; });
  await page.waitForTimeout(260);
  tB = await tut();
  const dishB = tB.dish || 'rice';
  P('2-4', '.' + tB.hl, '不辣订单：高亮菜架 data-dish=' + dishB);
  await page.click('#shelf .dish[data-dish="' + dishB + '"]');
  // 下锅后采样 1.5s：整段时间都不允许把辣椒罐点亮
  let bad = null, nochiliTxt = '';
  for (let i = 0; i < 15; i++) {
    const t = await tut();
    if (t && (t.hl || '').indexOf('sc-chili') >= 0) bad = t;
    if (i === 3) { nochiliTxt = (t && t.text) || ''; await shot('21-nochili'); }
    await page.waitForTimeout(100);
  }
  P('2-4b', '(不辣那一步的文案)', nochiliTxt || '(空)');
  await shot('21b-nochili-later');
  const afterB = await tut();
  P('2-5', bad ? bad.hl : '(从没指辣椒)', bad ? 'FAIL  不辣订单还指辣椒' : 'OK  不辣全程不指辣椒 · i=' + afterB.i);
  if (bad) throw new Error('不辣订单仍然高亮辣椒');
  if (afterB.i === 4) throw new Error('不辣订单卡在「撒辣」这一步 i=4');
} catch (e) {
  rows.push('EXCEPTION: ' + e.message);
  await shot('99-fail');
} finally {
  console.log(rows.join('\n'));
  if (errs.length) console.log('PAGE ERRORS:\n' + errs.slice(0, 12).join('\n'));
  await browser.close();
}
