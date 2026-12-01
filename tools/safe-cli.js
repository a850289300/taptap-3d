#!/usr/bin/env node
/**
 * tools/safe-cli.js — taptap-cli 安全包装器
 *
 * 项目规范（AGENTS.md）：AI / 自动化不得代用户提审或上线。
 * 本包装器在调用 taptap-cli 之前做黑名单拦截，被拦截的调用不会到达平台。
 *
 * 用法：
 *   node tools/safe-cli.js app get-version --dev-id 415251 --app-id 1098682 --data '{"version":"..."}'
 *   node tools/safe-cli.js package-management list-h5-packages --dev-id 415251 --app-id 1098682 --json
 *
 * 直接调用 `taptap-cli` 也可以，但规范要求：凡是写操作都走本包装器。
 */
const { spawnSync } = require('node:child_process');

// 绝对禁止：提审 / 发布 / 绑主包位 / 改发布状态
const BLOCKED = [
  ['app', 'submit-app-review'],
  ['app', 'prepare-review-snapshot'],
  ['app', 'publish-scheduled-release'],
  ['app', 'reschedule-release'],
  ['app', 'select-package'],
  ['app', 'clear-package'],
  ['app', 'reset-draft'],
  ['app', 'save-changes'],
  ['app', 'agree-sce-agreement'],
];

// 需要用户当次明确指令才允许（本包装器不判断语义，仅提示）
const NEEDS_CONSENT = [
  ['package-management', 'upload-h5-package'],
  ['package-management', 'complete-h5-package-upload'],
  ['package-management', 'create-h5-package-version'],
];

const args = process.argv.slice(2);
const [group, sub] = args;

if (!group) {
  console.error('用法: node tools/safe-cli.js <group> <subcommand> [...args]');
  process.exit(2);
}

const key = (g, s) => `${g} ${s}`;

const hit = BLOCKED.find(([g, s]) => g === group && s === sub);
if (hit) {
  console.error('');
  console.error('⛔ 已按项目规范拦截：' + key(group, sub));
  console.error('');
  console.error('   提审与上线只能由用户本人在开发者后台操作。');
  console.error('   依据：AGENTS.md / RELEASE-GATE.md（2026-11-25 误上线事故）。');
  console.error('');
  console.error('   允许的替代动作：构建 → 上传包体（用户明确指令）→ 建版本 → 扫码自测。');
  console.error('');
  process.exit(1);
}

if (NEEDS_CONSENT.some(([g, s]) => g === group && s === sub)) {
  console.error('⚠️  ' + key(group, sub) + ' 会改动平台数据，需用户当次明确同意。');
}

const isWin = process.platform === 'win32';
const r = spawnSync(isWin ? 'taptap-cli.cmd' : 'taptap-cli', args, {
  stdio: 'inherit',
  shell: isWin,
});
process.exit(r.status === null ? 1 : r.status);
