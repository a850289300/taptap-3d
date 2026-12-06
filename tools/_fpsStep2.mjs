import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500); await p.mouse.click(400, 200);
await p.waitForTimeout(2500);
const fps = () => p.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const t = () => { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(t); else r(Math.round(n * 1000 / (performance.now() - t0))); }; requestAnimationFrame(t); }));
console.log('A 原始:', await fps());
// B: 只把超大阴影去掉（遮罩仍在，tick 仍在跑）
await p.evaluate(() => { const st = document.createElement('style'); st.textContent = '#tutSpot{box-shadow:0 0 0 9999px rgba(24,12,2,.44)!important}'; document.head.appendChild(st); const s = document.getElementById('tutSpot'); const keep = s.style.cssText; s.style.boxShadow = 'none'; s.style.background = 'rgba(24,12,2,.44)'; });
await p.waitForTimeout(500);
console.log('B 去阴影(改底色):', await fps());
// C: 恢复阴影再停 tick
await p.evaluate(() => { const s = document.getElementById('tutSpot'); s.style.boxShadow = ''; s.style.background = ''; window.UI.tutTick = function () {}; });
await p.waitForTimeout(400);
console.log('C 停 tick:', await fps());
await b.close();
