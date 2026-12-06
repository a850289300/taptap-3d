import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'] });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
// await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });   // 模拟中低端手机
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1800);
await p.mouse.click(400, 200);

const measure = async (label, ms = 4000) => {
  const r = await p.evaluate((dur) => new Promise((res) => {
    const t = []; let last = performance.now(); const t0 = last;
    const tick = () => {
      const n = performance.now(); t.push(n - last); last = n;
      if (n - t0 < dur) requestAnimationFrame(tick);
      else { t.sort((a, b) => a - b); res({ n: t.length, p50: +t[Math.floor(t.length * 0.5)].toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1), worst: +t[t.length - 1].toFixed(1), fps: +(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(1) }); }
    };
    requestAnimationFrame(tick);
  }), ms);
  console.log(label, JSON.stringify(r));
};
// 教程进行中（新手第一天，服务屏）
await p.evaluate(() => { const g = window.Game; g.S.tutDone = 0; g.enterCookSandbox(); window.UI.showPhase('serve'); });
await p.waitForTimeout(1500);
console.log('tutActive=', await p.evaluate(() => !!(window.UI && document.body.classList.contains('tut-lock')) || !!document.querySelector('.tut-tip:not(.hide)')));
await measure('教程中:');
// 关掉教程
await p.evaluate(() => { const g = window.Game; g.S.tutDone = 1; try { g.save && g.save(); } catch (e) {} document.body.classList.remove('tut-lock'); const t = document.querySelector('.tut-tip'); if (t) t.classList.add('hide'); });
await p.waitForTimeout(800);
await measure('教程后:');
await b.close();
