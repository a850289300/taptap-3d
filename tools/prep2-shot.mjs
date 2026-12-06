// tools/prep2-shot.mjs — 鸡蛋（烤冷面）+ 鱿鱼 的备菜台流程验证
// 用法: node tools/prep2-shot.mjs <tag>
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'e';
const ROOT = path.resolve('tieguo');
const OUT = path.resolve('.run/scene');
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('nope'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8799, r));
const URL_BASE = 'http://localhost:8799/';

const browser = await chromium.launch({
  headless: false, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars',
    '--use-gl=angle', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('PAGE ERROR', e.message); });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });

await page.goto(URL_BASE, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.screenshot({ path: path.join(OUT, `${TAG}-00-menu.png`) });

async function load() {
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.waitForTimeout(2400);
  await page.click('#tutSkip').catch(() => {});
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.Game.S.tutDone = 1; try { window.Game.S.day = 3; } catch (e) {} });
  await page.evaluate(() => window.Game.enterCookSandbox());
  await page.waitForTimeout(3200);
  await page.evaluate(() => {
    const W = window.World, ST = W.ST;
    W.spawnCustomer(0, ST.queueZ - 1.8, 'normal');
  });
  await page.waitForTimeout(1500);
}

async function run(dishIdx, tag) {
  await load();
  const st0 = await page.evaluate((i) => {
    window.Game.tapDish(i);
    return window.Game.prepState();
  }, dishIdx);
  if (!st0) {
    console.log('[' + tag + '] 无备菜（直接下锅）');
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, TAG + '-' + tag + '-directpan.png') });
    return;
  }
  console.log('[' + tag + '] prep', JSON.stringify({ act: st0.act, mat: st0.mat, spec: st0.spec, max: st0.max }));
  await page.screenshot({ path: path.join(OUT, `${TAG}-${tag}-1pick.png`) });

  await page.evaluate(() => {
    const s = window.Game.prepState();
    document.querySelector(`.pb-mat[data-mat="${s.mat}"]`).click();
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `${TAG}-${tag}-2onboard.png`) });

  const bpos = await page.evaluate(() => window.World.prepScreen());
  const spec = st0.spec || 4, maxTaps = st0.act === 'cut' ? 3 : 2;
  for (let k = 1; k <= maxTaps; k++) {
    const before = await page.evaluate(() => window.Game.prepState());
    if (before && before.prog >= spec) break;
    await page.mouse.click(bpos.x * 1180, (bpos.y - 0.10) * 720);
    await page.waitForTimeout(700);
    const s = await page.evaluate(() => window.Game.prepState());
    console.log(`[${tag}] tap${k} → prog`, s && s.prog, 'judge', s && s.lastJudge);
    await page.screenshot({ path: path.join(OUT, `${TAG}-${tag}-3tap${k}.png`) });
  }

  await page.evaluate(() => document.getElementById('btnPrepOk').click());
  await page.waitForTimeout(1400);
  const after = await page.evaluate(() => {
    const D = window.Game.day();
    return { prep: !!D.prep, dish: D.dish && D.dish.id, doneness: +D.doneness.toFixed(1), prepWin: +(D.prepWin || 1).toFixed(3) };
  });
  console.log(`[${tag}] 下锅后`, JSON.stringify(after));
  await page.screenshot({ path: path.join(OUT, `${TAG}-${tag}-4pan.png`) });
}

const LIST = (process.argv[3] || '1,7').split(',');
const TAGS = {
  0: 'rice', 1: 'egg', 2: 'noodle', 3: 'chowmein', 4: 'stinky', 5: 'bean', 6: 'hotsour',
  7: 'squid', 8: 'tofu', 9: 'chicken', 10: 'scallop', 11: 'beef'
};
for (const idx of LIST) {
  await run(Number(idx), TAGS[Number(idx)] || ('d' + idx));
}

console.log(errs.length ? 'PAGE ERRORS: ' + errs.length : 'no page errors');
await browser.close();
server.close();
