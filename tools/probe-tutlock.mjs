/**
 * 探针：教程第 3 步（点菜）时，非高亮菜卡到底能不能点到？
 */
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const URL = 'http://localhost:8788/index.html?' + Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.goto(URL);
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.reload();
for (let k = 0; k < 40; k++) {
  if (await page.evaluate(() => window.UI && UI.__tut && UI.__tut().active)) break;
  await sleep(250);
}
/* 走到第 3 步 */
const clickHl = async () => {
  const p = await page.evaluate(() => {
    const el = document.querySelector('.tut-hl');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 2 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  });
  if (p) await page.mouse.click(p.x, p.y);
};
await clickHl(); await sleep(600);
await clickHl(); await sleep(900);
for (let k = 0; k < 10; k++) {
  const i = await page.evaluate(() => UI.__tut().i);
  if (i >= 3) break;
  const p = await page.evaluate(() => {
    const el = document.querySelector('.tut-hl');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 2 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  });
  if (p) { await page.mouse.move(p.x, p.y); await page.mouse.down(); await sleep(1200); await page.mouse.up(); }
  await sleep(500);
}
await sleep(800);
const info = await page.evaluate(() => {
  const t = UI.__tut();
  const cards = [...document.querySelectorAll('#shelf .dish')].map((el) => {
    const r = el.getBoundingClientRect();
    return {
      dish: el.getAttribute('data-dish'), hl: el.classList.contains('tut-hl'),
      pe: getComputedStyle(el).pointerEvents, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      inline: el.getAttribute('style') || '',
    };
  });
  const c = cards.find((x) => !x.hl && x.rect[2] > 20);
  let top = null;
  if (c) {
    const el = document.elementFromPoint(c.rect[0] + c.rect[2] / 2, c.rect[1] + c.rect[3] / 2);
    top = el ? (el.id || el.className || el.tagName) + ' <' + el.tagName + '>' : 'null';
  }
  return { i: t.i, hl: t.hl, bodyClass: document.body.className, cards: cards.slice(0, 6), topAtOther: top };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
