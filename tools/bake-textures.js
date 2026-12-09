// tools/bake-textures.js — 把手绘材质图烘成 base64 内联进单文件构建
// 用法: node tools/bake-textures.js [size=512] [colors=64] [fmt=webp] [q=82]
//   fmt=webp 走 ffmpeg libwebp（同画质下比 64 色索引 PNG 小 3 倍左右）
// 输入: tieguo/assets/tex/_raw/<id>.png
// 输出: tieguo/assets/tex/<id>.png|.webp  +  tieguo/src/textures.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const P = require('./png.js');

const FF = path.join(__dirname, '..', 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe');

let SIZE = 512, COLORS = 64, FMT = 'png', Q = 82;
for (const a of process.argv.slice(2)) {
  const m = /^(size|colors|fmt|q)=(.+)$/.exec(a);
  if (!m) continue;
  if (m[1] === 'size') SIZE = Number(m[2]);
  else if (m[1] === 'colors') COLORS = Number(m[2]);
  else if (m[1] === 'fmt') FMT = m[2];
  else if (m[1] === 'q') Q = Number(m[2]);
}

const RAW = 'tieguo/assets/tex/_raw';
const OUT = 'tieguo/assets/tex';
fs.mkdirSync(OUT, { recursive: true });

const ids = fs.readdirSync(RAW).filter((f) => f.endsWith('.png')).map((f) => f.replace(/\.png$/, '')).sort();
const out = {};
let total = 0;

for (const id of ids) {
  let buf, ext = FMT === 'webp' ? 'webp' : 'png';
  if (FMT === 'webp') {
    const tmp = path.join(OUT, id + '.webp');
    execFileSync(FF, ['-y', '-hide_banner', '-loglevel', 'error',
      '-i', path.join(RAW, id + '.png'),
      '-vf', `scale=${SIZE}:${SIZE}:flags=lanczos`,
      '-c:v', 'libwebp', '-quality', String(Q), '-compression_level', '6', tmp], { stdio: 'pipe' });
    buf = fs.readFileSync(tmp);
    out[id] = 'data:image/webp;base64,' + buf.toString('base64');
    total += out[id].length;
    console.log(`${id.padEnd(10)} ${SIZE}x${SIZE} -> ${(buf.length / 1024).toFixed(1)}KB webp q${Q}`);
    continue;
  }
  const img = P.decode(fs.readFileSync(path.join(RAW, id + '.png')));
  const sm = P.resize(img, SIZE, SIZE);
  const q = P.quantize(sm, COLORS, {});
  buf = P.encodeIndexed(q);
  fs.writeFileSync(path.join(OUT, id + '.png'), buf);
  out[id] = 'data:image/png;base64,' + buf.toString('base64');
  total += out[id].length;
  console.log(`${id.padEnd(10)} ${SIZE}x${SIZE} -> ${(buf.length / 1024).toFixed(1)}KB idx${COLORS}`);
}

const js = '// 自动生成，勿手改：node tools/bake-textures.js\n' +
  '(function (g) {\n  g.TEXTURES = ' + JSON.stringify(out, null, 0) + ';\n})(typeof window !== "undefined" ? window : global);\n';
fs.writeFileSync('tieguo/src/textures.js', js);
console.log(`材质 ${ids.length} 张 | 合计 ${(total / 1024).toFixed(1)}KB | textures.js ${(js.length / 1024).toFixed(1)}KB`);
