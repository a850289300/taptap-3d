/**
 * tools/audio-check.mjs — 验证音频素材真能解码、真能出声
 *
 * 为什么要单独验：素材是 base64 内嵌的，解码失败不会报错、只会静音（playSmp 静默返回 0）。
 * 这类 bug 靠肉眼/截图看不出来，必须用 AudioContext 的实时状态确认。
 *
 * 用法：node tools/audio-check.mjs   （需要 .run/local/index.html 已构建）
 */
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';

const URL = 'http://127.0.0.1:8788/';
const browser = await chromium.launch({
  headless: true, channel: 'chrome',
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
// 用户手势：解锁音频
await page.mouse.click(400, 200);
await page.waitForTimeout(3500);

const smp = await page.evaluate(() => (window.SFX && SFX.__smp) ? SFX.__smp() : null);
const voice = await page.evaluate(() => ({
  ready: window.Voice && Voice.ready(),
  keys: window.Voice ? Voice.keys().length : 0,
}));

// 逐条触发到账声，确认不抛异常
const played = await page.evaluate(() => {
  const out = [];
  try { SFX.sfx('cashier', 45); out.push('cashier small ok'); } catch (e) { out.push('cashier ERR ' + e.message); }
  try { SFX.sfx('cashier', 900); out.push('cashier big ok'); } catch (e) { out.push('cashier big ERR ' + e.message); }
  try { SFX.sfx('coin', 3); out.push('coin ok'); } catch (e) { out.push('coin ERR ' + e.message); }
  return out;
});

await page.waitForTimeout(1800);
const smp2 = await page.evaluate(() => SFX.__smp());

console.log('SFX.__smp :', JSON.stringify(smp));
console.log('触发后     :', JSON.stringify(smp2));
console.log('Voice     :', JSON.stringify(voice));
console.log('触发      :', played.join(' | '));
console.log('console错误:', errs.length ? errs.slice(0, 5) : '0');
await browser.close();
process.exit(errs.length ? 1 : 0);
