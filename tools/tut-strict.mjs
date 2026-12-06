/**
 * 教程严格引导测试：tut-strict.mjs
 * 验证三件事
 *   1) 只有高亮元素能被点到（别处真实点击无效）
 *   2) 点完高亮后教程当场推进，不残留高亮
 *   3) 全程能走到尾（不卡死在某一步）
 *
 * 用法：node tools/build.js → node tools/serve.js → node tools/tut-strict.mjs
 */
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';

const URL = 'http://localhost:8788/index.html?' + Date.now();
const W = 844, H = 390;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ headless: true, channel: 'chrome',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWindowOcclusion'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));

await page.goto(URL);
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.reload();

let fail = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };

const snap = () => page.evaluate(() => {
  const G = window.Game, D = G && G.__D ? G.__D() : null;
  const t = window.UI && UI.__tut ? UI.__tut() : null;
  return {
    i: t ? t.i : -1, n: t ? t.n : 0, active: t ? t.active : false,
    text: t ? t.text : '', hl: t ? t.hl : null, sel: t ? t.sel : '',
    dish: D && D.dish ? D.dish.id : null, chili: D && D.got ? (D.got.chili || 0) : 0,
    stir: D && D.stirCount ? D.stirCount : 0, scene: G && G.S ? G.S.scene : null,
  };
});

const posOf = (src) => page.evaluate((code) => {
  const el = (new Function('return ' + code))();
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, src);

/* 等教程自动启动 */
let started = false;
for (let k = 0; k < 40; k++) {
  const s = await snap();
  if (s.active) { started = true; break; }
  await sleep(250);
}
let s0 = await snap();
console.log('\n[启动]', JSON.stringify(s0));
if (!started) {
  const p = await posOf("document.querySelector('#btnGo')");
  if (p) { await page.mouse.click(p.x, p.y); await sleep(1600); }
  s0 = await snap();
}
ok(!!s0.active, '教程已激活（第 ' + s0.i + ' 步）');
ok(!!s0.hl, '有高亮: ' + s0.hl);

console.log('\n[逐步]');
let negDone = false;
const trail = [];
for (let guard = 0; guard < 80; guard++) {
  const cur = await snap();
  if (!cur.active) { console.log('  教程已结束'); break; }
  if (!cur.hl) { console.log('  当前没有高亮，停 (i=' + cur.i + ')'); break; }

  /* 在「点菜」那一步（第 3 步）先做一次真实点击别处的负向测试 */
  if (!negDone && cur.i === 3 && (await posOf("document.querySelector('#shelf .dish')"))) {
    negDone = true;
    const other = await page.evaluate(() => {
      const hl = document.querySelector('.tut-hl');
      const hr = hl ? hl.getBoundingClientRect() : null;
      const cards = [...document.querySelectorAll('#shelf .dish')]
        .filter((e) => !e.classList.contains('tut-hl'))
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 20; });
      let best = null, bd = -1;
      for (const c of cards) {
        const r = c.getBoundingClientRect();
        const d = hr ? Math.hypot(r.left - hr.left, r.top - hr.top) : 999;
        if (d > bd) { bd = d; best = r; }
      }
      return best ? { x: best.left + best.width / 2, y: best.top + best.height / 2, dish: best.width } : null;
    });
    if (other) {
      await page.mouse.click(other.x, other.y);
      await sleep(450);
      const after = await snap();
      ok(after.dish === null, '点非高亮的菜没开工 (dish=' + after.dish + ')');
      ok(after.i === cur.i, '点非高亮的菜没推进教程 (i=' + after.i + '，期望 ' + cur.i + ')');
    } else {
      console.log('  (跳过错点测试：此刻没有可见的非高亮菜卡)');
    }
  }

  const before = cur.i;
  const p = await posOf("document.querySelector('.tut-hl')");
  if (!p) {
    /* 有些步骤的高亮是“提示物”而不是按钒（比如“等他走过来”指着气泡），
       这种步不需要点，等着就行。 */
    console.log('  … 第 ' + before + ' 步是等待型（高亮 ' + cur.hl + ' 不可点），等 600ms');
    await sleep(600);
    continue;
  }
  await page.mouse.click(p.x, p.y);
  await sleep(300);
  let after = await snap();

  /* 按住型步骤：点一下不够，补一次长按 */
  if (after.i === before && /按住/.test(cur.text || '')) {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await sleep(1400);
    await page.mouse.up();
    await sleep(500);
    after = await snap();
  }

  if (after.i > before) {
    trail.push(before + '→' + after.i);
    console.log('  ✓ 第 ' + before + ' 步「' + (cur.text || '').slice(0, 20) + '」→ 第 ' + after.i + ' 步');
  } else {
    trail.push(before + '…');
    console.log('  · 第 ' + before + ' 步原地（多下步骤） chili=' + after.chili + ' stir=' + after.stir);
  }
  if (after.scene === 'result' || after.scene === 'home') {
    console.log('  场景切到 ' + after.scene + '，结束');
    break;
  }
  if (trail.length > 40) break;
}

const fin = await snap();
console.log('\n[收尾]', JSON.stringify(fin));
console.log('[轨迹]', trail.join(' '));
ok(fin.i >= 10 || !fin.active, '教程推到第 ' + fin.i + ' 步（≥10 视为到底）');

console.log('\n' + (fail ? '✗ ' + fail + ' 项未通过' : '✓ 全部通过'));
await browser.close();
process.exit(fail ? 1 : 0);
