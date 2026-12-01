/**
 * 极简 PNG 编解码（零依赖）——只做素材管线需要的事
 *
 * 解码：支持 color type 0/2/3/4/6、8bit、非隔行；输出 {w,h,data:RGBA8}
 * 编码：RGBA8 → PNG（zlib deflate，filter 0）
 * 另带：trimAlpha / floodCut / resize / toBase64
 */
const zlib = require('zlib');
const fs = require('fs');

function decode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not png');
  let off = 8, ihdr = null, plte = null, trns = null;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const body = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      ihdr = {
        w: body.readUInt32BE(0), h: body.readUInt32BE(4),
        depth: body[8], color: body[9], interlace: body[12]
      };
    } else if (type === 'PLTE') plte = body;
    else if (type === 'tRNS') trns = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (!ihdr) throw new Error('no IHDR');
  if (ihdr.depth !== 8) throw new Error('only 8bit supported, got ' + ihdr.depth);
  if (ihdr.interlace) throw new Error('interlaced not supported');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const { w, h, color } = ihdr;
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color];
  if (!ch) throw new Error('bad color type ' + color);
  const stride = w * ch;
  const out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[p++];
    const line = Buffer.from(raw.subarray(p, p + stride));
    p += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? line[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      line[i] = v & 0xff;
    }
    prev = line;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (color === 0) { const g = line[x]; out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = 255; }
      else if (color === 4) { const g = line[x * 2]; out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = line[x * 2 + 1]; }
      else if (color === 2) { out[o] = line[x * 3]; out[o + 1] = line[x * 3 + 1]; out[o + 2] = line[x * 3 + 2]; out[o + 3] = 255; }
      else if (color === 6) {
        out[o] = line[x * 4]; out[o + 1] = line[x * 4 + 1]; out[o + 2] = line[x * 4 + 2]; out[o + 3] = line[x * 4 + 3];
      } else { // palette
        const idx = line[x];
        out[o] = plte[idx * 3]; out[o + 1] = plte[idx * 3 + 1]; out[o + 2] = plte[idx * 3 + 2];
        out[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }
  }
  return { w, h, data: out };
}

function encode(img) {
  const { w, h, data } = img;
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    data.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const deflated = zlib.deflateSync(raw, { level: 9 });
  const chunks = [];
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const t = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.concat([t, body]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(crcBuf) >>> 0);
    chunks.push(len, t, body, crc);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  chunks.push(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  chunk('IHDR', ihdr);
  chunk('IDAT', deflated);
  chunk('IEND', Buffer.alloc(0));
  return Buffer.concat(chunks);
}

let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c ^ 0xffffffff;
}

/* ---------- 图像处理 ---------- */

// 统计 alpha 分布，判断是不是真透明
function alphaStats(img) {
  let zero = 0, full = 0, part = 0;
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] === 0) zero++; else if (d[i] === 255) full++; else part++;
  }
  const n = img.w * img.h;
  return { zero: +(zero / n * 100).toFixed(1), full: +(full / n * 100).toFixed(1), part: +(part / n * 100).toFixed(1) };
}

// 按 alpha>阈值 求内容外接框
function bbox(img, thr = 8) {
  const { w, h, data } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > thr) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// 从四边泛洪抠图：tolerance 越大抠得越狠；feather 给边缘做 1px 羽化
function floodCut(img, opt) {
  opt = opt || {};
  const tol = opt.tolerance == null ? 42 : opt.tolerance;
  const { w, h, data } = img;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (seen[i]) return;
    seen[i] = 1;
    stack.push(i);
  };
  // 以四边像素的中位色作为背景色种子
  const samples = [];
  const pick = (x, y) => samples.push([data[(y * w + x) * 4], data[(y * w + x) * 4 + 1], data[(y * w + x) * 4 + 2]]);
  for (let x = 0; x < w; x += 4) { pick(x, 0); pick(x, h - 1); }
  for (let y = 0; y < h; y += 4) { pick(0, y); pick(w - 1, y); }
  const med = k => { const a = samples.map(s => s[k]).sort((p, q) => p - q); return a[a.length >> 1]; };
  const bg = [med(0), med(1), med(2)];

  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  const near = i => {
    const o = i * 4;
    const dr = data[o] - bg[0], dg = data[o + 1] - bg[1], db = data[o + 2] - bg[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) <= tol;
  };
  let cleared = 0;
  while (stack.length) {
    const i = stack.pop();
    if (!near(i)) { seen[i] = 1; continue; }
    data[i * 4 + 3] = 0;
    cleared++;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  // 边缘羽化 + 去背景色溢出（半透明像素混了底色 → 拉回主体色）
  if (opt.feather !== false) {
    const copy = Buffer.from(data);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        if (copy[o + 3] === 0) continue;
        let touchesEmpty = false;
        for (let dy = -1; dy <= 1 && !touchesEmpty; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) { touchesEmpty = true; break; }
            if (copy[(ny * w + nx) * 4 + 3] === 0) { touchesEmpty = true; break; }
          }
        }
        if (!touchesEmpty) continue;
        // 靠近背景色的边缘像素降一点不透明度，去掉白边
        const dr = copy[o] - bg[0], dg = copy[o + 1] - bg[1], db = copy[o + 2] - bg[2];
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist < tol * 1.6) data[o + 3] = Math.round(copy[o + 3] * Math.min(1, dist / (tol * 1.6)));
      }
    }
  }
  return { bg, cleared, clearedPct: +(cleared / (w * h) * 100).toFixed(1) };
}

