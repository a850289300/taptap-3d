#!/usr/bin/env node
/* tools/forum/run.mjs — TapTap 论坛维护自动化
 *
 *   node tools/forum/run.mjs digest             近 30 天帖子数据 → .run/forum/digest.md
 *   node tools/forum/run.mjs inbox              新评论/新帖 → .run/forum/inbox-YYYYMMDD.md（含建议回复草稿）
 *   node tools/forum/run.mjs weekly --code YS-XX 周五帖草稿（更新日志 + 兑换码）
 *   node tools/forum/run.mjs publish <draftId>  发布指定草稿（需显式调用，脚本不会自己发）
 *
 * 设计原则：
 *   1. 只读命令随便跑；写命令（weekly 建草稿 / publish 发布）必须显式指定
 *   2. 永远不自动发布：草稿留给人看一眼
 *   3. 状态存 .run/forum/state.json，用来判断“哪些回复是新的”
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolve(ROOT, '.run/forum');
const STATE = resolve(OUT, 'state.json');
const DEV = '415251';
const APP = '1098682';
mkdirSync(OUT, { recursive: true });

function cli(op, data) {
  const args = ['community-management', op, '--dev-id', DEV, '--app-id', APP, '--json'];
  if (data) args.push('--data', JSON.stringify(data));
  const out = execFileSync('taptap-cli', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 << 20 });
  const j = JSON.parse(out);
  if (!j.ok) throw new Error(op + ' 失败: ' + JSON.stringify(j.error || {}).slice(0, 300));
  return (j.data && j.data.result) || {};
}
function loadState() {
  try { return JSON.parse(readFileSync(STATE, 'utf8')); } catch { return { seenReply: {}, seenMoment: {} }; }
}
function saveState(s) { writeFileSync(STATE, JSON.stringify(s, null, 1)); }
const ts = (s) => (s ? new Date(s * 1000).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '-');
const now = () => Math.floor(Date.now() / 1000);

/* ---------------- digest：帖子数据汇总 ---------------- */
function digest() {
  const r = cli('list-community-moments', { page: 1, page_size: 50, order: 'published' });
  const list = r.list || [];
  const cut = now() - 30 * 86400;
  const rows = list.filter((m) => (m.publish_time || 0) >= cut);
  const stat = (m) => m.stat || {};
  const lines = [
    `# 论坛数据（近 30 天，共 ${rows.length} 条 / 全站 ${r.total || list.length} 条）`,
    '',
    `> 生成于 ${ts(now())}`,
    '',
    '| 发布 | 标题 | 点赞 | 评论 | 状态 |',
    '|---|---|---|---|---|',
  ];
  let ups = 0, cmt = 0;
  for (const m of rows) {
    const s = stat(m);
    ups += +(s.ups || s.like || 0);
    cmt += +(s.comment || s.comments || s.reply || 0);
    lines.push(`| ${ts(m.publish_time)} | ${(m.title || '(无题)').slice(0, 28)} | ${s.ups ?? '-'} | ${s.comment ?? s.comments ?? '-'} | ${m.status ?? '-'} |`);
  }
  lines.push('', `**合计**：点赞 ${ups}，评论 ${cmt}，平均每条 ${rows.length ? (cmt / rows.length).toFixed(1) : 0} 条评论`, '');
  lines.push('## 待处理（按最后回复时间）');
  const hot = cli('list-community-moments', { page: 1, page_size: 20, order: 'commented' });
  for (const m of hot.list || []) {
    lines.push(`- ${ts(m.commented_time)} · ${(m.title || '(无题)').slice(0, 30)} · ${m.url || ''}`);
  }
  const f = resolve(OUT, 'digest.md');
  writeFileSync(f, lines.join('\n'));
  console.log('digest →', f);
  console.log(`近 30 天 ${rows.length} 条，点赞 ${ups}，评论 ${cmt}`);
}

/* ---------------- inbox：新回复 → 待回复清单（不代写回复） ----------------
 * 只做分类和汇总：回复内容由人写。脚本不生成任何可直接发出去的句子。 */
