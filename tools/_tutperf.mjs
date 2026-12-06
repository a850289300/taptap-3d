import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1600);
await p.mouse.click(400, 200);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

await p.evaluate(() => {
  window.__lt = { n: 0, total: 0, worst: 0 };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__lt.n++; window.__lt.total += e.duration; if (e.duration > window.__lt.worst) window.__lt.worst = e.duration; } }).observe({ entryTypes: ['longtask'] });
  // 给 tutTick 计时
  const orig = window.UI.tutTick; window.__tt = { calls: 0, total: 0, worst: 0 };
  if (orig) window.UI.tutTick = function (S, D) { const t = performance.now(); orig(S, D); const d = performance.now() - t; window.__tt.calls++; window.__tt.total += d; if (d > window.__tt.worst) window.__tt.worst = d; };
});
await p.evaluate(() => { const g = window.Game; g.S.tutDone = 0; g.enterCookSandbox(); window.UI.showPhase('serve'); });
await p.waitForTimeout(6000);
const on = await p.evaluate(() => ({ lt: window.__lt, tt: window.__tt, hl: !!document.querySelector('.tut-hl'), lock: document.body.classList.contains('tut-lock') }));
console.log('教程中 长任务:', JSON.stringify(on.lt), 'tutTick:', JSON.stringify(on.tt), 'hl:', on.hl);

await p.evaluate(() => { window.__lt = { n: 0, total: 0, worst: 0 }; window.__tt = { calls: 0, total: 0, worst: 0 }; const g = window.Game; g.S.tutDone = 1; try { g.save && g.save(); } catch (e) {} document.body.classList.remove('tut-lock'); const t = document.querySelector('.tut-tip'); if (t) t.classList.add('hide'); document.querySelectorAll('.tut-hl').forEach((x) => x.classList.remove('tut-hl')); });
await p.waitForTimeout(6000);
const off = await p.evaluate(() => ({ lt: window.__lt, tt: window.__tt, hl: !!document.querySelector('.tut-hl') }));
console.log('教程后 长任务:', JSON.stringify(off.lt), 'tutTick:', JSON.stringify(off.tt), 'hl:', off.hl);
await b.close();
