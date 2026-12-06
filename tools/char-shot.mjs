// 人物特写截图：node tools/char-shot.mjs [tag]
// 输出 .run/char/<tag>-lineup.png / -portrait.png / -turn.png
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const TAG = process.argv[2] || 'now';
const BASE = process.env.STUDIO || 'http://localhost:8792/tools/char-studio.html';
const OUT = path.resolve('.run/char');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--use-gl=angle', '--use-angle=d3d11', '--hide-scrollbars'],
});
const shots = [
  ['lineup', { width: 1600, height: 900 }, '?mode=lineup&seed=7'],
  ['portrait', { width: 1200, height: 1000 }, '?mode=portrait&face=3&face2=5'],
  ['turn', { width: 1500, height: 950 }, '?mode=turntable&face=3'],
];
for (const [name, vp, qs] of shots) {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('PAGE ERROR', name, e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', name, m.text()); });
  await page.goto(BASE + qs, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true', { timeout: 20000 }).catch(() => console.log('not ready', name));
  await page.waitForTimeout(1400);
  const file = path.join(OUT, `${TAG}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('shot', file, (fs.statSync(file).size / 1024).toFixed(0) + 'KB');
  await page.close();
}
await browser.close();
