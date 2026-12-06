// 方图宣传图 1440×1440（assets-upload.square_promo_image 规格）
// 底图 = 游戏内真实截图（默认 .run/store/store-1-cook.png），文案用当前商店名，
// 全部在页面 canvas 里合成（渐变底 + 圆角截图 + 中文标题），输出 PNG。
// 用法：node tools/promo-square.mjs [--src store-1-cook.png] [--out square-1440-v2.png]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const fs = require('fs');
const path = require('path');
const png = require('./png.js');

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};

const STORE = path.resolve('.run/store');
const SRC = path.join(STORE, arg('src', 'store-1-cook.png'));
const OUT = path.join(STORE, arg('out', 'square-1440-v2.png'));
const TITLE = arg('title', '摆摊模拟器');
const SUB = arg('sub', '一口铁锅赚百万');
const TAG = arg('tag', '颠锅、撒料、出锅，一晚赚出一个摊位');

const SIZE = 1440;
const ART_W = 1440, ART_H = 810, ART_Y = 468;

/* 可分离箱式模糊：png.resize 是最近邻，直接放大背景会出方块 */
function boxBlur(img, r) {
  const { w, h, data } = img;
  const tmp = Buffer.alloc(w * h * 4);
  const norm = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += data[(y * w + Math.min(w - 1, Math.max(0, k))) * 4 + c];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 4 + c] = sum / norm;
        const add = Math.min(w - 1, x + r + 1), sub = Math.max(0, x - r);
        sum += data[(y * w + add) * 4 + c] - data[(y * w + sub) * 4 + c];
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += tmp[(Math.min(h - 1, Math.max(0, k)) * w + x) * 4 + c];
      for (let y = 0; y < h; y++) {
        data[(y * w + x) * 4 + c] = sum / norm;
        const add = Math.min(h - 1, y + r + 1), sub = Math.max(0, y - r);
        sum += tmp[(add * w + x) * 4 + c] - tmp[(sub * w + x) * 4 + c];
      }
    }
  }
  return img;
}

const full = png.decode(fs.readFileSync(SRC));
// 背景：整张截图缩到 360 后模糊，再拉满 1440，压暗当底
const bg = png.resize(boxBlur(png.resize(full, 360, 203), 16), SIZE, SIZE);
// 主图：原图直接缩到 1440×810（保持 16:9，不裁切 HUD）
const art = png.resize(full, ART_W, ART_H);

const { chromium } = await import('file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs');
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
await page.setContent(`<html><body style="margin:0;background:#000">
  <canvas id="c" width="${SIZE}" height="${SIZE}"></canvas>
  <script>
    const W = ${SIZE}, AW = ${ART_W}, AH = ${ART_H}, AY = ${ART_Y};
    const art = new Image(), bg = new Image();
    let loaded = 0;
    const done = () => { if (++loaded < 2) return; const c = document.getElementById('c'), x = c.getContext('2d');
      // 1) 模糊底 + 压暗
      x.drawImage(bg, 0, 0, W, W);
      x.fillStyle = 'rgba(18,10,6,0.55)'; x.fillRect(0, 0, W, W);
      const vg = x.createRadialGradient(W/2, W*0.45, W*0.18, W/2, W*0.5, W*0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.72)');
      x.fillStyle = vg; x.fillRect(0, 0, W, W);
      // 2) 顶部角标
      x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      x.font = '600 34px "Microsoft YaHei", sans-serif';
      const badge = 'TapTap 独家 · 单机 · 无需联网';
      const bw = x.measureText(badge).width + 56;
      x.fillStyle = 'rgba(0,0,0,0.42)';
      x.beginPath(); x.roundRect(W/2 - bw/2, 40, bw, 62, 31); x.fill();
      x.fillStyle = 'rgba(255,238,208,0.94)';
      x.fillText(badge, W/2, 83);
      // 3) 主标题
      x.font = '900 132px "Microsoft YaHei", sans-serif';
      x.lineWidth = 20; x.strokeStyle = 'rgba(38,16,5,0.95)'; x.lineJoin = 'round';
      x.strokeText(${JSON.stringify(TITLE)}, W/2, 268);
      const g = x.createLinearGradient(0, 150, 0, 290);
      g.addColorStop(0, '#FFE9A8'); g.addColorStop(0.55, '#FFC33E'); g.addColorStop(1, '#EE9615');
      x.fillStyle = g; x.fillText(${JSON.stringify(TITLE)}, W/2, 268);
      // 4) 副标题
      x.font = '800 66px "Microsoft YaHei", sans-serif';
      x.lineWidth = 14; x.strokeStyle = 'rgba(38,16,5,0.95)';
      x.strokeText(${JSON.stringify(SUB)}, W/2, 372);
      x.fillStyle = '#FFF6E2'; x.fillText(${JSON.stringify(SUB)}, W/2, 372);
      // 5) 截图：圆角 + 描边 + 投影
      x.save();
      x.shadowColor = 'rgba(0,0,0,0.65)'; x.shadowBlur = 42; x.shadowOffsetY = 16;
      x.beginPath(); x.roundRect(0, AY, AW, AH, 26); x.fillStyle = '#000'; x.fill();
      x.restore();
      x.save();
      x.beginPath(); x.roundRect(0, AY, AW, AH, 26); x.clip();
      // 源码截图最上方有 ~16px 黑边（渲染器 letterbox），往上超出一点裁掉
      x.drawImage(art, 0, AY - 20, AW, AH + 20);
      x.restore();
      x.beginPath(); x.roundRect(1, AY + 1, AW - 2, AH - 2, 26);
      x.strokeStyle = 'rgba(255,196,90,0.55)'; x.lineWidth = 3; x.stroke();
      // 6) 底部一句话
      x.font = '700 46px "Microsoft YaHei", sans-serif';
      x.lineWidth = 10; x.strokeStyle = 'rgba(30,12,4,0.9)';
      x.strokeText(${JSON.stringify(TAG)}, W/2, 1352);
      x.fillStyle = 'rgba(255,240,214,0.95)';
      x.fillText(${JSON.stringify(TAG)}, W/2, 1352);
      window.__ready = true;
    };
    bg.onload = done; art.onload = done;
    bg.src = 'data:image/png;base64,${png.encode(bg).toString('base64')}';
    art.src = 'data:image/png;base64,${png.encode(art).toString('base64')}';
  </script></body></html>`);
await page.waitForFunction('window.__ready === true', { timeout: 30000 });
await page.waitForTimeout(300);
const buf = await page.locator('#c').screenshot();
fs.writeFileSync(OUT, buf);
await browser.close();
console.log('written', OUT, (buf.length / 1024).toFixed(0) + 'KB', '|', TITLE, '/', SUB);
