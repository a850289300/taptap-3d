/**
 * tools/mk-voice-pcm.js —— 把 ElevenLabs 生成的 mp3 片段压成 voice-data.js / money-voice.js
 *
 * 为什么还要压：单文件包里没有外部 mp3，片段只能内嵌；voice.js 读的是
 * 「base64 + 16bit 单声道 PCM + 采样率 r」，所以这里统一转成 16kHz PCM。
 * （8kHz 是 SAPI 时代的老底子，人声发闷；16kHz 明显更清楚，体积只多一倍）
 *
 * 用法：
 *   node tools/mk-voice-pcm.js --in=.run/voice-lines.json --out=tieguo/src/voice-data.js --var=VOICE_DATA
 *   node tools/mk-voice-pcm.js --in=.run/money-lines.json --out=tieguo/src/money-voice.js --var=MONEY_DATA
 *
 * 清单格式：{ "hello": "D:/path/hello.mp3", "rice": "D:/path/rice.mp3", ... }
 * 处理：解码 → 去头尾静音（留 25ms 余量）→ RMS 归一 → 重采样 16k → int16 → base64
 */
const fs = require('fs');
const path = require('path');
const PW = 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';

const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const arg = (k, d) => {
  const a = argv.find((x) => x.startsWith('--' + k + '='));
  return a ? a.slice(k.length + 3) : d;
};
const IN = path.resolve(ROOT, arg('in'));
const OUT = path.resolve(ROOT, arg('out'));
const VAR = arg('var', 'VOICE_DATA');
const RATE = Number(arg('rate', 16000));
const TARGET_RMS = Number(arg('rms', 0.12));

(async () => {
  const list = JSON.parse(fs.readFileSync(IN, 'utf8'));
  const { chromium } = await import(PW);
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage();
  await page.setContent('<html></html>');

  const out = {};
  for (const key of Object.keys(list)) {
    const f = list[key];
    if (!f || !fs.existsSync(f)) { console.log('缺文件，跳过:', key, f); continue; }
    const b64 = fs.readFileSync(f).toString('base64');
    const r = await page.evaluate(async (o) => {
      const u8 = Uint8Array.from(atob(o.b64), (c) => c.charCodeAt(0));
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(u8.buffer);
      const src = buf.getChannelData(0);
      // 1) 去头尾静音：阈值 0.012（约 -38dB），留 25ms 余量
      const TH = 0.012;
      let a = 0, z = src.length - 1;
      for (let i = 0; i < src.length; i++) { if (Math.abs(src[i]) > TH) { a = i; break; } }
      for (let i = src.length - 1; i >= 0; i--) { if (Math.abs(src[i]) > TH) { z = i; break; } }
      const pad = Math.round(buf.sampleRate * 0.025);
      a = Math.max(0, a - pad); z = Math.min(src.length - 1, z + pad);
      const cut = src.subarray(a, z + 1);
      // 2) 重采样到目标采样率（OfflineAudioContext 会做线性插值）
      const oc = new OfflineAudioContext(1, Math.max(1, Math.ceil(cut.length * o.rate / buf.sampleRate)), o.rate);
      const nb = oc.createBuffer(1, cut.length, buf.sampleRate);
      nb.getChannelData(0).set(cut);
      const s = oc.createBufferSource(); s.buffer = nb; s.connect(oc.destination); s.start(0);
      const ab = await oc.startRendering();
      const pcm = ab.getChannelData(0);
      // 3) RMS 归一（片段间响度差会让人名/菜名忽大忽小）
      let sum = 0;
      for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
      const rms = Math.sqrt(sum / Math.max(1, pcm.length)) || 1e-6;
      let g = Math.min(6, o.rms / rms);
      let peak = 0;
      for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]) * g);
      if (peak > 0.95) g *= 0.95 / peak;
      // 4) int16 小端
      const bytes = new Uint8Array(pcm.length * 2);
      for (let i = 0; i < pcm.length; i++) {
        const v = Math.max(-1, Math.min(1, pcm[i] * g));
        const iv = Math.round(v < 0 ? v * 0x8000 : v * 0x7fff);
        bytes[i * 2] = iv & 0xff;
        bytes[i * 2 + 1] = (iv >> 8) & 0xff;
      }
      let bin = '';
      const CH = 0x8000;
      for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
      return { b64: btoa(bin), sec: +(pcm.length / o.rate).toFixed(2), bytes: bytes.length };
    }, { b64, rate: RATE, rms: TARGET_RMS });
    out[key] = { b64: r.b64, r: RATE };
    console.log(key.padEnd(16), (r.sec + 's').padEnd(7), (r.bytes / 1024).toFixed(0) + 'KB');
  }
  await browser.close();

  const body = Object.keys(out).map((k) => '  ' + k + ': { b64: "' + out[k].b64 + '", r: ' + out[k].r + ' }').join(',\n');
  fs.writeFileSync(OUT, '/* 自动生成，别手改：node tools/mk-voice-pcm.js */\nwindow.' + VAR + ' = {\n' + body + '\n};\n', 'utf8');
  console.log('写出:', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + 'KB');
})();
