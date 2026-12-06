import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'fs';
import path from 'path';

const ROOT = 'D:/taptap/yanshi-kaizhang';
const SRCA = 'D:/taptap/夜市暴富模拟器：一口铁锅赚百万/assets/audio/';
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--mute-audio'] });
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');
await page.addScriptTag({ path: path.join(ROOT, 'node_modules', 'lamejs', 'lame.min.js') });

const b64 = fs.readFileSync(SRCA + 'sfx/wok_loop.mp3').toString('base64');
const r = await page.evaluate(async (o) => {
  const res = await fetch('data:audio/mpeg;base64,' + o);
  const ab2 = await res.arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const buf = await new Promise((ok, bad) => ctx.decodeAudioData(ab2, ok, bad));
  const oc = new OfflineAudioContext(1, Math.ceil(buf.duration * 24000), 24000);
  const s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start(0);
  const r2 = await oc.startRendering();
  const pcm = r2.getChannelData(0);
  const p = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); p[i] = v < 0 ? v * 0x8000 : v * 0x7fff; }

  async function decodeRms(all) {
    const c2 = new (window.AudioContext || window.webkitAudioContext)();
    const dec = await new Promise((ok, bad) => c2.decodeAudioData(all.buffer.slice(0), ok, bad));
    const ch = dec.getChannelData(0);
    let ds = 0; for (let i = 0; i < ch.length; i += 5) ds += ch[i] * ch[i];
    return { bytes: all.length, dur: +dec.duration.toFixed(1), rms: +Math.sqrt(ds / Math.ceil(ch.length / 5)).toFixed(4) };
  }
  function pack(chunks) {
    let total = 0; chunks.forEach((c) => { total += c.length; });
    const all = new Uint8Array(total); let off = 0;
    chunks.forEach((c) => { all.set(c, off); off += c.length; });
    return all;
  }

  // A: 整块一次
  const encA = new lamejs.Mp3Encoder(1, 24000, 32);
  const a1 = encA.encodeBuffer(p); const aT = encA.flush();
  const A = await decodeRms(pack([new Uint8Array(a1), new Uint8Array(aT)]));

  // B: 1152 精确帧，每次新建 Int16Array
  const encB = new lamejs.Mp3Encoder(1, 24000, 32);
  const chunksB = [];
  for (let i = 0; i < p.length; i += 1152) {
    const n = Math.min(1152, p.length - i);
    const blk = new Int16Array(1152);
    blk.set(p.subarray(i, i + n));
    const b = encB.encodeBuffer(blk);
    if (b.length) chunksB.push(new Uint8Array(b));
  }
  const bT = encB.flush(); if (bT.length) chunksB.push(new Uint8Array(bT));
  const B = await decodeRms(pack(chunksB));

  return { A, B };
}, b64);
console.log(JSON.stringify(r));
await browser.close();
