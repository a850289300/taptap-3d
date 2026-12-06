/**
 * tools/gen-codes.js — 生成兑换码，并把**哈希**写进包里
 *
 * 明文码只落到 .run/codes.txt（不进包、不进仓库内容），
 * 包里只有 SHA-256 哈希：玩家扒代码也反推不出码，只能用别人给的。
 *
 * 格式：YS-XXXX-XXXX（去掉易混淆的 I/O/0/1）
 * 用法：node tools/gen-codes.js [数量=10] [礼包金额=50000]
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const COUNT = Number(process.argv[2] || 10);
const GIFT = Number(process.argv[3] || 50000);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function code() {
  const pick = (n) => Array.from({ length: n }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return 'YS-' + pick(4) + '-' + pick(4);
}

/* 归一化：大写、只留字母数字（玩家带不带连字符都能兑） */
function norm(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
function sha256(s) {
  return crypto.createHash('sha256').update(s, 'utf8').digest('hex');
}
/* 没有 crypto.subtle 的老 webview 用的兜底哈希（故意跟 sha256 不同名） */
function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return ('0000000' + h.toString(16)).slice(-8);
}

const codes = [];
for (let i = 0; i < COUNT; i++) codes.push(code());
const uniq = [...new Set(codes)];
while (uniq.length < COUNT) uniq.push(code());

const hashes = uniq.map((c) => sha256(norm(c)));
const fns = uniq.map((c) => fnv1a(norm(c)));

const out = `/* src/codes.js — 自动生成，别手改：node tools/gen-codes.js
   只在包里放哈希；明文码见 .run/codes.txt（不进包）。 */
window.CODES = {
  gift: ${GIFT},
  sha: ${JSON.stringify(hashes)},
  fnv: ${JSON.stringify(fns)}
};
`;
fs.writeFileSync(path.join(ROOT, 'tieguo', 'src', 'codes.js'), out, 'utf8');
fs.writeFileSync(path.join(ROOT, '.run', 'codes.txt'), uniq.join('\n') + '\n', 'utf8');
console.log('生成了 ' + uniq.length + ' 个码，每码礼包 ¥' + GIFT);
console.log(uniq.join('\n'));
console.log('\n明文已写入 .run/codes.txt；哈希已写入 tieguo/src/codes.js');
