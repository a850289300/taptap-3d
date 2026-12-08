/* src/cloud.js */
/* cloud.js — TapTap 云存档（无 SDK 依赖，tap 由运行环境注入）
 *
 * 平台 API（官方工作流）：
 *   tap.getFileSystemManager()   → writeFile / readFile
 *   tap.getCloudSaveManager()    → createArchive / updateArchive / getArchiveList / getArchiveData
 *   tap.env.USER_DATA_PATH       → tapfile://usr
 *
 * 关键错误码：400001 上传频率超限（每分钟 1 次）、400003 存档数量超限、400101 文件不存在
 *
 * 设计原则：
 *   1. 云档永远只是「本地存档的第二份」。任何一步失败都静默降级，绝不阻塞开局
 *   2. 推送做 60s 节流，命中 400001 就跳过（下一次自然会在 60s 后再推）
 *   3. 拉取只在启动时做一次；本地 t 更新则不覆盖（避免把老云端盖回新进度）
 */
(function (global) {
  'use strict';

  var SLOT = 'tieguo_save';            // 存档名：官方要求无空格无中文
  var FILE = 'tieguo_save.json';
  var MIN_PUSH_GAP = 60000;            // 官方限制每分钟 1 次
  var _lastPushAt = 0;
  var _lastTryAt = 0;                  // 上次“尝试”推送的时间（节流用，不管成败）
  var _uuid = null;                    // 已有存档的 uuid，push 时优先 updateArchive
  var _busy = false;
  /* 存档健康度：给设置页显示用，也让“云端到底有没有在同步”可查 */
  var _stat = { lastOkAt: 0, lastCode: '', lastAt: 0, tries: 0 };
  var _pending = null;                 // 被节流掉的关键推送，冷却后自动补发
  var _pendingAt = 0;                  // 排队的时刻（面板上“排队中”只在这段时间内显示）
  var _retry = 0;                      // 补发失败重试次数（5s/15s/60s 退避，最多 3 次）
  var _timer = null;

  function mgr() {
    if (global.tap && typeof global.tap.getCloudSaveManager === 'function') return global.tap.getCloudSaveManager();
    return null;
  }
  function fsm() {
    if (global.tap && typeof global.tap.getFileSystemManager === 'function') return global.tap.getFileSystemManager();
    return null;
  }
  function dataPath() {
    var p = (global.tap && global.tap.env && global.tap.env.USER_DATA_PATH) || '';
    return p ? p + '/' + FILE : '';
  }
  function available() { return !!(mgr() && fsm() && dataPath()); }

  /** 冷却到点后把被节流的那次推送补上（关键节点不丢，只是晚一分钟） */
  function scheduleFlush(gap) {
    if (_timer || !_pending) return;
    var wait = gap || (Math.max(0, MIN_PUSH_GAP - (Date.now() - _lastTryAt)) + 500);
    _timer = setTimeout(function () {
      _timer = null;
      var d = _pending; _pending = null;
      if (!d) return;
      push(d).then(function (r) {
        if (r && r.ok) { _retry = 0; return; }
        _retry++;
        if (_retry > 3) { _retry = 0; _pending = null; return; }   // 放弃，等下一个关键节点再来
        _pending = d; _pendingAt = Date.now();
        scheduleFlush([5000, 15000, 60000][_retry - 1]);
      }, function () {
        _retry++;
        if (_retry > 3) { _retry = 0; _pending = null; return; }
        _pending = d; _pendingAt = Date.now();
        scheduleFlush([5000, 15000, 60000][_retry - 1]);
      });
    }, wait);
  }

  /** 本地写文件 → 上传/更新云端 */
  function push(data, force) {
    if (!available() || _busy) return Promise.resolve({ ok: false, error: { code: 'unavailable' } });
    var now = Date.now();
    if (!force && now - _lastTryAt < MIN_PUSH_GAP) {
      /* 关键节点：不丢弃，排进补发队列；战术操作不会有 cloud 标记，压根不走这里 */
      _pending = data;
      _pendingAt = now;
      scheduleFlush();
      _stat.lastCode = 'queued';
      _stat.lastAt = now;
      return Promise.resolve({ ok: false, error: { code: 'queued' } });
    }
    _lastTryAt = now;
    _stat.tries = (_stat.tries || 0) + 1;
    _busy = true;

    var path = dataPath();
    var body = JSON.stringify(data);
    return new Promise(function (resolve) {
      var settled = false, wd = null;
      var bail = function (tag, err) {
        if (settled) return;
        settled = true;
        if (wd) clearTimeout(wd);
        _busy = false;
        _stat.lastCode = tag + (err && (err.message || err.name) ? ':' + String(err.message || err.name).slice(0, 24) : '');
        _stat.lastAt = Date.now();
        resolve({ ok: false, error: { code: _stat.lastCode } });
      };
      wd = setTimeout(function () { bail('timeout'); }, 8000);
      try {
      fsm().writeFile({
        filePath: path,
        data: body,
        encoding: 'utf8',
        success: function () {
          var meta = {
            name: SLOT,
            summary: '第 ' + (data.day || 1) + ' 天 · ¥' + (data.money || 0),
            playtime: Math.max(0, Math.round(data.playtime || 0))
          };
          var m = mgr();
          var done = function (r) {
            if (settled) return;
            settled = true;
            if (wd) clearTimeout(wd);
            _busy = false;
            if (r && r.uuid) _uuid = r.uuid;
            _lastPushAt = Date.now();
            _stat.lastOkAt = _lastPushAt; _stat.lastAt = _lastPushAt; _stat.lastCode = 'ok';
            resolve({ ok: true, data: r });
          };
          var fail = function (e) {
            if (settled) return;
            settled = true;
            if (wd) clearTimeout(wd);
            _busy = false;
            _stat.lastCode = (e && (e.errCode || e.code)) || 'fail';
            _stat.lastAt = Date.now();
            resolve({ ok: false, error: e || {} });
          };
          if (_uuid) {
            m.updateArchive({ archiveUUID: _uuid, archiveMetaData: meta, archiveFilePath: path,
              success: done, fail: function (e) {
                // uuid 失效（云端被删）→ 回退成新建
                _uuid = null;
                m.createArchive({ archiveMetaData: meta, archiveFilePath: path, success: done, fail: fail });
              } });
          } else {
            m.createArchive({ archiveMetaData: meta, archiveFilePath: path, success: done, fail: fail });
          }
        },
        fail: function (e) { if (settled) return; settled = true; if (wd) clearTimeout(wd); _busy = false; _stat.lastCode = (e && (e.errCode || e.code)) || 'write-fail'; _stat.lastAt = Date.now(); resolve({ ok: false, error: e || {} }); }
      });
      } catch (err) { bail('throw', err); }
    });
  }

  /** 云端 → 本地文件 → 对象；没有存档返回 null */
  var FAIL = { __fail: 1 };          // pull 失败哨兵：与“云端没档(null)”区分，避免拿本地空档覆盖云端
  function pull() {
    if (!available()) return Promise.resolve(null);
    return new Promise(function (resolve) {
      mgr().getArchiveList({
        success: function (res) {
          var saves = (res && (res.saves || res.archives || res.list)) || [];
          var hit = null;
          for (var i = 0; i < saves.length; i++) if (saves[i] && saves[i].name === SLOT) { hit = saves[i]; break; }
          if (!hit) return resolve(null);                       // 云端确实没档
          _uuid = hit.uuid || _uuid;
          var tmp = dataPath();
          mgr().getArchiveData({
            archiveUUID: hit.uuid,
            archiveFileId: hit.fileId,
            targetFilePath: tmp,
            success: function (d) {
              var p = (d && d.filePath) || tmp;
              fsm().readFile({
                filePath: p,
                encoding: 'utf8',
                success: function (fr) {
                  try { resolve(JSON.parse(fr.data)); } catch (e) { resolve(FAIL); }
                },
                fail: function () { resolve(FAIL); }
              });
            },
            fail: function () { resolve(FAIL); }
          });
        },
        fail: function () { resolve(FAIL); }
      });
    });
  }

  function probe() {
    return {
      api: typeof (global.tap && global.tap.getCloudSaveManager),
      fs: typeof (global.tap && global.tap.getFileSystemManager),
      path: dataPath(),
      available: available(),
      uuid: _uuid
    };
  }

  /* 退出/切后台时的最后一搏：手里还有待发数据就直接推，不排队等窗口 */
  function flushNow() {
    if (!_pending || !available()) return Promise.resolve({ ok: false });
    var d = _pending; _pending = null; _pendingAt = 0; _retry = 0;
    try { return push(d, true); } catch (e) { return Promise.resolve({ ok: false }); }
  }

  function stat() {
    return { lastOkAt: _stat.lastOkAt, lastAt: _stat.lastAt, lastCode: _stat.lastCode, tries: _stat.tries || 0, queued: !!_pending && (Date.now() - _pendingAt < 20000) };
  }

  global.Cloud = { available: available, push: push, pull: pull, probe: probe, stat: stat, flushNow: flushNow, SLOT: SLOT };
})(window);
