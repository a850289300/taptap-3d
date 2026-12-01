/* src/leaderboard.js */
/* leaderboard.js — TapTap 小游戏排行榜
 *
- 前置（人工）：开发者中心 rank_v4 建榜，拿到 20 位 leaderboardId，并把测试账号加进白名单。
- 错误码：
-   500001  leaderboard not found  → id 错 / 索引延迟 / 不在白名单（先别改代码）
-   1025    未申明好友信息        → 去掉 collection:'friends' 或申请权限
 */
(function (global) {
  'use strict';

  // ⚠️ 占位：运行时由 src/sdkcfg.js 覆盖（构建期 --lb 注入，或 URL ?lb=）
  var BOARD = {
    main: 'hlirgnz1fxsnhj100n'
  };
  var SC = global.SDKCFG || {};
  if (SC.leaderboard) BOARD.main = SC.leaderboard;

  function hasId(id) { return !!id && String(id).indexOf('__') !== 0; }

  // 本地降级：game.js 的存档里已经存了最近 5 条 S.board，云端不可读时用它兑底
  var LOCAL_SAVE_KEY = 'yanshi_baofu_v2';

  function localList() {
    try {
      var raw = global.localStorage && localStorage.getItem(LOCAL_SAVE_KEY);
      if (!raw) return [];
      var o = JSON.parse(raw);
      return Array.isArray(o && o.board) ? o.board.slice(0, 5) : [];
    } catch (e) { return []; }
  }

  // 三态：unconfigured（没配 ID）/ no_runtime（配了但无 tap）/ ok
  function state() {
    var SC = global.SDKCFG;
    if (SC && typeof SC.state === 'function') return SC.state('leaderboard');
    if (!hasId(BOARD.main)) return 'unconfigured';
    return (global.tap && typeof global.tap.getLeaderboardManager === 'function') ? 'ok' : 'no_runtime';
  }

  // 能真正联网：有 SDK + 有榜单 ID
  function ready() {
    return state() === 'ok';
  }

  var ERR = {
    NOT_FOUND: 500001,
    FRIENDS_NOT_DECLARED: 1025
  };

  var ERR_HINT = {
    500001: '榜单不存在：核对 leaderboardId，或等索引延迟，或把账号加入测试白名单',
    1025: '未申明好友信息权限：去掉 collection:"friends" 或申请关系链权限'
  };

  function mgr() {
    if (global.tap && typeof global.tap.getLeaderboardManager === 'function') {
      return global.tap.getLeaderboardManager();
    }
    return null;
  }

  function describe(e) {
    var code = e && e.errCode;
    return {
      code: code,
      msg: (e && e.errMsg) || 'unknown',
      hint: ERR_HINT[code] || '未收录错误码，保留原始 errMsg'
    };
  }

  /**
- 提交分数
- @returns {Promise<{ok:boolean,error?:object}>}
   */
  function submit(score, boardId) {
    var m = mgr();
    if (!m) return Promise.resolve({ ok: false, error: { code: 'no_runtime' } });

    return new Promise(function (resolve) {
      m.submitScores({
        scores: [{ leaderboardId: boardId || BOARD.main, score: score | 0 }],
        callback: {
          onSuccess: function () { resolve({ ok: true }); },
          onFailure: function (e) { resolve({ ok: false, error: describe(e) }); }
        }
      });
    });
  }

  /**
- 取榜（默认前 20）
   */
  function list(boardId, maxSize) {
    var m = mgr();
    if (!m) return Promise.resolve({ ok: false, error: { code: 'no_runtime' } });

    return new Promise(function (resolve) {
      m.loadLeaderboardScores({
        leaderboardId: boardId || BOARD.main,
        maxSize: maxSize || 20,
        callback: {
          onSuccess: function (res) { resolve({ ok: true, data: res }); },
          onFailure: function (e) { resolve({ ok: false, error: describe(e) }); }
        }
      });
    });
  }

  /**
- 我的排名
   */
  function me(boardId) {
    var m = mgr();
    if (!m) return Promise.resolve({ ok: false, error: { code: 'no_runtime' } });

    return new Promise(function (resolve) {
      m.loadCurrentPlayerLeaderboardScore({
        leaderboardId: boardId || BOARD.main,
        callback: {
          onSuccess: function (res) { resolve({ ok: true, data: res }); },
          onFailure: function (e) { resolve({ ok: false, error: describe(e) }); }
        }
      });
    });
  }

  /**
- 拉起官方榜 UI（推荐，省掉自己画榜的成本）
   */
  function open(boardId) {
    var m = mgr();
    if (!m) return Promise.resolve({ ok: false, error: { code: 'no_runtime' } });

    return new Promise(function (resolve) {
      m.openLeaderboard({
        leaderboardId: boardId || BOARD.main,
        callback: {
          onSuccess: function (res) { resolve({ ok: true, data: res }); },
          onFailure: function (e) { resolve({ ok: false, error: describe(e) }); }
        }
      });
    });
  }

  global.Leaderboard = {
    BOARD: BOARD,
    ERR: ERR,
    LOCAL_SAVE_KEY: LOCAL_SAVE_KEY,
    state: state,
    ready: ready,
    localList: localList,
    submit: submit,
    list: list,
    me: me,
    open: open
  };
})(window);
