// tools/package.js — 一条命令出可上传的 H5 包
// 用法: node tools/package.js
// 产物: .run/tieguo.zip  结构 = tieguo/index.html（单文件，符合 TapTap H5 校验）
//
// 两种输入形态都支持：
//   a) tieguo/index.html 仍是「<script src="src/x.js">」模板 → 现场内联
//   b) tieguo/index.html 已经是内联成品（无 src 引用）→ 直接用，跳过内联
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const proj = path.join(root, 'tieguo');
const run = path.join(root, '.run');
const dist = path.join(run, 'dist');
fs.mkdirSync(dist, { recursive: true });
fs.mkdirSync(run, { recursive: true });

const FILES = ['src/three.min.js', 'src/sdkcfg.js', 'src/env.js', 'src/audio-data.js', 'src/codes.js', 'src/audio.js', 'src/money-voice.js', 'src/voice-data.js', 'src/voice-role.js', 'src/boss-voice.js', 'src/voice.js', 'src/ads.js', 'src/leaderboard.js', 'src/cloud.js',
  'src/icons.js', 'src/figures.js', 'src/textures.js', 'src/art.js', 'src/world.js', 'src/game.js', 'src/ui.js', 'src/mini.js'];

let html = fs.readFileSync(path.join(proj, 'index.html'), 'utf8');
const alreadyInlined = !/<script[^>]*src=/.test(html);

if (alreadyInlined) {
  console.log('index.html 已是内联成品，跳过内联步骤');
} else {
  // 构建期注入 TapTap SDK ID：node package.js --adr=<rewarded> --adi=<interstitial> --lb=<leaderboard>
  const argv = process.argv.slice(2);
  const argOf = (k) => { const a = argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : ''; };
  let DEF = {};
  try { DEF = JSON.parse(fs.readFileSync(path.join(__dirname, 'sdk.defaults.json'), 'utf8')); } catch (e) {}
  const SDK = {
    adRewarded: argOf('adr') || DEF.adRewarded || '',
    adInterstitial: argOf('adi') || DEF.adInterstitial || '',
    leaderboard: argOf('lb') || DEF.leaderboard || '',
  };
  if (SDK.adRewarded || SDK.adInterstitial || SDK.leaderboard) {
    const line = '<script>window.__YANSHI_CFG__=' + JSON.stringify(SDK) + ';</script>' + String.fromCharCode(10);
    if (html.includes('<script src="src/sdkcfg.js"></script>')) {
      html = html.replace('<script src="src/sdkcfg.js"></script>', line + '<script src="src/sdkcfg.js"></script>');
      console.log('SDK 注入:', JSON.stringify(SDK));
    }
  }
  for (const f of FILES) {
    const tag = `<script src="${f}"></script>`;
    if (!html.includes(tag)) { console.error('缺少 tag，跳过:', tag); continue; }
    const code = fs.readFileSync(path.join(proj, f), 'utf8');
    if (code.includes(String.fromCharCode(60) + '/script')) { console.error('源文件含 </script 会终止内联：', f); process.exit(1); }
    html = html.replace(tag, `<script>\n/* ${f} */\n${code}\n</script>`);
  }
}

fs.writeFileSync(path.join(dist, 'index.html'), html, 'utf8');

// 断言：产物里不能再有任何外部 script/src 引用（否则上传后 404，整个游戏白屏）
const leftover = html.match(/<script[^>]*src=[^>]*>/g) || [];
if (leftover.length) {
  console.error('未内联的 script，上传后必然 404：\n  ' + leftover.join('\n  '));
  process.exit(1);
}

// 用 .NET ZipArchive 打标准 zip（PowerShell 的 Compress-Archive 写反斜杠，TapTap 会判根目录错误）
const out = path.join(run, 'tieguo.zip');
if (fs.existsSync(out)) fs.unlinkSync(out);
const src = path.join(dist, 'index.html').replace(/\//g, '\\');
const ps = [
  'Add-Type -AssemblyName System.IO.Compression',
  `$fs=[IO.File]::Create('${out.replace(/\//g, '\\')}')`,
  '$zip=New-Object System.IO.Compression.ZipArchive($fs,[System.IO.Compression.ZipArchiveMode]::Create)',
  "$e=$zip.CreateEntry('tieguo/index.html',[System.IO.Compression.CompressionLevel]::Optimal)",
  '$s=$e.Open()',
  `$b=[IO.File]::ReadAllBytes('${src}')`,
  '$s.Write($b,0,$b.Length)',
  '$s.Dispose();$zip.Dispose();$fs.Dispose()'
].join(';');
execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { stdio: 'inherit' });

console.log('zip:', out, (fs.statSync(out).size / 1024).toFixed(1) + 'KB');
