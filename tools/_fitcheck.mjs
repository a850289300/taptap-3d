// 首屏/各面板在横屏矮屏下的裁切检查
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--use-gl=angle', '--use-angle=d3d11'] });
const errs = [];
async function shot(name, w, h, fn) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => errs.push(name + ' PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(name + ' CONSOLE ' + m.text()); });
  await page.goto('http://localhost:8788/', { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto('http://localhost:8788/', { waitUntil: 'load' });
  await page.waitForTimeout(1800);
  if (fn) { await page.evaluate(fn); await page.waitForTimeout(900); }
  // 面板裁切检测：所有按钮是否都在视口内
  const clip = await page.evaluate(() => {
    const bad = [];
    document.querySelectorAll('.screen.show button, .sheet button, #hud button').forEach((b) => {
      const r = b.getBoundingClientRect();
      if (r.width < 6 || r.height < 6) return;
      if (r.bottom > innerHeight + 1 || r.top < -1 || r.right > innerWidth + 1 || r.left < -1) {
        bad.push((b.id || b.textContent.trim().slice(0, 8)) + ' ' + Math.round(r.top) + '..' + Math.round(r.bottom) + '/' + innerHeight);
      }
    });
    return bad;
  });
  await page.screenshot({ path: `.run/local/shots/${name}.png` });
  console.log(name.padEnd(16), w + 'x' + h, '越界按钮', clip.length ? clip : '无');
  await page.close();
}
await shot('g-home-land', 844, 390);
await shot('g-home-port', 390, 844);
await shot('g-home-small', 667, 375);
await browser.close();
console.log('错误', errs.length ? errs.slice(0, 5) : 0);
