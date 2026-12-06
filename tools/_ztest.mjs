import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500); await p.mouse.click(400, 200);
await p.waitForTimeout(2200);
await p.screenshot({ path: '.run/local/shots/z0.png' });
await p.evaluate(() => { document.getElementById('tutDim').style.zIndex = '70'; });
await p.waitForTimeout(250);
await p.screenshot({ path: '.run/local/shots/z70.png' });
console.log(await p.evaluate(() => {
  const c = document.querySelector('canvas');
  return { canvasZ: getComputedStyle(c.parentElement).zIndex, bodyFirst: Array.from(document.body.children).slice(0, 2).map((x) => x.id || x.tagName) };
}));
await b.close();
