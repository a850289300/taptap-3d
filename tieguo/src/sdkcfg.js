/* src/sdkcfg.js */
/* sdkcfg.js — TapTap SDK 运行时配置（广告位 / 排行榜 ID）与状态判定
 *
 * 三个来源，优先级从高到低：
 *   1. 构建期注入：tools/build.js / tools/package.js 的 --adr= --adi= --lb=（或 tools/sdk.defaults.json 默认值）
 *      → 内联成 window.__YANSHI_CFG__，位置在本文件的 script 标签之前
 *   2. 页面里手写：任意位置在 sdkcfg 之前写 window.__YANSHI_CFG__={adRewarded:'...'}
 *   3. URL 参数：?adr=&adi=&lb=（真机不方便手输，只当调试后门）
 *
 * 没有任何 ID 时：广告按钮自动隐藏、排行榜退回本地记录（game.js 的 S.board 最近 5 条），主流程不受影响。
 *
 * 三态（C.state(kind)）：业务层只看这个，不要自己猜 typeof tap
 *   'unconfigured' 没配 ID          → 相关入口直接不渲染
 *   'no_runtime'   配了 ID，但宿主没注入 tap / API 不存在 → 入口隐藏，或提示「需在 TapTap 客户端内打开」
 *   'ok'           配了 ID 且 API 齐全 → 正常调用
 */
(function (global) {
  'use strict';

  var q = {};
  try {
    (global.location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
      var v = decodeURIComponent(i < 0 ? '' : kv.slice(i + 1));
      if (k) q[k] = v;
    });
  } catch (e) {}

  var base = global.__YANSHI_CFG__ || {};

  // 占位符（__REWARDED_AD_UNIT_ID__ 之类）与空串一律视为「没配」
  function valid(v) {
    return !!v && String(v).indexOf('__') !== 0 && String(v).trim() !== '';
  }
  function pick() {
    for (var i = 0; i < arguments.length; i++) if (valid(arguments[i])) return String(arguments[i]);
    return '';
  }

  var C = {
    adRewarded: pick(base.adRewarded, base.adRewardedVideo, base.rewarded, q.adr, q.rewarded),
    adInterstitial: pick(base.adInterstitial, base.adInterstitialAd, base.interstitial, q.adi, q.interstitial),
    leaderboard: pick(base.leaderboard, base.board, base.lb, q.lb, q.board),
    log: !!(base.log || q.sdklog)
  };

  C.ok = {
    rewarded: !!C.adRewarded,
    interstitial: !!C.adInterstitial,
    leaderboard: !!C.leaderboard
  };

  // 配置来源（排障用：看到底是构建注入、手写还是 URL 生效的）
  C.source = {
    injected: !!global.__YANSHI_CFG__,
    fromUrl: {
      adr: valid(q.adr) || valid(q.rewarded),
      adi: valid(q.adi) || valid(q.interstitial),
      lb: valid(q.lb) || valid(q.board)
    },
    urlKeys: Object.keys(q)
  };

  var API = {
    rewarded: ['createRewardedVideoAd'],
    interstitial: ['createInterstitialAd'],
    leaderboard: ['getLeaderboardManager']
  };
  var ID_OF = {
    rewarded: 'adRewarded',
    interstitial: 'adInterstitial',
    leaderboard: 'leaderboard'
  };

  // 三态判定：懒计算，不缓存（宿主注入 tap 的时机不完全可控）
  C.state = function (kind) {
    var id = C[ID_OF[kind] || 'adRewarded'];
    if (!valid(id)) return 'unconfigured';
    var t = global.tap;
    if (!t || (typeof t !== 'object' && typeof t !== 'function')) return 'no_runtime';
    var need = API[kind] || API.rewarded;
    for (var i = 0; i < need.length; i++) {
      if (typeof t[need[i]] !== 'function') return 'no_runtime';
    }
    return 'ok';
  };

  C.states = function () {
    return {
      rewarded: C.state('rewarded'),
      interstitial: C.state('interstitial'),
      leaderboard: C.state('leaderboard')
    };
  };

  if (C.log) {
    try {
      console.log('[SDKCFG]', JSON.stringify({
        rewarded: C.adRewarded, interstitial: C.adInterstitial, leaderboard: C.leaderboard,
        source: C.source, states: C.states()
      }));
    } catch (e) {}
  }

  global.SDKCFG = C;
})(window);
