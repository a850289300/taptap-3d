import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500); await p.mouse.click(400, 200);
await p.waitForTimeout(2200);
console.log(JSON.stringify(await p.evaluate(() => {
  const d = document.getElementById('tutDim');
  const bits = d ? Array.from(d.children).map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), getComputedStyle(x).background.slice(0, 22)]; }) : null;
  const s = document.getElementById('tutSpot');
  return { dimExists: !!d, dimDisplay: d && getComputedStyle(d).display, dimZ: d && getComputedStyle(d).zIndex, bits, spotZ: s && getComputedStyle(s).zIndex, spot: s && s.style.cssText.slice(0, 90) };
}), null, 0));
await b.close();
