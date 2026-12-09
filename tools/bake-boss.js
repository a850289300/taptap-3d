/**
 * tools/bake-boss.js — 把 assets/voice/boss/b1..b21.ogg 烤成 src/boss-voice.js
 *
 * 老板（摊主）自己的真人音：ElevenLabs Voice Design「老板」音色，由 TapTap Maker 插件生成。
 * 顺序沿用 Maker 返回的输入顺序（boss_1..boss_21）：
 *   1 到账 / 2 元 / 3..12 零..九 / 13 十 / 14 百 / 15 千 / 16 万
 *   17 开张 / 18 好嘞 / 19 出锅 / 20 收摊 / 21 吆喝
 *
 * 用法：node tools/bake-boss.js（VOICE_SRC=slim 读压缩版素材）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'tieguo', process.env.VOICE_SRC === 'slim' ? 'assets/voice-slim/boss' : 'assets/voice/boss');
const OUT = path.join(ROOT, 'tieguo', 'src', 'boss-voice.js');

const KEYS = [
  'b_at', 'b_yuan',
  'b_0', 'b_1', 'b_2', 'b_3', 'b_4', 'b_5', 'b_6', 'b_7', 'b_8', 'b_9',
  'b_10', 'b_100', 'b_1000', 'b_10000',
  'b_open', 'b_yes', 'b_done', 'b_close', 'b_hawk'
];

const out = {};
let total = 0;
for (let i = 0; i < KEYS.length; i++) {
  const f = path.join(SRC, 'b' + (i + 1) + '.ogg');
  if (!fs.existsSync(f)) { console.error('缺文件：' + f); process.exit(1); }
  const buf = fs.readFileSync(f);
  total += buf.length;
  out[KEYS[i]] = 'data:audio/ogg;base64,' + buf.toString('base64');
}

const js = '/** 老板真人音（ElevenLabs「老板」音色）—— 由 tools/bake-boss.js 从 assets/voice/boss/ 生成，勿手改 */\n'
  + 'window.BOSS_VOICE = ' + JSON.stringify(out) + ';\n';
fs.writeFileSync(OUT, js);
console.log('baked', OUT, (js.length / 1024).toFixed(1) + 'KB', '(' + KEYS.length + ' clips, ogg ' + (total / 1024).toFixed(1) + 'KB)');
