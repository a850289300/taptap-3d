// tools/make-banner.mjs — 生成带完整游戏名的宣传图（1920×1080）
// 底图：.run/store/banner-cur.jpg（现有宣传图），在其上排一套标题字。
// 输出：.run/store/banner-titled.png
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = path.resolve('.run/store/banner-cur.jpg');
const OUT = path.resolve('.run/store/banner-titled.png');
const b64 = fs.readFileSync(BASE).toString('base64');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: 'YH'; src: local('Microsoft YaHei'); font-weight: 700; }
  html,body{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;background:#120c08}
  .stage{position:relative;width:1920px;height:1080px;
    background:url(data:image/jpeg;base64,${b64}) center/cover no-repeat}
  /* 左侧压暗：给字腾出干净的底，同时不挡中间那口锅 */
  .scrim{position:absolute;inset:0;
    background:
      linear-gradient(100deg, rgba(18,10,6,.88) 0%, rgba(24,12,6,.72) 26%, rgba(26,14,8,.36) 46%, rgba(20,10,6,0) 64%),
      radial-gradient(120% 80% at 22% 62%, rgba(255,140,40,.10), rgba(0,0,0,0) 60%)}
  .lock{position:absolute;left:112px;top:50%;transform:translateY(-52%);max-width:1000px}
  .kicker{display:flex;align-items:center;gap:18px;margin-bottom:22px}
  .kicker i{display:block;width:74px;height:4px;border-radius:2px;
    background:linear-gradient(90deg,#ffcb6b,rgba(255,203,107,0))}
  .kicker span{font:600 34px/1 'Microsoft YaHei',sans-serif;letter-spacing:.34em;
    color:#ffd79a;text-shadow:0 2px 10px rgba(0,0,0,.75)}
  h1{margin:0;font-family:'STZhongsong','Microsoft YaHei',serif;font-weight:900;font-size:150px;line-height:1.04;
    letter-spacing:.03em;color:#ffd07a;
    -webkit-text-stroke:3px #461f0c;
    text-shadow:0 10px 0 #3a1a0a,0 14px 26px rgba(0,0,0,.6),0 0 60px rgba(255,150,45,.5)}
  h2{margin:22px 0 0;font-family:'Microsoft YaHei',sans-serif;font-weight:800;font-size:96px;line-height:1.12;
    letter-spacing:.04em;color:#fff4e2;
    -webkit-text-stroke:3px #40200e;
    text-shadow:0 8px 0 #3a1a0a,0 12px 22px rgba(0,0,0,.55),0 0 40px rgba(255,160,60,.4)}
  .tail{margin-top:34px;font:600 32px/1.4 'Microsoft YaHei',sans-serif;color:#ffd9a6;letter-spacing:.16em;
    text-shadow:0 3px 12px rgba(0,0,0,.8)}
</style></head><body>
<div class="stage">
  <div class="scrim"></div>
  <div class="lock">
    <div class="kicker"><i></i><span>夜 市 摆 摊</span></div>
    <h1>摆摊模拟器</h1>
    <h2>一口铁锅赚百万</h2>
    <div class="tail">一 口 铁 锅 · 炒 出 一 条 街</div>
  </div>
</div></body></html>`;

fs.writeFileSync(path.resolve('.run/store/banner.html'), html);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
await page.goto('file://' + path.resolve('.run/store/banner.html').replace(/\\/g, '/'), { waitUntil: 'load' });
await page.waitForTimeout(600);
// 检查标题有没有溢出安全区
const fit = await page.evaluate(() => {
  const out = {};
  document.querySelectorAll('h1,h2,.tail,.kicker').forEach((el) => {
    const r = el.getBoundingClientRect();
    out[el.tagName + (el.className ? '.' + el.className : '')] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  });
  return out;
});
console.log('layout', JSON.stringify(fit));
await page.screenshot({ path: OUT });
console.log('banner', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + 'KB');
await browser.close();
