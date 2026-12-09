/**
 * tools/mk-voice-mulaw.js — 把 src/voice-data.js 里的 16bit PCM 重编码成 8bit µ-law（体积减半）
 *
 * 背景：VOICE_DATA 是「真人语音还没解码完时的兜底片段」（明文 PCM，同步塞进 AudioBuffer，不等解码）。
 * 它占单文件 724KB，却只在第一单的零点几秒里有机会用到——8kHz 16bit 太奢侈。
 * G.711 µ-law 是电话语音的经典 8bit 编码，对这个用途听感无差别，体积直接砍一半。
 *
 * 用法：node tools/mk-voice-mulaw.js
 * 之后：node tools/gen-voice.js 会把 PCM 重新写回来（那就再跑一次本脚本）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILES = ['voice-data.js', 'money-voice.js'];

function linear2ulaw(sample) {
  const BIAS = 0x84, CLIP = 32635;
  let sign = (sample >> 8) & 0x80;
  if (sign) sample = -sample;
  if (sample > CLIP) sample = CLIP;
  sample += BIAS;
  let exponent = 7;
  for (let expMask = 0x4000; (sample & expMask) === 0 && exponent > 0; exponent--, expMask >>= 1);
  const mantissa = (sample >> (exponent + 3)) & 0x0f;
  return (~(sign | (exponent << 4) | mantissa)) & 0xff;
}

for (const name of FILES) {
  const file = path.join(ROOT, 'tieguo', 'src', name);
  if (!fs.existsSync(file)) continue;
  const code = fs.readFileSync(file, 'utf8');
  const sandbox = {};
  new Function('window', code)(sandbox);
  const dict = sandbox.VOICE_DATA || sandbox.MONEY_DATA;
  if (!dict) { console.error('读不出数据:', name); process.exit(1); }

  let before = 0, after = 0;
  const out = {};
  for (const k of Object.keys(dict)) {
    const d = dict[k];
    if (d.c === 'ulaw') { out[k] = d; before += d.b64.length; after += d.b64.length; continue; }
    const pcm = Buffer.from(d.b64, 'base64');
    const n = pcm.length >> 1;
    const u8 = Buffer.alloc(n);
    for (let i = 0; i < n; i++) u8[i] = linear2ulaw(pcm.readInt16LE(i * 2));
    before += pcm.length; after += n;
    out[k] = { r: d.r, c: 'ulaw', b64: u8.toString('base64') };
  }
  const gname = name === 'money-voice.js' ? 'window.MONEY_DATA' : 'window.VOICE_DATA';
  const head = '/* 自动生成，别手改：tools/gen-voice.js → tools/mk-voice-mulaw.js\n'
    + '   8kHz 8bit µ-law 单声道（G.711），voice.js 里的 buf() 直接展开 */\n';
  fs.writeFileSync(file, head + gname + ' = ' + JSON.stringify(out) + ';\n', 'utf8');
  console.log(name.padEnd(16), Object.keys(out).length + ' 段',
    (before / 1024).toFixed(0) + 'KB →', (after / 1024).toFixed(0) + 'KB');
}
