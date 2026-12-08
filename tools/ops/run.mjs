#!/usr/bin/env node
/* 运营平台 · 数据采集与日报
 * 数据源：TapTap 论坛（官方接口）+ 本地发布记录 + 仓库 git
 * 存储：.run/ops/ops.db（node:sqlite）
 *
 *   node tools/ops/run.mjs sync       拉一次线上数据入库
 *   node tools/ops/run.mjs digest     近 30 天汇总（文本）
 *   node tools/ops/run.mjs brief      生成今天要做的事 → brief-YYYY-MM-DD.md
 *   node tools/ops/run.mjs weekly     周更帖草稿（含兑换码）
 *   node tools/ops/run.mjs status     当前版本/审核状态
 *   node tools/ops/run.mjs all        sync + digest + brief
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const OUT = resolve(ROOT, '.run/ops');
mkdirSync(OUT, { recursive: true });
const DBF = join(OUT, 'ops.db');
const CLI = 'taptap-cli';
const DEV = '415251';
const APP = '1098682';

/* ---------- sqlite ---------- */
let _db = null;
async function db() {
  if (_db) return _db;
  const { DatabaseSync } = await import('node:sqlite');
  _db = new DatabaseSync(DBF);
  _db.exec(`CREATE TABLE IF NOT EXISTS posts(
    moment_id TEXT PRIMARY KEY, title TEXT, url TEXT, created INTEGER,
    likes INTEGER DEFAULT 0, comments INTEGER DEFAULT 0, views INTEGER DEFAULT 0, synced INTEGER)`);
  _db.exec(`CREATE TABLE IF NOT EXISTS replies(
    comment_id TEXT PRIMARY KEY, moment_id TEXT, author TEXT, content TEXT,
    created INTEGER, tag TEXT)`);
  _db.exec(`CREATE TABLE IF NOT EXISTS daily(
    day TEXT PRIMARY KEY, posts INTEGER, replies INTEGER, likes INTEGER, comments INTEGER)`);
  return _db;
}

/* ---------- cli ---------- */
function cli(op, data) {
  const args = ['community-management', op, '--dev-id', DEV, '--app-id', APP, '--json'];
  if (data) args.push('--data', JSON.stringify(data));
  const out = execFileSync(CLI, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const j = JSON.parse(out.slice(out.indexOf('{')));
  if (!j.ok) throw new Error(`${op} 失败：${(j.error && j.error.subtype) || JSON.stringify(j.error || {}).slice(0, 200)}`);
  return (j.data && j.data.result) || j.data || {};
}

const TAGS = [
  { k: /兑换码|礼包码|激活码|怎么兑换/, tag: '兑换码' },
  { k: /闪退|打不开|白屏|黑屏|加载不出|卡死/, tag: 'BUG-启动' },
  { k: /存档|进度|丢了|没了|重装/, tag: 'BUG-存档' },
  { k: /广告|看不了|奖励没到|没给/, tag: 'BUG-广告' },
  { k: /卡|卡顿|掉帧|发热|耗电/, tag: '性能' },
  { k: /建议|希望|能不能加|建议加|应该/, tag: '建议' },
  { k: /好玩|不错|有意思|喜欢|赞/, tag: '好评' },
  { k: /垃圾|退款|差评|骗/, tag: '差评-需人工' },
];
const tagOf = (t) => {
  const h = TAGS.filter((r) => r.k.test(t)).map((r) => r.tag);
  return h.length ? h.join('/') : '待判断';
};
const clean = (t) => String(t || '').replace(/\[tapemoji=[^\]]*\]|\[\/tapemoji\]/g, '').replace(/\s+/g, ' ').trim();
const day = (s) => new Date((s || 0) * 1000).toISOString().slice(0, 10);

