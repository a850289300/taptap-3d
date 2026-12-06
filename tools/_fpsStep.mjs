import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500); await p.mouse.click(400, 200);
await p.waitForTimeout(2500);
const fps = () => p.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const t = () => { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(t); else r(Math.round(n * 1000 / (performance.now() - t0))); }; requestAnimationFrame(t); }));
console.log('A 教程全开:', await fps());
// B: 只停 tick（DOM 全留）
await p.evaluate(() => { window.UI.tutTick = function () {}; });
await p.waitForTimeout(400);
console.log('B 停 tick:', await fps());
// C: 再把聚光遮罩藏掉
await p.evaluate(() => { const s = document.getElementById('tutSpot'); if (s) s.style.display = 'none'; });
await p.waitForTimeout(400);
console.log('C 藏遮罩:', await fps());
// D: 再解掉 tut-lock
await p.evaluate(() => { document.body.classList.remove('tut-lock'); });
await p.waitForTimeout(400);
console.log('D 解 lock:', await fps());
await b.close();
