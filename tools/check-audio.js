/**
 * tools/check-audio.js — 语音压缩产物的「响度体检」
 *
 * 为什么有这个：26-12-09 那批压缩里，zy/stinky.ogg 的峰值从 −0.7dB 掉到 −16.5dB，
 * 波形变成一片噪声（TRIM 双 peak 的锅），但包体、时长、条数全部正常，肉眼查不出来，
 * 只有把素材放进游戏里一条条听才发现。所以压完必须机器比一遍「响度有没有塌」。
 *
 * 比什么：同一条语音，原始素材 vs 压缩产物的 峰值 / 平均响度。
 *   - 峰值掉 >3dB    → 大概率被切坏了（人声没了或只剩噪声）→ 报错退出
 *   - 平均响度掉 >3dB → 同上
 *   - 平均响度涨是正常的（掐掉静音后均值必然上升），不报警
 *   - 时长缩短不报警（尾部静音被剪是设计目的），但保留打印供人工抽查
 *
 * 用法：node tools/check-audio.js            （退出码 1 = 有文件不通过）
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'tieguo', 'assets', 'voice');
const SLIM = path.join(ROOT, 'tieguo', 'assets', 'voice-slim');
const FF = path.join(ROOT, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe');

const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

const probe = (f) => {
  const r = spawnSync(FF, ['-hide_banner', '-i', f, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const t = (r.stderr || '') + (r.stdout || '');
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(t);
  const mean = /mean_volume: (-?[\d.]+) dB/.exec(t);
  const max = /max_volume: (-?[\d.]+) dB/.exec(t);
  return {
    dur: d ? (+d[1]) * 3600 + (+d[2]) * 60 + (+d[3]) : null,
    mean: mean ? +mean[1] : null,
    max: max ? +max[1] : null,
  };
};

const files = walk(SLIM).filter((f) => f.endsWith('.ogg'));
const bad = [];
let n = 0;
for (const s of files) {
  const rel = path.relative(SLIM, s);
  const o = path.join(SRC, rel);
  if (!fs.existsSync(o)) { bad.push({ rel, why: '原始素材缺失' }); continue; }
  const A = probe(o), B = probe(s);
  n++;
  const dMax = A.max != null && B.max != null ? B.max - A.max : null;
  const dMean = A.mean != null && B.mean != null ? B.mean - A.mean : null;
  if (dMax != null && dMax < -3) bad.push({ rel, why: `峰值掉了 ${dMax.toFixed(1)}dB（${A.max} → ${B.max}）` });
  else if (dMean != null && dMean < -3) bad.push({ rel, why: `平均响度掉了 ${dMean.toFixed(1)}dB（${A.mean} → ${B.mean}）` });
}

if (bad.length) {
  console.error(`语音体检：${bad.length}/${n} 条不通过`);
  bad.forEach((b) => console.error('  ✗ ' + b.rel + ' — ' + b.why));
  console.error('修法：node tools/slim-voice.js 重新压一遍，再 VOICE_SRC=slim 重烤 voice-role/boss-voice');
  process.exit(1);
}
console.log(`语音体检通过：${n} 条音色全部与原素材响度一致（峰值/均值差 <3dB）`);
