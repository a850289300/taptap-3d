import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BG = 'file:///' + (process.cwd() + '/.tmp/bg.png').replace(/\\/g, '/');
const html = `<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0}
  .wrap{position:relative;width:1200px;height:675px;overflow:hidden;
        font-family:"Source Han Sans SC","Microsoft YaHei",sans-serif;background:#0b0705}
  .bg{position:absolute;inset:0;background:url('${BG}') 100% 44% / 202% auto no-repeat}
  .veil{position:absolute;inset:0;background:
      linear-gradient(90deg,rgba(8,5,3,.985) 0%,rgba(8,5,3,.94) 28%,rgba(8,5,3,.45) 52%,rgba(8,5,3,0) 72%),
      linear-gradient(180deg,rgba(8,5,3,.5) 0%,rgba(8,5,3,0) 26%)}
  .txt{position:absolute;left:62px;top:0;bottom:0;width:640px;display:flex;flex-direction:column;justify-content:center}
  .k{display:inline-flex;align-items:center;gap:9px;font-size:21px;letter-spacing:.3em;color:#ffc76b;font-weight:800}
  .k i{width:34px;height:2px;background:#ffc76b;display:block}
  .t{font-size:71px;line-height:1.1;color:#fff;font-weight:900;margin:20px 0 0;letter-spacing:.01em;
     text-shadow:0 4px 26px rgba(0,0,0,.7)}
  .t em{font-style:normal;color:#ffb03a}
  .s{font-size:24px;color:#e8d6bd;margin-top:20px;line-height:1.5}
  .tag{position:absolute;left:62px;bottom:52px;font-size:19px;color:#b79a76;letter-spacing:.06em}
</style>
<div class="wrap">
  <div class="bg"></div><div class="veil"></div>
  <div class="txt">
    <div class="k"><i></i>12 月更新</div>
    <div class="t">存档更稳了，<br><em>教程也不卡了</em></div>
    <div class="s">设置页新增「存档」一栏：<br>本机存档时间、云端同步状态，一眼看清</div>
  </div>
  <div class="tag">一口铁锅赚百万 · 夜市摆摊模拟器</div>
</div>`;
writeFileSync('.tmp/head.html', html);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1 });
await p.goto(pathToFileURL(process.cwd() + '/.tmp/head.html').href);
await p.waitForTimeout(500);
await p.screenshot({ path: '.tmp/head.png' });
await b.close();
console.log('ok');
