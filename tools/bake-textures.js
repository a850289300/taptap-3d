// tools/bake-textures.js — 把手绘材质图烘成 base64 索引色 PNG，内联进单文件构建
// 用法: node tools/bake-textures.js [size=512] [colors=64]
// 输入: tieguo/assets/tex/_raw/<id>.png
// 输出: tieguo/assets/tex/<id>.png  +  tieguo/src/textures.js
const fs = require('fs');
const path = require('path');
const P = require('./png.js');

let SIZE = 512, COLORS = 64;
for (const a of process.argv.slice(2)) {
  const m = /^(size|colors)=(\d+)$/.exec(a);
  if (m) { if (m[1] === 'size') SIZE = Number(m[2]); else COLORS = Number(m[2]); }
}

const RAW = 'tieguo/assets/tex/_raw';
const OUT = 'tieguo/assets/tex';
fs.mkdirSync(OUT, { recursive: true });

const ids = fs.readdirSync(RAW).filter((f) => f.endsWith('.png')).map((f) => f.replace(/\.png$/, '')).sort();
const out = {};
let total = 0;

for (const id of ids) {
  const img = P.decode(fs.readFileSync(path.join(RAW, id + '.png')));
  const sm = P.resize(img, SIZE, SIZE);
  const q = P.quantize(sm, COLORS, {});
  const buf = P.encodeIndexed(q);
  fs.writeFileSync(path.join(OUT, id + '.png'), buf);
  out[id] = 'data:image/png;base64,' + buf.toString('base64');
  total += out[id].length;
  console.log(`${id.padEnd(10)} ${SIZE}x${SIZE} -> ${(buf.length / 1024).toFixed(1)}KB idx${COLORS}`);
}

const js = '// 自动生成，勿手改：node tools/bake-textures.js\n' +
  '(function (g) {\n  g.TEXTURES = ' + JSON.stringify(out, null, 0) + ';\n})(typeof window !== "undefined" ? window : global);\n';
fs.writeFileSync('tieguo/src/textures.js', js);
console.log(`材质 ${ids.length} 张 | 合计 ${(total / 1024).toFixed(1)}KB | textures.js ${(js.length / 1024).toFixed(1)}KB`);
