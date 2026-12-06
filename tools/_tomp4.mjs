// tools/_tomp4.mjs - transcode .run/reel/<name>.webm to mp4 (avc1) inside Chrome
// usage: node tools/_tomp4.mjs <name-without-ext>
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const NAME = (process.argv[2] || 'reel').replace(/\.webm$/, '');
const REEL = path.resolve('.run/reel');
const W = 1180, H = 720;
const PORT = 8813;
const BITRATE = 2600000;
const SRC = path.join(REEL, `${NAME}.webm`);

function serve() {
  const s = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    if (!rel) { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><body></body>'); return; }
    const f = path.join(REEL, rel);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
    const size = fs.statSync(f).size;
    const type = f.endsWith('.webm') ? 'video/webm' : (f.endsWith('.mp4') ? 'video/mp4' : 'application/octet-stream');
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? parseInt(m[2], 10) : size - 1;
      res.writeHead(206, {
        'content-type': type, 'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1,
      });
      fs.createReadStream(f, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size });
      fs.createReadStream(f).pipe(res);
    }
  });
  return new Promise((r) => s.listen(PORT, () => r(s)));
}

const srv = await serve();
const browser = await chromium.launch({ headless: false, channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(`http://localhost:${PORT}/`);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));

const dur = await page.evaluate(async (u) => {
  const v = document.createElement('video');
  v.src = u; v.muted = true; v.playsInline = true;
  v.style.cssText = 'position:fixed;left:0;top:0;opacity:0.01';
  document.body.appendChild(v);
  await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error('load fail')); });
  window.__v = v;
  return v.duration;
}, `http://localhost:${PORT}/${NAME}.webm`);
console.log('src duration', dur);

const res = await page.evaluate(async ({ w, h, br }) => {
  const v = window.__v;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { alpha: false });
  const stream = cv.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: 'video/mp4;codecs=avc1.42E01E', videoBitsPerSecond: br });
  const parts = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  // 先画一帧，避免 captureStream 拿到空白画布
  cx.drawImage(v, 0, 0, w, h);
  rec.start(1000);
  await new Promise((r) => setTimeout(r, 400));
  v.currentTime = 0;
  await v.play();
  const t0 = performance.now();
  const limit = v.duration * 1000 + 1200;
  let frames = 0, ended = false;
  await new Promise((done) => {
    const tick = () => {
      if (!v.ended && !v.paused) { cx.drawImage(v, 0, 0, w, h); frames++; }
      if (v.ended) ended = true;
      if (ended || performance.now() - t0 > limit) return done();
      requestAnimationFrame(tick);
    };
    tick();
  });
  rec.stop();
  await stopped;
  window.__parts = parts;
  return { frames, ended, cur: v.currentTime, nparts: parts.length };
}, { w: W, h: H, br: BITRATE });
console.log('encode', JSON.stringify(res));

const n = res.nparts;
const bufs = [];
for (let i = 0; i < n; i++) {
  const b64 = await page.evaluate(async (i2) => {
    const u8 = new Uint8Array(await window.__parts[i2].arrayBuffer());
    let s = '';
    for (let k = 0; k < u8.length; k += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(k, k + 0x8000));
    return btoa(s);
  }, i);
  bufs.push(Buffer.from(b64, 'base64'));
}
const out = path.join(REEL, `${NAME}.mp4`);
fs.writeFileSync(out, Buffer.concat(bufs));
console.log('mp4', out, (fs.statSync(out).size / 1e6).toFixed(2) + 'MB');

await browser.close();
srv.close();
