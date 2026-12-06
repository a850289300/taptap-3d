/**
 * tools/mk-audio.js — 把音频素材压成能塞进单文件包的内嵌资源
 *
 * 为什么要这一步：TapTap H5 包必须是**单个 index.html**（package.js 只打一个文件），
 * 所以任何 mp3 都得变成 base64 data 塞进 JS 里。直接塞 2.8MB 的原始 BGM 会让包变成 7MB+，
 * 手机上解析 HTML 都要几秒。这里统一转成 单声道 + 目标采样率 + 目标码率，体积降到 1/5。
 *
 * 用法：node tools/mk-audio.js [--bgm-seconds=78]
 * 产物：tieguo/src/audio-data.js  → window.AUDIO_DATA = { key: { b64, rate, dur } }
 *
 * 依赖：node_modules/lamejs（npm i --no-save lamejs）+ 本机 Chrome（playwright-core 解码）
 */
const fs = require('fs');
const path = require('path');
const PW = 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';

const ROOT = path.join(__dirname, '..');
const SRC = 'D:/taptap/夜市暴富模拟器：一口铁锅赚百万/assets/audio';
const OUT = path.join(ROOT, 'tieguo', 'src', 'audio-data.js');

const argv = process.argv.slice(2);
const argOf = (k, d) => {
  const a = argv.find((x) => x.startsWith('--' + k + '='));
  return a ? Number(a.slice(k.length + 3)) : d;
};
const BGM_SEC = argOf('bgm-seconds', 78);

// key → 源文件 + 参数
const ITEMS = [
  // 主音乐：Suno 生成的真曲子（121s，滚烤循环用微淡入淡出防爆音）
  { key: 'mus', file: path.join(SRC, '夜市一口锅_20261206054114.mp3'), rate: 32000, kbps: 64, fade: 0.08, norm: 0.16 },
  // 夜市环境声：人群/叫卖/碗碟，loop=true 生成，原始很轻（rms 0.01）要抬起来
  { key: 'amb', file: path.join(SRC, 'sfx', 'night_market_amb.mp3'), rate: 24000, kbps: 48, fade: 0, norm: 0.10 },
  // 锅气：大火翻炒滋滋循环，炒菜时叠上去
  { key: 'wok', file: path.join(SRC, 'sfx', 'wok_loop.mp3'), rate: 24000, kbps: 48, fade: 0, norm: 0.09 },
  { key: 'cash_in', file: path.join(SRC, 'sfx', 'cash_in.mp3'), rate: 32000, kbps: 48, fade: 0.05 },
  { key: 'cash_big', file: path.join(SRC, 'sfx', 'cash_big.mp3'), rate: 32000, kbps: 48, fade: 0.05 },
  { key: 'coin_drop', file: path.join(SRC, 'sfx', 'coin_drop.mp3'), rate: 32000, kbps: 48, fade: 0.02 },
  { key: 'tip_coin', file: path.join(SRC, 'sfx', 'tip_coin.mp3'), rate: 32000, kbps: 48, fade: 0.02 },
  { key: 'checkout_ding', file: path.join(SRC, 'sfx', 'checkout_ding.mp3'), rate: 32000, kbps: 48, fade: 0.05 },
];

(async () => {
  const { chromium } = await import(PW);
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ path: path.join(ROOT, 'node_modules', 'lamejs', 'lame.min.js') });

  const out = {};
  for (const it of ITEMS) {
    if (!fs.existsSync(it.file)) { console.log('缺文件，跳过:', it.file); continue; }
    const raw = fs.readFileSync(it.file).toString('base64');
    const res = await page.evaluate(async (o) => {
      const bytes = Uint8Array.from(atob(o.b64), (c) => c.charCodeAt(0));
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const buf = await new Promise((ok, bad) => ctx.decodeAudioData(bytes.buffer, ok, bad));
      const dur = o.trim ? Math.min(o.trim, buf.duration) : buf.duration;
      // 用 OfflineAudioContext 一次性完成：混单声道 + 重采样
      const oc = new OfflineAudioContext(1, Math.ceil(dur * o.rate), o.rate);
      const s = oc.createBufferSource();
      s.buffer = buf;
      const g = oc.createGain();
      const f = o.fade || 0;
      g.gain.setValueAtTime(1, 0);
      if (f > 0) {
        g.gain.setValueAtTime(1, Math.max(0, dur - f));
        g.gain.linearRampToValueAtTime(0, dur);
        g.gain.setValueAtTime(0, 0);
        g.gain.linearRampToValueAtTime(1, Math.min(0.05, dur / 4));
      }
      s.connect(g); g.connect(oc.destination); s.start(0);
      const ab = await oc.startRendering();
      const pcm = ab.getChannelData(0);
      // 响度归一：AI 素材常见「近乎无声」，按目标 RMS 抬到统一听感
      let gain = 1;
      if (o.norm) {
        let sum = 0;
        for (let i = 0; i < pcm.length; i += 5) sum += pcm[i] * pcm[i];
        const rms = Math.sqrt(sum / Math.ceil(pcm.length / 5)) || 1e-6;
        gain = Math.max(0.5, Math.min(8, o.norm / rms));
        let peak = 0;
        for (let i = 0; i < pcm.length; i += 5) peak = Math.max(peak, Math.abs(pcm[i]) * gain);
        if (peak > 0.96) gain *= 0.96 / peak;
      }
      // float32 → int16
      const p = new Int16Array(pcm.length);
      for (let i = 0; i < pcm.length; i++) {
        const v = Math.max(-1, Math.min(1, pcm[i] * gain));
        p[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
      }
      // lamejs 编码
      const enc = new lamejs.Mp3Encoder(1, o.rate, o.kbps);
      const chunks = [];
      const STEP = 1152 * 16;
      for (let i = 0; i < p.length; i += STEP) {
        const buf2 = enc.encodeBuffer(p.subarray(i, Math.min(i + STEP, p.length)));
        if (buf2.length) chunks.push(new Uint8Array(buf2));
      }
      const tail = enc.flush();
      if (tail.length) chunks.push(new Uint8Array(tail));
      let total = 0;
      chunks.forEach((c) => { total += c.length; });
      const all = new Uint8Array(total);
      let off = 0;
      chunks.forEach((c) => { all.set(c, off); off += c.length; });
      let bin = '';
      const CH = 0x8000;
      for (let i = 0; i < all.length; i += CH) bin += String.fromCharCode.apply(null, all.subarray(i, i + CH));
      return { b64: btoa(bin), dur: Math.round(dur * 10) / 10, bytes: all.length };
    }, { b64: raw, rate: it.rate, kbps: it.kbps, trim: it.trim, fade: it.fade, norm: it.norm });
    out[it.key] = { b64: res.b64, rate: it.rate, dur: res.dur };
    console.log(it.key.padEnd(14), (res.bytes / 1024).toFixed(0) + 'KB', res.dur + 's');
  }
  await browser.close();

  const body = Object.keys(out).map((k) => '  ' + k + ': { b64: "' + out[k].b64 + '", rate: ' + out[k].rate + ', dur: ' + out[k].dur + ' }').join(',\n');
  fs.writeFileSync(OUT, '/* 自动生成，别手改：node tools/mk-audio.js */\nwindow.AUDIO_DATA = {\n' + body + '\n};\n', 'utf8');
  console.log('写出:', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + 'KB');
})();
