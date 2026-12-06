// tools/build.js — 只内联，不打包。产物 .run/local/index.html（单文件，可直接 file:// 预览）
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const proj = path.join(root, 'tieguo');
const out = path.join(root, '.run', 'local');
fs.mkdirSync(out, { recursive: true });

const FILES = ['src/three.min.js', 'src/sdkcfg.js', 'src/env.js', 'src/audio-data.js', 'src/codes.js', 'src/audio.js', 'src/money-voice.js', 'src/voice-data.js', 'src/voice-role.js', 'src/boss-voice.js', 'src/voice.js', 'src/ads.js', 'src/leaderboard.js', 'src/cloud.js',
  'src/icons.js', 'src/figures.js', 'src/textures.js', 'src/art.js', 'src/world.js', 'src/game.js', 'src/ui.js', 'src/mini.js'];

let html = fs.readFileSync(path.join(proj, 'index.html'), 'utf8');
// 构建期注入 TapTap SDK ID：node build.js --adr=<rewarded> --adi=<interstitial> --lb=<leaderboard>
const argv = process.argv.slice(2);
const argOf = (k) => { const a = argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : ''; };
// 默认值来自 tools/sdk.defaults.json；命令行参数优先
let DEF = {};
try { DEF = JSON.parse(fs.readFileSync(path.join(__dirname, 'sdk.defaults.json'), 'utf8')); } catch (e) {}
const SDK = {
  adRewarded: argOf('adr') || DEF.adRewarded || '',
  adInterstitial: argOf('adi') || DEF.adInterstitial || '',
  leaderboard: argOf('lb') || DEF.leaderboard || '',
};
if (SDK.adRewarded || SDK.adInterstitial || SDK.leaderboard) {
  const line = '<script>window.__YANSHI_CFG__=' + JSON.stringify(SDK) + ';</script>' + String.fromCharCode(10);
  html = html.replace('<script src="src/sdkcfg.js"></script>', line + '<script src="src/sdkcfg.js"></script>');
  console.log('SDK 注入:', JSON.stringify(SDK).replace(/"[^"]*":""/g, '""'));
}
for (const f of FILES) {
  const tag = `<script src="${f}"></script>`;
  if (!html.includes(tag)) { console.error('缺少 tag:', tag); process.exit(1); }
  const code = fs.readFileSync(path.join(proj, f), 'utf8');
  if (code.includes('</scr' + 'ipt')) { console.error('源文件里有 "</scr"+"ipt" 会终止内联 script：', f); process.exit(1); }
  html = html.replace(tag, `<script>\n/* ${f} */\n${code}\n</script>`);
}
const dest = path.join(out, 'index.html');
// 构建时间戳：手机上拍图诊断时能一眼看出跑的是哪一版（缓存/错包一目了然）
const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
fs.writeFileSync(dest, html.replace(/__BUILD_STAMP__/g, stamp), 'utf8');
console.log('built:', dest, (fs.statSync(dest).size / 1024).toFixed(1) + 'KB');
