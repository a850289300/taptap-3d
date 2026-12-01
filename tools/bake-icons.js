// tools/bake-icons.js — 把生成的原图烘焙成游戏用图标
// 流程：decode → (trim bbox) → squareize(256, pad) → quantize → indexed PNG
// 产物：
//   tieguo/assets/dish/<id>.png   游戏内图标（256，透明，索引色）
//   tieguo/assets/appicon.png     App 图标（按文档 512）
//   src/icons.js 里 window.ICONS 的 data URI 由 tools/gen-icon-js.js 生成
const fs = require('fs');
const path = require('path');
const P = require('./png.js');

const root = path.resolve(__dirname, '..');
const SRC = 'D:/taptap/家里有矿，我一锤一个亿/assets/image';
const OUT_DISH = path.join(root, 'tieguo', 'assets', 'dish');
fs.mkdirSync(OUT_DISH, { recursive: true });

// 生成图 → 游戏内菜品 id
const MAP = [
  ['h5_rice_20261127055503.png', 'rice'],
  ['h5_coldnoodle_v2_20261127060510.png', 'coldnoodle'],
  ['h5_hefen_v2_20261127060510.png', 'noodle'],
  ['h5_chowmein_20261127055503.png', 'chowmein'],
  ['h5_stinkytofu_20261127055503.png', 'stinky'],
  ['h5_beans_20261127055503.png', 'bean'],
  ['h5_hotsour_20261127055539.png', 'hotsour'],
  ['h5_squid_20261127055539.png', 'squid'],
  ['h5_mapo_20261127055539.png', 'tofu'],
  ['h5_laziji_20261127055539.png', 'chicken'],
  ['h5_scallop_20261127055539.png', 'scallop'],
  ['h5_beef_20261127055539.png', 'beef'],
  ['h5_plush_bear_20261127055622.png', 'plush_bear'],
  ['h5_plush_panda_20261127055622.png', 'plush_panda'],
  ['h5_plush_fox_20261127055622.png', 'plush_fox'],
];

const COLORS = Number(process.argv[2] || 84);

// 去掉软背景雾（有些图把柔和阴影画成了红雾，会跟着图一起进游戏）
// 做法：从四边泛洪，只穿过 alpha < maxA 的像素，把连通到边界的半透明像素归零。
// 主体是近乎不透明的，泛洪过不去，所以不会误伤。
function killSoftBg(img, maxA) {
  maxA = maxA || 220;
  const { w, h, data } = img;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (seen[i]) return;
    if (data[i * 4 + 3] >= maxA) return;
    seen[i] = 1; stack.push(i);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % w, y = (i / w) | 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  let killed = 0;
  for (let i = 0; i < w * h; i++) if (seen[i]) { data[i * 4 + 3] = 0; killed++; }
  return killed;
}
let total = 0;
const report = [];
for (const [file, id] of MAP) {
  const p = path.join(SRC, file);
  const img = P.decode(fs.readFileSync(p));
  const killed = killSoftBg(img, 224);
  const sq = P.squareize(img, 256, 0.04);
  const q = P.quantize(sq, COLORS, { alphaLevels: 6 });
  const png = P.encodeIndexed(q);
  fs.writeFileSync(path.join(OUT_DISH, id + '.png'), png);
  total += png.length;
  report.push([id, (png.length / 1024).toFixed(1) + 'KB', 'bgcut' + (killed / 1000).toFixed(0) + 'k']);
}

// App 图标：512 不透明原图 → 512 索引色（给商店/宣传用），另存 256 版给页面
const appSrc = P.decode(fs.readFileSync(path.join(SRC, 'h5_appicon_20261127055622.png')));
const app512 = P.encodeIndexed(P.quantize(appSrc, 160, { alphaLevels: 1 }));
fs.writeFileSync(path.join(root, 'tieguo', 'assets', 'appicon.png'), app512);
const app256img = P.squareize(appSrc, 256, 0.0);
const app256 = P.encodeIndexed(P.quantize(app256img, 120, { alphaLevels: 1 }));
fs.writeFileSync(path.join(root, 'tieguo', 'assets', 'appicon-256.png'), app256);

console.log(report.map(r => r[0] + ': ' + r[1] + ' ' + r[2]).join('  '));
console.log('dish total', (total / 1024).toFixed(1) + 'KB', '| app512', (app512.length / 1024).toFixed(1) + 'KB', '| app256', (app256.length / 1024).toFixed(1) + 'KB');
