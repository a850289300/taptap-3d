// tools/gen-icon-js.js — 把烘焙好的 PNG 打包成 src/icons.js（window.ICONS 里的 data URI）
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const DIR = path.join(root, 'tieguo', 'assets', 'dish');

const ORDER = ['rice', 'coldnoodle', 'noodle', 'chowmein', 'stinky', 'bean', 'hotsour', 'squid', 'tofu', 'chicken', 'scallop', 'beef',
  'plush_bear', 'plush_panda', 'plush_fox'];

const out = {};
let bytes = 0;
for (const id of ORDER) {
  const p = path.join(DIR, id + '.png');
  const buf = fs.readFileSync(p);
  bytes += buf.length;
  out[id] = 'data:image/png;base64,' + buf.toString('base64');
}
const app = fs.readFileSync(path.join(root, 'tieguo', 'assets', 'appicon-256.png'));
out.appicon = 'data:image/png;base64,' + app.toString('base64');

const js = '/* src/icons.js — 生成素材（tools/bake-icons.js → tools/gen-icon-js.js），勿手改 */\n' +
  '(function (g) {\n  g.ICONS = ' + JSON.stringify(out) + ';\n})(typeof window !== "undefined" ? window : this);\n';

const dest = path.join(root, 'tieguo', 'src', 'icons.js');
fs.writeFileSync(dest, js, 'utf8');
console.log('icons.js', (fs.statSync(dest).size / 1024).toFixed(1) + 'KB', '| png raw', (bytes / 1024).toFixed(1) + 'KB', '| appicon', (app.length / 1024).toFixed(1) + 'KB');
