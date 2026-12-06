// P0 三连验收：刷新补结算 / 加料教学 / 撒料撤销
// 用法：GAME_URL=http://localhost:8791/ node tools/p0-check.mjs
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';

const URL_BASE = process.env.GAME_URL || 'http://localhost:8788/';
const W = +(process.env.W || 844), H = +(process.env.H || 390);
let fails = 0;
const ok = (name, cond, extra) => {
  if (!cond) fails++;
  console.log((cond ? 'OK  ' : 'FAIL') + '  ' + name + (extra ? '   ' + extra : ''));
};

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => { fails++; console.log('PAGE ERROR', e.message); });

async function fresh() {
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.click('#tutSkip').catch(() => {});
  await page.waitForTimeout(250);
}

/* ============ P0-1 摆摊中刷新：不白干，也不能免罚 ============ */
await fresh();
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(700);
// 中途（还在炒）退出：餐钱照给、不扣罚款
const mid = await page.evaluate(() => {
  const S = Game.S, D = Game.__D();
  D.takings = 1000; D.rent = 100; D.served = 3;
  Game.tipMark('qa1');   // 触发一次存档
  const raw = JSON.parse(localStorage.getItem('yanshi_baofu_v2') || '{}');
  return { money: S.money, night: raw.night || null };
});
ok('存盘里有 night 快照', !!mid.night, JSON.stringify(mid.night));
ok('快照 phase=serve 且 takings=1000', mid.night && mid.night.phase === 'serve' && mid.night.takings === 1000);

await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1400);
const afterMid = await page.evaluate(() => {
  const S = Game.S;
  const raw = JSON.parse(localStorage.getItem('yanshi_baofu_v2') || '{}');
  return {
    money: S.money, day: S.day, phase: S.phase,
    night: raw.night || null,
    resShown: !document.getElementById('scResult').classList.contains('hide'),
    title: document.getElementById('resTitle').textContent,
    big: document.getElementById('resBig').textContent,
    note: (document.getElementById('resCity') || {}).textContent || '',
  };
});
ok('刷新后钱到账（1000-100 房租）', Math.abs(afterMid.money - (mid.money + 900)) < 5, `money=${afterMid.money} 期望=${mid.money + 900}`);
ok('结算页弹出且标题是「回来晚了」', afterMid.resShown && /回来晚了/.test(afterMid.title), afterMid.title);
ok('结算页说明了钱的来由', /中途退出/.test(afterMid.note), afterMid.note);
ok('快照已清掉，不会重复结算', !afterMid.night);
ok('天数没有自己跳（等玩家点下一天）', afterMid.day === 1, 'day=' + afterMid.day);

/* 被追时刷新：按被查到算，罚款照扣（堵住“刷新躲罚款”） */
await fresh();
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(600);
const chased = await page.evaluate(() => {
  const S = Game.S, D = Game.__D();
  D.takings = 1000; D.rent = 0; D.fineRate = 0.4;
  Game.__alert();          // 进入预警（等于快被追上了）
  Game.tipMark('qa2');
  const raw = JSON.parse(localStorage.getItem('yanshi_baofu_v2') || '{}');
  return { money: S.money, rep: S.rep, night: raw.night || null };
});
ok('被追时快照记住了 alert 阶段', chased.night && chased.night.phase === 'alert');
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1400);
const afterChased = await page.evaluate(() => ({
  money: Game.S.money, rep: Game.S.rep,
  fine: document.getElementById('resFine').textContent,
  caught: /被逮住了/.test(document.getElementById('resTitle').textContent),
}));
ok('被追时刷新：罚款照扣（1000-400=600）', Math.abs(afterChased.money - (chased.money + 600)) < 5, `money=${afterChased.money} 期望=${chased.money + 600}`);
ok('罚款那一行显示 -400', /400/.test(afterChased.fine), afterChased.fine);
ok('口碑 -15 也照扣', afterChased.rep === chased.rep - 15, `rep ${chased.rep}→${afterChased.rep}`);

/* ============ P0-2 加料需求的一次性教学 ============ */
await fresh();
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(900);
const extraTip = await page.evaluate(async () => {
  const G = window.Game, D = G.__D();
  // 让队首顾客要「多葱」，锅里有菜
  if (!D.dish) G.startDish(0);
  if (D.queue && D.queue[0]) D.queue[0].want = { chili: 1, extra: 'scallion' };
  await new Promise((r) => setTimeout(r, 500));
  const tip = document.getElementById('tipOnce');
  const spot = document.getElementById('tutSpot');
  return {
    tipOn: !!tip && !tip.classList.contains('hide'),
    text: tip ? tip.textContent : '',
    hl: spot ? spot.getAttribute('data-for') || spot.className : '',
  };
});
ok('首次遇到加料单：弹出教学', extraTip.tipOn, extraTip.text.slice(0, 40));
ok('教学文案指向「多葱」', /多葱/.test(extraTip.text), extraTip.text.slice(0, 60));

/* ============ P0-3 撒料可撤销 ============ */
await fresh();
await page.evaluate(() => window.Game.enterCookSandbox());
await page.waitForTimeout(900);
const season = await page.evaluate(async () => {
  const G = window.Game, D = G.__D();
  if (!D.dish) G.startDish(0);
  const used = () => { const s = D.season || {}; return (s.scallion || 0) + (s.chili || 0) + (s.egg || 0); };
  G.addSeason('chili'); await new Promise((r) => setTimeout(r, 420));
  G.addSeason('chili'); await new Promise((r) => setTimeout(r, 420));
  G.addSeason('scallion'); await new Promise((r) => setTimeout(r, 420));
  const full = used();
  const blocked = G.addSeason('egg');
  const undo = G.undoSeason('scallion');
  await new Promise((r) => setTimeout(r, 420));
  const afterUndo = used();
  const eggOk = G.addSeason('egg');
  // HUD 每帧才写数字：轮询到稳定（2s 上限），不在同一 tick 里读
  let capTxt = (document.getElementById('seasonCap') || { textContent: '' }).textContent;
  for (let i = 0; i < 20 && !/^撒料 3\/3$/.test(capTxt); i++) {
    await new Promise((r) => setTimeout(r, 100));
    capTxt = (document.getElementById('seasonCap') || { textContent: '' }).textContent;
  }
  return { full, blocked, undo: !!undo, afterUndo, eggOk: !!eggOk, capTxt, chili: D.season.chili, egg: D.season.egg,
    used: used(), burnt: +(D.burned01 || 0).toFixed(3), rowShown: !document.getElementById('seasonRow').classList.contains('hide') };
});
ok('撒满 3 次后第 4 次被拦', season.full === 3 && season.blocked === false, JSON.stringify(season));
ok('误撒的葱能撤掉（3→2）', season.undo && season.afterUndo === 2);
ok('撤完就能补上真正要的蛋', season.eggOk && season.egg === 1 && season.chili === 2);
ok('计数条跟着变（3/3）', /3\/3/.test(season.capTxt || ''), season.capTxt);

console.log(fails === 0 ? '\n全部通过' : `\n${fails} 项失败`);
await browser.close();
process.exit(fails === 0 ? 0 : 1);
