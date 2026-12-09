/**
 * tools/slim-voice.js — 把真人语音源（96kbps vorbis）重新压成 24kbps opus + 掐掉首尾静音
 *
 * 为什么：语音是包体最大的一块（voice-role 1.9MB + boss-voice 0.46MB，占单文件 28%）。
 * 源文件是 44.1kHz / 96kbps vorbis，对「夜市顾客喊一嗓子」这种用途太奢侈了。
 * 24kbps mono / 24kHz opus 对短句人声依然清楚，体积只剩 1/4。
 *
 * 产物：tieguo/assets/voice-slim/<role>/<key>.ogg（不动原始素材，可随时回退）
 * 用法：node tools/slim-voice.js [--kbps=24] [--rate=24000]
 * 之后：VOICE_SRC=slim node tools/mk-rolevoice.js && VOICE_SRC=slim node tools/bake-boss.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'tieguo', 'assets', 'voice');
const DST = path.join(ROOT, 'tieguo', 'assets', 'voice-slim');
const FF = path.join(ROOT, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe');

const argv = process.argv.slice(2);
const argOf = (k, d) => {
  const a = argv.find((x) => x.startsWith('--' + k + '='));
  return a ? a.slice(k.length + 3) : d;
};
const KBPS = argOf('kbps', '24');
const RATE = argOf('rate', '24000');

/* 掐静音：**头尾不能都用 detection=peak**。
   2026-12-09 实测：头 peak + 尾 peak 连用时，zy/stinky.ogg 编码后从 −0.7dB 掉到 −16.5dB
   （波形变成一片噪声，人声没了）。单独用头 peak 或尾 rms 都正常。
   所以头用 peak（抢在句首气声之前），尾 revert 后一律用默认 rms。 */
const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,'
  + 'areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';

const dirs = fs.readdirSync(SRC).filter((d) => fs.statSync(path.join(SRC, d)).isDirectory());
let before = 0, after = 0, n = 0, fail = 0;

for (const d of dirs) {
  const inDir = path.join(SRC, d);
  const outDir = path.join(DST, d);
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of fs.readdirSync(inDir).filter((x) => x.endsWith('.ogg'))) {
    const inp = path.join(inDir, f);
    const outp = path.join(outDir, f);
    try {
      execFileSync(FF, ['-y', '-hide_banner', '-loglevel', 'error', '-i', inp,
        '-af', TRIM, '-ac', '1', '-ar', RATE, '-c:a', 'libopus', '-b:a', KBPS + 'k',
        '-application', 'voip', '-vbr', 'on', outp], { stdio: 'pipe' });
      const a = fs.statSync(inp).size, b = fs.statSync(outp).size;
      before += a; after += b; n++;
    } catch (e) {
      fail++;
      console.error('失败:', d + '/' + f, String(e.message).slice(0, 200));
    }
  }
}

console.log(`压缩 ${n} 条${fail ? '，失败 ' + fail : ''}：${(before / 1024).toFixed(0)}KB → ${(after / 1024).toFixed(0)}KB`
  + `（省 ${(100 - after / before * 100).toFixed(0)}%），${KBPS}kbps / ${RATE}Hz`);
console.log('产物:', DST);
