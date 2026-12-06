import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500); await p.mouse.click(400, 200);
await p.waitForTimeout(2200);
console.log('step1:', await p.evaluate(() => ({ step: (document.getElementById('tutStep') || {}).textContent, dim: getComputedStyle(document.getElementById('tutDim')).display, spot: getComputedStyle(document.getElementById('tutSpot')).display, txt: (document.getElementById('tutText') || {}).textContent })));
await p.screenshot({ path: '.run/local/shots/tut-1.png' });
// 点掉第一步进入下一步，看小目标的洞
await p.evaluate(() => { const n = document.querySelector('.tut-hl'); if (n) n.click(); });
await p.waitForTimeout(900);
console.log('step2:', await p.evaluate(() => ({ step: (document.getElementById('tutStep') || {}).textContent, txt: (document.getElementById('tutText') || {}).textContent })));
await p.screenshot({ path: '.run/local/shots/tut-2.png' });
console.log('errs:', errs.length, errs.slice(0,2));
await b.close();
