import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:18088/game/index.html', { waitUntil: 'load' });
await p.waitForTimeout(1500);
await p.screenshot({ path: '.run/233/pv2-home.png' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1200); await p.mouse.click(400, 200);
await p.evaluate(() => { const g = window.Game; g.S.tutDone = 1; g.S.day = 9; g.enterCookSandbox(); window.UI.showPhase('serve'); });
await p.waitForTimeout(2200);
await p.screenshot({ path: '.run/233/pv2-cook.png' });
const info = await p.evaluate(() => ({
  fig: !!document.querySelector('[data-fig]'),
  canvas: !!document.querySelector('canvas'),
  ver: (document.querySelector('#verTag') || {}).textContent || '-',
  ads: !!(window.Ads && window.Ads.state && window.Ads.state())
}));
console.log('errs', errs.length, JSON.stringify(info));
await b.close();
