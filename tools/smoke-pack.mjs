// tools/smoke-pack.mjs — 把 zip 里的 index.html 解出来，用 playwright 真跑一遍
// 用法: node tools/smoke-pack.mjs [zipPath] [pngPath]
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';

const zipP = process.argv[2] || '.run/yanshi-baofu.zip';
const png = process.argv[3] || '.run/shots/pack-smoke.png';
const b = fs.readFileSync(zipP);
const i = b.indexOf(Buffer.from('PK\x01\x02', 'latin1'));
const cs = b.readUInt32LE(i + 20);
const off = b.readUInt32LE(i + 42);
const lnl = b.readUInt16LE(off + 26);
const lel = b.readUInt16LE(off + 28);
const html = zlib.inflateRawSync(b.slice(off + 30 + lnl + lel, off + 30 + lnl + lel + cs));
fs.mkdirSync('.run/pk', { recursive: true });
const out = path.resolve('.run/pk/index.html');
fs.writeFileSync(out, html);

const EXE = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find((p) => fs.existsSync(p));

const browser = await chromium.launch({ executablePath: EXE, args: ['--allow-file-access-from-files', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await page.goto('file:///' + out.replace(/\\/g, '/'), { waitUntil: 'load' });
await page.waitForTimeout(2500);
await page.mouse.click(640, 400);
await page.waitForTimeout(1200);

const st = await page.evaluate(() => ({
  phase: (window.Game && Game.phase) || (window.S && S.phase) || '?',
  cfg: window.SDKCFG || null,
  adsReady: !!(window.Ads && Ads.ready && Ads.ready()),
  audio: typeof window.SFX,
  fps: window.__fps || null,
  hasSave: !!localStorage.getItem('yanshi_baofu_v2')
}));
await page.screenshot({ path: png });
console.log('阶段:', st.phase, '| SDKCFG:', JSON.stringify(st.cfg));
console.log('Ads.ready():', st.adsReady, '(桌面无 tap，应为 false)');
console.log('SFX:', st.audio, '| 存档:', st.hasSave);
console.log('console 错误:', errs.length, errs.slice(0, 3).join(' / '));
console.log('截图:', png);
await browser.close();
process.exit(errs.length ? 1 : 0);
