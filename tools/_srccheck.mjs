import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'fs';

const SRCA = 'D:/taptap/夜市暴富模拟器：一口铁锅赚百万/assets/audio/';
const files = {
  mus: SRCA + '夜市一口锅_20261206054114.mp3',
  amb: SRCA + 'sfx/night_market_amb.mp3',
  wok: SRCA + 'sfx/wok_loop.mp3',
  cash_in: SRCA + 'sfx/cash_in.mp3'
};
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

for (const [k, f] of Object.entries(files)) {
  const b64 = fs.readFileSync(f).toString('base64');
  const r = await page.evaluate(async (o) => {
    const bytes = Uint8Array.from(atob(o.b64), (c) => c.charCodeAt(0));
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buf = await new Promise((ok, bad) => ctx.decodeAudioData(bytes.buffer, ok, bad));
    const ch = buf.getChannelData(0);
    let s = 0, pk = 0;
    for (let i = 0; i < ch.length; i += 5) { s += ch[i] * ch[i]; pk = Math.max(pk, Math.abs(ch[i])); }
    return { dur: +buf.duration.toFixed(1), ch: buf.numberOfChannels, rate: buf.sampleRate, rms: +Math.sqrt(s / Math.ceil(ch.length / 5)).toFixed(4), peak: +pk.toFixed(3) };
  }, { b64 });
  console.log(k, JSON.stringify(r));
}
await browser.close();
