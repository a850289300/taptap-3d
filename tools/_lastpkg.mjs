// tools/_lastpkg.mjs - print the newest uploaded H5 package id for this app (and write .run/qrdata.json)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const raw = execFileSync('node', ['tools/safe-cli.js', 'package-management', 'list-h5-packages',
  '--dev-id', '415251', '--app-id', '1098682', '--json'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const j = JSON.parse(raw.replace(/^\uFEFF/, ''));
let list = null;
(function walk(o) {
  if (list) return;
  if (Array.isArray(o)) { if (o.length && o[0] && o[0].package_id) { list = o; return; } o.forEach(walk); return; }
  if (o && typeof o === 'object') Object.values(o).forEach(walk);
})(j);
if (!list) { console.log('no package list found'); process.exit(1); }
list.sort((a, b) => b.updated_time - a.updated_time);
const p = list[0];
console.log(`${p.package_id} | ${p.file_size} | ${new Date(p.updated_time * 1000).toLocaleString('zh-CN')} | orient ${p.screen_orientation}`);
fs.writeFileSync('.run/qrdata.json', JSON.stringify({ package_id: p.package_id }));
