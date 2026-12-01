// tools/serve.js — 本机静态服务器，给手机/LAN/公网隧道直接玩单文件产物
// 用法: node tools/serve.js [port] [root]   默认 8788 / .run/local
// 支持 gzip：单文件 2.4MB 压到 ~600KB，隧道和手机流量都省
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const port = Number(process.argv[2] || 8788);
// 第二个参数可指定根目录（默认用开发产物 .run/local；对外预览建议传 .run/dist，跟上传的包完全一致）
const root = path.resolve(process.argv[3] || path.join(__dirname, '..', '.run', 'local'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.zip': 'application/zip' };
const gzCache = new Map();

function gz(file, buf) {
  const st = fs.statSync(file);
  const hit = gzCache.get(file);
  if (hit && hit.mtime === st.mtimeMs) return hit.buf;
  const out = zlib.gzipSync(buf, { level: 9 });
  gzCache.set(file, { mtime: st.mtimeMs, buf: out });
  return out;
}

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/' || p === '') p = '/index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    const ext = path.extname(file);
    const type = types[ext] || 'application/octet-stream';
    const canGz = /text|javascript|json/.test(type);
    const accept = String(req.headers['accept-encoding'] || '');
    if (canGz && /\bgzip\b/.test(accept) && buf.length > 4096) {
      const body = gz(file, buf);
      res.writeHead(200, {
        'Content-Type': type,
        'Content-Encoding': 'gzip',
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
        'Vary': 'Accept-Encoding',
      });
      return res.end(body);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
    res.end(buf);
  });
}).listen(port, '0.0.0.0', () => {
  console.log(`serving ${root}`);
  console.log(`  local : http://localhost:${port}/`);
  console.log(`  LAN   : http://192.168.2.2:${port}/`);
});
