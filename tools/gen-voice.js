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

function build() {
  fs.mkdirSync(TMP, { recursive: true });
  const keys = Object.keys(LINES);
  const psLines = keys.map(k => {
    const wav = path.join(TMP, k + '.wav').replace(/\\/g, '\\\\');
    const txt = LINES[k].replace(/'/g, "''");
    return `$s.SetOutputToWaveFile('${wav}', $fmt); $s.Speak('${txt}');`;
  }).join('\n');

  const ps = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice('Microsoft Huihui Desktop')
$s.Rate = 2
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(8000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
${psLines}
$s.Dispose()
'ok'
`;
  const psFile = path.join(TMP, 'gen.ps1');
  fs.writeFileSync(psFile, '\ufeff' + ps, 'utf8');
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile], { stdio: 'inherit' });

  // 读回 wav，剥掉 44 字节头，只留 PCM，base64 内联
  const out = {};
  let total = 0;
  keys.forEach(k => {
    const b = fs.readFileSync(path.join(TMP, k + '.wav'));
    // 找 data chunk（SAPI 偶尔会在头部加 LIST 块）
    let off = 12;
    while (off < b.length - 8) {
      const id = b.toString('ascii', off, off + 4);
      const size = b.readUInt32LE(off + 4);
      if (id === 'data') { off += 8; break; }
      off += 8 + size + (size % 2);
    }
    const pcm = b.subarray(off);
    total += pcm.length;
    out[k] = { r: 8000, b64: pcm.toString('base64') };
  });

  const js = `/* 自动生成，别手改：node tools/gen-voice.js
   台词：Microsoft Huihui Desktop（zh-CN）· 8kHz 16bit 单声道 PCM
   ${keys.length} 段，共 ${(total / 1024).toFixed(0)}KB */
window.VOICE_DATA = ${JSON.stringify(out)};
`;
  fs.writeFileSync(OUT, js, 'utf8');
  console.log('wrote', OUT, (js.length / 1024).toFixed(0) + 'KB', '| pcm total', (total / 1024).toFixed(0) + 'KB');
}

build();
