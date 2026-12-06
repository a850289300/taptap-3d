/* 233/debug-233.js — 真机广告诊断面板（只打进 233 构建）
 * 233 App 里没有控制台，出问题时没法看 Ads.probe()。
 * 用法：在首页左上角「摆摊模拟器」标题上连点 5 下 → 弹出面板，点一下关闭。
 * 面板内容：Ads.probe()（state/support/last/log） + 最近一次原始回调。
 * 这个文件不参与任何玩法，也不需要联网。
 */
(function (global) {
  'use strict';
  if (!global.document) return;

  function panel(title, text) {
    var d = document.getElementById('dbg233');
    if (d) { d.parentNode.removeChild(d); }
    d = document.createElement('div');
    d.id = 'dbg233';
    d.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;bottom:8px;z-index:99999;' +
      'background:rgba(8,6,10,.92);color:#9fe08f;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;' +
      'padding:12px 14px;border-radius:10px;white-space:pre-wrap;overflow:auto;-webkit-overflow-scrolling:touch';
    d.textContent = title + '\n\n' + text + '\n\n（点一下关闭）';
    d.addEventListener('pointerdown', function (e) { e.preventDefault(); d.parentNode.removeChild(d); }, true);
    document.body.appendChild(d);
  }

  function dump() {
    var A = global.Ads;
    if (!A || !A.probe) { panel('Ads 诊断', 'window.Ads 不存在（适配层没加载）'); return; }
    var p = A.probe();
    var txt;
    try { txt = JSON.stringify(p, null, 1); } catch (e) { txt = String(p); }
    // 把最关键的几行提到最前，省得在手机上翻
    var head = [
      'state   = ' + p.state,
      'support = ' + p.support,
      'sdk     = ' + p.sdk + ' / rewardVideo=' + p.rewardVideo + ' / supportQuery=' + p.supportQuery,
      'last    = ' + (p.last ? JSON.stringify(p.last) : 'null'),
      'log     = ' + (p.log ? JSON.stringify(p.log) : 'null')
    ].join('\n');
    panel('Ads 诊断（连点标题打开）', head + '\n\n--- 完整 probe ---\n' + txt);
  }

  // 连点左上角区域（标题那块，220×90）5 下，700ms 内算连击。
  // 标题本身可能是 pointer-events:none，所以按坐标判定，不 depend 元素命中。
  var taps = 0, lastAt = 0;
  document.addEventListener('pointerdown', function (e) {
    if (e.clientX > 240 || e.clientY > 96) { return; }
    var now = Date.now();
    if (now - lastAt > 700) taps = 0;
    lastAt = now;
    taps++;
    if (taps >= 5) { taps = 0; dump(); }
  }, true);
})(window);
