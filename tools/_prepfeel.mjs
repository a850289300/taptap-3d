// tools/_prepfeel.mjs - 验三件事：动作音效各就各位 / 过水水面在动 / 扇贝开壳会弹
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TAG = process.argv[2] || 'pf';
const ROOT = path.resolve('tieguo');
const OUT = path.resolve('.run/scene');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(8811, r));
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--hide-scrollbars', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.goto('http://localhost:8811/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8811/', { waitUntil: 'load' });
await page.waitForTimeout(2400);
await page.click('#tutSkip').catch(() => {});
await page.evaluate(() => { window.Game.S.tutDone = 1; window.Game.S.day = 9; window.Game.enterCookSandbox(); });
await page.waitForTimeout(3000);

// ① 音效自检
const sfx = await page.evaluate(() => ['crack', 'whisk', 'soak', 'drain', 'wipe'].map((n) => [n, window.SFX.__call(n)]));
console.log('sfx', JSON.stringify(sfx));

async function open(id) {
  const i = await page.evaluate((d) => window.Game.DISHES.findIndex((x) => x.id === d), id);
  await page.evaluate((k) => window.Game.tapDish(k), i);
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const st = window.Game.prepState();
    window.Game.prepPick(st.mat);
    return { mat: st.mat, act: st.act, prog: st.prog };
  });
}
async function boardPt() {
  return page.evaluate(() => {
    const p = window.World.prepScreen();
    return { x: Math.round(p.x * innerWidth), y: Math.round(p.y * innerHeight) - 40 };
  });
}
async function tapBoard() {
  const pt = await boardPt();
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.up();
}

/* ② 过水：点一下泡开，看水面/气泡有没有在动 */
const h = await open('hotsour');
console.log('hotsour', JSON.stringify(h));
await page.waitForTimeout(300);
await tapBoard();
await page.waitForTimeout(180);
await page.screenshot({ path: path.join(OUT, `${TAG}-rinse-a.png`) });
const rin1 = await page.evaluate((m) => {
  const sp = window.World.stallPartsForDebug();
  const r = sp.prepRinses && sp.prepRinses[m];
  if (!r) return 'no rinse';
  const bl = r.bubbles ? r.bubbles.children : [];
  return {
    water: r.water ? [+r.water.scale.x.toFixed(3), +r.water.position.y.toFixed(4)] : null,
    bubblesOn: r.bubbles ? r.bubbles.visible : null,
    bubblesLit: bl.filter((b) => b.visible).length,
    wetY: r.wet ? +r.wet.position.y.toFixed(4) : null
  };
}, h.mat);
await page.waitForTimeout(600);
const rin2 = await page.evaluate((m) => {
  const sp = window.World.stallPartsForDebug();
  const r = sp.prepRinses && sp.prepRinses[m];
  return {
    water: r.water ? [+r.water.scale.x.toFixed(3), +r.water.position.y.toFixed(4)] : null,
    wetY: r.wet ? +r.wet.position.y.toFixed(4) : null
  };
}, h.mat);
await page.screenshot({ path: path.join(OUT, `${TAG}-rinse-b.png`) });
console.log('rinse@0.18s', JSON.stringify(rin1));
console.log('rinse@0.78s', JSON.stringify(rin2));

/* ③ 扇贝：点一下开壳，抓弹开的中间帧 */
const sc = await open('scallop');
console.log('scallop', JSON.stringify(sc));
await page.waitForTimeout(300);
const topBefore = await page.evaluate(() => {
  const sp = window.World.stallPartsForDebug();
  const t = sp.prepScallopTop;
  return t ? [+t.position.x.toFixed(3), +t.position.y.toFixed(3), +t.position.z.toFixed(3), +t.rotation.z.toFixed(2)] : 'none';
});
await tapBoard();
await page.waitForTimeout(110);
const topMid = await page.evaluate(() => {
  const sp = window.World.stallPartsForDebug();
  const t = sp.prepScallopTop;
  return t ? [+t.position.x.toFixed(3), +t.position.y.toFixed(3), +t.position.z.toFixed(3), +t.rotation.z.toFixed(2)] : 'none';
});
await page.screenshot({ path: path.join(OUT, `${TAG}-shell-mid.png`) });
await page.waitForTimeout(600);
const topAfter = await page.evaluate(() => {
  const sp = window.World.stallPartsForDebug();
  const t = sp.prepScallopTop, meat = sp.prepScallopMeat;
  return {
    top: t ? [+t.position.x.toFixed(3), +t.position.y.toFixed(3), +t.position.z.toFixed(3), +t.rotation.z.toFixed(2)] : 'none',
    meat: meat ? [meat.visible, +meat.scale.x.toFixed(2)] : 'none'
  };
});
await page.screenshot({ path: path.join(OUT, `${TAG}-shell-done.png`) });
console.log('shell t0  ', JSON.stringify(topBefore));
console.log('shell t110', JSON.stringify(topMid));
console.log('shell t710', JSON.stringify(topAfter));

/* ④ 动作走到的音效名（监听 SFX.sfx，看每一下到底播了什么） */
await page.evaluate(() => {
  window.__sn = [];
  const o = window.SFX.sfx;
  window.SFX.sfx = function (n, a) { window.__sn.push(n); return o.call(window.SFX, n, a); };
});
for (const id of ['coldnoodle', 'noodle', 'hotsour', 'squid']) {
  await open(id);
  await page.waitForTimeout(260);
  await tapBoard();
  await page.waitForTimeout(260);
  await tapBoard();
  await page.waitForTimeout(260);
}
const names = await page.evaluate(() => window.__sn.join(','));
console.log('sfx heard', names);

await browser.close();
srv.close();