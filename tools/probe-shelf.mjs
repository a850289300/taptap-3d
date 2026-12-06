/**
 * 验：第 2 天的菜架里有没有「臭豆腐」，以及顾客会不会点架上没有的菜。
 */
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const URL = 'http://localhost:8788/index.html?' + Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.goto(URL);
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('yanshi_baofu_v2', JSON.stringify({ money: 380, day: 2, rep: 56, bike: 1, wok: 1, stall: 1 }));
});
await page.reload();
await sleep(2500);
console.log('读档:', await page.evaluate(() => ({ day: Game.S.day, money: Game.S.money, rep: Math.round(Game.S.rep) })));
console.log('dishPool:', await page.evaluate(() => Game.dishPool().map((d) => d.id + '/' + d.name)));

/* 出摊 → 选地点 → 骑到底 */
await page.evaluate(() => Game.goPick && Game.goPick());
await sleep(400);
await page.evaluate(() => Game.depart('alley'));
await sleep(300);
await page.evaluate(() => Game.holdRide(true));
for (let i = 0; i < 120; i++) {
  await sleep(150);
  if (await page.evaluate(() => Game.S.phase) !== 'ride') break;
}
await page.evaluate(() => Game.holdRide(false));
for (let i = 0; i < 60; i++) {
  await sleep(150);
  if (await page.evaluate(() => Game.S.phase) === 'serve') break;
}
await sleep(500);
const shelf = await page.evaluate(() => [...document.querySelectorAll('#shelf .dish')].map((b) => ({
  id: b.getAttribute('data-dish'),
  txt: b.innerText.replace(/\s+/g, ' ').trim().slice(0, 18),
  w: Math.round(b.getBoundingClientRect().width),
})));
console.log('菜架:', JSON.stringify(shelf));
console.log('有臭豆腐:', shelf.some((s) => s.id === 'stinky'));

/* 顾客点单是否都在架上 */
await sleep(2500);
const orders = await page.evaluate(() => {
  const out = [];
  const g = window.Game;
  for (let i = 0; i < 40; i++) {
    const w = g.rollWant ? null : null;
    out.push(null);
  }
  return out;
});
const pool = await page.evaluate(() => Game.dishPool().map((d) => d.id));
const want = await page.evaluate(() => (Game.__D().queue || []).map((c) => c.dish && c.dish.id));
console.log('顾客点单:', want, '池:', pool, '是否都在池内:', want.every((id) => !id || pool.includes(id)));
await browser.close();
