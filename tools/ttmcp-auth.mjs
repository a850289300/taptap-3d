// tools/ttmcp-auth.mjs — 在一个进程里完成 TapTap 小游戏 MCP 的 OAuth
// start → 打印扫码链接 → 轮询 complete 直到成功（默认 10 分钟）
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const LOG = '.run/mcp-auth.log';
const URLFILE = '.run/mcp-auth-url.txt';
fs.writeFileSync(LOG, '');
const log = (s) => {
  const line = '[' + new Date().toISOString().slice(11, 19) + '] ' + s;
  fs.appendFileSync(LOG, line + '\n');
  console.log(line);
};

const CMD = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const child = spawn(CMD, ['-y', '@taptap/instant-games-open-mcp'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: process.platform === 'win32',
  env: process.env
});

let id = 0;
const pending = new Map();
let buf = '';
child.stdout.on('data', (d) => {
  buf += d.toString('utf8');
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let m; try { m = JSON.parse(line); } catch { continue; }
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    }
  }
});
child.stderr.on('data', (d) => fs.appendFileSync(LOG, '[stderr] ' + d.toString('utf8')));

function send(method, params) {
  const mid = ++id;
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: mid, method, params: params || {} }) + '\n');
  return new Promise((res, rej) => {
    pending.set(mid, { resolve: res, reject: rej });
    setTimeout(() => { if (pending.has(mid)) { pending.delete(mid); rej(new Error('timeout ' + method)); } }, 60000);
  });
}
const notify = (m, p) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: m, params: p || {} }) + '\n');
const text = (r) => (r && r.content || []).map((c) => c.text || '').join('\n');

await send('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'yanshi', version: '1' } });
notify('notifications/initialized');

const start = await send('tools/call', { name: 'start_oauth_authorization', arguments: {} });
const t = text(start);
log('START: ' + t.replace(/\n/g, ' | ').slice(0, 600));
const m = t.match(/https?:\/\/[^\s"'<>）)]+/g) || [];
if (m.length) fs.writeFileSync(URLFILE, m[0]);

const deadline = Date.now() + 12 * 60 * 1000;
let ok = false;
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 15000));
  try {
    const r = await send('tools/call', { name: 'complete_oauth_authorization', arguments: {} });
    const s = text(r);
    if (!/失败|未找到|SLOW_DOWN|等待/.test(s)) {
      // 再拿真实工具验一下，确认 token 已落盘
      const v = text(await send('tools/call', { name: 'check_ads_status', arguments: { app_id: 1073718 } })).slice(0, 600);
      if (/缺少认证|未找到授权/.test(v)) {
        log('poll: 授权页面已过，但 token 未落盘，继续等');
      } else {
        log('DONE: ' + s.replace(/\n/g, ' | ').slice(0, 200) + ' || VERIFY: ' + v.replace(/\n/g, ' | '));
        ok = true; break;
      }
    }
  } catch (e) { /* 继续轮询 */ }
}
if (!ok) log('TIMEOUT 12min');
fs.writeFileSync('.run/mcp-auth.status', ok ? 'ok' : 'timeout');
try { child.kill(); } catch {}
process.exit(0);