const TAGS = [
  { k: /兑换码|礼包码|激活码|怎么兑换/, tag: '兑换码' },
  { k: /闪退|打不开|白屏|黑屏|加载不出|卡死/, tag: 'BUG-启动' },
  { k: /存档|进度|丢了|没了|重装/, tag: 'BUG-存档' },
  { k: /广告|看不了|奖励没到|没给/, tag: 'BUG-广告' },
  { k: /卡|卡顿|掉帧|发热|耗电/, tag: '性能' },
  { k: /建议|希望|能不能加|建议加|应该/, tag: '建议' },
  { k: /好玩|不错|有意思|喜欢|赞/, tag: '好评' },
  { k: /垃圾|垃圾游戏|退款|差评|骗/, tag: '差评-需人工' },
];
function tagOf(text) {
  const hits = TAGS.filter((r) => r.k.test(text)).map((r) => r.tag);
  return hits.length ? hits.join(' / ') : '待判断';
}
function inbox() {
  const st = loadState();
  const hot = cli('list-community-moments', { page: 1, page_size: 20, order: 'commented' });
  const out = [
    `# 待回复清单（${ts(now())}）`,
    '',
    '> 脚本只负责收集与分类，回复内容由人写。',
    '> 写完用：`node tools/forum/run.mjs reply <momentId> --text "你的回复"`',
    '',
  ];
  let fresh = 0;
  for (const m of hot.list || []) {
    const mid = String(m.moment_id);
    let reps = [];
    try { reps = cli('list-community-moment-replies', { moment_id: mid, page: 1, page_size: 20 }).list || []; } catch { /* 帖子可能不可见 */ }
    const seen = st.seenReply[mid] || 0;
    const newOnes = reps.filter((x) => (x.created_time || 0) > seen);
    if (!newOnes.length) continue;
    out.push(`## ${m.title || '(无题)'}`);
    out.push(`帖子：${m.url || ''}　moment_id: \`${mid}\``, '');
    for (const c of newOnes) {
      fresh++;
      const text = String(c.content || '').replace(/\[tapemoji=[^\]]*\]|\[\/tapemoji\]/g, '').replace(/\s+/g, ' ').trim();
      const who = c.author && c.author.nickname ? c.author.nickname : '匿名';
      out.push(`- **[${tagOf(text)}]** ${ts(c.created_time)} · ${who}`);
      out.push(`  > ${text.slice(0, 300)}`);
      out.push(`  - comment_id: \`${c.comment_id || '-'}\`　回复：＿＿＿＿＿＿＿＿`);
    }
    out.push('');
    st.seenReply[mid] = Math.max(seen, ...newOnes.map((x) => x.created_time || 0));
  }
  if (!fresh) out.push('没有新回复。');
  const f = resolve(OUT, `inbox-${new Date().toISOString().slice(0, 10)}.md`);
  writeFileSync(f, out.join('\n'));
  saveState(st);
  console.log('待回复清单 →', f, `（${fresh} 条）`);
}

/* 发送人写好的回复（唯一的公开写操作，必须显式调用并自带正文） */
function reply(momentId, text) {
  if (!momentId || !text) throw new Error('用法：node tools/forum/run.mjs reply <momentId> --text "回复正文"');
  const contents = JSON.stringify([{ type: 'paragraph', children: [{ text: String(text) }] }]);
  const r = cli('create-community-moment-reply', { moment_id: String(momentId), contents });
  console.log('已发送，comment_id', r.comment_id || '-');
}

/* ---------------- weekly：周五帖草稿 ---------------- */
const P = (t) => ({ type: 'paragraph', children: [{ text: t }] });
const H = (t) => ({ type: 'heading', info: { level: 2 }, children: [{ text: t }] });

function gitLog(days = 7) {
  try {
    const raw = execFileSync('git', ['log', `--since=${days} days ago`, '--pretty=%s'], { cwd: ROOT, encoding: 'utf8' });
    return raw.split('\n').map((s) => s.trim())
      .filter((s) => s && !/^(docs|chore|test):/.test(s))
      .map((s) => s.replace(/^(feat|fix|perf|refactor)(\([^)]*\))?:\s*/, ''))
      .filter((v, i, a) => a.indexOf(v) === i)
      .slice(0, 6);
  } catch { return []; }
}

