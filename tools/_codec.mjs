// tools/_codec.mjs — 探测本机 Chrome 的 MediaRecorder 编码能力
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage();
await page.goto('about:blank');
const r = await page.evaluate(() => {
  const types = [
    'video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4',
    'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm;codecs=h264',
  ];
  const out = {};
  types.forEach((t) => { try { out[t] = MediaRecorder.isTypeSupported(t); } catch (e) { out[t] = 'err'; } });
  return { ua: navigator.userAgent, out };
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
