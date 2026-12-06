// 测「炒一道菜要多久」：真人节奏（每 300ms 颠一次）下，从下锅到可出锅要点几下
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

async function cook(dishId, heat, ms) {
  const idx = await page.evaluate((id) => window.Game.DISHES.findIndex((d) => d.id === id), dishId);
  const r = await page.evaluate(async ([i, h, gap]) => {
    const g = window.Game, d = g.day();
    d.dish = null; d.doneness = 0; d.stirCount = 0; d.prepBonus = null; d.washNeeded = false;
    g.startDish(i);
    g.setHeat(h);
    const band = () => { const b = g.band ? g.band() : null; return b; };
    let n = 0; const t0 = performance.now();
    while (n < 200) {
      if (g.canPlate()) break;
      g.toss(); n++;
      await new Promise((r) => setTimeout(r, gap));
    }
    return {
      taps: n, sec: +((performance.now() - t0) / 1000).toFixed(1),
      doneness: +(d.doneness || 0).toFixed(1), stirNeed: 8,
      stir: d.stirCount || 0, canPlate: g.canPlate(),
      band: (function () { const W = g.__D ? null : null; return null; })(),
    };
  }, [idx, heat, ms]);
  const band = await page.evaluate(() => window.Game.__D().serve && window.Game.__D().serve.band);
  console.log(dishId.padEnd(11), heat.padEnd(5), JSON.stringify(r), 'band', JSON.stringify(band));
}

await cook('rice', 'mid', 300);
await cook('rice', 'high', 300);
await cook('bean', 'mid', 300);
await cook('beef', 'mid', 300);
await cook('rice', 'mid', 450);
await browser.close();
