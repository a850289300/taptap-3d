import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('C ' + m.text()); });
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1400); await p.mouse.click(400, 200);
await p.evaluate(() => { const g = window.Game; g.S.tutDone = 1; g.S.day = 12; g.enterCookSandbox(); window.UI.showPhase('serve'); g.tapDish(g.DISHES.findIndex((d) => d.id === 'noodle')); });
await p.waitForTimeout(900);

// ③ 不切就下锅：应该被拦下 + 提示
const r1 = await p.evaluate(() => ({
  before: window.Game.__D().dish ? 1 : 0,
  ret: window.Game.prepFinish(),
  after: window.Game.__D().dish ? 1 : 0,
  float: (document.getElementById('floats').textContent || '').trim(),
  boardRot: null
}));
console.log('未切下锅:', JSON.stringify(r1));
await p.screenshot({ path: '.run/local/shots/needcut.png' });

// 切一刀后允许
await p.evaluate(() => { window.Game.prepCut(); });
await p.waitForTimeout(300);
const r2 = await p.evaluate(() => { const g = window.Game; return { cutRet: g.prepCut(), inPot: g.prepFinish() ? 1 : 0 }; });
console.log('切过再下锅:', JSON.stringify(r2));

// ② 音色：逐立绘看映射 + 兜底音色
const r3 = await p.evaluate(() => {
  const V = window.Voice, out = {};
  ['customer_a_young_woman','customer_b_middle_man','customer_c_student','customer_d_worker','customer_e_elderly_woman'].forEach(f => { out[f] = V.roleOf(f); });
  out.hasPreload = typeof V.preload === 'function';
  return out;
});
console.log('音色映射:', JSON.stringify(r3));
console.log('errs:', errs.length, errs.slice(0, 3));
await b.close();
