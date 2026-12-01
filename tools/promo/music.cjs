/**
 * tools/promo/music.cjs —— 15 秒宣传片配乐（纯合成，无外部素材）
 *
 * 输出：.run/video/bed.wav（44.1kHz / 16bit / 立体声）
 * 结构（120 BPM，1 拍 = 0.5s）：片头铺底 → 主节奏 → 巡检紧张段 → 收尾和弦
 */
const fs = require('node:fs');
const path = require('node:path');

const SR = 44100;
const DUR = 14.5;
const N = Math.floor(SR * DUR);
const L = new Float32Array(N);
const R = new Float32Array(N);

const beat = 0.5;                 // 120 BPM
const bar = beat * 4;             // 2s
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
// A 小调五声：A C D E G
const PENTA = [69, 72, 74, 76, 79, 81, 84];

function add(buf, i, v) { if (i >= 0 && i < N) buf[i] += v; }

function env(t, a, d, s, r, dur) {
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < dur - r) return s;
  return Math.max(0, s * (1 - (t - (dur - r)) / r));
}

function pad(t0, dur, notes, gain) {
  const n0 = Math.floor(t0 * SR), n1 = Math.min(N, Math.floor((t0 + dur) * SR));
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const e = env(t, 0.25, 0.4, 0.7, 0.5, dur) ;
    let s = 0;
    for (let k = 0; k < notes.length; k++) {
      const f = midi(notes[k]);
      s += Math.sin(2 * Math.PI * f * t) * 0.5
         + Math.sin(2 * Math.PI * f * 1.003 * t) * 0.25 + Math.sin(2 * Math.PI * f * 0.997 * t) * 0.25;
    }
    s = s / notes.length;
    const v = s * e * gain;
    add(L, i, v * 0.92); add(R, i, v);
  }
}

function bass(t0, dur, m, gain) {
  const n0 = Math.floor(t0 * SR), n1 = Math.min(N, Math.floor((t0 + dur) * SR));
  const f = midi(m);
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const e = env(t, 0.004, 0.12, 0.42, 0.08, dur);
    const s = Math.sin(2 * Math.PI * f * t) * 0.8 + Math.sin(2 * Math.PI * f * 2 * t) * 0.18;
    const v = s * e * gain;
    add(L, i, v); add(R, i, v);
  }
}

function pluck(t0, m, gain) {
  const dur = 0.42, n0 = Math.floor(t0 * SR), n1 = Math.min(N, Math.floor((t0 + dur) * SR));
  const f = midi(m);
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const e = Math.exp(-t * 7.5);
    const s = Math.sin(2 * Math.PI * f * t) * 0.6
            + Math.sin(2 * Math.PI * f * 3.01 * t) * 0.18
            + Math.sin(2 * Math.PI * f * 5.02 * t) * 0.08;
    const v = s * e * gain;
    add(L, i, v * 0.85); add(R, i, v);
  }
}

function kick(t0, gain) {
  const dur = 0.22, n0 = Math.floor(t0 * SR), n1 = Math.min(N, Math.floor((t0 + dur) * SR));
  let ph = 0;
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const f = 120 * Math.exp(-t * 26) + 44;
    ph += 2 * Math.PI * f / SR;
    const e = Math.exp(-t * 13);
    const v = Math.sin(ph) * e * gain;
    add(L, i, v); add(R, i, v);
  }
}

function hat(t0, gain) {
  const dur = 0.055, n0 = Math.floor(t0 * SR), n1 = Math.min(N, Math.floor((t0 + dur) * SR));
  let seed = 12345;
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    seed = (seed * 16807) % 2147483647;
    const noise = (seed / 2147483647) * 2 - 1;
    const e = Math.exp(-t * 70);
    const v = noise * e * gain;
    add(L, i, v * 0.7); add(R, i, v);
  }
}

// ── 编排 ─────────────────────────────────────────────
// 和弦：Am F C G / Am F G Am
const CHORDS = [
  [45, [57, 60, 64]], [41, [53, 57, 60]], [48, [55, 60, 64]], [43, [55, 59, 62]],
  [45, [57, 60, 64]], [41, [53, 57, 60]], [43, [55, 59, 62]], [45, [57, 60, 64]],
];
for (let b = 0; b * bar < DUR; b++) {
  const c = CHORDS[b % CHORDS.length];
  const t = b * bar;
  // 片头（前 1.4s）只留 pad，轻一点
  if (t < 1.2) pad(t, Math.min(bar, DUR - t), c[1], 0.16);
  else if (t < 8.6) pad(t, Math.min(bar, DUR - t), c[1], 0.13);
  else pad(t, Math.min(bar, DUR - t), c[1].concat([c[1][0] - 12]), 0.15);
}

// 低音：主段起每拍根音，8 分音符律动
for (let t = 1.4; t < DUR - 0.3; t += beat / 2) {
  const b = Math.floor(t / bar) % CHORDS.length;
  const root = CHORDS[b][0];
  const up = (Math.round((t - 1.4) / (beat / 2)) % 2) ? root + 0 : root;
  bass(t, 0.22, up, 0.20);
}

// 鼓
for (let t = 1.4; t < DUR - 0.2; t += beat) kick(t, 0.5);
for (let t = 1.4; t < DUR - 0.2; t += beat / 2) hat(t, 0.16);

// 旋律：主段与收尾各一条
const MEL = [
  [1.5, 76], [2.0, 79], [2.5, 81], [3.0, 79], [3.5, 76], [4.0, 74],
  [4.5, 76], [5.0, 72], [5.5, 74], [6.0, 76], [6.5, 79], [7.0, 76],
  [9.0, 81], [9.5, 79], [10.0, 76], [10.5, 74], [11.0, 72],
  [11.5, 74], [12.0, 76], [12.5, 79], [13.0, 81], [13.6, 84],
];
MEL.forEach(([t, m]) => pluck(t, m, 0.18));

// 收尾长音
pad(13.4, 1.1, [57, 60, 64, 69], 0.20);

// 简易限幅 + 淡出
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = peak > 0 ? 0.89 / peak : 1;
const fadeStart = Math.floor((DUR - 0.5) * SR);
const out = Buffer.alloc(44 + N * 4);
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVE', 8);
out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22);
out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34);
out.write('data', 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  const fade = i > fadeStart ? Math.max(0, 1 - (i - fadeStart) / (N - fadeStart)) : 1;
  const l = Math.max(-1, Math.min(1, L[i] * g * fade));
  const r = Math.max(-1, Math.min(1, R[i] * g * fade));
  out.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  out.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
}
const dst = path.join(__dirname, '../../.run/video/bed.wav');
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.writeFileSync(dst, out);
console.log('WROTE', dst, (out.length / 1e6).toFixed(2) + 'MB', DUR + 's');
