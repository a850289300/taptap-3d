// 商店截图（1920×1080，dpr 1，HUD 完整）：摆摊炒菜 / 巡检预警 / 夜间结算
// 用法：GAME_URL=http://localhost:8791/ node tools/store-shots.mjs
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const URL_BASE = process.env.GAME_URL || 'http://localhost:8791/';
const OUT = path.resolve('.run/store');
const W = 1920, H = 1080;
const P = process.env.PREFIX || 'store';

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));

async function fresh() {
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.waitForTimeout(1100);
  await page.click('#tutSkip').catch(() => {});
  await page.waitForTimeout(400);
}
async function shot(name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file });
  const st = await page.evaluate(() => ({ phase: Game.S.phase, patrol: Game.__D() ? Math.round(Game.__D().patrol) : -1 }));
  console.log('shot', name, (fs.statSync(file).size / 1024).toFixed(0) + 'KB', JSON.stringify(st));
}

/* ---------- 1. 炒菜：锅里有菜、火候在绿区、撒料罐可见、顾客气泡在 ---------- */
await fresh();
await page.evaluate(() => {
  window.Game.enterCookSandbox();
  // 沙盒里巡检条涨得快，按住它，否则 4 秒就被逮住（截图就成了结算页）
  window.__clamp = setInterval(() => {
    const D = window.Game.__D();
    if (D && window.Game.S.phase === 'serve') D.patrol = Math.min(D.patrol, 8);
  }, 120);
  window.Game.setHeat && window.Game.setHeat('mid');
  window.Game.startDish(2);            // 爆炒河粉 ¥260
});
await page.waitForTimeout(400);
for (let i = 0; i < 6; i++) {          // 颠 6 下：让「搓锅」计数和锅里的菜动起来
  await page.evaluate(() => window.Game.toss());
  await page.waitForTimeout(240);
}
await page.waitForTimeout(900);
await shot(`${P}-1-cook.png`);

/* ---------- 2. 巡检预警：红带 + 逃跑条 + 巡检员走进来 ---------- */
await page.evaluate(() => { clearInterval(window.__clamp); });
await page.evaluate(() => { window.Game.triggerTestAlert(); });
await page.waitForTimeout(1300);
await shot(`${P}-2-alert.png`);

/* ---------- 3. 夜间结算 ---------- */
await page.evaluate(() => {
  const D = window.Game.__D();
  D.takings = 1860; D.served = 9; D.rent = 200; D.fineRate = 0; D.burnCount = 0;
  window.Game.__settle('close');
});
await page.waitForTimeout(2400);
await shot(`${P}-3-result.png`);

await browser.close();
