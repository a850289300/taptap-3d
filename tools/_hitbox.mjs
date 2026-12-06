// 点砧板命中的边界：菜面(算) / 板左右 140px(不算) / 合成 40ms 连点
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--use-gl=angle', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto('http://localhost:8788/', { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.goto('http://localhost:8788/', { waitUntil: 'load' });
await page.waitForTimeout(1600);
await page.evaluate(() => {
  const g = window.Game; g.S.tutDone = 1; g.S.day = 10;
  document.querySelectorAll('.modal.show, #tut.show').forEach((m) => m.classList.remove('show'));
  document.body.classList.remove('tut-lock');
  g.enterCookSandbox();
});
await page.waitForTimeout(2400);

async function open(dishId) {
  await page.evaluate(() => { try { window.Game.prepCancel(); } catch (e) {} });
  await page.waitForTimeout(200);
  const idx = await page.evaluate((id) => window.Game.DISHES.findIndex((d) => d.id === id), dishId);
  await page.evaluate((i) => { const g = window.Game, d = g.day(); d.dish = null; d.doneness = 0; d.stirCount = 0; g.tapDish(i); }, idx);
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => window.Game.prepState());
  if (st && st.step === 'pick') {
    await page.evaluate(() => { const s = window.Game.prepState(); const b = document.querySelector('.pb-mat[data-mat="' + s.mat + '"]'); if (b) b.click(); });
    await page.waitForTimeout(500);
  }
  return page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -1; });
}

// 板子屏幕包围盒（四角投影）
async function boardBox() {
  return page.evaluate(() => {
    const W = window.World, sp = W.prepScreen();
    const el = document.querySelector('canvas');
    const r = el.getBoundingClientRect();
    // 用 prepHit 二分扫出上下左右边界：以 prepScreen 角落为起点往四周探
    const hitAt = (x, y) => W.prepHit(x, y);
    const o = { x: sp.x * innerWidth, y: sp.y * innerHeight };
    let L = 0, R = 0, U = 0, D = 0;
    while (L < 200 && hitAt(o.x - L - 2, o.y - 6)) L += 2;
    while (R < 200 && hitAt(o.x + R + 2, o.y - 6)) R += 2;
    while (U < 200 && hitAt(o.x, o.y - U - 2)) U += 2;
    while (D < 120 && hitAt(o.x, o.y + D + 2)) D += 2;
    return { x: Math.round(o.x), y: Math.round(o.y), L, R, U, D, w: r.width, h: r.height };
  });
}

let p = await open('noodle');
const box = await boardBox();
console.log('锚点', JSON.stringify(box));
console.log('板容差范围: 左', box.L, 'px 右', box.R, 'px 上', box.U, 'px 下', box.D, 'px');

// 菜面（锚点上方 30px）— 应该算
let before = await page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -1; });
await page.mouse.click(box.x, box.y - 30);
await page.waitForTimeout(200);
let after = await page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -1; });
console.log('点菜面(+30px)', before, '→', after);

// 板左外侧 140px — 不该算
before = after;
await page.mouse.click(box.x - box.L - 140, box.y - 6);
await page.waitForTimeout(220);
after = await page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -1; });
console.log('点板左外 140px', before, '→', after, after === before ? '（正确忽略）' : '（误吃！）');

// 板右外侧 140px — 不该算
before = after;
await page.mouse.click(box.x + box.R + 140, box.y - 6);
await page.waitForTimeout(220);
after = await page.evaluate(() => { const s = window.Game.prepState(); return s ? s.prog : -1; });
console.log('点板右外 140px', before, '→', after, after === before ? '（正确忽略）' : '（误吃！）');

// 合成 40ms 连点：直接派发 pointerdown，测节流
p = await open('beef');
const r = await page.evaluate(async (o) => {
  const cv = document.querySelector('canvas');
  const st0 = window.Game.prepState().prog;
  for (let i = 0; i < 8; i++) {
    const ev = new PointerEvent('pointerdown', { clientX: o.x, clientY: o.y - 6, bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' });
    cv.dispatchEvent(ev);
    await new Promise((r) => setTimeout(r, 40));
  }
  await new Promise((r) => setTimeout(r, 200));
  return { from: st0, to: window.Game.prepState().prog };
}, box);
console.log('合成 40ms × 8 下', JSON.stringify(r), r.to - r.from, '段推进');
await browser.close();
