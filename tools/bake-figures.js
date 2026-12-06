// tools/bake-figures.js — 把 AI 生成的立绘原图烘焙成游戏用「纸片人」
//
// 原图：tieguo/assets/characters/_raw/<id>.png（1086×1448 左右，带透明通道）
// 产物：
//   tieguo/assets/characters/<id>.png   统一画框（320×448，脚底贴底边，四周留白）+ 索引色，游戏用
//   tieguo/src/figures.js               window.FIGURES = { id: "data:image/png;base64,..." }
//
// 为什么统一画框：游戏里立绘是始终朝相机的平面贴片，宽高比固定才好算尺寸
// （面片高 = 人物身高，宽 = 高 × 320/448），否则每张都要等图片加载完才知道比例。
const fs = require('fs');
const path = require('path');
const P = require('./png.js');
const S = require('./style.js');

// 画风选项（命令行覆盖）：往「低多边形色块」靠一点，减少跟方块场景的割裂感
// node tools/bake-figures.js colors=48 post=6 desat=0.2 rim=2 rimMix=0.5
const STYLE = { colors: 128, post: 0, desat: 0, rim: 0, rimMix: 0.5 };
for (const a of process.argv.slice(2)) {
  const m = /^(colors|post|desat|rim|rimMix)=([\d.]+)$/.exec(a);
  if (m) STYLE[m[1]] = Number(m[2]);
}

const root = path.resolve(__dirname, '..');
const DIR = path.join(root, 'tieguo', 'assets', 'characters');
const RAW = path.join(DIR, '_raw');

const FW = 448;            // 画框宽
const FH = 640;            // 画框高（脚底压在第 FH-1 行）
const TOP_PAD = 8;         // 头顶留白
const SIDE_PAD = 6;        // 左右留白
const COLORS = STYLE.colors;
const ALPHA_LEVELS = 8;

const IDS = [
  'vendor_front', 'vendor_side_cook',
  'customer_a_young_woman', 'customer_b_middle_man', 'customer_c_student',
  'customer_d_worker', 'customer_e_elderly_woman',
  // 巡检员：画稿没放进来时跳过（游戏会自动退回 3D 低模，见 art.js 的 chaser()）
  'inspector_chase',
];

/** 取矩形区域（bbox 裁剪） */
function crop(img, x, y, w, h) {
  const out = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    img.data.copy(out, r * w * 4, ((y + r) * img.w + x) * 4, ((y + r) * img.w + x + w) * 4);
  }
  return { w, h, data: out };
}

/** 清掉几乎全透明的碎点（原图边缘的浮尘，留着会在游戏里变成脏点） */
function cleanDust(img, thr) {
  const d = img.data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] <= thr) { d[i] = 0; n++; }
  return n;
}

/** 把裁剪后的立绘摆进统一画框：高度尽量占满，脚底贴底边，水平居中 */
function toFrame(img) {
  const availH = FH - TOP_PAD;
  const availW = FW - SIDE_PAD * 2;
  const scale = Math.min(availH / img.h, availW / img.w);
  const tw = Math.max(1, Math.round(img.w * scale));
  const th = Math.max(1, Math.round(img.h * scale));
  const small = P.resize(img, tw, th);
  const out = Buffer.alloc(FW * FH * 4);
  const ox = Math.round((FW - tw) / 2);
  const oy = FH - th;
  for (let r = 0; r < th; r++) {
    small.data.copy(out, ((oy + r) * FW + ox) * 4, r * tw * 4, (r + 1) * tw * 4);
  }
  return { w: FW, h: FH, data: out };
}

if (!fs.existsSync(RAW)) {
  console.error('缺少原图目录:', RAW);
  process.exit(1);
}

let rawBytes = 0, outBytes = 0;
const rows = [];
const out = {};
for (const id of IDS) {
  const src = path.join(RAW, id + '.png');
  if (!fs.existsSync(src)) {
    if (id === 'inspector_chase') { console.log('跳过（未提供画稿）: ' + id); continue; }
    console.error('缺少原图:', src); process.exit(1);
  }
  const raw = fs.readFileSync(src);
  rawBytes += raw.length;
  let img = P.decode(raw);
  const before = P.alphaStats(img);
  cleanDust(img, 10);
  const bb = P.bbox(img, 10);
  if (!bb) { console.error('整张透明，检查原图:', src); process.exit(1); }
  const framed = toFrame(crop(img, bb.x, bb.y, bb.w, bb.h));
  // 漂染成色块风（参数全为 0 时等于不处理）
  if (STYLE.desat) S.desaturate(framed, STYLE.desat);
  if (STYLE.post) S.posterize(framed, STYLE.post);
  if (STYLE.rim) S.outline(framed, STYLE.rim, STYLE.rimMix);
  const q = P.quantize(framed, COLORS, { alphaLevels: ALPHA_LEVELS });
  const png = P.encodeIndexed(q);
  // 只有当 PNG 不比 RGBA 省时才用索引色，否则退回真彩（边缘更干净）
  const plain = P.encode(framed);
  const useIdx = png.length <= plain.length * 1.02;
  const best = useIdx ? png : plain;
  fs.writeFileSync(path.join(DIR, id + '.png'), best);
  outBytes += best.length;
  out[id] = 'data:image/png;base64,' + best.toString('base64');
  rows.push([id, bb.w + 'x' + bb.h, (best.length / 1024).toFixed(1) + 'KB',
    useIdx ? 'idx' + COLORS : 'rgba', '透明' + before.zero + '%']);
}

const js = '/* src/figures.js — 立绘素材（tools/bake-figures.js 生成），勿手改 */\n' +
  '(function (g) {\n' +
  '  g.FIGURE_FRAME = { w: ' + FW + ', h: ' + FH + ' };\n' +
  '  g.FIGURES = ' + JSON.stringify(out) + ';\n' +
  '})(typeof window !== "undefined" ? window : this);\n';
const dest = path.join(root, 'tieguo', 'src', 'figures.js');
fs.writeFileSync(dest, js, 'utf8');

console.log(rows.map(r => r[0] + ': ' + r[1] + ' → ' + r[2] + ' ' + r[3] + ' (' + r[4] + ')').join('\n'));
console.log('立绘 PNG 合计', (outBytes / 1024).toFixed(1) + 'KB', '| 原图', (rawBytes / 1024).toFixed(1) + 'KB',
  '| figures.js', (fs.statSync(dest).size / 1024).toFixed(1) + 'KB');
