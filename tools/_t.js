const fs = require('fs');
const s = fs.readFileSync('tieguo/src/audio-data.js', 'utf8');
const keys = ['bgm', 'cash_in', 'cash_big', 'coin_drop', 'tip_coin', 'checkout_ding'];
for (const k of keys) {
  const re = new RegExp(k + ':\\s*\\{\\s*b64:\\s*"([^"]+)"');
  const m = s.match(re);
  console.log(k.padEnd(14), m ? (m[1].length * 0.75 / 1024).toFixed(0) + 'KB' : 'MISSING');
}
