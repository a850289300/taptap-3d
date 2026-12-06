#!/usr/bin/env node
/**
 * tools/check-isolation.mjs — 「一套代码，两套广告」的机器校验
 *
 * 这条不变量必须机器保证，不能靠人工记忆：
 *   1. 玩法代码只有一份：tieguo/src/*.js，两个构建都原样内联（逐字节一致）。
 *   2. 广告层只有切换点一处：TapTap 用 tieguo/src/ads.js，233 用 233/ads-233.js，
 *      两边互不出现对方的实现。
 *   3. 233 专有物（MetaH5Ad / 敏感词 SDK / 诊断面板）绝不出现在 TapTap 包里；
 *      TapTap 的广告位配置（__YANSHI_CFG__ 里的 adRewarded）绝不出现在 233 包里。
 *
 * 用法：node tools/check-isolation.mjs
 * 退出码 0 = 通过；1 = 有泄漏，打印具体是哪一条。
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const errors = [];
const ok = [];

// 1. 玩法共享文件：两份产物都必须原样包含
const SHARED = [
  'tieguo/src/game.js',
  'tieguo/src/ui.js',
  'tieguo/src/world.js',
  'tieguo/src/art.js',
  'tieguo/src/figures.js',
  'tieguo/src/audio.js',
  'tieguo/src/audio-data.js',
  'tieguo/src/voice.js',
  'tieguo/src/voice-data.js',
  'tieguo/src/icons.js',
  'tieguo/src/textures.js',
  'tieguo/src/mini.js',
  'tieguo/src/sdkcfg.js'
];

// 2. 广告层：各自不同的两份
const ADS_TAPTAP = 'tieguo/src/ads.js';
const ADS_233 = '233/ads-233.js';

const tapFile = '.run/local/index.html';
const c233File = '233/dist/index.html';

if (!fs.existsSync(path.join(root, tapFile))) errors.push(`缺少 TapTap 构建产物 ${tapFile}（先跑 node tools/build.js）`);
if (!fs.existsSync(path.join(root, c233File))) errors.push(`缺少 233 构建产物 ${c233File}（先跑 node tools/build-233.js）`);

if (!errors.length) {
  const tap = read(tapFile);
  const c233 = read(c233File);

  // 共享玩法代码逐字节一致
  for (const f of SHARED) {
    const code = read(f);
    if (!tap.includes(code)) errors.push(`TapTap 包内缺少/改动了 ${f}`);
    if (!c233.includes(code)) errors.push(`233 包内缺少/改动了 ${f}`);
  }
  if (!errors.length) ok.push(`玩法代码一致：${SHARED.length} 个共享文件在两包中逐字节相同`);

  // 广告层各归各
  const tapAds = read(ADS_TAPTAP);
  const ads233 = read(ADS_233);
  if (!tap.includes(tapAds)) errors.push('TapTap 包里没有找到 tieguo/src/ads.js 原文');
  if (tap.includes(ads233)) errors.push('TapTap 包里混进了 233/ads-233.js');
  if (!c233.includes(ads233)) errors.push('233 包里没有找到 233/ads-233.js 原文');
  if (c233.includes(tapAds)) errors.push('233 包里混进了 tieguo/src/ads.js');
  if (!errors.some((e) => e.includes('ads'))) ok.push('广告层独立：TapTap 包=src/ads.js，233 包=ads-233.js，互不出现');

  // 233 专有物不得进 TapTap
  const TAP_FORBIDDEN = [
    ['MetaH5Ad', 'metah5ad'],
    ['sensitive-word/sdk.js', 'sensitive-word'],
    ['dbg233', 'dbg233'],
    ['sensitive-233', 'sensitive-233'],
    ['ads-233', 'ads-233']
  ];
  for (const [label, needle] of TAP_FORBIDDEN) {
    if (tap.includes(needle)) errors.push(`TapTap 包里出现 233 专有物：${label}`);
  }
  if (!TAP_FORBIDDEN.some(([, n]) => tap.includes(n))) ok.push('TapTap 包干净：无 MetaH5Ad / 敏感词 / 诊断面板 / ads-233');

  // TapTap 专有广告位不得进 233
  if (!c233.includes('metah5ad')) errors.push('233 包里缺少 MetaH5Ad SDK 引入');
  if (!c233.includes('233/ads-233.js')) errors.push('233 包里缺少 ads-233 标记');
  if (!/adRewarded"\s*:\s*""/.test(c233) && /"adRewarded"\s*:\s*"[^"]+"/.test(c233)) {
    errors.push('233 包里带上了 TapTap 的 adRewarded 广告位 ID');
  }
  if (!errors.length) ok.push('233 包只带 233 的广告实现，未带 TapTap 广告位 ID');
}

if (errors.length) {
  console.error('✗ 隔离校验未通过：');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log('✓ 一套代码 / 两套广告，隔离校验通过');
for (const o of ok) console.log('  · ' + o);
