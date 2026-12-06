import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
const html = fs.readFileSync('233/dist/index.html', 'utf8');
const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); }).listen(8792);
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
await p.goto('http://127.0.0.1:8792/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500); await p.mouse.click(400, 200);
await p.addStyleTag({ content: '*{gap:0 !important}' });
await p.waitForTimeout(250);
await p.screenshot({ path: '.run/local/shots/s80-gaponly.png' });
// 进炒菜页再看一屏
await p.evaluate(() => { const g = window.Game; g.S.tutDone = 1; g.enterCookSandbox(); window.UI.showPhase('serve'); });
await p.waitForTimeout(2000);
await p.screenshot({ path: '.run/local/shots/s80-gaponly-cook.png' });
await b.close(); srv.close(); console.log('ok');
