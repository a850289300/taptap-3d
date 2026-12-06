import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const FILES = [
  'D:/taptap/夜市暴富模拟器：一口铁锅赚百万/assets/audio/夜市一口锅_20261206054114.mp3',
  'D:/taptap/夜市暴富模拟器：一口铁锅赚百万/assets/audio/sfx/night_market_amb.mp3',
  'D:/taptap/夜市暴富模拟器：一口铁锅赚百万/assets/audio/sfx/wok_loop.mp3',
  'D:/taptap/夜市暴富模拟器：一口铁锅赚百万/assets/audio/sfx/night_breeze.mp3',
];
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<html></html>');
for (const f of FILES) {
  if (!fs.existsSync(f)) { console.log('缺失', f); continue; }
  const b64 = fs.readFileSync(f).toString('base64');
  const r = await page.evaluate(async (b) => {
    const u8 = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    const ctx = new AudioContext();
    const buf = await ctx.decodeAudioData(u8.buffer);
    const d = buf.getChannelData(0);
    let sum = 0, peak = 0;
    for (let i = 0; i < d.length; i += 7) { const v = Math.abs(d[i]); sum += v * v; peak = Math.max(peak, v); }
    const n = Math.ceil(d.length / 7);
    return { dur: +buf.duration.toFixed(1), rms: +Math.sqrt(sum / n).toFixed(3), peak: +peak.toFixed(2), rate: buf.sampleRate, ch: buf.numberOfChannels };
  }, b64);
  console.log(f.split('/').pop(), JSON.stringify(r), Math.round(fs.statSync(f).size / 1024) + 'KB');
}
await browser.close();
