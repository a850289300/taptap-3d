import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errs = [];
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
await page.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.mouse.click(400, 200);
await page.waitForTimeout(600);

// 1) 音乐：等程序化循环渲染完成（三个 9.6s 循环，离线渲染通常 1~3s）
let mus = null;
for (let i = 0; i < 14; i++) {
  await page.waitForTimeout(700);
  mus = await page.evaluate(() => window.SFX.debug());
  if (mus.music || mus.musGain > 0.2) break;
}
console.log('music:', JSON.stringify(mus));

// 2) 到账播报：直接数播出来的 AudioBufferSource（voice.js 的 players）
const said = await page.evaluate(async () => {
  const V = window.Voice;
  V.unlock();
  const t0 = V.money(382);
  await new Promise((r) => setTimeout(r, 300));
  const n1 = V.players ? V.players.length : -1;
  V.stopAll();
  const t2 = V.money(1280);
  return { ms382: t0, playing382: n1, ms1280: t2 };
});
console.log('voice:', JSON.stringify(said));

// 3) 炒菜场景：订单气泡不能压锅
await page.evaluate(() => { const g = window.Game; g.S.tutDone = 1; g.S.day = 10; g.enterCookSandbox(); });
await page.waitForTimeout(2600);
await page.screenshot({ path: '.run/local/shots/p-cook2.png' });
const geo = await page.evaluate(() => {
  const ob = document.getElementById('orderBubble');
  const r = ob.getBoundingClientRect();
  const wok = window.World && World.wokScreen ? World.wokScreen() : null;
  return { bubble: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], bottomPct: +(r.bottom / innerHeight * 100).toFixed(1), wok };
});
console.log('bubble:', JSON.stringify(geo));
console.log('errs:', errs.length, errs.slice(0, 3));
await browser.close();
