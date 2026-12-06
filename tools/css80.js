// tools/css80.js — 为 233 构建做两件事（只作用于 233/dist，不动 tieguo/）
//   1. `inset: X` → top/right/bottom/left 长写（Chrome 87 以下不认 inset 简写）
//   2. flex `gap` 兜底：老 WebView（Chrome < 84）不认 flexbox gap，
//      预生成 `html.noflexgap <sel> > * + *` 的 margin 规则；运行时用能力检测决定是否加 class，
//      所以现代浏览器不会和真的 gap 叠加。
'use strict';

function splitTop(css) {
  const out = [];
  let i = 0, n = css.length;
  while (i < n) {
    let b = css.indexOf('{', i);
    if (b < 0) { out.push({ raw: css.slice(i) }); break; }
    const prelude = css.slice(i, b);
    let depth = 1, j = b + 1;
    while (j < n && depth > 0) {
      const c = css[j];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      j++;
    }
    out.push({ prelude, body: css.slice(b + 1, j - 1), at: prelude.trim().startsWith('@') });
    i = j;
  }
  return out;
}

function expandInset(body) {
  return body.replace(/(^|[;{]\s*)inset\s*:\s*([^;}]+)/g, (m, lead, val) => {
    const v = val.trim();
    if (/^auto/.test(v)) return m;
    const imp = /!important/.test(v) ? ' !important' : '';
    const parts = v.replace(/!important/, '').trim().split(/\s+/);
    const t = parts[0] || '0';
    const r = parts.length > 1 ? parts[1] : t;
    const b2 = parts.length > 2 ? parts[2] : t;
    const l = parts.length > 3 ? parts[3] : r;
    return `${lead}top:${t}${imp};right:${r}${imp};bottom:${b2}${imp};left:${l}${imp}`;
  });
}

const normSel = (s) => s.replace(/\s+/g, ' ').trim();

/** 收集 选择器 → 布局信息（display / flex-direction），用于 gap 规则单独成条的情况 */
function collectLayout(css) {
  const map = new Map();
  for (const p of splitTop(css)) {
    if (p.raw) continue;
    if (p.at) {
      const inner = collectLayout(p.body);
      for (const [k, v] of inner) map.set(k, Object.assign(map.get(k) || {}, v));
      continue;
    }
    const body = p.body;
    const dm = body.match(/display\s*:\s*([a-z-]+)/);
    const dirm = body.match(/flex-direction\s*:\s*([a-z-]+)/);
    if (!dm && !dirm) continue;
    for (const sel of normSel(p.prelude).split(',')) {
      const key = normSel(sel);
      const cur = map.get(key) || {};
      if (dm) cur.display = dm[1];
      if (dirm) cur.dir = dirm[1];
      map.set(key, cur);
    }
  }
  return map;
}

function gapFallback(selectorText, body, layout) {
  const clean = body.replace(/!important/g, '');
  const gm = clean.match(/(?:^|[;{\s])gap\s*:\s*([^;}]+)/);
  if (!gm) return [];
  const nums = gm[1].trim().split(/\s+/);
  const parse = (s) => {
    const m = String(s || '').match(/^(-?[\d.]+)(px)?$/);
    return m ? parseFloat(m[1]) : null;
  };
  const a = parse(nums[0]);
  const b = nums.length > 1 ? parse(nums[1]) : a;
  if (a === null || a === 0) return [];

  const sels = normSel(selectorText).split(',').map(normSel).filter(Boolean);
  const ownDisplay = (clean.match(/display\s*:\s*([a-z-]+)/) || [])[1];
  const ownDir = (clean.match(/flex-direction\s*:\s*([a-z-]+)/) || [])[1];
  const looks = sels.map((s) => layout.get(s) || {});

  const anyGrid = /grid/.test(ownDisplay || '');
  if (anyGrid) return [];

  // 只有确认是 flex（本条声明或同选择器其它规则声明）才生成兜底，避免误伤 grid
  const isFlex = /flex/.test(ownDisplay || '') || looks.some((l) => /flex/.test(l.display || ''));
  if (!isFlex) return [];

  const dir = ownDir || (looks.find((l) => l.dir) || {}).dir || 'row';
  const col = /column/.test(dir);
  const gapPx = col ? a : (b === null ? a : b);
  if (!gapPx) return [];
  const prop = col ? 'margin-top' : 'margin-left';
  return sels.map((s) => `html.noflexgap ${s} > * + *{${prop}:${gapPx}px}`);
}

function transformCss(css) {
  const layout = collectLayout(css);
  const globalFb = [];
  const atFb = new Map();

  function walk(text, atKey) {
    let out = '';
    for (const p of splitTop(text)) {
      if (p.raw) { out += p.raw; continue; }
      if (p.at) {
        out += `${p.prelude}{\n${walk(p.body, normSel(p.prelude))}\n}`;
        continue;
      }
      const body = expandInset(p.body);
      const fbs = gapFallback(p.prelude, body, layout);
      if (fbs.length) {
        if (atKey) {
          if (!atFb.has(atKey)) atFb.set(atKey, []);
          atFb.get(atKey).push(...fbs);
        } else globalFb.push(...fbs);
      }
      out += `${p.prelude}{${body}}`;
    }
    return out;
  }

  const base = walk(css, null);
  let extra = globalFb.join('\n');
  for (const [at, list] of atFb) extra += `\n${at}{\n${list.join('\n')}\n}`;
  return base + '\n/* ---- Chrome<84 flex gap 兜底（运行时按能力加 html.noflexgap） ---- */\n' + extra + '\n';
}

module.exports = { transformCss };
