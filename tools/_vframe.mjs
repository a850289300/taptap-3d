// tools/_vframe.mjs - probe a video: sample frames and report mean RGB
// usage: node tools/_vframe.mjs <file-in-.run/reel>
import { chromium } from 'file:///C:/Users/baochuan/AppData/Roaming/npm/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const FILE = process.argv[2];
const ABS = (process.argv[3] || '').split(',').map(Number).filter((n) => !isNaN(n));
const REEL = path.resolve('.run/reel');
const W = 1180, H = 720;
const PORT = 8811;
const MIME = { '.webm': 'video/webm', '.mp4': 'video/mp4', '.html': 'text/html' };
const srv = await new Promise((r) => {
  const s = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    if (!rel) { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><body></body>'); return; }
    const f = path.join(REEL, rel);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('x'); return; }
    const size = fs.statSync(f).size;
    const type = MIME[path.extname(f)] || 'application/octet-stream';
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
      return;
    }
    res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size });
    fs.createReadStream(f).pipe(res);
  });
  s.listen(PORT, () => r(s));
});
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(`http://localhost:${PORT}/`);
const url = `http://localhost:${PORT}/${FILE}`;
const info = await page.evaluate(async (u) => {
  const v = document.createElement('video');
  v.src = u; v.muted = true; v.playsInline = true;
  v.style.position = 'fixed'; v.style.left = '0'; v.style.top = '0';
  document.body.appendChild(v);
  await new Promise((r) => { v.onloadedmetadata = r; });
  window.__v = v;
  return { dur: v.duration, w: v.videoWidth, h: v.videoHeight };
}, url);
console.log('info', JSON.stringify(info));
for (const f of (ABS.length ? ABS : [0.06, 0.18, 0.34, 0.5, 0.66, 0.8, 0.92])) {
  const isAbs = ABS.length > 0;
  const r = await page.evaluate(async ({ t, w, h }) => {
    const v = window.__v;
    await new Promise((res) => {
      let fired = false;
      const done = () => { if (!fired) { fired = true; res(); } };
      v.onseeked = () => {
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => setTimeout(done, 30));
        else setTimeout(done, 180);
      };
      setTimeout(done, 1500);
      v.currentTime = Math.max(0, Math.min(v.duration - 0.05, t));
    });
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d');
    cx.drawImage(v, 0, 0, w, h);
    const d = cx.getImageData(0, 0, w, h).data;
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; }
    return { t: +v.currentTime.toFixed(2), mean: [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)], jpg: cv.toDataURL('image/jpeg', 0.8).split(',')[1] };
  }, { t: isAbs ? f : info.dur * f, w: W, h: H });
  const p = path.join(REEL, `vf-${isAbs ? 'abs' + Math.round(f) : Math.round(f * 100)}.png`);
  fs.writeFileSync(p, Buffer.from(r.jpg, 'base64'));
  console.log(`t=${r.t}s mean=${r.mean.join(',')}  ${path.basename(p)}`);
}
await browser.close();
srv.close();
