import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: false, channel: 'chrome', args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
await p.goto('http://127.0.0.1:8788/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500); await p.mouse.click(400, 200);
await p.waitForTimeout(2500);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await cdp.send('Profiler.start');
await p.waitForTimeout(2500);
const { profile } = await cdp.send('Profiler.stop');
const self = new Map();
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const counts = new Map();
for (const id of profile.samples || []) counts.set(id, (counts.get(id) || 0) + 1);
for (const [id, c] of counts) {
  const n = byId.get(id); if (!n) continue;
  const f = n.callFrame;
  const key = (f.functionName || '(anon)') + ' @ ' + (f.url || '').split('/').pop() + ':' + (f.lineNumber + 1);
  self.set(key, (self.get(key) || 0) + c);
}
const top = [...self.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 12);
const total = [...counts.values()].reduce((a, c) => a + c, 0);
console.log('样本总数', total);
top.forEach(([k, c]) => console.log((100 * c / total).toFixed(1) + '%', k));
await b.close();
