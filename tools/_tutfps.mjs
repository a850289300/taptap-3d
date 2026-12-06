import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500); await p.mouse.click(400, 200);
// 新手教程第一步就在首页
await p.waitForTimeout(2500);
const r = await p.evaluate(() => new Promise((res) => {
  const sp = document.getElementById('tutSpot');
  const cs = sp ? getComputedStyle(sp) : null;
  const frames = []; let last = performance.now(); const t0 = last;
  function tick(t) { frames.push(t - last); last = t; if (t - t0 < 3000) requestAnimationFrame(tick); else {
    frames.sort((a, b) => a - b);
    const med = frames[Math.floor(frames.length / 2)];
    res({ n: frames.length, medMs: +med.toFixed(2), fps: +(1000 / med).toFixed(1), worst: +frames[frames.length - 1].toFixed(1),
      spotAnim: cs && cs.animationName, spotShadow: cs && cs.boxShadow.slice(0, 40), step: (document.getElementById('tutStep') || {}).textContent });
  } }
  requestAnimationFrame(tick);
}));
console.log('教程期:', JSON.stringify(r));
console.log('errs:', errs.length, errs.slice(0, 2));
await b.close();