function weekly(opts) {
  const code = opts.code || '';
  /* 优先用人工写好的玩家口径 bullets（一行一条）；没给才回退到 git 提交标题，
     后者是技术口径，直接发出去玩家看不懂——只在预览时当提醒用。 */
  let changes = [];
  let auto = false;
  if (opts.bullets) {
    changes = readFileSync(resolve(ROOT, String(opts.bullets)), 'utf8')
      .split('\n').map((s) => s.replace(/^[-·*\s]+/, '').trim()).filter(Boolean).slice(0, 8);
  } else {
    changes = gitLog(opts.days || 7);
    auto = true;
  }
  const nodes = [
    P(`本周更新。`),
    H('这周改了什么'),
    ...(changes.length ? changes.map((c) => P('· ' + c)) : [P('· 本周以修 bug 为主，没有新增玩法。')]),
    H('下周在做'),
    P(opts.next || '继续处理玩家反馈里排前面的几条，具体会在下周帖子里说。'),
  ];
  if (code) {
    nodes.push(H('本周兑换码'));
    nodes.push(P(`${code}　50000 金币，每个账号限一次。`));
    nodes.push(P('入口：设置 → 兑换码 → 输入 → 兑换。'));
  }
  const doc = {
    title: opts.title || `本周更新与兑换码（${new Date().toLocaleDateString('zh-CN')}）`,
    contents: JSON.stringify(nodes),
    forum_bindings: [{ app_id: APP, group_label_id: opts.label || '4514997', identity: 'personal' }],
    cover_image_url: opts.cover || 'https://img2-tc.tapimg.com/moment/etag/863c0b661eb90ad32f13fd6bc03bc503.png',
  };
  writeFileSync(resolve(OUT, 'weekly-draft.json'), JSON.stringify(doc, null, 1));
  console.log('草稿正文 →', resolve(OUT, 'weekly-draft.json'));
  if (auto) console.log('⚠️ 变更条目来自 git 提交标题（技术口径），发布前请用 --bullets 换成玩家能看懂的说法');
  if (opts.dry) { console.log('（--dry：未提交到 TapTap）'); return; }
  const r = cli('create-community-topic-draft', doc);
  console.log('草稿已建：draft_id', r.draft_id);
  console.log('预览：', r.preview_url || `https://www.taptap.cn/moment-editor?draft_id=${r.draft_id}`);
  console.log('确认无误后：node tools/forum/run.mjs publish ' + r.draft_id);
}

function publish(draftId) {
  if (!draftId) throw new Error('用法：node tools/forum/run.mjs publish <draftId>');
  const doc = JSON.parse(readFileSync(resolve(OUT, 'weekly-draft.json'), 'utf8'));
  const r = cli('publish-community-topic-draft', { draft_id: String(draftId), document: doc });
  console.log('已发布：', r.publish_url || r.moment_id, '状态', r.publication_status);
}

/* ---------------- CLI ---------------- */
const [cmd, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) {
    const k = rest[i].slice(2);
    const v = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true;
    opt[k] = v;
  } else opt._ = rest[i];
}
try {
  if (cmd === 'digest') digest();
  else if (cmd === 'inbox') inbox();
  else if (cmd === 'reply') reply(opt._, opt.text);
  else if (cmd === 'weekly') weekly(opt);
  else if (cmd === 'publish') publish(opt._);
  else {
    console.log(`用法：
  node tools/forum/run.mjs digest
  node tools/forum/run.mjs inbox
  node tools/forum/run.mjs reply <momentId> --text "回复正文"
  node tools/forum/run.mjs weekly [--code YS-XXXX-XXXX] [--bullets 文件] [--dry]
  node tools/forum/run.mjs publish <draftId>`);
  }
} catch (e) {
  console.error('✗', e.message);
  process.exit(1);
}
