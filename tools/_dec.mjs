/**
 * tools/_dec.mjs — 逐条试解码，找出哪条素材在浏览器里解不出来
 */
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const page = await browser.newPage();
await page.goto('http://127.0.0.1:8788/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
const res = await page.evaluate(async () => {
  const out = [];
  const ctx = new AudioContext();
  for (const k of Object.keys(window.AUDIO_DATA || {})) {
    const it = window.AUDIO_DATA[k];
    try {
      const bin = atob(it.b64), n = bin.length, u8 = new Uint8Array(n);
      for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
      const b = await new Promise((ok, bad) => ctx.decodeAudioData(u8.buffer, ok, (e) => bad(e || new Error('decode fail'))));
      out.push(k + ' OK ' + b.duration.toFixed(2) + 's');
    } catch (e) {
      out.push(k + ' FAIL ' + (e && e.message));
    }
  }
  return out;
});
console.log(res.join('\n'));
await browser.close();
