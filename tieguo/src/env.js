/* src/env.js */
/* env.js — 运行时探测，决定 SDK / HTTP 分支
- 由 index.html 先于 ads.js / leaderboard.js 加载
 */
(function (global) {
  'use strict';

  var tap = global.tap;

  var Env = {
    hasTap: !!(tap && typeof tap === 'object'),
    keys: [],
    caps: {
      rewarded: false,
      interstitial: false,
      banner: false,
      leaderboard: false,
      storage: false,
      systemInfo: false
    },
    branch: 'HTTP'
  };

  try {
    if (Env.hasTap) {
      Env.keys = Object.keys(tap).sort();
      Env.caps.rewarded = typeof tap.createRewardedVideoAd === 'function';
      Env.caps.interstitial = typeof tap.createInterstitialAd === 'function';
      Env.caps.banner = typeof tap.createBannerAd === 'function';
      Env.caps.leaderboard = typeof tap.getLeaderboardManager === 'function';
      Env.caps.storage = typeof tap.setStorageSync === 'function';
      Env.caps.systemInfo = typeof tap.getSystemInfoSync === 'function';
    }
  } catch (e) {
    Env.error = e && e.message;
  }

  // 决策：必须同时具备广告与排行榜才算完整 SDK 分支
  if (Env.hasTap && (Env.caps.rewarded || Env.caps.leaderboard)) {
    Env.branch = 'SDK';
  }

  Env.report = function (log) {
    (log || console.log)('Env.branch=' + Env.branch +
      ' hasTap=' + Env.hasTap +
      ' rewarded=' + Env.caps.rewarded +
      ' leaderboard=' + Env.caps.leaderboard +
      (Env.keys.length ? ' keys=' + Env.keys.join(',') : ''));
  };

  global.Env = Env;
})(window);