/* ---------- sync ---------- */
async function sync() {
  const d = await db();
  const list = (cli('list-community-moments', { page: 1, page_size: 30 }).list) || [];
  let np = 0, nr = 0;
  const now = Math.floor(Date.now() / 1000);
  for (const m of list) {
    const mid = String(m.moment_id);
    let st = {};
    try {
      const det = cli('get-community-moment', { moment_id: mid });
      st = (det.moment && det.moment.stat) || {};
    } catch { /* 详情不可见 */ }
    d.prepare(`INSERT INTO posts(moment_id,title,url,created,likes,comments,views,synced)
      VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(moment_id) DO UPDATE SET
      title=excluded.title,created=excluded.created,likes=excluded.likes,comments=excluded.comments,
      views=excluded.views,synced=excluded.synced`)
      .run(mid, m.title || '', m.url || '', m.publish_time || m.created_time || 0,
        st.ups || 0, st.comments || 0, st.pv_total || 0, now);
    np++;
    let reps = [];
    try { reps = cli('list-community-moment-replies', { moment_id: mid, page: 1, page_size: 30 }).list || []; } catch { /* 不可见 */ }
    for (const c of reps) {
      const txt = clean(c.content);
      d.prepare(`INSERT INTO replies(comment_id,moment_id,author,content,created,tag)
        VALUES(?,?,?,?,?,?) ON CONFLICT(comment_id) DO NOTHING`)
        .run(String(c.comment_id || ''), mid, (c.author && c.author.nickname) || '匿名', txt, c.created_time || 0, tagOf(txt));
      nr++;
    }
  }
  // 每日快照
  const t = day(now);
  const agg = d.prepare(`SELECT
      (SELECT COUNT(*) FROM posts) AS posts,
      (SELECT COUNT(*) FROM replies) AS replies,
      (SELECT SUM(likes) FROM posts) AS likes,
      (SELECT SUM(comments) FROM posts) AS comments`).get();
  d.prepare(`INSERT INTO daily(day,posts,replies,likes,comments) VALUES(?,?,?,?,?)
    ON CONFLICT(day) DO UPDATE SET posts=excluded.posts,replies=excluded.replies,
    likes=excluded.likes,comments=excluded.comments`)
    .run(t, agg.posts || 0, agg.replies || 0, agg.likes || 0, agg.comments || 0);
  console.log(`✓ sync：${np} 帖 / ${nr} 回复 → ${DBF}`);
  return d;
}

/* ---------- digest ---------- */
async function digest() {
  const d = await db();
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  const p = d.prepare('SELECT COUNT(*) n, SUM(likes) l, SUM(comments) c FROM posts WHERE created>=?').get(since);
  const r = d.prepare('SELECT COUNT(*) n FROM replies WHERE created>=?').get(since);
  const byTag = d.prepare('SELECT tag, COUNT(*) n FROM replies WHERE created>=? GROUP BY tag ORDER BY n DESC').all(since);
  const top = d.prepare('SELECT title,url,likes,comments FROM posts ORDER BY comments DESC, likes DESC LIMIT 5').all();
  const lines = [
    `# 近 30 天（${new Date().toISOString().slice(0, 10)}）`,
    '',
    `帖子 ${p.n || 0} 条 · 回复 ${r.n || 0} 条 · 累计点赞 ${p.l || 0} · 累计评论 ${p.c || 0}`,
    '',
    '## 回复分类',
    ...(byTag.length ? byTag.map((x) => `- ${x.tag}：${x.n}`) : ['- 无']),
    '',
    '## 讨论最多的帖',
    ...(top.length ? top.map((x) => `- ${x.title}（${x.comments} 评 / ${x.likes} 赞）${x.url}`) : ['- 无']),
  ];
  const f = join(OUT, 'digest.md');
  writeFileSync(f, lines.join('\n'));
  console.log(lines.slice(0, 8).join('\n'));
  console.log(`\n→ ${f}`);
}

/* ---------- brief ---------- */
async function brief() {
  const d = await db();
  const today = new Date().toISOString().slice(0, 10);
  const dow = new Date().getDay(); // 0=日
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;

  const pending = d.prepare(`SELECT r.*, p.title FROM replies r LEFT JOIN posts p ON p.moment_id=r.moment_id
    WHERE r.created>=? ORDER BY r.created DESC LIMIT 20`).all(since);
  const bad = pending.filter((x) => /BUG|差评/.test(x.tag));
  const good = pending.filter((x) => x.tag === '好评');
  const idea = pending.filter((x) => x.tag === '建议');

  // 周更：本周五
  const friday = new Date();
  friday.setDate(friday.getDate() + ((5 - dow + 7) % 7));
  const fridayStr = friday.toISOString().slice(0, 10);

  // 版本
  let ver = null;
  try {
    const g = JSON.parse(readFileSync(resolve(ROOT, '.233-agent/game.json'), 'utf8'));
    ver = (g.version || g.upgradeVersion);
  } catch { /* 没有 233 配置 */ }

  const dailyPlan = ['战绩挑战：今晚带回 ¥2000 的报到', '技巧：干煮豆角切 8 段加分最高',
    'UGC 转发：引用玩家晒图（先征得同意）', '小报：本周最高带回纪录', '更新日志 + 兑换码（新帖）',
    '提问：你被城管抓过几次？', '轻松：晒晒你的摊位装饰'];

  const L = [
    `# 今日运营（${today} 周${'日一二三四五六'[dow]}）`,
    '',
    '## 1. 要回的话',
    ...(pending.length
      ? pending.slice(0, 8).map((x) => `- **[${x.tag}]** ${day(x.created)} · ${x.author}：${x.content.slice(0, 80)}\n  - ${x.moment_id} / ${x.comment_id}`)
      : ['- 无新回复']),
    '',
    `BUG ${bad.length} · 建议 ${idea.length} · 好评 ${good.length}`,
    '',
    '## 2. 今天发什么',
    `- 常驻楼回复：${dailyPlan[dow]}（不新开帖）`,
    dow === 5 ? '- **今天是周五：发周更帖 + 兑换码**' : `- 下次周更：${fridayStr}`,
    '',
    '## 3. 待办',
    '- [ ] 回上面的评论（自己写，脚本不代写）',
    '- [ ] 常驻楼回复今天的挑战',
    ver ? `- [ ] 确认线上版本 ${ver} 审核状态` : '- [ ] 确认线上版本',
    '',
    '## 4. 昨天数据',
    ...(d.prepare('SELECT * FROM daily ORDER BY day DESC LIMIT 3').all().map((x) => `- ${x.day}：帖 ${x.posts} · 回复 ${x.replies} · 赞 ${x.likes}`)),
  ];
  const f = join(OUT, `brief-${today}.md`);
  writeFileSync(f, L.join('\n'));
  console.log(L.join('\n'));
  console.log(`\n→ ${f}`);
}

