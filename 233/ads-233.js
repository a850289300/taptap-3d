/* 233 乐园 IAA 适配层（只做激励视频）
 * 对外暴露与 tieguo/src/ads.js 相同的 global.Ads 接口，游戏代码零改动：
 *   Ads.ready() / Ads.state('rewarded') / Ads.showRewarded({onReward,onSkip,onFail})
 *   Ads.showInterstitial() / Ads.isBackground() / Ads.probe() / Ads.adUnit
 * 关键约束（来自 233 IAA 规范）：
 *   - 只有 code===0 && adType===1 && data.status===4 才发奖
 *   - 必须用户点击触发，播放中锁入口，回调重复不得重复发奖
 *   - SDK 缺失 / 不支持时 ready()===false 且 state()==='unconfigured'，游戏隐藏入口
 */
(function (global) {
  'use strict';

  var REWARD_VIDEO = 1;
  var sdk = function () { return global.MetaH5Ad || null; };

  var _support = null;       // null=未查询 true=支持 false=不支持
  var _inflight = null;      // { requestId, rewardCode, cb }
  var _granted = {};         // requestId -> 1（幂等记录，sessionStorage 持久化）
  var _leaving = false;
  var _seq = 0;
  var _last = null;          // 最近一次 showAd 的原始回调（诊断用：window.Ads.probe().last）
  var _log = [];             // 最近 8 次结果

  function num(v) { var n = Number(v); return isFinite(n) ? n : NaN; }
  function note(kind, extra) {
    _log.push({ at: Date.now(), kind: kind, extra: extra });
    if (_log.length > 8) _log.shift();
  }

  var KEY = 'yanshi233_ad_granted';

  function loadGranted() {
    try {
      var raw = global.sessionStorage && sessionStorage.getItem(KEY);
      if (raw) _granted = JSON.parse(raw) || {};
    } catch (e) {}
  }
  function saveGranted() {
    try { sessionStorage.setItem(KEY, JSON.stringify(_granted)); } catch (e) {}
  }
  loadGranted();

  function newRequestId() {
    _seq += 1;
    return 'r' + Date.now().toString(36) + '_' + _seq;
  }

  function state() {
    if (!sdk()) return 'unconfigured';
    if (_support === null) return 'checking';
    return _support ? 'ok' : 'unconfigured';
  }

  function ready() { return _support === true && !!sdk(); }

  // 启动时查一次支持性；结果回调驱动的重绘由游戏侧已有的 ready() 轮询/重绘负责
  function checkSupport(cb) {
    var api = sdk();
    if (!api) { _support = false; if (cb) cb(false); return; }
    try {
      api.isAdSupport(REWARD_VIDEO, function (res) {
        // 部分环境把 code/data 当字符串下发，统一转数字再比较
        _support = !!(res && num(res.code) === 0 && num(res.data) === 1);
        if (cb) cb(_support);
      });
    } catch (e) {
      _support = false;
      if (cb) cb(false);
    }
  }

  function finish(kind, ctx, extra) {
    if (!ctx || ctx.done) return;
    ctx.done = true;
    if (ctx.timer) { try { clearTimeout(ctx.timer); } catch (e) {} }
    if (_inflight === ctx) _inflight = null;
    var cb = ctx.cb || {};
    try {
      if (kind === 'reward') { if (cb.onReward) cb.onReward(); }
      else if (kind === 'skip') { if (cb.onSkip) cb.onSkip(extra); }
      else { if (cb.onFail) cb.onFail(extra); }
    } catch (e) {}
  }

  /* 发奖：同一 requestId 只发一次（覆盖重复 status=4 回调、页面恢复、快速连点） */
  function grant(ctx) {
    if (_granted[ctx.requestId]) { finish('skip', ctx, 'duplicate'); return; }
    _granted[ctx.requestId] = 1;
    saveGranted();
    finish('reward', ctx);
  }

  /* 单次播放：同一次广告可能收到多个回调（播放成功→点击→关闭→奖励），
     不能第一个非 4 就当成结局——那会把后面的 status=4 直接丢掉（233 真机上就会“看完不发奖”）。
     只有终态（-1 失败 / 1 关闭 / 2 跳过 / 4 奖励）才结束，0 和 3 是中间态，继续等。 */
  var TIMEOUT_MS = 120000;

  function showRewarded(opt) {
    var cb = opt || {};
    if (_inflight) { if (cb.onFail) cb.onFail('busy'); return; }
    var api = sdk();
    if (!api) { if (cb.onFail) cb.onFail('no-sdk'); return; }
    if (_support !== true) { if (cb.onFail) cb.onFail('unsupported'); return; }

    var ctx = {
      requestId: newRequestId(),
      rewardCode: cb.rewardCode || 'reward',
      cb: cb,
      done: false
    };
    _inflight = ctx;
    ctx.timer = setTimeout(function () {
      note('timeout', 'no-terminal');
      finish('skip', ctx, 'timeout');
    }, TIMEOUT_MS);

    try {
      api.showAd(REWARD_VIDEO, function (res) {
        if (ctx.done) return;
        _last = res;
        if (!res) { note('fail', 'empty'); finish('fail', ctx, 'error'); return; }
        var code = num(res.code);
        var adType = num(res.adType);
        if (code !== 0 || adType !== REWARD_VIDEO) { note('fail', 'code-' + res.code + '/type-' + res.adType); finish('fail', ctx, 'error'); return; }
        var st = num(res.data && res.data.status);
        note('status', st);
        if (st === 4) { grant(ctx); return; }
        if (st === 1) { finish('skip', ctx, 'closed'); return; }
        if (st === 2) { finish('skip', ctx, 'skipped'); return; }
        if (st === -1) { finish('fail', ctx, 'play-failed'); return; }
        // st === 0（播放成功未完成）/ 3（点击）→ 中间态，等奖励回调
      });
    } catch (e) {
      finish('fail', ctx, 'throw');
    }
  }

  /* 233 只有激励视频，插屏一律返回不可用，游戏侧会自行跳过 */
  function showInterstitial() { return Promise.resolve('unavailable'); }
  function readyInterstitial() { return false; }

  function probe() {
    return {
      platform: '233',
      sdk: typeof sdk(),
      rewardVideo: typeof (sdk() && sdk().showAd),
      supportQuery: typeof (sdk() && sdk().isAdSupport),
      support: _support,
      state: state(),
      inflight: !!_inflight,
      last: _last,
      log: _log.slice(-8),
      href: (global.location && global.location.href || '').slice(0, 120)
    };
  }

  document.addEventListener('visibilitychange', function () {
    _leaving = document.hidden;
  });

  var Ads = {
    probe: probe,
    state: function () { return state(); },
    ready: ready,
    readyInterstitial: readyInterstitial,
    adUnit: { rewarded: '233:rewarded-video', interstitial: '' },
    showRewarded: showRewarded,
    showInterstitial: showInterstitial,
    isBackground: function () { return _leaving; },
    // 233 专用：启动后异步查支持性，其它端不需要
    init: function (cb) { checkSupport(cb); }
  };
  global.Ads = Ads;

  if (sdk()) Ads.init();
  else {
    // 脚本还没就绪时等一次 load
    global.addEventListener('load', function () { if (sdk()) Ads.init(); });
    setTimeout(function () { if (sdk()) Ads.init(); }, 1200);
  }
})(window);
