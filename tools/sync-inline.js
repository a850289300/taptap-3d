// tools/sync-inline.js — 把 src/*.js 的新代码回写进已经是单文件成品的 tieguo/index.html
// 用法: node tools/sync-inline.js
//
// 背景：tieguo/index.html 现在是内联成品（没有 <script src="src/x.js"> 标签），
// 改完 src/*.js 后不能再用 build.js 的内联流程，用这个脚本按内联标记原地替换。
// 幂等：内容没变时不会有任何改动。
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const proj = path.join(root, 'tieguo');
const htmlPath = path.join(proj, 'index.html');

const FILES = ['src/three.min.js', 'src/sdkcfg.js', 'src/env.js', 'src/audio.js', 'src/voice-data.js', 'src/voice.js', 'src/ads.js', 'src/leaderboard.js', 'src/cloud.js',
  'src/icons.js', 'src/art.js', 'src/world.js', 'src/game.js', 'src/ui.js'];

let html = fs.readFileSync(htmlPath, 'utf8');
const before = html.length;
let changed = 0, same = 0, missing = [];

for (const f of FILES) {
  const code = fs.readFileSync(path.join(proj, f), 'utf8');
  if (code.includes('</scr' + 'ipt')) {
    console.error('源文件含 </script 会终止内联：', f);
    process.exit(1);
  }
  const marker = '/* ' + f + ' */\n';
  const i = html.indexOf(marker);
  if (i < 0) { missing.push(f); continue; }
  const start = i + marker.length;
  const end = html.indexOf('\n</script>', start);
  if (end < 0) { missing.push(f); continue; }
  const cur = html.slice(start, end);
  if (cur === code) { same++; continue; }
  html = html.slice(0, start) + code + html.slice(end);
  changed++;
  console.log('更新', f, (cur.length / 1024).toFixed(1) + 'KB →', (code.length / 1024).toFixed(1) + 'KB');
}

if (changed) fs.writeFileSync(htmlPath, html, 'utf8');
console.log('sync: 更新', changed, '个 · 未变', same, '个' + (missing.length ? ' · 找不到标记: ' + missing.join(', ') : ''));
console.log('index.html', (before / 1024).toFixed(0) + 'KB →', (html.length / 1024).toFixed(0) + 'KB');
