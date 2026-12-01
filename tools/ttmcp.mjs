// tools/ttmcp.mjs — 直接驱动 TapTap 官方小游戏 MCP（stdio）
// 用法：
//   node tools/ttmcp.mjs list                     列工具
//   node tools/ttmcp.mjs call <tool> '<json>'     调工具
//   node tools/ttmcp.mjs auth                     走一遍 OAuth 起头（打印扫码链接）
import { spawn } from 'node:child_process';

const CMD = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const ARGS = ['-y', '@taptap/instant-games-open-mcp'];

const mode = process.argv[2] || 'list';
const toolName = process.argv[3];
const toolArgs = process.argv[4] ? JSON.parse(process.argv[4]) : {};

const child = spawn(CMD, ARGS, {
  stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env, TAPTAP_MCP_WORKSPACE_ROOT: process.cwd() },
  shell: process.platform === 'win32'
});

let id = 0;
const pending = new Map();
let buf = '';

child.stdout.on('data', (d) => {
  buf += d.toString('utf8');
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch (e) { continue; }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method === 'notifications/message') {
      // 服务端日志，忽略
    }
  }
});

let stderrBuf = '';
child.stderr.on('data', (d) => { stderrBuf += d.toString('utf8'); });

function send(method, params) {
  const mid = ++id;
  const payload = { jsonrpc: '2.0', id: mid, method, params: params || {} };
  child.stdin.write(JSON.stringify(payload) + '\n');
  return new Promise((resolve, reject) => {
    pending.set(mid, { resolve, reject });
    setTimeout(() => {
      if (pending.has(mid)) { pending.delete(mid); reject(new Error('timeout ' + method)); }
    }, 90000);
  });
}

function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params: params || {} }) + '\n');
}

const dump = (o) => JSON.stringify(o, null, 2);

try {
  const init = await send('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'yanshi-baofu', version: '1.0.0' }
  });
  notify('notifications/initialized');
  if (process.env.MCP_VERBOSE) console.error('[init]', dump(init.serverInfo || init));

  // auto-select：MCP 的“当前应用”是进程内状态，每次调用都要重建
  if (process.env.NO_SELECT !== '1' && mode !== 'list') {
    try {
      const sel = await send('tools/call', { name: 'select_app', arguments: { developer_id: 415251, app_id: 1073718 } });
      if (process.env.MCP_VERBOSE) console.error('[select]', JSON.stringify(sel).slice(0, 200));
    } catch (e) { console.error('[select fail]', e.message); }
  }

  if (mode === 'schema') {
    const r = await send('tools/list');
    const t = (r.tools || []).find((x) => x.name === process.argv[3]);
    console.log(t ? JSON.stringify(t.inputSchema, null, 2) : '未找到工具 ' + process.argv[3]);
  } else if (mode === 'list') {
    const r = await send('tools/list');
    for (const t of r.tools || []) {
      console.log('- ' + t.name);
      if (t.description) console.log('    ' + t.description.split('\n')[0].slice(0, 180));
    }
    console.log('\n共 ' + (r.tools || []).length + ' 个工具');
  } else if (mode === 'auth') {
    const r = await send('tools/call', { name: 'start_oauth_authorization', arguments: {} });
    console.log(dump(r));
  } else if (mode === 'call') {
    const r = await send('tools/call', { name: toolName, arguments: toolArgs });
    console.log(dump(r));
  }
} catch (e) {
  console.error('ERR', e.message);
  if (stderrBuf) console.error('[stderr]', stderrBuf.slice(-800));
  process.exitCode = 1;
} finally {
  setTimeout(() => { try { child.kill(); } catch (e) {} process.exit(process.exitCode || 0); }, 300);
}
