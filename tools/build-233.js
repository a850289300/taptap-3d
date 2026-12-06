// tools/build-233.js — 233 乐园专用构建（不动 tieguo/ 里的 TapTap 产物）
// 产物：233/dist/index.html（单文件，外链 233 官方 SDK 两枚）
// 与 tools/build.js 的差别：
//   1. src/ads.js → 233/ads-233.js（MetaH5Ad 激励视频适配）
//   2. 追加 233/sensitive-233.js（兑换码输入敏感词检测）
//   3. head 里插入 233 官方的 IAA / 敏感词 SDK <script>（经典脚本，非 async）
//   4. 不注入 TapTap 的 __YANSHI_CFG__ 广告位 / 排行榜 ID
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const proj = path.join(root, 'tieguo');
const ext = path.join(root, '233');
const out = path.join(ext, 'dist');
fs.mkdirSync(out, { recursive: true });

const FILES = ['src/three.min.js', 'src/sdkcfg.js', 'src/env.js', 'src/audio-data.js', 'src/codes.js', 'src/audio.js', 'src/money-voice.js', 'src/voice-data.js', 'src/voice-role.js', 'src/boss-voice.js', 'src/voice.js',
  'ADS233', 'src/leaderboard.js', 'src/cloud.js',
  'src/icons.js', 'src/figures.js', 'src/textures.js', 'src/art.js', 'src/world.js', 'src/game.js', 'src/ui.js', 'GATE233', 'DEBUG233', 'src/mini.js'];

const SDK_TAGS = [
  '<script src="https://cdn.233xyx.com/h5ad/metah5ad_v1.min.js"></script>',
  '<script src="https://wstatic-01-ali.233leyuan.com/common/skills/sensitive-word/sdk.js"></script>'
].join('\n') + '\n';

let html = fs.readFileSync(path.join(proj, 'index.html'), 'utf8');
// 官方 SDK 需要在游戏主脚本之前完成加载：插在第一个 src 脚本之前
html = html.replace('<script src="src/sdkcfg.js"></script>', SDK_TAGS + '<script src="src/sdkcfg.js"></script>');

// 老 WebView 兼容：inset 展开 + flex gap 兜底（详见 tools/css80.js）
const { transformCss } = require('./css80.js');
let styleHits = 0;
html = html.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (m, attrs, css) => {
  styleHits++;
  return `<style${attrs}>${transformCss(css)}</style>`;
});
// 能力检测：Chrome<84 不认 flexbox gap 时给 <html> 加 noflexgap
const FEATURE_TEST = '<script>/* flex gap 能力检测（Chrome<84 兜底） */\n' +
  '(function(){var d=document.documentElement;try{var t=document.createElement("div");' +
  't.style.cssText="display:flex;flex-direction:column;position:absolute;top:-9999px;left:-9999px;gap:10px";' +
  'var a=document.createElement("div"),b=document.createElement("div");' +
  'a.style.cssText=b.style.cssText="width:10px;height:10px";' +
  't.appendChild(a);t.appendChild(b);d.appendChild(t);var ok=t.offsetHeight>=30;d.removeChild(t);' +
  'if(!ok)d.className+=" noflexgap";}catch(e){d.className+=" noflexgap";}})();</script>\n';
html = html.replace('<script src="https://cdn.233xyx.com/h5ad/metah5ad_v1.min.js"></script>', FEATURE_TEST + '<script src="https://cdn.233xyx.com/h5ad/metah5ad_v1.min.js"></script>');

for (const f of FILES) {
  const tag = f === 'ADS233' ? '<script src="src/ads.js"></script>'
    : f === 'GATE233' ? null : f === 'DEBUG233' ? null : `<script src="${f}"></script>`;
  const src = f === 'ADS233' ? path.join(ext, 'ads-233.js')
    : f === 'GATE233' ? path.join(ext, 'sensitive-233.js')
      : f === 'DEBUG233' ? path.join(ext, 'debug-233.js')
        : path.join(proj, f);
  let code = fs.readFileSync(src, 'utf8');
  if (code.includes('</scr' + 'ipt')) { console.error('源文件里有 "</scr"+"ipt"：', src); process.exit(1); }
  const label = f === 'ADS233' ? '233/ads-233.js' : f === 'GATE233' ? '233/sensitive-233.js' : f === 'DEBUG233' ? '233/debug-233.js' : f;
  if (f === 'DEBUG233') {
    html = html.replace('<script src="src/mini.js"></script>', `<script>\n/* ${label} */\n${code}\n</script>\n<script src="src/mini.js"></script>`);
    continue;
  }
  if (f === 'GATE233') {
    const anchor = '<script src="src/mini.js"></script>';
    html = html.replace(anchor, `<script>\n/* ${label} */\n${code}\n</script>\n` + anchor);
    continue;
  }
  if (!html.includes(tag)) { console.error('缺少 tag:', tag); process.exit(1); }
  html = html.replace(tag, `<script>\n/* ${label} */\n${code}\n</script>`);
}

const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
const dest = path.join(out, 'index.html');
fs.writeFileSync(dest, html.replace(/__BUILD_STAMP__/g, stamp), 'utf8');
const kb = (fs.statSync(dest).size / 1024).toFixed(1);
const hasMeta = html.includes('metah5ad_v1.min.js');
const hasSens = html.includes('sensitive-word/sdk.js');
const noTap = !html.includes("__YANSHI_CFG__", 0) || !/"adRewarded":"[^"]+"/.test(html);
console.log('built:', dest, kb + 'KB', '| metah5ad=' + hasMeta, 'sensitive=' + hasSens, 'noTapAdId=' + noTap, '| style块=' + styleHits, 'noflexgap规则=' + (html.match(/html\.noflexgap/g) || []).length);
