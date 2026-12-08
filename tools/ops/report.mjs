#!/usr/bin/env node
/* 运营平台 · 仪表盘（自包含单文件 HTML，无外部依赖）
 *   node tools/ops/report.mjs  → .run/ops/dashboard.html
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const OUT = resolve(ROOT, '.run/ops');
const read = (p, d = null) => { try { return readFileSync(p, 'utf8'); } catch { return d; } };
const jread = (p, d = {}) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };

const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(resolve(OUT, 'ops.db'));

const posts = db.prepare('SELECT * FROM posts ORDER BY created DESC').all();
const replies = db.prepare('SELECT * FROM replies ORDER BY created DESC').all();
const daily = db.prepare('SELECT * FROM daily ORDER BY day ASC').all();
const byTag = db.prepare('SELECT tag, COUNT(*) n FROM replies GROUP BY tag ORDER BY n DESC').all();

const meta = jread(resolve(ROOT, '.run/forum/state.json'), { seenReply: {}, seenMoment: {} });
const game = jread(resolve(ROOT, '.233-agent/game.json'), {});
const pub = jread(resolve(ROOT, '.run/ops/publish.json'), {});
const codes = read(resolve(ROOT, '.run/codes.txt'), '').split('\n').map((s) => s.trim()).filter(Boolean);

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const fmt = (t) => {
  if (!t) return '—';
  const d = new Date(t * 1000);
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const dow = now.getDay();
const plan = ['战绩挑战：今晚带回 ¥2000 的报到', '技巧：干煮豆角切 8 段加分最高',
  'UGC 转发：引用玩家晒图（先征得同意）', '小报：本周最高带回纪录', '更新日志 + 兑换码（新帖）',
  '提问：你被城管抓过几次？', '轻松：晒晒你的摊位装饰'];
const todayPlan = plan[dow];

/* --- 迷你柱状图（内联 SVG） --- */
function bars(rows, key, color, w = 300, h = 56) {
  if (!rows.length || rows.every((r) => !r[key])) return '<div class="muted" style="padding:18px 0">还没有积累到数据（首日只有 1 个点）</div>';
  const max = Math.max(1, ...rows.map((r) => r[key] || 0));
  const bw = w / rows.length;
  return `<svg viewBox="0 0 ${w} ${h}" class="spark">${rows.map((r, i) => {
    const bh = Math.round(((r[key] || 0) / max) * (h - 6));
    return `<rect x="${(i * bw + bw * 0.18).toFixed(1)}" y="${h - bh}" width="${(bw * 0.64).toFixed(1)}" height="${bh}" rx="2" fill="${color}"/>`;
  }).join('')}</svg>`;
}
const tagColor = { 'BUG-存档': '#e2574c', 'BUG-启动': '#e2574c', 'BUG-广告': '#e2574c', '性能': '#e8a33d', '建议': '#4c9aff', '好评': '#43b581', '兑换码': '#9b7ad6', '差评-需人工': '#c0392b', '待判断': '#8a8a8a' };
const tagMax = Math.max(1, ...byTag.map((t) => t.n));