/* ---------- weekly ---------- */
function readMeta() {
  const p = resolve(ROOT, '.run/forum/weekly-meta.json');
  if (!existsSync(p)) return {};
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return {}; }
}
async function weekly(opt = {}) {
  const meta = readMeta();
  const dow = new Date().getDay();
  const friday = new Date();
  friday.setDate(friday.getDate() + ((5 - dow + 7) % 7));
  const title = opt.title || `第 ${(meta.weekNo || 0) + 1} 周周报｜${friday.getMonth() + 1}/${friday.getDate()} 更新`;
  let bullets = [];
  if (opt.bullets && existsSync(opt.bullets)) {
    bullets = readFileSync(opt.bullets, 'utf8').split('\n').map((s) => s.replace(/^[-*]\s*/, '').trim()).filter(Boolean);
  } else {
    const fb = resolve(ROOT, 'tools/forum/weekly-bullets.txt');
    if (existsSync(fb)) bullets = readFileSync(fb, 'utf8').split('\n').map((s) => s.replace(/^[-*]\s*/, '').trim()).filter(Boolean);
  }
  const code = opt.code || '';
  const nodes = [
    { type: 'paragraph', children: [{ text: '本周改动 + 本周兑换码。' }] },
    { type: 'heading', info: { level: 2 }, children: [{ text: '本周改了什么' }] },
    ...bullets.map((b) => ({ type: 'list', children: [{ type: 'list-item', info: { 'li-level': 1 }, children: [{ text: b }] }] })),
    { type: 'heading', info: { level: 2 }, children: [{ text: '本周兑换码' }] },
    { type: 'paragraph', children: [{ text: code ? `${code}（¥50,000，每个账号限领一次）` : '（本周待填）' }] },
    { type: 'paragraph', children: [{ text: '兑换路径：游戏内 设置 → 兑换码 → 输入 → 兑换。' }] },
  ];
  const f = join(OUT, `weekly-${friday.toISOString().slice(0, 10)}.md`);
  writeFileSync(f, [`# ${title}`, '', ...bullets.map((b) => `- ${b}`), '', code ? `兑换码：${code}` : '兑换码：（待填）'].join('\n'));
  console.log('周更草稿 →', f);
  console.log(JSON.stringify({ title, contents: JSON.stringify(nodes) }).length, 'chars 可直接喂 create-community-topic-draft');
}

/* ---------- status ---------- */
async function status() {
  const meta = readMeta();
  let g = null;
  try { g = JSON.parse(readFileSync(resolve(ROOT, '.233-agent/game.json'), 'utf8')); } catch { /* ignore */ }
  console.log('TapTap 包:', meta.lastPackage || '（未记录）');
  console.log('233 版本:', g ? `${(g.version || g.upgradeVersion)} / ${g.gameCode}` : '（无）');
  const files = readdirSync(resolve(ROOT, '.run')).filter((x) => /^qr\d+\.png$|^taptap-test-qr-\d+\.png$/.test(x));
  console.log('二维码文件:', files.slice(-3).join(', ') || '（无）');
}

/* ---------- main ---------- */
const [cmd, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) { opt[rest[i].slice(2)] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true; }
}
if (cmd === 'sync') await sync();
else if (cmd === 'digest') { await sync(); await digest(); }
else if (cmd === 'brief') { await sync(); await brief(); }
else if (cmd === 'weekly') await weekly(opt);
else if (cmd === 'status') await status();
else if (cmd === 'all') { await sync(); await digest(); await brief(); }
else console.log(`用法：
  node tools/ops/run.mjs sync | digest | brief | weekly [--code X] [--bullets f] | status | all`);
