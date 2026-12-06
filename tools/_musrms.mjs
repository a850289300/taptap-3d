import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const page = await browser.newPage();
await page.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await page.waitForTimeout(1000);
const r = await page.evaluate(async () => {
  const ctx = new AudioContext();
  const out = {};
  for (const k of ['mus', 'amb', 'wok']) {
    const it = window.AUDIO_DATA[k];
    const bin = atob(it.b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const b = await ctx.decodeAudioData(u8.buffer);
    const ch = b.getChannelData(0);
    let s = 0, pk = 0;
    for (let i = 0; i < ch.length; i += 7) { s += ch[i] * ch[i]; pk = Math.max(pk, Math.abs(ch[i])); }
    out[k] = { dur: +b.duration.toFixed(1), rms: +Math.sqrt(s / Math.ceil(ch.length / 7)).toFixed(4), peak: +pk.toFixed(3) };
  }
  return out;
});
console.log(JSON.stringify(r));
await browser.close();
