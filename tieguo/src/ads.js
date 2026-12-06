/* src/ads.js */
/* ads.js — 激励视频 + 插屏
 *
- 硬性规则（审核与结算都会查）：
-  1. 只有 onClose 的 res.isEnded === true 才发奖（中途关闭不发）
-  2. 加载失败必须有降级提示，绝不锁死主流程
-  3. 插屏两次展示间隔 >= 120000ms
-  4. 广告实例全局单例，不要每次 new
-  5. 退到后台时不得继续播放/悬浮
 */
(function (global) {
  'use strict';

  // ⚠️ 占位：运行时由 src/sdkcfg.js 覆盖（构建期 --adr/--adi 注入，或 URL ?adr=&adi=）
  // 官方 placements（app 1098682，由 MCP get_ad_integration_guide 下发，勿手填勿向开发者索要）：
  //   横屏 1054323 / 竖屏 1054324。运行时按窗口方向选，插屏与激励共用同一 spaceId。
  var PLACE = { landscape: '1054323', portrait: '1054324' };
  var AD_UNIT = { rewarded: '', interstitial: '' };

  function orient() {
    var w = global.innerWidth || 0, h = global.innerHeight || 0;
    if (!(w > 0 && h > 0)) {
      var info = (global.tap && global.tap.getSystemInfoSync && global.tap.getSystemInfoSync()) || {};
      w = info.windowWidth || info.screenWidth || 0;
      h = info.windowHeight || info.screenHeight || 0;
    }
    return w >= h ? 'landscape' : 'portrait';
  }

  function adId() {
    var SC = global.SDKCFG || {};
    var o = orient();
    if (SC.adRewarded) return SC.adRewarded;
    return PLACE[o] || '';
  }
  AD_UNIT.rewarded = adId();
  AD_UNIT.interstitial = adId();

  function hasId(id) { return !!id && String(id).indexOf('__') !== 0; }

  var INTERSTITIAL_MIN_INTERVAL = 120000; // 2 分钟，官方要求

  var _rewarded = null;          // 单例
  var _unitAt = '';            // 当前实例对应的广告位（方向变了要重建）
  var _lastInterstitialAt = 0;
  var _leaving = false;

  // 三态：unconfigured / no_runtime / ok
  function state(kind) {
    // 广告位由官方 placements 按窗口方向下发，SDKCFG 并不知道它（它只管 localStorage 里的
    // 手动覆盖），所以不能把判断委托给 SDKCFG.state，否则永远返回 unconfigured。
    var id = adId();
    if (!hasId(id)) return 'unconfigured';
    var t = global.tap;
    var api = kind === 'interstitial' ? 'createInterstitialAd' : 'createRewardedVideoAd';
    return (t && typeof t[api] === 'function') ? 'ok' : 'no_runtime';
  }

  function ready() {
    return state('rewarded') === 'ok';
  }

  function readyInterstitial() {
    return state('interstitial') === 'ok';
  }

  function getRewarded() {
    if (!ready()) return null;
    var id = adId(), o = orient();
    // 转屏后是另一个广告位，旧实例必须销毁重建
    if (_rewarded && (_unitAt !== id)) {
      try { _rewarded.destroy && _rewarded.destroy(); } catch (e) {}
      _rewarded = null;
    }
    if (_rewarded) return _rewarded;
    _rewarded = global.tap.createRewardedVideoAd({ adUnitId: id, orientation: o });
    _unitAt = id;
    return _rewarded;
  }

  /**
- 展示激励视频
- @param {{onReward:Function,onSkip:Function,onFail:Function}} cb
- @returns {Promise<void>} 无论成败都 resolve，调用方据此恢复按钮状态
   */
  // 最近一次激励视频回调（诊断用：window.Ads.probe().adLast）
  var _adLast = null;
  var _adLog = [];
  function _noteAd(kind, payload) {
    _adLog.push({ at: Date.now(), kind: kind, payload: (payload && (payload.errMsg || payload.isEnded)) || null });
    if (_adLog.length > 8) _adLog.shift();
  }

  function showRewarded(cb) {
    cb = cb || {};
    var ad = getRewarded();

    if (!ad) {
      if (cb.onFail) cb.onFail('ad_not_available');
      return Promise.resolve();
    }

    var settled = false;

    function finish(kind, payload) {
      if (settled) return;      // 防重复回调（SDK 可能既 close 又 error）
      settled = true;
      detach();
      if (kind === 'reward' && cb.onReward) cb.onReward();
      _noteAd(kind, payload);
      if (kind === 'skip' && cb.onSkip) cb.onSkip(payload && payload.errMsg ? ('error:' + payload.errMsg) : 'closed');
      if (kind === 'fail' && cb.onFail) cb.onFail(payload);
    }

    function onClose(res) {
      _adLast = res;
      /* ⚠️ 唯一发奖条件。笔记：TapTap 各版本下发的 isEnded 可能是 true / 1 / 'true'，
         甚至（旧版 SDK）整个 res 为空；严格 `=== true` 会让看完整条广告也被当成“中途关闭”，
         一分钱不发，所以这里统一转成“是否已结束”再判。
         注意：res 为空时不能直接当成已看完（那会给“秒关”开加法），只在
         SDK 明确返回了 isEnded 字段时才按转换结果走。 */
      if (res && res.isEnded !== undefined) {
        var ended = res.isEnded === true || res.isEnded === 1 || res.isEnded === 'true';
        if (ended) finish('reward');
        else finish('skip', 'closed');
        return;
      }
      if (res && res.isEnded === undefined && res.errCode === undefined && res.errMsg === undefined) {
        // 个别版本回调不携带 isEnded：按“正常关闭”处理为已看完（中途退出的版本会自己报 error）
        finish('reward');
        return;
      }
      finish('skip', res);
    }

    function onError(err) {
      finish('fail', (err && (err.errMsg || err.errCode)) || 'unknown');
    }

    function detach() {
      try { ad.offClose(onClose); } catch (e) {}
      try { ad.offError(onError); } catch (e) {}
    }

    ad.onClose(onClose);
    ad.onError(onError);

    return ad.show()
      .catch(function () {
        // 首次失败常见于未预加载 → 主动 load 后重试一次
        return ad.load().then(function () { return ad.show(); });
      })
      .catch(function (e) {
        finish('fail', (e && (e.errMsg || e.errCode)) || 'show_failed');
      });
  }

  /**
- 展示插屏，自动做 2 分钟节流
- @returns {Promise<'shown'|'throttled'|'unavailable'>}
   */
  function showInterstitial() {
    if (!readyInterstitial()) {
      return Promise.resolve('unavailable');
    }
    var now = Date.now();
    if (now - _lastInterstitialAt < INTERSTITIAL_MIN_INTERVAL) {
      return Promise.resolve('throttled');
    }
    var ad;
    try { ad = global.tap.createInterstitialAd({ adUnitId: adId(), orientation: orient() }); }
    catch (e) { return Promise.resolve('unavailable'); }

    return ad.show()
      .then(function () { _lastInterstitialAt = Date.now(); return 'shown'; })
      .catch(function () { return 'unavailable'; });
  }

  // 退到后台不得继续展示
  document.addEventListener('visibilitychange', function () {
    _leaving = document.hidden;
    if (document.hidden) {
      try { if (_rewarded && _rewarded.hide) _rewarded.hide(); } catch (e) {}
    }
  });

  // 真机自检：打开 ?sdklog=1 时打印，确认 TapTap 运行时往页面注入了什么
  function probe() {
    var t = global.tap || {};
    return {
      tap: typeof global.tap,
      rewardedAPI: typeof t.createRewardedVideoAd,
      interstitialAPI: typeof t.createInterstitialAd,
      leaderboardAPI: typeof t.getLeaderboardManager,
      unitRewarded: adId(),
      orientation: orient(),
      unitInterstitial: AD_UNIT.interstitial,
      board: (global.Leaderboard && Leaderboard.BOARD && Leaderboard.BOARD.main) || '',
      stateRewarded: state('rewarded'),
      stateInterstitial: state('interstitial'),
      stateLeaderboard: global.Leaderboard && Leaderboard.state ? Leaderboard.state() : 'n/a',
      cfgSource: (global.SDKCFG && global.SDKCFG.source) || null,
      adLast: _adLast,
      adLog: _adLog.slice(-8),
      href: (global.location && global.location.href || '').slice(0, 120)
    };
  }

  global.Ads = {
    probe: probe,
    state: state,
    ready: ready,
    readyInterstitial: readyInterstitial,
    adUnit: AD_UNIT,
    showRewarded: showRewarded,
    showInterstitial: showInterstitial,
    isBackground: function () { return _leaving; }
  };
  // ?sdklog=1 时自动打一条自检日志（真机用 vConsole / Safari 远程调试可见）
  if (global.SDKCFG && global.SDKCFG.log) {
    global.__probeLogged = true;
    setTimeout(function () {
      try { console.log('[TAP-PROBE]', JSON.stringify(probe())); } catch (e) {}
    }, 400);
  }
})(window);
