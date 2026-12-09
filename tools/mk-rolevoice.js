/**
 * 把 tieguo/assets/voice/<role>/<key>.ogg 打进 src/voice-role.js
 *
 * 四套音色各 23 条（ElevenLabs 生成，见 HANDOFF），直接内联 base64 ogg，
 * 运行时用 WebAudio decodeAudioData 解码播放（不再靠变速/低通伪装音色）。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
// VOICE_SRC=slim 时读 tools/slim-voice.js 的压缩产物（24kbps opus），否则读原始 96kbps 素材
const DIR = path.join(ROOT, 'tieguo', process.env.VOICE_SRC === 'slim' ? 'assets/voice-slim' : 'assets/voice');
const OUT = path.join(ROOT, 'tieguo/src/voice-role.js');
const KEYS = ['hello', 'rice', 'coldnoodle', 'noodle', 'chowmein', 'stinky', 'bean', 'hotsour',
  'squid', 'tofu', 'chicken', 'scallop', 'beef', 'chili0', 'chili1', 'chili2',
  'extraEgg', 'extraScallion', 'hurry', 'praise', 'burn', 'wrong', 'thanks'];

const ROLES = ['xy', 'lw', 'xu', 'zy'];
const out = {};
let bytes = 0, count = 0;

ROLES.forEach(function (role) {
  out[role] = {};
  KEYS.forEach(function (k) {
    const p = path.join(DIR, role, k + '.ogg');
    if (!fs.existsSync(p)) { console.warn('缺:', role, k); return; }
    const b = fs.readFileSync(p);
    bytes += b.length;
    count++;
    out[role][k] = 'data:audio/ogg;base64,' + b.toString('base64');
  });
});

const js = '/** 顾客语音（四套真人音色）。生成：VOICE_SRC=slim node tools/mk-rolevoice.js */\n' +
  'window.VOICE_ROLE = ' + JSON.stringify(out) + ';\n';
fs.writeFileSync(OUT, js, 'utf8');
console.log('voice-role.js:', (Buffer.byteLength(js) / 1048576).toFixed(2) + 'MB', '|', count, '条 |', (bytes / 1048576).toFixed(2) + 'MB ogg');
