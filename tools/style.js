// tools/style.js — 立绘后处理：往「低多边形色块」的画风靠一点，免得跟方块场景两张皮
// 只做三件事：降饱和、压色阶（调色板变粗）、沿 alpha 边缘描一道深棕内轮廓线

/** 向亮度方向收一点饱和（k=0 不变，1 完全灰度） */
function desaturate(img, k) {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] += (l - d[i]) * k;
    d[i + 1] += (l - d[i + 1]) * k;
    d[i + 2] += (l - d[i + 2]) * k;
  }
  return img;
}

/** 每通道压到 levels 级（色块感，不改变 alpha） */
function posterize(img, levels) {
  if (!levels || levels >= 256) return img;
  const step = 255 / (levels - 1);
  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.round(Math.round(v / step) * step);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]];
  }
  return img;
}

/**
 * 沿剪影内侧描一道深棕轮廓线（模拟手绘描边 / 增强与背景的分离）
 * px 线宽，mix 混合强度，color = [r,g,b]
 */
function outline(img, px, mix, color) {
  const { w, h, data } = img;
  const col = color || [58, 42, 34];
  const thick = Math.max(1, px | 0);

  // 1) 先算出「离透明像素多远」的标记：从 alpha 边缘向内 BFS thick 圈
  const edge = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (data[i * 4 + 3] < 24) continue;
      // 4 邻域里只要有明显透明的，就算边缘
      let isEdge = false;
      for (let dy = -1; dy <= 1 && !isEdge; dy++) {
        for (let dx = -1; dx <= 1 && !isEdge; dx++) {
          if (!dx && !dy) continue;
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          if (data[(yy * w + xx) * 4 + 3] < 24) isEdge = true;
        }
      }
      if (isEdge) edge[i] = 1;
    }
  }
  // 2) 向内膨胀 thick 圈
  let cur = edge;
  for (let pass = 1; pass < thick; pass++) {
    const next = cur.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (cur[i] || data[i * 4 + 3] < 24) continue;
        for (let d2 = 0; d2 < 4; d2++) {
          const xx = x + (d2 === 0 ? 1 : d2 === 1 ? -1 : 0);
          const yy = y + (d2 === 2 ? 1 : d2 === 3 ? -1 : 0);
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          if (cur[yy * w + xx]) { next[i] = 1; break; }
        }
      }
    }
    cur = next;
  }
  // 3) 上色
  for (let i = 0; i < w * h; i++) {
    if (!cur[i]) continue;
    const o = i * 4;
    data[o] += (col[0] - data[o]) * mix;
    data[o + 1] += (col[1] - data[o + 1]) * mix;
    data[o + 2] += (col[2] - data[o + 2]) * mix;
  }
  return img;
}

module.exports = { desaturate, posterize, outline };
