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
  var _uuid = null;                    // 已有存档的 uuid，push 时优先 updateArchive
  var _busy = false;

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

  /** 本地写文件 → 上传/更新云端 */
  function push(data) {
    if (!available() || _busy) return Promise.resolve({ ok: false, error: { code: 'unavailable' } });
    var now = Date.now();
    if (now - _lastPushAt < MIN_PUSH_GAP) return Promise.resolve({ ok: false, error: { code: 'throttled' } });
    _lastPushAt = now;
    _busy = true;

    var path = dataPath();
    var body = JSON.stringify(data);
    return new Promise(function (resolve) {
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
            _busy = false;
            if (r && r.uuid) _uuid = r.uuid;
            resolve({ ok: true, data: r });
          };
          var fail = function (e) { _busy = false; resolve({ ok: false, error: e || {} }); };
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
        fail: function (e) { _busy = false; resolve({ ok: false, error: e || {} }); }
      });
    });
  }

  /** 云端 → 本地文件 → 对象；没有存档返回 null */
  function pull() {
    if (!available()) return Promise.resolve(null);
    return new Promise(function (resolve) {
      mgr().getArchiveList({
        success: function (res) {
          var saves = (res && (res.saves || res.archives || res.list)) || [];
          var hit = null;
          for (var i = 0; i < saves.length; i++) if (saves[i] && saves[i].name === SLOT) { hit = saves[i]; break; }
          if (!hit) return resolve(null);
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
                  try { resolve(JSON.parse(fr.data)); } catch (e) { resolve(null); }
                },
                fail: function () { resolve(null); }
              });
            },
            fail: function () { resolve(null); }
          });
        },
        fail: function () { resolve(null); }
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

  global.Cloud = { available: available, push: push, pull: pull, probe: probe, SLOT: SLOT };
})(window);
