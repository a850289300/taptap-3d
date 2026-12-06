// tools/gallery.mjs — 把实机截图 + 立绘原图打成一个自包含单文件 HTML（图全内联，双击就能看）
// 用法: node tools/gallery.mjs [输出路径]
// 默认产物 .run/figure/gallery.html
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';

const OUT = process.argv[2] || '.run/figure/gallery.html';
const SHOTS = [
  ['v8-crowd.png', '摊前三个顾客', '学生 / 工人 / 年轻女性，贴地准、alpha 边缘无白边'],
  ['v8-serve.png', '出摊视角', '下半身被柜台自然遮住，与原来 3D 顾客的遮挡关系一致'],
  ['v8-street.png', '夜街', '糖水摊摊主、巷口路人都是立绘；右侧是压暗后的效果'],
  ['v8-ride.png', '骑车出摊', '背景摊位摊主 + 街上路人立绘，运动时不崩'],
];
const SPRITES = [
  ['vendor_front.png', '摊主·正面'],
  ['vendor_side_cook.png', '摊主·侧面炒菜'],
  ['customer_a_young_woman.png', '顾客 A·年轻女性'],
  ['customer_b_middle_man.png', '顾客 B·中年男性'],
  ['customer_c_student.png', '顾客 C·大学生'],
  ['customer_d_worker.png', '顾客 D·工人'],
  ['customer_e_elderly_woman.png', '顾客 E·老太太'],
];

const b = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await b.newPage();
// 截图 2360×1440 PNG → 1400 宽 JPEG，控制单文件体积
const toJpeg = async (buf, w) => {
  const b64 = buf.toString('base64');
  return page.evaluate(async ([b64, w]) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const h = Math.round(img.height * (w / img.width));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.84);
  }, [b64, w]);
};

const cards = [];
let bytes = 0;
for (const [file, title, note] of SHOTS) {
  const p = path.join('.run/figure', file);
  if (!fs.existsSync(p)) { console.warn('跳过（缺图）', p); continue; }
  const uri = await toJpeg(fs.readFileSync(p), 1400);
  bytes += uri.length;
  cards.push({ uri, title, note });
}
const sprites = [];
for (const [file, title] of SPRITES) {
  const p = path.join('tieguo/assets/characters', file);
  if (!fs.existsSync(p)) { console.warn('跳过（缺图）', p); continue; }
  const uri = 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
  bytes += uri.length;
  sprites.push({ uri, title });
}
await b.close();

const html = `<!doctype html><meta charset="utf-8"><title>夜市 · 立绘纸片人</title>
<style>
  :root{--bg:#141110;--card:#1d1917;--fg:#f3e9df;--dim:#a5988c;--acc:#ff8a3d}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
  header{padding:22px 20px 8px}
  h1{margin:0 0 4px;font-size:19px;letter-spacing:.5px}
  header p{margin:0;color:var(--dim);font-size:12.5px}
  .wrap{padding:14px 20px 40px;display:grid;gap:16px}
  .shot{background:var(--card);border-radius:12px;overflow:hidden;border:1px solid #2a2320}
  .shot img{display:block;width:100%;height:auto}
  .cap{padding:9px 12px;font-size:12.5px;color:var(--dim)}
  .cap b{color:var(--fg);font-size:13.5px;margin-right:6px}
  h2{font-size:14px;margin:18px 0 0;color:var(--acc);letter-spacing:.5px}
  .sprites{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px}
  .sp{background:var(--card);border:1px solid #2a2320;border-radius:10px;padding:8px;text-align:center}
  .sp img{width:100%;height:auto;display:block;background:
    repeating-conic-gradient(#241f1c 0 25%,#1a1614 0 50%) 0 0/12px 12px;border-radius:6px}
  .sp span{display:block;margin-top:6px;font-size:11.5px;color:var(--dim)}
</style>
<header>
  <h1>夜市 · 立绘纸片人</h1>
  <p>D:/taptap/yanshi-kaizhang · 4 张实机截图 + 7 张烘焙后立绘（448×640 统一画框，鞋底贴底边）</p>
</header>
<div class="wrap">
  <h2>实机</h2>
  ${cards.map((c) => `<figure class="shot"><img src="${c.uri}" alt="${c.title}"><figcaption class="cap"><b>${c.title}</b>${c.note}</figcaption></figure>`).join('\n  ')}
  <h2>立绘素材</h2>
  <div class="sprites">
  ${sprites.map((s) => `<div class="sp"><img src="${s.uri}" alt="${s.title}"><span>${s.title}</span></div>`).join('\n  ')}
  </div>
</div>
`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log('gallery:', path.resolve(OUT), (fs.statSync(OUT).size / 1024 / 1024).toFixed(2) + 'MB', '| 内联图片', (bytes / 1024 / 1024).toFixed(2) + 'MB');
