// tools/store-shots2.mjs — 商店截图（1280×720 / 16:9）
// 三张：备菜特写（河粉切段+顾客点单） / 炒菜近景+巡检预警 / 夜间结算
// 用法: node tools/store-shots2.mjs   （需先 node tools/serve.js 在 8788）
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const URL_BASE = process.env.GAME_URL || 'http://127.0.0.1:8788/';
const OUT = path.resolve('.run/store');
const W = 1280, H = 720;                 // 16:9，TapTap 要求 ≥960×540
const P = process.env.PREFIX || 'store4';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--hide-scrollbars'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
const wait = (ms) => page.waitForTimeout(ms);

async function shot(name, pull, shiftX) {
  await page.evaluate(({ k, sx }) => {
    const sc = window.__activeScene;
    const cam = sc.children.find((o) => o.isCamera);
    if (!cam) return;
    if (!window.__base) {
      const p0 = cam.position.clone();
      const d0 = cam.getWorldDirection(new cam.position.constructor());
      window.__base = { p: [p0.x, p0.y, p0.z], d: [d0.x, d0.y, d0.z] };
    }
    const b = window.__base;
    const px = b.p[0] - b.d[0] * k + (sx || 0);
    const py = b.p[1] - b.d[1] * k;
    const pz = b.p[2] - b.d[2] * k;
    if (k === 0 && !sx) return;                       // 默认机位，不用改
    window.World.debugView([px, py, pz], [px + b.d[0] * 6, py + b.d[1] * 6, pz + b.d[2] * 6]);
  }, { k: pull || 0, sx: shiftX || 0 });
  await wait(900);
  const file = path.join(OUT, name);
  await page.screenshot({ path: file });
  const st = await page.evaluate(() => ({ phase: Game.S.phase, patrol: Game.__D() ? Math.round(Game.__D().patrol) : -1 }));
  console.log('shot', name, (fs.statSync(file).size / 1024).toFixed(0) + 'KB', JSON.stringify(st));
}

await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto(URL_BASE, { waitUntil: 'load' });
await wait(1100);
await page.click('#tutSkip').catch(() => {});
await wait(300);
await page.evaluate(() => window.Game.enterCookSandbox());
await wait(400);
// 沙盒巡检条涨得快，按住它，否则几秒就被逮住
await page.evaluate(() => {
  window.__clamp = setInterval(() => {
    const D = window.Game.__D();
    if (D && window.Game.S.phase === 'serve') D.patrol = Math.min(D.patrol, 8);
  }, 120);
});
// 让摊前这位顾客点的就是河粉（默认随机，会和手里这道不一致）
await page.evaluate(() => {
  const D = window.Game.__D(); if (!D || !D.queue.length) return;
  const q = D.queue[0];
  q.dish = window.Game.DISHES[2]; q.want = { chili: 1, extra: null };
  try { window.World.setOrder(q.slot, window.Game.DISHES[2]); } catch (e) {}
});

/* ① 摆摊中景：夜街 + 摊位 + 顾客 + 点单气泡 */
await wait(1200);
await shot(`${P}-1-street.png`, 0.45);

/* ② 备菜：选料 → 切两刀（1→2→4→8 段），砧板上摆着切好的段 */
await page.evaluate(() => window.Game.tapDish(2));
await wait(600);
await page.evaluate(() => { const st = window.Game.prepState(); if (st) window.Game.prepPick(st.mat); });
await wait(600);
await page.evaluate(() => window.Game.prepCut());
await wait(450);
await page.evaluate(() => window.Game.prepCut());
await wait(600);
await shot(`${P}-2-prep.png`, -0.12);

/* ③ 炒菜：下锅 → 颠两下 → 撒辣 → 巡检红条亮起 */
await page.evaluate(() => { const b = document.getElementById('btnPrepOk'); if (b) b.click(); });
await wait(650);
await page.evaluate(() => window.Game.setHeat('mid'));
for (let i = 0; i < 3; i++) { await page.evaluate(() => window.Game.toss()); await wait(220); }
await page.evaluate(() => { const c = document.getElementById('spiceChili'); if (c) c.click(); });
await wait(500);
await page.evaluate(() => clearInterval(window.__clamp));
await page.evaluate(() => window.Game.triggerTestAlert());
await wait(1600);
await shot(`${P}-3-cook-alert.png`, 0.2);
await shot(`${P}-3b-cook-alert.png`, 0.5);
await shot(`${P}-3c-cook-alert.png`, 0.85);

/* ④ 夜间结算 */
await page.evaluate(() => {
  const D = window.Game.__D();
  D.takings = 1860; D.served = 9; D.rent = 200; D.fineRate = 0; D.burnCount = 0;
  window.Game.__settle('close');
});
await wait(2300);
await shot(`${P}-4-result.png`, 0.4, -1.8);
await shot(`${P}-4b-result.png`, 0.9, -2.6);

await browser.close();