// 内缩不透明区域 1px（去残留描边毛刺）
function erodeAlpha(img, thr = 10) {
  const { w, h, data } = img;
  const copy = Buffer.from(data);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (copy[o + 3] <= thr) continue;
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) { edge = true; break; }
          if (copy[(ny * w + nx) * 4 + 3] <= thr) { edge = true; break; }
        }
      }
      if (edge) data[o + 3] = 0;
    }
  }
}

// 面积平均缩放（预乘 alpha，避免透明边发黑）
function resize(img, tw, th) {
  const { w, h, data } = img;
  const out = Buffer.alloc(tw * th * 4);
  const sx = w / tw, sy = h / th;
  for (let y = 0; y < th; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.min(h, Math.ceil((y + 1) * sy));
    for (let x = 0; x < tw; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.min(w, Math.ceil((x + 1) * sx));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const o = (yy * w + xx) * 4;
          const al = data[o + 3] / 255;
          r += data[o] * al; g += data[o + 1] * al; b += data[o + 2] * al; a += al; n++;
        }
      }
      const o2 = (y * tw + x) * 4;
      if (a > 0) { out[o2] = Math.round(r / a); out[o2 + 1] = Math.round(g / a); out[o2 + 2] = Math.round(b / a); }
      out[o2 + 3] = Math.round(Math.min(255, (a / Math.max(1, n)) * 255));
    }
  }
  return { w: tw, h: th, data: out };
}

// 裁外接框 + 贴到正方形画布中央 + 留 pad 比例
function squareize(img, size, padPct) {
  const bb = bbox(img);
  if (!bb) return { w: size, h: size, data: Buffer.alloc(size * size * 4) };
  const pad = Math.round(size * (padPct == null ? 0.08 : padPct));
  const box = size - pad * 2;
  const scale = Math.min(box / bb.w, box / bb.h);
  const tw = Math.max(1, Math.round(bb.w * scale));
  const th = Math.max(1, Math.round(bb.h * scale));
  const cropped = { w: bb.w, h: bb.h, data: Buffer.alloc(bb.w * bb.h * 4) };
  for (let y = 0; y < bb.h; y++) {
    img.data.copy(cropped.data, y * bb.w * 4, ((bb.y + y) * img.w + bb.x) * 4, ((bb.y + y) * img.w + bb.x + bb.w) * 4);
  }
  const scaled = resize(cropped, tw, th);
  const out = Buffer.alloc(size * size * 4);
  const ox = ((size - tw) / 2) | 0, oy = ((size - th) / 2) | 0;
  for (let y = 0; y < th; y++) {
    scaled.data.copy(out, ((oy + y) * size + ox) * 4, y * tw * 4, (y + 1) * tw * 4);
  }
  return { w: size, h: size, data: out };
}

module.exports = { decode, encode, alphaStats, bbox, floodCut, erodeAlpha, resize, squareize };

if (require.main === module) {
  const f = process.argv[2];
  const img = decode(fs.readFileSync(f));
  console.log(f, img.w + 'x' + img.h, 'alpha', JSON.stringify(alphaStats(img)), 'bbox', JSON.stringify(bbox(img)));
}

/* ---------- 调色板量化（体积优化：RGBA8 → IDX8 + tRNS） ---------- */

