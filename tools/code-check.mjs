/**
 * tools/code-check.mjs — 兑换码端到端验证
 *
 * 验三件事：对的码加钱、同一个码第二次拒绝、瞎打的码拒绝。
 * 用法：node tools/code-check.mjs   （需要 .run/local/index.html 已构建 + 8788 服务在跑）
 * 明文码从 .run/codes.txt 读第一条。
 */
import fs from 'node:fs';
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';

const codes = fs.readFileSync('.run/codes.txt', 'utf8').split(/\r?\n/).filter(Boolean);
const GOOD = codes[0];

const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:8788/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
await page.mouse.click(400, 200);

// 打开设置页
await page.evaluate(() => { const b = document.getElementById('btnSet'); if (b) b.click(); });
await page.waitForTimeout(300);

async function redeem(text) {
  await page.evaluate((t) => {
    const i = document.getElementById('codeIn');
    i.value = t;
    document.getElementById('codeBtn').click();
  }, text);
  await page.waitForTimeout(450);
  return page.evaluate(() => ({
    money: window.Game.S.money,
    tip: document.getElementById('codeTip').textContent,
    cls: document.getElementById('codeTip').className,
  }));
}

const before = await page.evaluate(() => window.Game.S.money);
const r1 = await redeem(GOOD.toLowerCase().replace(/-/g, ' '));   // 大小写/空格/连字符都该能吃

// 刷新页面：用完的记录必须跟着存档活下来
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
await page.mouse.click(400, 200);
await page.evaluate(() => { const b = document.getElementById('btnSet'); if (b) b.click(); });
await page.waitForTimeout(300);

const r2 = await redeem(GOOD);
const r3 = await redeem('YS-ZZZZ-ZZZZ');

console.log('金额  :', before, '→', r1.money, '(+' + (r1.money - before) + ')');
console.log('正确码:', r1.tip, '|', r1.cls);
console.log('刷新后重复码:', r2.tip, '| 金额', r2.money);
console.log('瞎打的:', r3.tip, '| 金额', r3.money);
console.log('错误  :', errs.length ? errs.slice(0, 3) : 0);

const pass = (r1.money - before === 50000) && r2.money === r1.money && r3.money === r1.money && errs.length === 0;
console.log(pass ? 'PASS' : 'FAIL');
await browser.close();
process.exit(pass ? 0 : 1);
