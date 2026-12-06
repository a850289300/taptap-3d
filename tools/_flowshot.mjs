// 全流程走一遍并留图：开摊→备菜→下锅→翻炒→撒辣→出锅→交单→夜市全景
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errs = [];
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
await page.goto('http://localhost:8788/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8788/', { waitUntil: 'load' });
await page.waitForTimeout(1600);
await page.evaluate(() => {
  const g = window.Game; g.S.tutDone = 1; g.S.day = 10;
  document.querySelectorAll('.modal.show, #tut.show').forEach((m) => m.classList.remove('show'));
  document.body.classList.remove('tut-lock');
  // 截图用途：持续把教程浮层/锁抹掉，避免它抢点击
  setInterval(() => {
    document.body.classList.remove('tut-lock');
    document.querySelectorAll('#tut.show, .modal.show').forEach((m) => m.classList.remove('show'));
    if (window.Game && window.Game.S) window.Game.S.tutDone = 1;
  }, 120);
});
// 1) 夜市全景（含后视小窗）
await page.evaluate(() => { const g = window.Game; g.S.day = 10; g.enterNight ? g.enterNight() : null; });
await page.waitForTimeout(2600);
await page.screenshot({ path: '.run/local/shots/f-full-night.png' });

// 2) 备菜 + 切到 2 段
await page.evaluate(() => { const g = window.Game; g.S.day = 10; g.enterCookSandbox(); });
await page.waitForTimeout(2400);
await page.evaluate(() => {
  const g = window.Game; g.S.tutDone = 1; g.S.tutStep = 99;
  document.querySelectorAll('#tut.show, .modal.show').forEach((m) => m.classList.remove('show'));
  document.body.classList.remove('tut-lock');
});
const idx = await page.evaluate(() => window.Game.DISHES.findIndex((d) => d.id === 'noodle'));
await page.evaluate((i) => { const g = window.Game, d = g.day(); d.dish = null; d.doneness = 0; d.stirCount = 0; g.tapDish(i); }, idx);
await page.waitForTimeout(600);
await page.evaluate(() => { const s = window.Game.prepState(); if (s && s.step === 'pick') { const b = document.querySelector('.pb-mat[data-mat="' + s.mat + '"]'); if (b) b.click(); } });
await page.waitForTimeout(700);
await page.screenshot({ path: '.run/local/shots/f-prep-open.png' });
const sp = await page.evaluate(() => { const p = window.World.prepScreen(); return { x: Math.round(p.x * innerWidth), y: Math.round(p.y * innerHeight) }; });
await page.mouse.click(sp.x, sp.y - 6);
await page.waitForTimeout(300);
await page.mouse.click(sp.x, sp.y - 6);
await page.waitForTimeout(400);
await page.screenshot({ path: '.run/local/shots/f-prep-4.png' });
await page.mouse.click(sp.x, sp.y - 6);
await page.waitForTimeout(500);
await page.screenshot({ path: '.run/local/shots/f-prep-8.png' });

// 3) 下锅 → 翻炒到可出锅 → 撒辣
console.log('备菜状态', await page.evaluate(() => { const s = window.Game.prepState(); return JSON.stringify(s); }));
await page.evaluate(() => { document.body.classList.remove('tut-lock'); document.querySelectorAll('#tut.show').forEach((m) => m.classList.remove('show')); });
await page.click('#btnPrepOk');
await page.waitForTimeout(900);
await page.screenshot({ path: '.run/local/shots/f-cook.png' });
await page.evaluate(async () => {
  const g = window.Game;
  for (let i = 0; i < 80; i++) { if (g.canPlate()) break; g.toss(); await new Promise((r) => setTimeout(r, 90)); }
});
await page.waitForTimeout(300);
await page.screenshot({ path: '.run/local/shots/f-cooked.png' });
console.log('可出锅', await page.evaluate(() => window.Game.canPlate()), '熟度', await page.evaluate(() => +(window.Game.day().doneness || 0).toFixed(1)));
console.log('结算面文案', await page.evaluate(() => { const d = window.Game.day(); return JSON.stringify({ prepBonus: d.prepBonus, txt: d.prepBonusText || null }); }));
await browser.close();
console.log('错误', errs.length ? errs.slice(0, 4) : 0);
