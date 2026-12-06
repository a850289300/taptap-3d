/**
 * tools/shelf-check.mjs — 验证「第 2 天菜架有臭豆腐」且 showPhase 不再抛错
 */
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:8788/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
await page.mouse.click(400, 200);
const out = await page.evaluate(() => {
  const ids = () => [...document.querySelectorAll('#shelf .dish')].map((b) => b.getAttribute('data-dish'));
  const res = {};
  res.day1 = ids();
  window.Game.S.day = 2;
  window.UI.showPhase('setup');
  res.day2 = ids();
  window.Game.S.day = 9;
  window.UI.showPhase('setup');
  res.day9 = ids();
  return res;
});
console.log('day1 :', out.day1.join(','));
console.log('day2 :', out.day2.join(','));
console.log('day9 :', out.day9.join(','));
console.log('errors:', errs.length ? errs.slice(0, 3) : 0);
await browser.close();
process.exit(errs.length ? 1 : 0);
