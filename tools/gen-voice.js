/**
 * 生成顾客语音资产（离线 TTS → src/voice-data.js）
 *
 * 为什么用片段：12 种菜 × 3 种辣度 = 36 种整句，每句约 40KB，光点单就 1.4MB。
 * 拆成「前缀 + 菜名 + 辣度 + 加料」四段拼接，21 个片段就够覆盖全部组合。
 *
 * 依赖：Windows SAPI 的 Microsoft Huihui Desktop（zh-CN）。
 * 用法：node tools/gen-voice.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(ROOT, '.run', 'voice');
const OUT = path.join(ROOT, 'tieguo', 'src', 'voice-data.js');
const MONEY_OUT = path.join(ROOT, 'tieguo', 'src', 'money-voice.js');

// key -> 台词。拼接顺序在 voice.js 里决定
const LINES = {
  // —— 点单前缀
  hello: '老板，来一份',
  // —— 菜名
  rice: '炒饭',
  coldnoodle: '烤冷面',
  noodle: '炒河粉',
  chowmein: '炒面',
  stinky: '臭豆腐',
  bean: '干煸豆角',
  hotsour: '酸辣粉',
  squid: '铁板鱿鱼',
  tofu: '麻婆豆腐',
  chicken: '辣子鸡',
  scallop: '蒜蓉扇贝',
  beef: '铁板牛柳',
  // —— 辣度
  chili0: '不要辣',
  chili1: '微辣就行',
  chili2: '多放点辣',
  // —— 加料
  extraEgg: '加个蛋',
  extraScallion: '多撒点葱',
  // —— 情绪
  hurry: '快点啊老板',
  praise: '老板手艺不错啊',
  burn: '这锅糊了吧老板',
  wrong: '这不是我要的啊',
  thanks: '好嘞，谢谢老板',
};

/* 到账播报（用户要“收款时说一句到账多少”）：WebView 里没有 speechSynthesis，
   所以自己拼——「到账 + 数字 + 元」，数字拆成 14 个音节，任意金额都能读。 */
const MONEY = {
  m_at: '到账',
  m_yuan: '元',
  m_0: '零', m_1: '一', m_2: '二', m_3: '三', m_4: '四',
  m_5: '五', m_6: '六', m_7: '七', m_8: '八', m_9: '九',
  m_10: '十', m_100: '百', m_1000: '千', m_10000: '万',
};

function trim(pcm, rate) {
  const n = pcm.length >> 1;
  const TH = 260, PAD = Math.round(rate * 0.025);
  let a = 0, z = n - 1;
  for (let i = 0; i < n; i++) { if (Math.abs(pcm.readInt16LE(i * 2)) > TH) { a = i; break; } }
  for (let i = n - 1; i >= 0; i--) { if (Math.abs(pcm.readInt16LE(i * 2)) > TH) { z = i; break; } }
  a = Math.max(0, a - PAD); z = Math.min(n - 1, z + PAD);
  return pcm.subarray(a * 2, (z + 1) * 2);
}

/* 把每个音节的响度拉齐：单字录音差很大（“一”0.02、“八”0.18），
   不归一的话「到账三八二元」会忽大忽小。 */
function norm(pcm, target) {
  const n = pcm.length >> 1;
  let sum = 0;
  for (let i = 0; i < n; i++) { const v = pcm.readInt16LE(i * 2) / 32768; sum += v * v; }
  const rms = Math.sqrt(sum / Math.max(1, n));
  if (!rms) return pcm;
  const k = Math.min(8, target / rms);
  const out = Buffer.alloc(pcm.length);
  for (let i = 0; i < n; i++) {
    let v = Math.round(pcm.readInt16LE(i * 2) * k);
    if (v > 32767) v = 32767; else if (v < -32768) v = -32768;
    out.writeInt16LE(v, i * 2);
  }
  return out;
}

function build() {
  buildSet('voice', LINES, OUT, 2);
  buildSet('money', MONEY, MONEY_OUT, 1);
}

function buildSet(tag, map, outFile, rate) {
  const keys = Object.keys(map);
  const tmp = path.join(ROOT, '.run', tag);
  fs.mkdirSync(tmp, { recursive: true });
  const psLines = keys.map(k => {
    const wav = path.join(tmp, k + '.wav').replace(/\\/g, '\\\\');
    const txt = map[k].replace(/'/g, "''");
    return `$s.SetOutputToWaveFile('${wav}', $fmt); $s.Speak('${txt}');`;
  }).join('\n');

  const ps = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice('Microsoft Huihui Desktop')
$s.Rate = ${rate}
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(8000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
${psLines}
$s.Dispose()
'ok'
`;
  const psFile = path.join(tmp, 'gen.ps1');
  fs.writeFileSync(psFile, '\ufeff' + ps, 'utf8');
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile], { stdio: 'inherit' });

  // 读回 wav，剥掉 44 字节头，只留 PCM，base64 内联
  const out = {};
  let total = 0;
  keys.forEach(k => {
    const b = fs.readFileSync(path.join(tmp, k + '.wav'));
    // 找 data chunk（SAPI 偶尔会在头部加 LIST 块）
    let off = 12;
    while (off < b.length - 8) {
      const id = b.toString('ascii', off, off + 4);
      const size = b.readUInt32LE(off + 4);
      if (id === 'data') { off += 8; break; }
      off += 8 + size + (size % 2);
    }
    let pcm = b.subarray(off);
    if (tag === 'money') pcm = norm(trim(pcm, 8000), 0.10);   // 播报要紧凑、音量齐
    total += pcm.length;
    out[k] = { r: 8000, b64: pcm.toString('base64') };
  });

  const js = tag === 'money'
    ? `/* 自动生成，别手改：node tools/gen-voice.js\n   到账播报音节：Microsoft Huihui Desktop（zh-CN）· 8kHz 16bit 单声道\n   ${keys.length} 段，共 ${(total / 1024).toFixed(0)}KB */\nwindow.MONEY_DATA = ${JSON.stringify(out)};\n`
    : `/* 自动生成，别手改：node tools/gen-voice.js\n   台词：Microsoft Huihui Desktop（zh-CN）· 8kHz 16bit 单声道 PCM\n   ${keys.length} 段，共 ${(total / 1024).toFixed(0)}KB */\nwindow.VOICE_DATA = ${JSON.stringify(out)};\n`;
  fs.writeFileSync(outFile, js, 'utf8');
  console.log('wrote', outFile, (js.length / 1024).toFixed(0) + 'KB', '| pcm total', (total / 1024).toFixed(0) + 'KB');
}

build();