// k-means-lite：按出现频次挑种子，再把每像素映射到最近的种子
function quantize(img, maxColors, opt) {
  opt = opt || {};
  const { w, h, data } = img;
  const N = w * h;
  // 5bit/通道 + 5bit alpha 的桶统计（alpha 只有几档，避免半透明边爆炸）
  const alphaLevels = opt.alphaLevels || 8;
  const buckets = new Map();
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    const a = data[o + 3];
    if (a === 0) continue;
    const key = ((data[o] >> 3) << 15) | ((data[o + 1] >> 3) << 10) | ((data[o + 2] >> 3) << 5) |
      Math.min(31, Math.round(a / 255 * (alphaLevels - 1)));
    let b = buckets.get(key);
    if (!b) { b = { r: 0, g: 0, b: 0, a: 0, n: 0, key }; buckets.set(key, b); }
    b.r += data[o]; b.g += data[o + 1]; b.b += data[o + 2]; b.a += a; b.n++;
  }
  let seeds = [...buckets.values()].map(b => ({
    r: Math.round(b.r / b.n), g: Math.round(b.g / b.n), bb: Math.round(b.b / b.n),
    a: Math.round(b.a / b.n), n: b.n
  }));
  if (seeds.length > maxColors) {
    // 便宜的 k-means：初始种子按频次分层取样
    seeds.sort((p, q) => q.n - p.n);
    let pal = seeds.slice(0, maxColors).map(s => ({ ...s }));
    for (let iter = 0; iter < 6; iter++) {
      const acc = pal.map(() => ({ r: 0, g: 0, bb: 0, a: 0, n: 0 }));
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        if (data[o + 3] === 0) continue;
        let best = 0, bd = Infinity;
        for (let p = 0; p < pal.length; p++) {
          const dr = data[o] - pal[p].r, dg = data[o + 1] - pal[p].g, db = data[o + 2] - pal[p].bb;
          const d = dr * dr + dg * dg + db * db;
          if (d < bd) { bd = d; best = p; }
        }
        const A = acc[best];
        A.r += data[o]; A.g += data[o + 1]; A.bb += data[o + 2]; A.a += data[o + 3]; A.n++;
      }
      pal = pal.map((s, i) => {
        const A = acc[i];
        return A.n ? { r: Math.round(A.r / A.n), g: Math.round(A.g / A.n), bb: Math.round(A.bb / A.n), a: Math.round(A.a / A.n), n: A.n } : s;
      });
    }
    seeds = pal;
  }
  // 排序：完全不透明的排前面（tRNS 只需覆盖到最后一个半透明项）
  seeds.sort((p, q) => q.a - p.a);
  const idx = Buffer.alloc(N);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    if (data[o + 3] === 0) { idx[i] = 0; continue; }
    let best = 0, bd = Infinity;
    for (let p = 0; p < seeds.length; p++) {
      const dr = data[o] - seeds[p].r, dg = data[o + 1] - seeds[p].g, db = data[o + 2] - seeds[p].bb;
      const da = (data[o + 3] - seeds[p].a) * 2;
      const d = dr * dr + dg * dg + db * db + da * da;
      if (d < bd) { bd = d; best = p; }
    }
    idx[i] = best;
  }
  // 索引 0 固定为全透明
  const pal = [{ r: 0, g: 0, b: 0, a: 0 },
    ...seeds.filter(s => s.a > 0).map(s => ({ r: s.r, g: s.g, b: s.bb, a: s.a }))];
  const remap = new Buffer.from(idx);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    if (data[o + 3] === 0) { remap[i] = 0; continue; }
    let best = 1, bd = Infinity;
    for (let p = 1; p < pal.length; p++) {
      const dr = data[o] - pal[p].r, dg = data[o + 1] - pal[p].g, db = data[o + 2] - pal[p].b;
      const da = (data[o + 3] - pal[p].a) * 2;
      const d = dr * dr + dg * dg + db * db + da * da;
      if (d < bd) { bd = d; best = p; }
    }
    remap[i] = best;
  }
  return { w, h, idx: remap, pal };
}

// 调色板 PNG（color type 3 + PLTE + tRNS）
function encodeIndexed(q) {
  const { w, h, idx, pal } = q;
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0;
    idx.copy(raw, y * (w + 1) + 1, y * w, y * w + w);
  }
  const chunks = [];
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const t = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.concat([t, body]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(crcBuf) >>> 0);
    chunks.push(len, t, body, crc);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 3; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const plte = Buffer.alloc(pal.length * 3);
  pal.forEach((c, i) => { plte[i * 3] = c.r; plte[i * 3 + 1] = c.g; plte[i * 3 + 2] = c.b; });
  const trns = Buffer.from(pal.map(c => c.a));
  chunks.push(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  chunk('IHDR', ihdr);
  chunk('PLTE', plte);
  chunk('tRNS', trns);
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 }));
  chunk('IEND', Buffer.alloc(0));
  return Buffer.concat(chunks);
}

module.exports.quantize = quantize;
module.exports.encodeIndexed = encodeIndexed;
