/* 233 乐园敏感词检测适配层（只在 233 构建里挂载，TapTap 构建不含本文件）
 * 接入点：设置页「兑换码」输入框 —— 游戏里唯一的玩家文字输入。
 * 做法：捕获阶段拦截「兑换」按钮点击 → 先过 SensitiveWord233.validate → 通过才放行原始逻辑，
 *       因此不需要改动 tieguo/src/ui.js 里的 doRedeem。
 */
(function (global) {
  'use strict';

  var RELEASE_KEY = '__yanshi233GatePass';
  var busy = false;

  function sdk() { return global.SensitiveWord233; }

  function tip(txt, cls) {
    var t = document.getElementById('codeTip');
    if (!t) return;
    t.textContent = txt;
    t.className = 'set-stat' + (cls ? ' ' + cls : '');
  }

  function validate(value) {
    var api = sdk();
    if (!api || typeof api.validate !== 'function') {
      // 规范：SDK 缺失或异常必须阻止提交，不能静默放行
      return Promise.resolve({ ok: false, message: '敏感词检测服务未就绪，请稍后重试', reason: 'sdk-missing' });
    }
    try {
      var r = api.validate(String(value || ''), { scene: 'default', required: false });
      return Promise.resolve(r).then(function (res) {
        if (!res || typeof res.ok !== 'boolean') {
          return { ok: false, message: '敏感词检测失败，请稍后重试', reason: 'bad-result' };
        }
        return res;
      }).catch(function () {
        return { ok: false, message: '敏感词检测失败，请稍后重试', reason: 'throw' };
      });
    } catch (e) {
      return Promise.resolve({ ok: false, message: '敏感词检测失败，请稍后重试', reason: 'throw' });
    }
  }

  document.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('#codeBtn') : null;
    if (!btn) return;
    if (global[RELEASE_KEY]) { global[RELEASE_KEY] = 0; return; }   // 放行：本次已校验
    var inp = document.getElementById('codeIn');
    if (!inp || !String(inp.value || '').trim()) return;            // 空值交给游戏自己提示

    ev.preventDefault();
    ev.stopPropagation();
    if (busy) return;
    busy = true;
    btn.disabled = true;
    tip('正在检查…', '');
    validate(inp.value).then(function (res) {
      busy = false;
      btn.disabled = false;
      if (!res.ok) {
        // 只显示 SDK 给的 message，绝不回显命中词
        tip(res.message || '这段文字不能用，换一个试试', 'bad');
        return;
      }
      tip('', '');
      global[RELEASE_KEY] = 1;
      btn.click();
    });
  }, true);
})(window);