const qrFiles = readdirSync(resolve(ROOT, '.run')).filter((f) => /^qr\d+\.png$/.test(f))
  .map((f) => ({ f, t: statSync(resolve(ROOT, '.run', f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(0, 1);

const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>夜市暴富 · 运营台</title>
<style>
:root{--bg:#14100e;--card:#1e1815;--line:#2e2622;--fg:#f2e9e1;--dim:#a2938a;--accent:#f0a13a;--red:#e2574c;--green:#43b581}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.6 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:22px 18px 60px}
h1{font-size:19px;margin:0 0 2px}h1 span{color:var(--accent)}
.sub{color:var(--dim);font-size:12.5px;margin-bottom:18px}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.card h2{font-size:12px;letter-spacing:.08em;color:var(--dim);margin:0 0 10px;text-transform:uppercase;font-weight:600}
.big{font-size:26px;font-weight:700;line-height:1.1}
.kv{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px dashed #2a231f;font-size:13px}
.kv:last-child{border:0}.kv b{font-weight:600}
.muted{color:var(--dim);font-size:12.5px}
.spark{width:100%;height:56px;display:block}
.tag{display:inline-block;padding:1px 7px;border-radius:6px;font-size:11.5px;font-weight:600;color:#12100e}
.row{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px dashed #2a231f}
.row:last-child{border:0}
.who{color:var(--dim);font-size:12px;white-space:nowrap}
.txt{flex:1;min-width:0}
.quote{color:#e8ded4;font-size:13.5px;word-break:break-word}
.bar{height:7px;border-radius:4px;background:#2a231f;overflow:hidden;margin-top:4px}
.bar>i{display:block;height:100%}
.pill{display:inline-block;padding:2px 9px;border-radius:99px;font-size:11.5px;border:1px solid var(--line);color:var(--dim);margin-right:6px}
.todo{display:flex;gap:8px;align-items:flex-start;padding:4px 0;font-size:13.5px}
.box{width:15px;height:15px;border:1.5px solid #4a3e37;border-radius:4px;flex:0 0 auto;margin-top:3px}
.hl{color:var(--accent);font-weight:600}
code{background:#0f0c0a;padding:1px 5px;border-radius:4px;font-size:12px;color:#cbb8a6}
.foot{margin-top:22px;color:#6d6059;font-size:11.5px}
</style></head><body><div class="wrap">
<h1>夜市暴富模拟器 · <span>运营台</span></h1>
<div class="sub">数据源：TapTap 官方接口 + 本地发布记录 · 更新于 ${now.toLocaleString('zh-CN')} · 只读</div>

<div class="grid">
  <div class="card">
    <h2>社区总览</h2>
    <div class="big">${replies.length}<span class="muted" style="font-size:13px"> 条回复</span></div>
    <div class="kv"><span>帖子</span><b>${posts.length}</b></div>
    <div class="kv"><span>累计点赞</span><b>${posts.reduce((a, b) => a + (b.likes || 0), 0)}</b></div>
    <div class="kv"><span>待回复</span><b style="color:${replies.length ? 'var(--accent)' : 'inherit'}">${replies.length}</b></div>
  </div>
  <div class="card">
    <h2>今日要做</h2>
    <div class="hl" style="margin-bottom:6px">${todayPlan}</div>
    <div class="muted">${dow === 5 ? '今天是周五 —— 发周更帖 + 兑换码' : '常驻挑战楼回复，不新开帖'}</div>
    <div class="kv" style="margin-top:10px"><span>兑换码库存</span><b>${codes.length} 枚</b></div>
    <div class="kv"><span>每枚礼包</span><b>¥50,000</b></div>
  </div>
  <div class="card">
    <h2>发布状态</h2>
    <div class="kv"><span>TapTap 包</span><b>${pub.packageId || '—'}</b></div>
    <div class="kv"><span>审核中</span><b>${pub.auditId || '—'}</b></div>
    <div class="kv"><span>233 版本</span><b>${game.version || '—'}</b></div>
    <div class="kv"><span>最近二维码</span><b>${qrFiles[0] ? qrFiles[0].f : '—'}</b></div>
    <div class="kv"><span>审核</span><b class="muted">以平台后台为准</b></div>
  </div>
</div>

<div class="grid" style="margin-top:12px">
  <div class="card" style="grid-column:span 2;min-width:0">
    <h2>待回复（脚本只分类，正文由人写）</h2>
    ${replies.length ? replies.slice(0, 10).map((r) => `
      <div class="row">
        <span class="tag" style="background:${tagColor[r.tag] || '#8a8a8a'}">${r.tag}</span>
        <div class="txt"><div class="quote">${r.content.replace(/[<>]/g, '')}</div>
        <div class="who">${fmt(r.created)} · ${r.author} · <code>${r.comment_id}</code></div></div>
      </div>`).join('') : '<div class="muted">没有新回复</div>'}
  </div>
  <div class="card">
    <h2>回复分类</h2>
    ${byTag.length ? byTag.map((t) => `
      <div style="margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;font-size:12.5px"><span>${t.tag}</span><b>${t.n}</b></div>
        <div class="bar"><i style="width:${(t.n / tagMax) * 100}%;background:${tagColor[t.tag] || '#8a8a8a'}"></i></div>
      </div>`).join('') : '<div class="muted">暂无</div>'}
  </div>
</div>

<div class="grid" style="margin-top:12px">
  <div class="card">
    <h2>每日新增回复</h2>
    ${bars(daily, 'replies', '#f0a13a')}
    <div class="muted">${daily.length ? daily.slice(-7).map((d) => d.day.slice(5) + ' ' + d.replies).join(' · ') : '暂无'}</div>
  </div>
  <div class="card">
    <h2>累计点赞</h2>
    ${bars(daily, 'likes', '#43b581')}
    <div class="muted">${daily.length ? daily.slice(-7).map((d) => d.day.slice(5) + ' ' + d.likes).join(' · ') : '暂无'}</div>
  </div>
  <div class="card">
    <h2>帖子表现</h2>
    ${posts.slice(0, 4).map((p) => `<div class="kv"><span style="max-width:62%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${(p.title || '').replace(/[<>]/g, '')}</span><b>${p.comments} 评 / ${p.likes} 赞</b></div>`).join('') || '<div class="muted">暂无</div>'}
  </div>
</div>

<div class="card" style="margin-top:12px">
  <h2>本周节奏</h2>
  <div>${plan.map((p, i) => `<span class="pill" style="${i === dow ? 'border-color:var(--accent);color:var(--accent)' : ''}">${'日一二三四五六'[i]} ${p.split('：')[0]}</span>`).join('')}</div>
  <div class="muted" style="margin-top:8px">每天只在常驻楼回 1 条；周五新开 1 帖（更新日志 + 兑换码）。一周新帖上限 3 条，避免降权。</div>
</div>

<div class="foot">由 tools/ops/report.mjs 生成 · 数据来自 taptap-cli community-management · 不做任何写操作</div>
</div></body></html>`;

writeFileSync(resolve(OUT, 'dashboard.html'), html);
console.log('✓ 仪表盘 →', resolve(OUT, 'dashboard.html'), `(${(html.length / 1024).toFixed(1)}KB)`);
