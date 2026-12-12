/* src/ui.js */
/* ui.js — DOM 层：面板 / HUD / 输入 / 飘字。只读 Game 状态，不改判定。 */
(function (global) {
  'use strict';
  var G = global.Game, E = global.Env;
  var $ = function (id) { return document.getElementById(id); };
  var CUST_AVAS = [
    { name: '小林' },
    { name: '阿杰' },
    { name: '老陈' }
  ];
  var el = {};
  var lastWant = null, lastPhase = '', picking = false, lastSvcSig = '';
  /* 菜架重画：定义在后面的 mount 里，showPhase 也要能叫（以前只启动画一次，
     导致第 2 天解锁的菜永远不上架）。声明提到 IIFE 顶部，两处共享同一个函数。 */
  var paintShelf = null;

  function fmt(n) { return G.fmt(n); }

  /* ---- 生成素材图标（src/icons.js）：有图用图，没图退回 emoji ---- */
  var ICONS = global.ICONS || null;
  function dishIco(d, cls) {
    var src = ICONS && d && ICONS[d.id];
    if (src) return '<img class="d-ico' + (cls ? ' ' + cls : '') + '" src="' + src + '" alt="" draggable="false">';
    return '<span class="d-emoji">' + ((d && d.emoji) || '') + '</span>';
  }

  function wx(n) {
    n = Math.round(n);
    if (n >= 10000) return '¥' + (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + '万';
    return '¥' + n;
  }

  /* ---------------------------------------------------------------- 备菜台
     下锅前两步：从六格里挑出主料 → 砧板切三刀（指针来回走，踩绿区算利落）。
     状态全在 game.js（D.prep），这里只负责画和把点击转成调用：
     判定真伪、奖励大小都在 game，UI 不作主。
     主料小图用内联 SVG 平涂（不用 emoji）：画风 A 是色块 + 哑光，
     彩色 emoji 贴上去会像贴了一个平台图标。 */
  var prepKey = '', prepBusy = 0, prepErr = '';

  /* 限定菜备菜：四种手势各自的手感。
     面板就在砧板旁边，所以“在桘板上拆蟹 / 撬壳 / 撕膜”可以真的做成看得见的动作，
     而不是再把“点一下切一刀”换个文案。 */
  var limTouch = { t0: 0, x0: 0, moved: 0, down: 0, mode: '', lastAt: 0, timer: 0 };

  function limAct(ok, msg, col) {
    var j = G.prepLimit(!!ok);
    if (msg && (ok || !j)) float(msg, col || (ok ? '#8cf59a' : '#ffc07a'), 0.5, 0.44);
    try {
      var stNow = G.prepState && G.prepState();
      if (stNow) { paintPrep(stNow); prepKey = stNow.dish.id + '|' + stNow.step + '|' + stNow.act + '|' + stNow.prog + '|' + stNow.miss + '|' + (stNow.faults || 0); prepAnchor(); }
    } catch (e) {}
    return j;
  }

  function paintLimPrep(st) {
    var cfg = st.limCfg || {};
    var ttl = $('pbLimTtl'), num = $('pbLimStep'), bar = $('pbLimBar'), body = $('pbLimBody');
    if (!body) return;
    if (ttl) ttl.textContent = cfg.ttl || '收拾';
    if (num) num.textContent = Math.min(st.prog || 0, st.max || 1) + '/' + (st.max || 1);
    if (bar) bar.style.width = Math.round(100 * Math.min(st.prog || 0, st.max || 1) / Math.max(1, st.max || 1)) + '%';
    var g = st.limG || 'order';
    var sig = st.dish.id + '|' + g + '|' + (st.prog || 0) + '|' + (st.faults || 0) + '|' + (st.max || 0);
    if (body.getAttribute('data-sig') === sig) return;
    var baseKey = st.dish.id + '|' + g;
    if (body.getAttribute('data-base') === baseKey) {
      body.setAttribute('data-sig', sig);
      if (g === 'order') {
        var btns = body.querySelectorAll('.pb-ord-i');
        for (var oi = 0; oi < btns.length; oi++) {
          btns[oi].classList.toggle('done', oi < (st.prog || 0));
          btns[oi].classList.toggle('cur', oi === (st.prog || 0));
        }
      }
      return;
    }
    body.setAttribute('data-base', baseKey);
    body.setAttribute('data-sig', sig);
    var html = '';
    if (g === 'order') {
      /* 顺序步骤：原地切 class，不销毁重造节点，避免快速连点丢失 */
      html = '<div class="pb-ord">';
      (st.limSteps || []).forEach(function (s, i) {
        var cls = i < (st.prog || 0) ? ' done' : (i === (st.prog || 0) ? ' cur' : '');
        html += '<button type="button" class="pb-ord-i' + cls + '" data-i="' + i + '">' + s + '</button>';
      });
      html += '</div>';
    } else if (g === 'hold') {
      html = '<button type="button" class="pb-pad hold" id="pbPad" style="--hold:' + (cfg.ms || 700) + 'ms">' +
        '<span class="pad-emoji">' + (cfg.pad || '🦪') + '</span><span class="pad-txt">按住撬开</span><i class="pad-ring"></i></button>';
    } else if (g === 'swipe') {
      html = '<div class="pb-pad swipe" id="pbPad">' +
        '<span class="pad-emoji">' + (cfg.pad || '🧠') + '</span><span class="pad-txt">左右划开膜</span><i class="pad-film"></i></div>';
    } else {
      html = '<button type="button" class="pb-pad rapid" id="pbPad">' +
        '<span class="pad-emoji">' + (cfg.pad || '🌽') + '</span><span class="pad-txt">连点</span></button>';
    }
    body.innerHTML = html;
  }

  function bindLimPrep() {
    var body = $('pbLimBody');
    if (!body) return;
    function clearHoldTimer() {
      if (limTouch.timer) { clearTimeout(limTouch.timer); limTouch.timer = 0; }
    }
    function finishHold(auto) {
      clearHoldTimer();
      var st = G.prepState && G.prepState();
      var pad = $('pbPad');
      if (pad) pad.classList.remove('on');
      var wasDown = limTouch.down && limTouch.mode === 'hold';
      limTouch.down = 0; limTouch.mode = '';
      try { if (wasDown && global.World && World.prepHold) World.prepHold(false); } catch (e2) {}
      if (!wasDown || !st || !st.limCfg || st.limG !== 'hold') return;
      var need = (st.limCfg && st.limCfg.ms) || 700;
      var held = Date.now() - limTouch.t0;
      if (auto || held >= need * 0.90) limAct(true, '壳开了');
      else if (held > 80) { limAct(false); float('松早了 · 壳还连着', '#ffb0a0', 0.6, 0.44); }
    }
    /* 顺序类 / 连点 / 长按 / 左右划：统一把 move/up 绑到 window，避免滑出小框断触 */
    body.addEventListener('pointerdown', function (e) {
      var st = G.prepState && G.prepState();
      if (!st || !st.limCfg) return;
      var ord = e.target.closest && e.target.closest('.pb-ord-i');
      if (ord) {
        e.preventDefault();
        var i = parseInt(ord.getAttribute('data-i'), 10) || 0;
        if (i === (st.prog || 0)) {
          limAct(true, (st.limSteps && st.limSteps[i]) || '拆下一块');
        } else {
          limAct(false);
          var nxt = (st.limSteps && st.limSteps[Math.min(st.prog || 0, (st.limSteps || []).length - 1)]) || '掰钳';
          float('顺序不对 · 先' + nxt, '#ffb0a0', 0.6, 0.44);
        }
        return;
      }
      var pad = e.target.closest && e.target.closest('.pb-pad');
      if (!pad) return;
      var g = st.limG;
      if (g === 'rapid') {
        e.preventDefault();
        limAct(true);
        pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
      } else if (g === 'hold') {
        e.preventDefault();
        clearHoldTimer();
        limTouch.t0 = Date.now(); limTouch.down = 1; limTouch.mode = 'hold';
        pad.classList.add('on');
        var need = (st.limCfg && st.limCfg.ms) || 700;
        limTouch.timer = setTimeout(function () {
          if (limTouch.down && limTouch.mode === 'hold') finishHold(true);
        }, need);
        try { if (global.World && World.prepHold) World.prepHold(true); } catch (e2) {}
      } else if (g === 'swipe') {
        e.preventDefault();
        limTouch.x0 = e.clientX; limTouch.moved = 0; limTouch.down = 1; limTouch.mode = 'swipe';
        pad.classList.add('on');
      }
    });
    window.addEventListener('pointermove', function (e) {
      if (!limTouch.down || limTouch.mode !== 'swipe') return;
      var st = G.prepState && G.prepState();
      if (!st || !st.limCfg || st.limG !== 'swipe') { limTouch.down = 0; limTouch.mode = ''; return; }
      var px = Math.min(34, (st.limCfg && st.limCfg.px) || 34);
      var dx = Math.abs(e.clientX - limTouch.x0);
      var now = Date.now();
      if (dx >= px && (now - (limTouch.lastAt || 0)) >= 170) {
        limTouch.x0 = e.clientX;
        limTouch.lastAt = now;
        limTouch.moved = 1;
        limAct(true, (st.limCfg && st.limCfg.stepMsg) || '撕下一片膜');
      }
    });
    function releaseAll() {
      if (!limTouch.down) return;
      if (limTouch.mode === 'hold') { finishHold(false); return; }
      limTouch.down = 0; limTouch.mode = '';
      var pad = $('pbPad');
      if (pad) pad.classList.remove('on');
    }
    window.addEventListener('pointerup', releaseAll);
    window.addEventListener('pointercancel', releaseAll);
  }

  function matIco(k) {
    var m = (G.MATS && G.MATS[k]) || { c1: '#dcd4c4', c2: '#a99f8e' };
    var a = m.c1, b = m.c2;
    var s = '<svg viewBox="0 0 32 32" aria-hidden="true">';
    if (k === 'rice') {
      s += '<path d="M5 15h22c0 6.6-4.9 11-11 11S5 21.6 5 15z" fill="' + a + '"/>' +
        '<path d="M5 15h22c0 2.1-1 3.5-2.7 4.3H7.7C6 18.5 5 17.1 5 15z" fill="' + b + '"/>' +
        '<circle cx="10" cy="12.4" r="1.6" fill="' + b + '"/><circle cx="16" cy="11" r="1.9" fill="' + a + '"/>' +
        '<circle cx="22" cy="12.4" r="1.5" fill="' + b + '"/>';
    } else if (k === 'coldnoodle') {
      s += '<rect x="4" y="7" width="24" height="18" rx="3.5" fill="' + a + '"/>' +
        '<path d="M5 12h22M5 17h22M5 21h22" stroke="' + b + '" stroke-width="1.2" opacity=".45"/>' +
        '<ellipse cx="16" cy="16" rx="6.5" ry="4.5" fill="#f6d155" opacity=".92"/>' +
        '<circle cx="15.5" cy="15.5" r="2.6" fill="#f39c12"/>' +
        '<circle cx="21" cy="12.5" r="1.2" fill="#4faa4a"/><circle cx="11" cy="19.5" r="1.2" fill="#4faa4a"/>';
    } else if (k === 'noodle') {
      s += '<path d="M4 21c4-7 8-5 12-9s8 0 12-4" stroke="' + a + '" stroke-width="6" fill="none" stroke-linecap="round"/>' +
        '<path d="M4 21c4-7 8-5 12-9s8 0 12-4" stroke="' + b + '" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".5"/>';
    } else if (k === 'chowmein') {
      for (var i1 = 0; i1 < 4; i1++) {
        s += '<path d="M5 ' + (11 + i1 * 3.6) + 'q6 -3.2 11 0t11 0" stroke="' + (i1 % 2 ? b : a) +
          '" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
      }
    } else if (k === 'stinky') {
      s += '<rect x="6" y="9" width="9" height="9" rx="2" fill="' + a + '"/>' +
        '<rect x="17" y="9" width="9" height="9" rx="2" fill="' + b + '"/>' +
        '<rect x="11" y="19" width="9" height="8" rx="2" fill="' + b + '"/>';
    } else if (k === 'bean') {
      s += '<path d="M9 27C6 19 10 9 16 6" stroke="' + a + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<path d="M18 27c2-8 6-14 9-17" stroke="' + b + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<circle cx="12" cy="16" r="1.3" fill="' + b + '"/><circle cx="22" cy="17" r="1.3" fill="' + a + '"/>';
    } else if (k === 'hotsour') {
      for (var i2 = 0; i2 < 5; i2++) {
        s += '<path d="M' + (9 + i2) + ' 6v21" stroke="' + (i2 % 2 ? b : a) + '" stroke-width="1.7" stroke-linecap="round"/>';
      }
      s += '<rect x="7.5" y="4" width="12" height="3" rx="1.5" fill="' + b + '"/>';
    } else if (k === 'squid') {
      s += '<path d="M10 6h12l-2 11a4 4 0 0 1-8 0z" fill="' + a + '"/>' +
        '<path d="M11.5 19q1.5 4 3.5 3t3.5 3" stroke="' + b + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        '<path d="M20.5 19q1 4 3.5 4" stroke="' + b + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
    } else if (k === 'tofu') {
      s += '<path d="M5 12l11-5 11 5v9l-11 5-11-5z" fill="' + a + '"/>' +
        '<path d="M5 12l11 5 11-5" stroke="' + b + '" stroke-width="1.6" fill="none"/>' +
        '<path d="M16 17v9" stroke="' + b + '" stroke-width="1.6"/>';
    } else if (k === 'chicken') {
      s += '<circle cx="20" cy="12" r="7" fill="' + a + '"/>' +
        '<path d="M15 17l-8 9" stroke="' + a + '" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="7.5" cy="25.5" r="3.2" fill="' + b + '"/>';
    } else if (k === 'scallop') {
      s += '<path d="M16 27C8 24 5 16 8 8l8 6 8-6c3 8 0 16-8 19z" fill="' + a + '"/>' +
        '<path d="M16 26V14M11.5 24l3-9M20.5 24l-3-9" stroke="' + b + '" stroke-width="1.3" opacity=".65"/>';
    } else if (k === 'beef') {
      s += '<path d="M6 9h13a5 5 0 0 1 0 10H6z" fill="' + a + '"/>' +
        '<path d="M9 20h13a4 4 0 0 1 0 8H9z" fill="' + b + '"/>';
    } else {
      s += '<circle cx="16" cy="16" r="10" fill="' + a + '"/>';
    }
    return s + '</svg>';
  }

  /* 备菜气泡：固定贴左下（火候拉杆右边、锅沿左边）
     历史：① 最早按砧板投影贴到板上，结果把刚切的段盖住；
     ② 短屏改贴右侧——右侧是「💰 收」钱袋的位置，扫码实测被钱袋盖住；
     ③ 现在统一贴左下：不让钱袋、火候拉杆、砧板（中偏右）、刷锅键任何一个跟它重叠。*/
  function prepAnchor() {
    var el = $('prepBub');
    if (!el) return;
    var vh = global.innerHeight || 600;
    var h = el.offsetHeight || 0;
    if (el.classList.contains('side') !== true) el.classList.add('side');
    var scale = 1;
    if (h > 0 && h > vh - 16) scale = Math.max(0.58, (vh - 16) / h);
    var drawH = h * scale;
    var topPx = vh - drawH - 14;
    el.style.left = '92px';
    el.style.right = 'auto';
    /* 无论哪种锚点，都不允许超出屏幕（下锅按钮必须在可点区域）
       注意：top 是相对定位父层的（不是视口），所以要先把“想要的视口位置”
       换算成父层坐标，否则短屏上会整体偏移、把按钮顶到屏幕外。 */
    var want = Math.max(8, Math.min(topPx, vh - drawH - 8));
    /* 底部菜架：只有它真的可见时才避让（备菜阶段 dock 整块淡出，盒子还在，
       以前照样避让 → 气泡被顶到板子上，把刚拆下的蟹钳盖住了）。 */
    var shEl = $('shelf');
    if (shEl) {
      var shTop = shEl.getBoundingClientRect().top;
      var dock = document.querySelector('.serve-dock');
      var dockVis = dock ? +getComputedStyle(dock).opacity > 0.05 : true;
      if (dockVis && shTop > 40) want = Math.min(want, shTop - drawH - 8);
    }
    want = Math.max(8, want);
    var par = el.offsetParent;
    var pTop = par ? par.getBoundingClientRect().top : 0;
    var pH = par ? par.clientHeight : vh;
    var rel = Math.max(0, Math.min(want - pTop, Math.max(0, pH - drawH)));
    el.style.zIndex = '10065';
    el.style.top = Math.round(rel) + 'px';
    el.style.transformOrigin = '0 0';
    el.style.transform = 'translate(0,0)' +
      (scale < 1 ? ' scale(' + scale.toFixed(3) + ')' : '');
  }

  function paintPrep(st) {
    var pick = $('pbPick'), cut = $('pbCut');
    if (!pick || !cut) return;
    $('pbDish').textContent = st.dish.name;
    if (st.step === 'pick') {
      cut.classList.add('hide');
      pick.classList.remove('hide');
      var tip = $('pbTip'), grid = $('pbGrid');
      var sayHint = st.miss >= 2;
      if (tip) {
        tip.textContent = sayHint ? ('要「' + st.matName + '」') : '挑主料';
        tip.style.color = sayHint ? '#ffd24a' : '';
      }
      grid.innerHTML = '';
      var hintMe = sayHint ? st.mat : '';   // 错两次就直接指路，不让新手在食材盘里卡住
      st.pool.forEach(function (k) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'pb-mat' + (k === hintMe ? ' hint' : '');
        b.setAttribute('data-mat', k);
        var col = (G.MATS[k] && G.MATS[k].c1) || '#dcd4c4';
        b.style.background = col + '22';     // 用主料本色做低透底，一眼分开
        b.innerHTML = matIco(k) + '<span>' + ((G.MATS[k] && G.MATS[k].name) || k) + '</span>';
        grid.appendChild(b);
      });
    } else {
      pick.classList.add('hide');
      cut.classList.remove('hide');
      var prog = st.prog || 0, spec = st.spec || 4, max = st.max || 8, act = st.act || 'cut';
      /* 专属手势菜（限定菜 + 部分常驻菜）：使用对应手势面板（顺序/连点/长按/划开） */
      var hasGesture = !!st.limCfg;
      var limBox = $('pbLim'), dotsEl = $('pbDots');
      if (limBox) limBox.classList.toggle('hide', !hasGesture);
      if (dotsEl) dotsEl.classList.toggle('hide', hasGesture);
      if (hasGesture) {
        paintLimPrep(st);
        var okL = $('btnPrepOk');
        if (okL) okL.textContent = prog >= spec ? '下锅 ✓' : '下锅';
        var hintL = $('pbHint');
        if (hintL) {
          var gL = st.limG;
          var nx = (st.limSteps && st.limSteps[Math.min(prog, (st.limSteps || []).length - 1)]) || '';
          hintL.textContent = prog >= spec ? '已到位 · 下锅'
            : gL === 'order' ? ('按顺序来 · 下一步：' + nx)
              : gL === 'rapid' ? '连点别停 · 手顺更到位'
                : gL === 'hold' ? '按住不放 · 松早了壳没开'
                  : '左右划开 · 顺手划匀';
        }
        return;
      }
      /* 进度用点表示：亮的=已做到，金圈那颗是这单的规格位（cut 是段，egg/peel 是动作几下） */
      var dots = '';
      for (var i = 0; i < max; i++) {
        dots += '<i class="pb-dot' + (i < prog ? ' on' : '') + (i === spec - 1 ? ' spec' : '') + '"></i>';
      }
      $('pbDots').innerHTML = dots;
      var okBtn = $('btnPrepOk');
      okBtn.textContent = prog >= spec ? '下锅 ✓' : '下锅';
      var hint = $('pbHint');
      if (hint) {
        /* 提示语跟着「这道菜的真实做法」走：切段/切块/切丁/切条、磕蛋/打散、过水/沥水、抹膜/开壳 */
        var tp = st.tap;
        var word = (tp && tp.length) ? tp[Math.min(prog, tp.length - 1)] : '切';
        if (prog < spec) {
          hint.textContent = '点板子：' + word;
        } else if (act === 'cut' && prog < (st.max || 8)) {
          /* 切类过了规格还能继续切碎（只影响评分），得说一声，不然玩家以为按钮死了 */
          hint.textContent = '已合规格 · 还能切碎';
        } else {
          hint.textContent = '已到位 · 下锅';
        }
      }
    }
  }

  var _pwTick = 0;
  function prepWatch() {
    _pwTick++;
    /* 每一帧都要能活下来：之前 rAF 是在末尾重新注册的，paintPrep 里任何一步报错
       都会把这整条监听永久弄死（症状：拆了蟹但气泡一直停在 0/4）。 */
    try {
      var st = (G.prepState && G.prepState()) || null;
      var el = $('prepBub');
      if (el) {
        if (!st) {
          if (prepKey) { el.classList.add('hide'); prepKey = ''; }
        } else {
          el.classList.remove('hide');
          var k = st.dish.id + '|' + st.step + '|' + st.act + '|' + st.prog + '|' + st.miss + '|' + (st.faults || 0);
          if (k !== prepKey) { paintPrep(st); prepKey = k; }
          /* 先画再定位：气泡高度会随步骤变（挑料/拆蟹/撬蚝不一样高），
             先定位会拿着上一帧的高度算，短屏上就把“下锅”顶出屏幕。 */
          prepAnchor();
        }
      }
    } catch (e) { prepErr = e && e.message || String(e); }
    requestAnimationFrame(prepWatch);
  }

  function chopOnce() {
    var st = G.prepState && G.prepState();
    /* 限定菜：板子上的点击不是“切一刀” —— 连点类（玉米）直接算一下，其他只给提示，
       因为拆蟹/撬壳/撕膜靠的是顺序、按住、划开，统一成“点一下”就抹平了四种手感 */
    if (st && st.limCfg) {
      if (st.limG === 'rapid') { limAct(true); return; }
      float(st.limG === 'hold' ? '按住下面的板子蓄力'
        : st.limG === 'swipe' ? '在下面左右划开处理'
          : '按顺序点下面的步骤', '#ffdf9a', 0.7, 0.44);
      return;
    }
    var act = st && st.act || 'cut';
    var j = G.prepCut();
    /* 每一下都要能“看见结果”：切类报段数（切成 4 段 / 正合规格 4 段），
       蛋/过水/收拾报阶段词，不然刀落下去只有 3D 在变，手指反馈是空的 */
    var st2 = (G.prepState && G.prepState()) || st;
    var n2 = st2 ? st2.prog : 0, sp2 = st2 ? st2.spec : 0;
    if (j === 'spec') {
      float(act === 'cut' ? ('正合规格 · ' + n2 + ' 段')
        : (act === 'egg' ? '冷面卷好了 · 可下锅' : (act === 'rinse' ? '过好水了' : '收拾干净了')), '#8cf59a', 0.5, 0.44);
    } else if (j === 'max') {
      float(act === 'cut' ? ('切到头了 · ' + n2 + ' 段') : '已经到位了', '#ffc07a', 0.5, 0.44);
    } else if (j === 'near' && act === 'cut') {
      float('切成 ' + n2 + ' 段' + (n2 > sp2 ? ' · 有点碎' : ' · 再切一刀'), '#ffdf9a', 0.5, 0.44);
    } else if (j === 'near' && act === 'egg') {
      float('蛋液摊匀了 · 再刷酱', '#ffdf9a', 0.5, 0.44);
    } else if (j === 'near' && act === 'rinse') {
      float('泡开了 · 再沥水', '#ffdf9a', 0.5, 0.44);
    } else if (j === 'cut' || j === 'near') {
      float('切成 ' + n2 + ' 段', '#ffe6bd', 0.5, 0.44);
    } else if (j === 'off' && act === 'cut') {
      float('切成 ' + n2 + ' 段', '#ffe6bd', 0.5, 0.44);
    }
    return j;
  }

  function bindPrep() {
    var grid = $('pbGrid');
    if (!grid) return;
    /* 点砧板 = 处理一下（不用再找按钮）。只认 3D 画布上的点击，气泡/其他按钮不算。
       抹膜/开壳也是点：全作品的备菜手势统一是“点一下”，不单独给某一道菜加精细操作。 */
    document.addEventListener('pointerdown', function (e) {
      var pst = G.prepState && G.prepState();
      if (!pst || pst.step !== 'work') return;
      var t = e.target;
      if (t && t.closest && (t.closest('#prepBub') || t.closest('button') || t.closest('.screen'))) return;
      if (!global.World || !World.prepHit || !World.prepHit(e.clientX, e.clientY)) return;
      if (pst.limCfg && pst.limG === 'swipe') {
        e.preventDefault();
        limTouch.x0 = e.clientX; limTouch.moved = 0; limTouch.down = 1; limTouch.mode = 'swipe';
        return;
      }
      if (prepBusy) return;
      prepBusy = 1; setTimeout(function () { prepBusy = 0; }, 45);   // 45ms:够挡手抖双击，不挡连点
      chopOnce();
    }, true);
    grid.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.pb-mat') : null;
      if (!b) return;
      var k = b.getAttribute('data-mat');
      var ok = G.prepPick(k);
      if (!ok) {
        b.classList.remove('bad');
        void b.offsetWidth;
        b.classList.add('bad');
        float('这单不是' + ((G.MATS[k] && G.MATS[k].name) || ''), '#ffc07a', 0.5, 0.5);
        try { SFX.sfx('tossMiss'); } catch (e2) {}
      } else {
        try {
          var stP = G.prepState && G.prepState();
          if (stP) { paintPrep(stP); prepKey = stP.dish.id + '|' + stP.step + '|' + stP.act + '|' + stP.prog + '|' + stP.miss + '|' + (stP.faults || 0); prepAnchor(); }
        } catch (e3) {}
      }
    });
    var chop = $('btnChop');
    if (chop) chop.addEventListener('click', function () {
      if (prepBusy) return;
      prepBusy = 1; setTimeout(function () { prepBusy = 0; }, 70);
      chopOnce();
    });
    var okBtn = $('btnPrepOk');
    if (okBtn) okBtn.addEventListener('click', function () { G.prepFinish(); });
    bindLimPrep();
    var x1 = $('prepX'), x2 = $('prepX2');
    if (x1) x1.addEventListener('click', function () { G.prepCancel(); });
    if (x2) x2.addEventListener('click', function () { G.prepCancel(); });
    requestAnimationFrame(prepWatch);
  }

  /* ---------------------------------------------------------------- 飘字 / 金币 */
  var floatSlot = 0;
  /* ---- 浮字分区 ----
     旧版所有浮字都往屏幕上半区堆（事件 0.30 / 点单 0.36 / 连击 0.34 / 催促 0.40），
     叠在一起时后弹的把先弹的盖住，而且会跟顶部教程条撞。
     现在固定四条带，各类信息只在自己的带里排队，且排队方向改为“向下”，
     不会再往上溢出到别类的区。 */
  var LANE = { event: 0.185, combo: 0.315, order: 0.435, wok: 0.62 };
  /* 一次性横幅通知：存档丢失这类“必须让玩家看见、又不能被教程浮字冲掉”的消息 */
  var noticeEl = null, noticeT = 0;
  function notice(txt, color, ms) {
    try {
      if (!noticeEl) {
        noticeEl = document.createElement('div');
        noticeEl.id = 'noticeBar';
        document.body.appendChild(noticeEl);
      }
      noticeEl.textContent = txt;
      noticeEl.style.cssText = 'position:fixed;left:50%;top:calc(8px + var(--safe-t));transform:translateX(-50%);' +
        'max-width:86vw;padding:8px 14px;border-radius:12px;font-size:12.5px;line-height:1.4;text-align:center;' +
        'background:rgba(22,14,10,.94);color:' + (color || '#ffd9a0') + ';border:1px solid rgba(255,190,120,.35);' +
        'box-shadow:0 6px 18px rgba(0,0,0,.45);z-index:10070;pointer-events:none;transition:opacity .35s';
      noticeEl.style.opacity = '1';
      clearTimeout(noticeT);
      noticeT = setTimeout(function () { if (noticeEl) noticeEl.style.opacity = '0'; }, ms || 6000);
    } catch (e) {}
  }

  function float(txt, color, xp, yp) {
    var d = document.createElement('div');
    var slot = floatSlot;
    floatSlot = (floatSlot + 1) % 5;
    d.className = 'float';
    d.style.color = color || '#fff';
    d.style.left = ((xp == null ? 0.5 : xp) * 100) + '%';
    /* 排队向下：旧版是 `- slot*26px` 向上叠，第 5 条会爬到教程条上 */
    d.style.top = 'calc(' + ((yp == null ? 0.5 : yp) * 100) + '% + ' + (slot * 25) + 'px)';
    d.textContent = txt;
    /* 整齐的深底 + 同色描边：夜市画面本身很亮很杂（棚布橙、街面湿反光），
       淡色浮字贴上去就直接消失了。这里保证任何背景上都能读。 */
    d.style.background = 'rgba(22,14,10,.92)';
    d.style.boxShadow = '0 2px 10px rgba(0,0,0,.45)';
    d.style.textShadow = '0 1px 3px rgba(0,0,0,.6)';
    $('floats').appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1050);
  }

  /* 台面现金堆：钱不自动进兜，压在桌上，玩家点一下一起收（爽点保留，但不必每道菜都点） */
  var cashBox = null, cashSum = 0;
  function cashPile(amount) {
    cashSum += (amount || 0);
    if (!cashSum) return;
    /* 真的往桌上落钞票：金额决定落几张。右下胶囊只做“可点的提示”，
       以前没它也就只有它，桌上空空的，根本看不到钱。 */
    try { if (global.World && World.cashNote) World.cashNote(amount || 0); } catch (e) {}
    if (!cashBox) {
      cashBox = document.createElement('div');
      cashBox.id = 'cashPile';
      /* 位位：右下但绕开两样东西——收摊钮（56px）与它上面那排撕料小罐（葱/辣/蛋）。
         以前 `right:14px;bottom:120px` 正好压在辣/蛋上（真机截图可见）。 */
      cashBox.style.cssText = 'position:absolute;right:96px;bottom:74px;z-index:10060;' +
        'pointer-events:auto;' +
        'display:flex;align-items:center;gap:6px;padding:9px 14px;border-radius:999px;' +
        'background:linear-gradient(180deg,#2a1c14,#1a1109);border:2px solid #f3c458;' +
        'color:#ffd86b;font-weight:900;font-size:16px;box-shadow:0 6px 18px rgba(0,0,0,.45);' +
        'cursor:pointer;user-select:none;transform:scale(.9);transition:transform .12s ease-out';
      cashBox.addEventListener('pointerdown', function (e) {
        e.stopPropagation(); e.preventDefault();
        collectCash();
      }, { passive: false });
      var host = document.getElementById('scServe') || document.body;
      host.appendChild(cashBox);
      // 首次有钞票压在桌上：明说“钱不会自己进兜”（这是白丢钱的头号坑）
      tipOnce('cash', '钱不会自己进兜 · 点右下角 💰，或空锅时点一下台面收进来', '#cashPile');
    }
    cashBox.textContent = '💰 收 ' + wx(cashSum);
    cashBox.style.transform = 'scale(1.06)';
    setTimeout(function () { if (cashBox) cashBox.style.transform = 'scale(1)'; }, 130);
  }
  function collectCash() {
    if (!cashSum) return;
    var total = cashSum;
    cashSum = 0;
    if (cashBox && cashBox.parentNode) cashBox.parentNode.removeChild(cashBox);
    cashBox = null;
    try { if (global.World && World.cashSweep) World.cashSweep(); } catch (e) {}
    bills(6, total);
    float('+' + wx(total) + ' 收进兜里', '#ffd86b', 0.5, 0.42);
    try { SFX.sfx('cashier', total); } catch (e) {}
    /* 摊主配音全关：到账播报也去掉（用户要“店主人声全不要”，保留现金音效与飘字） */
    try { if (G && G.haptic) G.haptic(12); } catch (e) {}
  }
  /* 钞票飞进兜里（不是铜钱：一单几十上百，扯铜钱不搭） */
  function bills(n, total) {
    var pill = document.querySelector('.money-pill');
    var r = pill ? pill.getBoundingClientRect() : { left: innerWidth - 120, top: 30 };
    for (var i = 0; i < (n || 5); i++) {
      var d = document.createElement('div');
      d.textContent = '💵';
      d.style.cssText = 'position:fixed;z-index:9999;pointer-events:none;font-size:24px;' +
        'left:' + (60 + Math.random() * 40) + 'vw;top:' + (62 + Math.random() * 8) + 'vh;' +
        'opacity:0;transition:transform .62s cubic-bezier(.2,.8,.3,1),opacity .3s ease-out';
      document.body.appendChild(d);
      (function (d, i) {
        requestAnimationFrame(function () {
          d.style.opacity = '1';
          d.style.transform = 'translate(' + (r.left - innerWidth * 0.7 + 30) + 'px,' + (r.top - innerHeight * 0.62) + 'px) scale(.5) rotate(' + (i % 2 ? -18 : 14) + 'deg)';
        });
        setTimeout(function () { d.style.opacity = '0'; }, 520 + i * 20);
        setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 900);
      })(d, i);
    }
  }

  /* 被查没收的实物演出：桌上的钱被当场抱走。
     旧版被查只扣数字（结算页一行 −¥2400），手感上“什么都没发生”——
     这是全局最重的负面事件，必须看得见。 */
  function seize(amount) {
    var amt = Math.max(0, Math.round(amount || 0));
    var off = document.body.classList.contains('fx-off');
    var src = cashBox && cashBox.getBoundingClientRect
      ? cashBox.getBoundingClientRect()
      : { left: innerWidth * 0.5, top: innerHeight * 0.62, width: 120, height: 40 };
    // 桌上的钞票被当场抱走（往街面方向飞），不是凭空消失
    try { if (global.World && World.cashSeize) World.cashSeize(); } catch (e) {}
    clearCash();
    shake(0.26);
    if (!off) {
      for (var i = 0; i < 9; i++) {
        var d = document.createElement('div');
        d.textContent = '💵';
        d.style.cssText = 'position:fixed;z-index:9999;pointer-events:none;font-size:26px;' +
          'left:' + (src.left + src.width * 0.5) + 'px;top:' + (src.top + src.height * 0.5) + 'px;' +
          'opacity:0;transition:transform .78s cubic-bezier(.3,.1,.2,1),opacity .5s ease-out .3s';
        document.body.appendChild(d);
        (function (d, i) {
          requestAnimationFrame(function () {
            d.style.opacity = '1';
            // 往左下“被拖出画面”的方向飞，不是飞进兜里
            d.style.transform = 'translate(' + (-140 - Math.random() * 120) + 'px,' + (90 + Math.random() * 130) + 'px) scale(.7) rotate(' + (-25 - i * 6) + 'deg)';
          });
          setTimeout(function () { d.style.opacity = '0'; }, 320);
          setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1100);
        })(d, i);
      }
    }
    if (amt > 0) {
      float('🚨 被查 没收 ' + wx(amt), '#ff6a4a', 0.44, 0.30);
      try { SFX.sfx('lose'); } catch (e) {}
    }
  }

  function clearCash() {
    cashSum = 0;
    if (cashBox && cashBox.parentNode) cashBox.parentNode.removeChild(cashBox);
    cashBox = null;
    try { if (global.World && World.cashClear) World.cashClear(); } catch (e) {}
  }

  /* 数字滚动：可重复调用，后一次自动接管前一次 */
  function countTo(node, from, to, ms) {
    if (!node) return;
    if (node._countRaf) { cancelAnimationFrame(node._countRaf); node._countRaf = 0; }
    var dur = ms == null ? 300 : ms;
    var a = +from || 0, b = +to || 0;
    if (dur <= 0 || a === b) { node.textContent = wx(b); return; }
    // 起点用第一帧的 rAF 时间戳，不用 performance.now：两者在不同环境下
    // 可能不同源（后台标签、时钟被改、帧循环被打断），混用会把进度算成天文数字
    var t0 = 0;
    function step(now) {
      if (!t0) t0 = now;
      var p = (now - t0) / dur;
      // 夹紧到 0~1：进度为负会让缓动函数指数级放大
      p = p < 0 ? 0 : p > 1 ? 1 : p;
      var e = 1 - Math.pow(1 - p, 3);
      node.textContent = wx(a + (b - a) * e);
      if (p < 1) node._countRaf = requestAnimationFrame(step);
      else node._countRaf = 0;
    }
    node._countRaf = requestAnimationFrame(step);
  }

  /* 出锅评价：大字评级 + 星芒。挂在 #floats（和 +¥ 飘字同一容器），
     用与 .float 同机制的 CSS 动画，避免 fixed 被 transform 祖先俘获。 */
  function burst(txt, color, stars, sub) {
    var col = color || '#ffd86b';
    var n = document.createElement('div');
    n.className = 'plate-burst on';
    n.style.color = col;
    var main = document.createElement('div');
    main.className = 'pb-main';
    main.textContent = txt;
    n.appendChild(main);
    if (stars) {
      var st = document.createElement('div');
      st.className = 'pb-stars';
      st.textContent = new Array(stars + 1).join('★');
      n.appendChild(st);
    }
    if (sub) {
      var sb = document.createElement('div');
      sb.className = 'pb-sub';
      sb.textContent = sub;
      n.appendChild(sb);
    }
    var host = document.getElementById('scServe');
    if (host && !host.classList.contains('hide')) { n.style.position = 'absolute'; n.style.zIndex = '9999'; }
    (host && !host.classList.contains('hide') ? host : document.body).appendChild(n);
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 900);

    var off = document.body.classList.contains('fx-off');
    if (stars >= 4 && !off) {
      var count = stars >= 5 ? 7 : 4;
      for (var i = 0; i < count; i++) {
        (function (i) {
          var sp = document.createElement('div');
          sp.className = 'pstar';
          sp.textContent = '★';
          sp.style.color = col;
          var a2 = (Math.PI * 2 * i) / count - Math.PI / 2;
          sp.style.setProperty('--sx', Math.cos(a2) * (95 + Math.random() * 55) + 'px');
          sp.style.setProperty('--sy', Math.sin(a2) * (75 + Math.random() * 45) + 'px');
          sp.style.animationDelay = (i * 24) + 'ms';
          (host && !host.classList.contains('hide') ? host : document.body).appendChild(sp);
          setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 1000);
        })(i);
      }
    }
  }

  /* ---------------------------------------------------------------- 连击阶梓
     这个游戏的大部分正反馈都是“这锅做得好”，而连击是唯一能把一晚上串成
     一条上升曲线的东西。以前连击只是个数字（连击 ×1.48），玩家感觉不到自己在起飞。
     现在 3 / 6 / 10 / 15 四个阶梓各给一发：徽章弹一下 + 屏幕黄边扫一下 + 浮字 + 音效升调。 */
  var COMBO_TIER = [3, 6, 10, 15];
  function comboBoom(n) {
    var lv = 0;
    for (var i = 0; i < COMBO_TIER.length; i++) if (n >= COMBO_TIER[i]) lv = i + 1;
    if (!lv) return;
    var off = document.body.classList.contains('fx-off');
    var pill = $('comboPill');
    if (pill && !off) {
      pill.classList.remove('boom', 'boom2', 'boom3');
      void pill.offsetWidth;
      pill.classList.add('boom');
      if (lv >= 2) pill.classList.add('boom2');
      if (lv >= 3) pill.classList.add('boom3');
      /* 弹完归还颜色：不然阶梓颜色会一直挂在徽章上，连击回落了看起来还是火爆 */
      clearTimeout(pill._boomT);
      pill._boomT = setTimeout(function () { pill.classList.remove('boom', 'boom2', 'boom3'); }, 900);
    }
    try { SFX.sfx('combo', lv); } catch (e) {}
    if (off) return;
    var host = document.getElementById('scServe');
    if (!host || host.classList.contains('hide')) host = document.body;
    var glow = document.createElement('div');
    glow.className = 'combo-glow' + (lv >= 3 ? ' big' : '');
    glow.style.zIndex = '9997';
    host.appendChild(glow);
    setTimeout(function () { if (glow.parentNode) glow.parentNode.removeChild(glow); }, 700);
    var words = ['', '手感来了', '手速开了！', '灶王爷附体！', '无人能挡！！'];
    float('连击 ×' + n + ' · ' + words[lv], lv >= 3 ? '#ffd86b' : '#ffe0a8', 0.5, LANE.combo);
  }

  /* 升级成功的弹卡：1.6s 自己走，不拦操作。
     内容就是“刚才那个钱换到了什么”——数字前后对比是这类经营游戏最强的正反馈。 */
  function upFx(o) {
    var host = document.getElementById('upFx');
    if (!host) {
      host = document.createElement('div');
      host.id = 'upFx'; host.className = 'up-fx';
      document.body.appendChild(host);
    }
    var lvTxt = o.lv ? ('Lv ' + (o.lv - 1) + ' → <b>' + o.lv + '</b>' + (o.max ? ' / ' + o.max : '')) : '';
    var rows = (o.lines || []).map(function (l) {
      return '<div class="uf-row"><span>' + l.label + '</span>' +
        '<em>' + l.from + '</em><i>→</i><b class="' + (l.up ? 'up' : 'dn') + '">' + l.to + '</b></div>';
    }).join('');
    host.innerHTML = '<div class="uf-card">' +
      '<div class="uf-head"><span class="uf-ico">' + (o.icon || '🛠') + '</span>' +
      '<div><div class="uf-name">' + (o.name || '') + ' <small>' + (o.tier || '') + '</small></div>' +
      '<div class="uf-lv">' + lvTxt + '</div></div></div>' +
      (rows ? '<div class="uf-rows">' + rows + '</div>' : '') +
      '</div>';
    host.classList.remove('on');
    void host.offsetWidth;
    host.classList.add('on');
    clearTimeout(host._t);
    host._t = setTimeout(function () { host.classList.remove('on'); }, 1700);
    try { SFX.sfx('combo', 2); } catch (e) {}
  }

  function coins(n) {
    var box = $('floats');
    var pill = document.querySelector('.money-pill');
    var r = pill ? pill.getBoundingClientRect() : { left: innerWidth * 0.5, top: 40 };
    for (var i = 0; i < (n || 3); i++) {
      var c = document.createElement('div');
      c.className = 'coin';
      c.textContent = '🪙';
      c.style.left = (innerWidth * (0.42 + Math.random() * 0.16)) + 'px';
      c.style.top = (innerHeight * (0.52 + Math.random() * 0.1)) + 'px';
      c.style.setProperty('--dx', (r.left + 20 - innerWidth * 0.5) + 'px');
      c.style.setProperty('--dy', (r.top - innerHeight * 0.55) + 'px');
      box.appendChild(c);
      (function (node) { setTimeout(function () { node.remove(); }, 900); })(c);
    }
  }

  /* 画面提示开关：关掉 → body.bub-clean，备菜气泡只剩食材图标和两颗按钮，
     不写标题/段数/说明；排队小气泡也一起隐掉，把画面还给饭菜 */
  function applyBub(v) {
    var on = v === undefined ? ((global.Game && global.Game.bub) ? global.Game.bub() : 1) : (v ? 1 : 0);
    if (global.document && document.body) document.body.classList.toggle('bub-clean', !on);
    var b = $('bubBtn');
    if (b) { b.textContent = on ? '开' : '关'; b.dataset.bub = on ? '1' : '0'; }
  }
  function toggleBub() {
    var cur = (global.Game && global.Game.bub) ? global.Game.bub() : 1;
    var next = cur ? 0 : 1;
    if (global.Game && global.Game.setBub) global.Game.setBub(next);
    applyBub(next);
    float(next ? '画面提示 开' : '画面提示 关', '#ffe0a8', 0.5, 0.42);
  }

  /* ---------------------------------------------------------------- 家 */
  /* 动效三档：off 时屏幕抖动、脉冲、震动全部不生效，但数值/文字/颜色照旧 */
  var FX_LABEL = { full: '动效 全开', lite: '动效 轻', off: '动效 关' };
  function applyFx(v) {
    if (global.document && document.body) {
      document.body.classList.toggle('fx-off', v === 'off');
      document.body.classList.toggle('fx-lite', v === 'lite');
    }
    var b = $('fxBtn');
    if (b) { b.textContent = FX_LABEL[v] || FX_LABEL.full; b.dataset.fx = v; }
  }
  function cycleFx() {
    var order = ['full', 'lite', 'off'];
    var cur = (global.Game && global.Game.fx && global.Game.fx()) || 'full';
    var next = order[(order.indexOf(cur) + 1) % order.length];
    if (global.Game && global.Game.setFx) global.Game.setFx(next);
    applyFx(next);
    float(FX_LABEL[next], '#ffe0a8');
  }

  function shake(secs) {
    if (global.Game && global.Game.fx && global.Game.fx() === 'off') return;
    var el = $('gl');
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    setTimeout(function () { el.classList.remove('shake'); }, (secs || 0.45) * 1000);
  }

  function refreshHome() {
    var S = G.S;
    $('mMoney').textContent = wx(S.money);
    $('mDay').textContent = S.day;
    $('mRep').textContent = Math.round(S.rep);
    $('mBest').textContent = fmt(S.best);
    var ms = $('mStreak');
    if (ms) {
      var st = Math.max(1, S.streak || 1);
      ms.textContent = st;
      ms.parentNode && ms.parentNode.classList && ms.parentNode.classList.toggle('hot', st >= 3);
    }
    $('mStore').style.display = S.shop ? '' : 'none';
    $('mWon').style.display = S.won ? '' : 'none';
    if (S.won) $('mWon').textContent = S.won >= 3 ? '🏆 夜市之王' : S.won >= 2 ? '🏆 夜市传奇' : '🏆 首富';
    var tgt = G.target ? G.target() : G.CFG.target;
    var pct = Math.min(100, S.money / tgt * 100);
    $('goalFill').style.width = pct + '%';
    $('goalPct').textContent = pct.toFixed(pct >= 10 ? 0 : 1) + '%';
    $('goalLeft').textContent = wx(Math.max(0, tgt - S.money));
    $('goalLabel').textContent = '离 ' + (tgt >= 10000 ? (tgt / 10000) + ' 万' : tgt) + ' 还差';
    $('goHint').textContent = (S.shop ? '自家小店 · 不用再躲巡检' : ('今晚风向：' + (G.day() && G.day().windText || '随机'))) + themeTail();
    $('upSub').textContent = '车 Lv.' + S.bike + ' · 锅 Lv.' + S.wok;
    if ($('homeGoal')) {
      var dg0 = G.daily ? G.daily() : null;
      $('homeGoal').innerHTML = dg0 ? ('🎯 今晚目标：' + dg0.txt + ' <em>+¥' + dg0.pay + '</em>') : '';
      $('homeGoal').style.display = dg0 ? '' : 'none';
    }
    // 体力预览
    var st = G.UP.bike.stamina[S.bike - 1];
    $('stamFill').style.width = '100%';
    $('hMoney').textContent = wx(S.money);
    $('hDay').textContent = S.day;
    $('hRep').textContent = Math.round(S.rep);
  }

  /* ---------------------------------------------------------------- 选地点 */
  /* 本周主题的小尾巴：家页和选地点页共用一句话 */
  function themeTail() {
    var tn = G.themeNow ? G.themeNow() : null;
    if (!tn || !tn.t) return '';
    return ' · ' + (tn.t.icon || '') + tn.t.name + '（还剩 ' + tn.left + ' 晚）';
  }

  function showPick() {
    var S = G.S;
    var stMax = G.UP.bike.stamina[S.bike - 1];
    $('pickStam').textContent = stMax;
    $('pickMoney').textContent = fmt(S.money);
    if ($('pickWind')) $('pickWind').textContent = (G.day() && G.day().windText) || '出发后揭晓';
    // 今晚事件：进选地点页就先抽好并写明代价与收益
    var pe = G.previewEvent ? G.previewEvent() : null;
    if ($('pickEvent')) {
      if (pe) {
        $('pickEvent').className = 'pick-ev on';
        $('pickEvent').innerHTML = '<i class="pe-ic">' + (pe.icon || '📌') + '</i>' +
          '<div><b>今晚事件 · ' + pe.name + '</b> · <span>' + pe.desc + '</span></div>';
      } else {
        $('pickEvent').className = 'pick-ev';
        $('pickEvent').innerHTML = '';
      }
    }
    var box = $('pickCards');
    // 本周主题：写明「这周是什么、修正多少、还剩几晚」，不写就是默认周
    if ($('pickTheme')) {
      var tn = G.themeNow ? G.themeNow() : null;
      if (tn && tn.t) {
        $('pickTheme').className = 'pick-ev theme on';
        $('pickTheme').innerHTML = '<i class="pe-ic">' + (tn.t.icon || '🗓️') + '</i>' +
          '<div><b>' + tn.t.name + '</b> · <span>' + tn.t.desc + '</span>' +
          '<em class="th-left">还剩 ' + tn.left + ' 晚' + (tn.round ? ' · 第 ' + (tn.round + 1) + ' 轮' : '') + '</em></div>';
      } else {
        $('pickTheme').className = 'pick-ev theme';
        $('pickTheme').innerHTML = '';
      }
    }
    box.innerHTML = '';
    // 今日目标（每晚换一个，做到就有钱）
    var dg = G.daily ? G.daily() : null;
    if (dg && $('pickGoal')) $('pickGoal').innerHTML = '🎯 今晚目标：<b>' + dg.txt + '</b> · 完成 +¥' + dg.pay;
    G.PLACES.forEach(function (p) {
      var btn = document.createElement('button');
      btn.className = 'card';
      btn.disabled = stMax < p.cost;
      btn.innerHTML =
        '<div class="c-head">' +
          '<div class="u-ic c-ic">' + icon(p.svgi) + '</div>' +
          '<div class="c-name">' + p.name +
            '<span class="c-tag ' + p.tag + '">' + p.tagText + '</span>' +
            (p.rent ? '' : '<em>免租</em>') +
          '</div>' +
        '</div>' +
        '<div class="c-main">' +
          '<div class="c-meta">' +
            '<span>人流 <b>×' + p.traffic.toFixed(2) + '</b></span>' +
            '<span>体力 <b>-' + p.cost + '</b></span>' +
            '<span>' + (p.rent ? '场地费 <b>¥' + p.rent + '</b>' : '免场地费') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="c-go">摆摊 ›</div>';
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        G.depart(p.id);
      });
      box.appendChild(btn);
    });
  }

  /* ---------------------------------------------------------------- 升级 */
  /* 升级页：不只写名词，把“这一级到底多了多少”摆出来 */
  var UP_METRICS = {
    bike: [
      { k: 'speed', label: '速度', mul: true },
      { k: 'priceMul', label: '单价', mul: true },
      { k: 'traffic', label: '客流', mul: true },
      { k: 'stamina', label: '体力', mul: false }
    ],
    wok: [
      { k: 'green', label: '绿区', mul: true },
      { k: 'heatRate', label: '熟得快', mul: true },
      { k: 'priceMul', label: '单价', mul: true }
    ],
    stall: [
      { k: 'pack', label: '收摊', mul: true },
      { k: 'patrolMul', label: '被查强度', mul: true }
    ],
    deco: [
      { k: 'traffic', label: '客流', mul: true },
      { k: 'priceMul', label: '单价', mul: true },
      { k: 'patrolMul', label: '被查强度', mul: true }
    ]
  };

  function fmtMetric(v, mul) {
    return mul ? '×' + (+v).toFixed(2) : String(Math.round(v));
  }

  /* 线性图标：emoji 和低多边形美术不在一个频道，自己画一套 SVG */
  var SVG = {
    bike: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="23" r="4"/><circle cx="24" cy="23" r="4"/><path d="M8 23h5l4-9h5"/><path d="M12 23l4-9"/><path d="M17 14l3 9"/><path d="M20 10h4"/><rect x="17" y="7" width="8" height="5" rx="1"/></svg>',
    wok: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15h22a11 11 0 0 1-11 11A11 11 0 0 1 5 15z"/><path d="M27 17h3"/><path d="M12 10c0-2 2-2 2-4M18 10c0-2 2-2 2-4"/></svg>',
    stall: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h24"/><path d="M6 12l2-6h16l2 6"/><path d="M7 12v13M25 12v13"/><path d="M7 20h18M12 25v4M20 25v4"/></svg>',
    lantern: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3v3M9 8h14l-1.5 12H10.5L9 8z"/><path d="M12 8v12M20 8v12"/><path d="M16 20v4M12 28h8M16 24v4"/></svg>',
    mall: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 28V8l10-4 10 4v20"/><path d="M6 28h20"/><path d="M11 12h3M18 12h3M11 17h3M18 17h3"/><path d="M13 28v-6h6v6"/></svg>',
    bag: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 12h16l-1.5 14H9.5L8 12z"/><path d="M12 12V9a4 4 0 0 1 8 0v3"/></svg>',
    shop: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h24l-2-5H6l-2 5z"/><path d="M6 13v13h20V13"/><rect x="12" y="18" width="8" height="8" rx="1"/></svg>',
    tub: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13h22v4a9 9 0 0 1-9 9h-4a9 9 0 0 1-9-9z"/><path d="M9 13V8M15 13V6M21 13V8"/></svg>',
    mic: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="12" y="5" width="8" height="14" rx="4"/><path d="M8 15a8 8 0 0 0 16 0"/><path d="M16 23v4M12 27h8"/></svg>',
    deco: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4a7 7 0 0 0-4 12.7V20h8v-3.3A7 7 0 0 0 16 4z"/><path d="M13 23h6M13.5 26h5"/></svg>',
    lock: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="14" width="16" height="12" rx="2"/><path d="M12 14v-4a4 4 0 0 1 8 0v4"/></svg>'
  };

  function icon(name, cls) {
    return '<span class="' + (cls || 'ic') + '">' + (SVG[name] || '') + '</span>';
  }

  /* 升级卡的数值格：一行 2~4 格，label 灰值亮，涨幅用箭头 */
  function upMetricCells(k, lv) {
    var u = G.UP[k], arr = UP_METRICS[k] || [];
    var maxed = lv >= u.max;
    return arr.map(function (m) {
      var a = u[m.k][lv - 1], b = u[m.k][Math.min(lv, u.max - 1)];
      if (a == null) return '';
      var va = fmtMetric(a, m.mul);
      if (maxed || a === b) return '<div class="m"><b>' + va + '</b><i>' + m.label + '</i></div>';
      return '<div class="m up"><b>' + va + '<s>' + fmtMetric(b, m.mul) + '</s></b><i>' + m.label + '</i></div>';
    }).join('');
  }

  function upDelta(k, lv) {
    var u = G.UP[k];
    var arr = UP_METRICS[k] || [];
    var next = lv < u.max ? lv + 1 : lv;
    var parts = [];
    arr.forEach(function (m) {
      var a = u[m.k][lv - 1], b = u[m.k][next - 1];
      if (a == null) return;
      if (lv >= u.max) parts.push(m.label + ' ' + fmtMetric(a, m.mul));
      else parts.push(m.label + ' <b>' + fmtMetric(a, m.mul) + '→' + fmtMetric(b, m.mul) + '</b>');
    });
    return parts.join(' · ');
  }

  function showUp() {
    var S = G.S;
    $('upMoney').textContent = fmt(S.money);
    var box = $('upList');
    box.innerHTML = '';
    ['bike', 'wok', 'stall', 'deco'].forEach(function (k) {
      var u = G.UP[k], lv = S[k];
      var maxed = lv >= u.max;
      var cost = maxed ? 0 : u.price[lv];
      var can = !maxed && S.money >= cost;
      var row = document.createElement('div');
      row.className = 'up-row' + (maxed ? ' max' : '') + (can ? ' can' : '');
      var pips = '';
      for (var i = 0; i < u.max; i++) {
        pips += '<i' + (i < lv ? ' class="on"' : '') + '></i>';
      }
      row.innerHTML =
        '<div class="u-ic">' + icon(k) + '</div>' +
        '<div class="u-main">' +
          '<div class="u-top">' +
            '<span class="u-name">' + u.name + '</span>' +
            '<span class="u-lvbadge">Lv.' + lv + '</span>' +
            (u.tier ? '<span class="u-tier">' + u.tier[lv - 1] + '</span>' : '') +
          '</div>' +
          '<div class="u-metrics">' + upMetricCells(k, lv) + '</div>' +
          '<div class="u-foot">' +
            '<span class="u-pips">' + pips + '</span>' +
            '<span class="u-next">' + (maxed ? '已到顶' : '下一步 · ' + (u.tier ? u.tier[lv] : 'Lv.' + (lv + 1))) + '</span>' +
          '</div>' +
        '</div>' +
        '<button class="btn u-buy' + (can ? ' primary' : '') + '"' + (can ? '' : ' disabled') + '>' +
          (maxed ? '已满级' : (can ? '<span>升级</span><small>¥' + fmt(cost) + '</small>'
            : '<span class="lk">' + icon('lock', 'ic lock') + '差 ¥' + fmt(cost - S.money) + '</span>')) +
        '</button>';
      if (can) {
        row.querySelector('button').addEventListener('click', function () {
          if (G.buy(k)) { showUp(); refreshHome(); }
        });
      }
      box.appendChild(row);
    });

    // 盘店
    var srow = document.createElement('div');
    var can2 = !S.shop && S.money >= G.SHOP_PRICE;
    srow.className = 'up-row shop' + (S.shop ? ' max' : '') + (can2 ? ' can' : '');
    srow.innerHTML =
      '<div class="u-ic">' + icon('shop') + '</div>' +
      '<div class="u-main">' +
        '<div class="u-top"><span class="u-name">盘下街边小店</span>' +
          '<span class="u-lvbadge ' + (S.shop ? '' : 'dim') + '">' + (S.shop ? '已盘下' : '终局') + '</span></div>' +
        '<div class="u-metrics">' +
          '<div class="m"><b>无</b><i>巡检巡查</i></div>' +
          '<div class="m"><b>×1.30</b><i>客流</i></div>' +
          '<div class="m"><b>×1.10</b><i>单价</i></div>' +
          '<div class="m"><b>¥2000</b><i>日租</i></div>' +
        '</div>' +
        '<div class="u-foot"><span class="u-next">营业时间放宽到 180 秒</span></div>' +
      '</div>' +
      '<button class="btn u-buy' + (can2 ? ' primary' : '') + '"' + (can2 ? '' : ' disabled') + '>' +
        (S.shop ? '已盘下' : (can2 ? '<span>盘店</span><small>¥' + fmt(G.SHOP_PRICE) + '</small>'
          : '<span class="lk">' + icon('lock', 'ic lock') + '差 ¥' + fmt(G.SHOP_PRICE - S.money) + '</span>')) +
      '</button>';
    if (can2) {
      srow.querySelector('button').addEventListener('click', function () {
        if (G.buy('shop')) { showUp(); refreshHome(); }
      });
    }
    box.appendChild(srow);
  }

  function renderCloudBoard() {
    var ttl = $('ttlCloud'), cl = $('cloudList');
    if (!ttl || !cl) return;
    var LB = global.Leaderboard;
    // 三态：unconfigured 不渲染 / no_runtime 提示需在客户端内打开 / ok 正常拉取
    var st = (LB && LB.state) ? LB.state() : 'unconfigured';
    if (!LB || !LB.list || st === 'unconfigured') {
      ttl.style.display = 'none';
      cl.innerHTML = '';
      return;
    }
    ttl.style.display = '';
    // 配了 ID 但宿主没注入 tap（浏览器预览 / 桌面）：告知一句，本地记录照常显示在上面
    if (st === 'no_runtime') {
      ttl.textContent = '🌐 云端榜';
      cl.innerHTML = '<div class="cloud-loading">云端榜需在 TapTap 客户端内打开</div>';
      return;
    }
    ttl.textContent = '🌐 云端榜（Top 20）';
    cl.innerHTML = '<div class="cloud-loading">读取中…</div>';
    LB.list(BOARD_ID_FOR_UI(), 20).then(function (r) {
      if (!r || !r.ok) {
        var hint = (r && r.error && r.error.hint) || '';
        var local = (LB.localList && LB.localList()) || [];
        cl.innerHTML = '<div class="cloud-loading">云端榜读取失败' +
          (local.length ? '，已退回本地最近 ' + local.length + ' 条（见上方）' : '') + '</div>' +
          (hint ? '<div class="cloud-hint">' + hint + '</div>' : '');
        return;
      }
      var rows = lbRows(r.data);
      if (!rows.length) {
        cl.innerHTML = '<div class="cloud-loading">还没有人上榜，上吧</div>';
        return;
      }
      cl.innerHTML = rows.map(function (it, i) {
        var nm = it.name || it.nickname || ('玩家 ' + (it.rank || (i + 1)));
        var sc = it.score != null ? it.score : it.value;
        return '<div class="cloud-row' + (it.isSelf ? ' self' : '') + '">' +
          '<span class="c-rank">#' + (it.rank || (i + 1)) + '</span>' +
          '<span class="c-name">' + esc(nm) + '</span>' +
          '<span class="c-score">¥' + fmt(sc || 0) + '</span></div>';
      }).join('');
    }).catch(function () {
      var local = (LB.localList && LB.localList()) || [];
      cl.innerHTML = '<div class="cloud-loading">云端榜读取失败' +
        (local.length ? '，已退回本地最近 ' + local.length + ' 条（见上方）' : '') + '</div>';
    });
  }

  // SDK 返回结构兼容：可能是数组，也可能包一层 scores / list / rankings
  function lbRows(d) {
    if (!d) return [];
    var arr = d;
    if (!Object.prototype.toString.call(arr).match(/Array/)) {
      arr = d.scores || d.list || d.rankings || d.items || d.ranks || [];
    }
    if (!Object.prototype.toString.call(arr).match(/Array/)) return [];
    return arr;
  }

  function BOARD_ID_FOR_UI() {
    return (global.Leaderboard && Leaderboard.BOARD && Leaderboard.BOARD.main) || undefined;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  var boardScope = 'week';
  function wkKey() {
    var d = new Date();
    var one = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    one.setDate(one.getDate() - ((one.getDay() + 6) % 7));
    return one.getFullYear() + '-' + (one.getMonth() + 1) + '-' + one.getDate();
  }

  function showBoard() {
    var S = G.S;
    var box = $('boardList');
    var all = S.board || [];
    var cur = wkKey();
    var weekList = all.filter(function (b) { return b.w === cur; });
    var list = (boardScope === 'week' ? weekList : all).slice(0, 5);
    var tabs = '<div class="btabs">' +
      '<span class="bt' + (boardScope === 'week' ? ' on' : '') + '" data-sc="week">本周</span>' +
      '<span class="bt' + (boardScope === 'all' ? ' on' : '') + '" data-sc="all">历史</span></div>';
    if (!list.length) {
      box.innerHTML = tabs + '<div style="font-size:12px;font-weight:700;color:#c9a988;padding:14px 0">' +
        (boardScope === 'week' ? '本周还没有纪录，去摆一晚摊。' : '还没有纪录，先去摆一晚摊。') + '</div>';
    } else {
      var html = tabs;
      list.forEach(function (b, i) {
        html += '<div class="res-row" style="border-bottom:1px dashed rgba(59,42,32,.16);padding:7px 0">' +
          '<span>#' + (i + 1) + ' 第 ' + b.day + ' 天 · ' + esc(b.place) + '</span>' +
          '<span style="font-weight:900">¥' + fmt(b.carry) + '</span></div>';
      });
      box.innerHTML = html;
    }
    Array.prototype.forEach.call(box.querySelectorAll('.bt'), function (el) {
      el.addEventListener('click', function () {
        boardScope = el.getAttribute('data-sc');
        try { SFX.sfx('click'); } catch (e) {}
        showBoard();
      });
    });

    // ---- 云端榜（TapTap 排行榜；没配 BOARD ID 时整段不显示）
    renderCloudBoard();
    // 成就
    var achList = G.ACH || [];
    var got = achList.filter(function (a) { return S.ach && S.ach[a.id]; }).length;
    if ($('achPct')) $('achPct').textContent = got + '/' + achList.length;
    if ($('achList')) {
      $('achList').innerHTML = achList.map(function (a) {
        var done = !!(S.ach && S.ach[a.id]);
        return '<div class="ach' + (done ? ' done' : '') + '">' +
          '<span class="a-ic">' + (done ? '🏆' : '🔒') + '</span>' +
          '<b>' + a.name + '</b><em>' + a.desc + '</em>' +
          (a.pay ? '<span class="a-pay">' + (done ? '已领 +¥' : '+¥') + fmt(a.pay) + '</span>' : '') +
          '</div>';
      }).join('');
    }
    // 菜谱图鉴：已解锁亮着，未解锁上锁并标出解锁条件
    if ($('dexList')) {
      var day = S.day || 1;
      $('dexList').innerHTML = G.DISHES.map(function (d) {
        var x = (S.dex && S.dex[d.id]) || { n: 0, best: 0 };
        if (typeof x === 'number') x = { n: x, best: 0 };   // 老存档兼容
        var locked = !d.limited && (d.unlock || 0) > day;
        if (d.limited && !(G.limitedUnlocked && G.limitedUnlocked(d.id))) {
          // 限定菜还没解锁：图鉴里给个“看广告能拿”的钩子，不报解锁天数
          return '<div class="dex locked"><span class="d-emoji">' + (d.limEmoji || '🎁') + '</span>' +
            '<div style="flex:1;min-width:0"><div style="font-weight:900;font-size:11.5px">' + d.name +
            ' <em style="font-style:normal;font-size:10px;color:#7d6250">限定 · 看广告解锁</em></div>' +
            '<div style="font-size:10px;color:#8a715c;line-height:1.35;margin-top:1px">' + (d.desc || '') + '</div></div>' +
            '<span class="d-n">未解锁</span></div>';
        }
        var pct = Math.min(100, x.n / 150 * 100);
        if (locked) {
          return '<div class="dex locked"><span class="d-emoji">🔒</span>' +
            '<div style="flex:1;min-width:0"><div style="font-weight:900;font-size:11.5px">？？？' +
            ' <em style="font-style:normal;font-size:10px;color:#7d6250">第 ' + d.unlock + ' 天开卖</em></div>' +
            '<div class="d-bar" style="margin-top:3px"><i style="width:0%"></i></div></div>' +
            '<span class="d-n">未解锁</span></div>';
        }
        var eaten = x.n > 0;
        return '<div class="dex">' + dishIco(d) +
          '<div style="flex:1;min-width:0"><div style="font-weight:900;font-size:11.5px">' + d.name +
          ' <em style="font-style:normal;font-size:10px;color:#7d6250">¥' + d.base + ' · ' + (d.tip || '') + '</em></div>' +
          '<div style="font-size:10px;color:#8a715c;line-height:1.35;margin-top:1px">' + (d.desc || '') + '</div>' +
          '<div class="d-bar" style="margin-top:3px"><i style="width:' + pct + '%"></i></div></div>' +
          '<span class="d-n">' + (eaten ? x.n + ' 份<br><em style="font-style:normal;color:#a08a76;font-size:10px">最高 ' + x.best + '</em>' : '没卖过') + '</span></div>';
      }).join('');
    }
  }

  /* ---------------------------------------------------------------- 阶段切换 */
  /* ---------------------------------------------------------- 城市游玩 */
  function showCity() {
    var G = global.Game;
    var bought = G.S.cityBoughtDay === G.S.day;
    var cur = G.S.cityBuff;
    $('cityMoney').textContent = fmt(G.S.money);
    var st = $('cityStatus');
    if (st) {
      st.textContent = bought ? '今晚已经买过一家' : '今晚还没买 · 挑一家';
      st.className = 'shop-status' + (bought ? ' done' : '');
    }
    var box = $('cityList');
    box.className = 'shop-grid';
    box.innerHTML = '';
    (G.CITY || []).forEach(function (c) {
      var afford = G.S.money >= c.cost;
      var isCur = !!(cur && cur.id === c.id);
      var m = G.MINI && G.MINI[c.id];
      var card = document.createElement('button');
      card.className = 'shop-card' + (!afford ? ' poor' : '') + (isCur ? ' owned' : '');
      var foot;
      if (isCur) foot = '<span class="sc-badge">已入手 · 明晚生效</span>';
      else if (bought) foot = '<span class="sc-dim">今晚已买过</span>';
      else if (!afford) foot = '<span class="sc-dim">还差 ¥' + (c.cost - G.S.money) + '</span>';
      else foot = '<span class="sc-go">选它</span><span class="sc-dim">下手后 ¥' + fmt(G.S.money - c.cost) + '</span>';
      card.innerHTML =
        '<div class="sc-top">' +
          '<span class="sc-ic">' + icon(c.svgi) + '</span>' +
          '<b class="sc-name">' + c.name + '</b>' +
          '<span class="sc-cost">¥' + c.cost + '</span>' +
        '</div>' +
        '<div class="sc-tx"><i>明天</i>' + c.tx + '</div>' +
        '<div class="sc-why">' + c.why + (m ? ' · ' + m.name + ' 玩得好再 +55%' : '') + '</div>' +
        '<div class="sc-foot">' + foot + '</div>';
      card.disabled = bought || !afford;
      card.addEventListener('click', function () { G.enterShop(c.id); });
      box.appendChild(card);
    });
  }

  function showCityBuy() {
    var G = global.Game;
    var c = G.currentShop ? G.currentShop() : null;
    if (!c && G.__D && G.__D()) c = G.__D().cityInfo;
    if (!c) return;
    $('cbName').textContent = c.name;
    var pic = $('cbPic');
    if (pic) {
      try { pic.style.backgroundImage = 'url(' + (global.Art && global.Art.shopArt ? Art.shopArt(c.id) : '') + ')'; } catch (e) {}
    }
    $('cbWhy').textContent = c.why;
    $('cbBuff').innerHTML = '<i>明天</i>' + c.tx;
    var m = G.MINI && G.MINI[c.id];
    var mi = $('cbMini');
    if (mi) mi.textContent = m ? '付完钱还能玩一把「' + m.name + '」，玩得好增益最高再 +55%，另有奖金' : '这家买完直接生效';
    var afford = G.S.money >= c.cost;
    $('cbBuy').textContent = afford ? '花 ¥' + c.cost + ' · 买' : '还差 ¥' + (c.cost - G.S.money);
    $('cbBuy').disabled = !afford;
  }


  /* ---------------- 小游戏（canvas 实现在 src/mini.js） ---------------- */
  function showMini(cityId) {
    if (global.Mini && global.Mini.open) return global.Mini.open(cityId);
    return false;
  }
  function miniHit() {}




  /* ---- 第一天教程（一步一个动作，高亮跟着状态走）----
     改版原则（2026-12，真机反馈驱动）：
     1) 一步只教一个动作，做完立刻进下一步。以前把「下锅/撒辣/颠锅/出锅」并成 1~2 步，
        玩家点完了高亮还钉在原处，看起来就是“教程坏了”。
     2) 高亮必须等于“现在真能做的那件事”：selFn 每一帧按当日状态重算 ——
        客人写「不辣」就绝不指辣椒；能出锅了高亮继续留在同一个已经变成「✅ 出锅」的键上。
     3) 绝不指 DOM 里不存在的元素。出锅按钮就是 #btnToss（熟了它自己换成「出锅」字样），
        旧版这里指 #btnPlate —— 那个 id 在页面上根本没有，高亮在“该出锅”那一刻直接消失。
     4) 完整顺序（新手能一口气走完）：
        出摊 → 选地点 → 骑车加速 → 看单下锅 → 撒辣 → 颠锅 8 下 → 出锅 → 收钱 →
        巡检收摊逃跑 → 结算回家 → 回屋升级。
        第一晚不做“再卖 N 单”的磨时间环节：收完第一单的钱就直接吹哨去学收摊。 */
  function tutFront(D) { return (D && D.queue && D.queue[0]) || null; }
  function tutWantChili(D) { var f = tutFront(D); return f && f.want ? (f.want.chili || 0) : 0; }
  var TUT = [
    /* 1 出摊 */
    { text: '点「出发摆摊」：今晚把第一锅开起来', scr: ['scHome'],
      sel: '#btnGo', lock: true,
      done: function () { return tutScreen() !== 'scHome'; } },

    /* 2 选地点：指第一张卡（老街巷口，巡检最松） */
    { text: '就摆「老街巷口」—— 巡查最松。点这一张就出门', scr: ['scPick'],
      sel: '#pickCards .card', lock: true,
      done: function () { return tutScreen() !== 'scPick'; } },

    /* 3 骑车：按住加速（按住类操作不能锁屏） */
    { text: '按住「⚡ 按住加速」蹬车，左右滑着切道', scr: ['scRide'],
      sel: '#btnBoost', place: 'top',
      done: function () { return tutScreen() !== 'scRide'; } },

    /* 4 看单 + 下锅：高亮菜架里客人点的那一道，而不是笼统的整条菜架 */
    { text: '客人的单子在顶上气泡里 —— 点菜架里对应的那道菜下锅', scr: ['scServe'],
      sel: '', selFn: function (D) {
        var f = tutFront(D);
        if (!f || !f.dish) return '#orderBubble';
        var s = '#shelf .dish[data-dish="' + f.dish.id + '"]';
        return document.querySelector(s) ? s : '#shelf';
      },
      textFn: function (D) {
        var f = tutFront(D);
        if (!f) return '等第一位客人走过来…';
        return '他要「' + (f.dish.short || f.dish.name) + '」' +
          (f.want ? ' · ' + G.wantText(f.want) : '') + ' —— 点菜架里这一道下锅';
      },
      lock: true,
      done: function (S, D) { return !!(D && D.dish); } },

    /* 5 撒辣：这一步的高亮完全由客人的要求决定（旧版无条件指辣椒 = 反向教学） */
    { text: '他要「微辣」—— 点右边那颗「辣」罐', scr: ['scServe'],
      sel: '', selFn: function (D) {
        if (!D || !D.dish) return null;
        var want = tutWantChili(D);
        if (want <= 0) return null;                       // 他不要辣：不给高亮，指辣椒就是教错
        var got = (D.season && D.season.chili) || 0;
        return got >= want ? '#orderBubble' : '#seasonRow .sc-chili';
      },
      textFn: function (D) {
        if (!D || !D.dish) return null;
        var want = tutWantChili(D);
        var got = (D.season && D.season.chili) || 0;
        if (want <= 0) return '他写的是「不辣」—— 这单别放辣椒，口味对上才有小费';
        if (got >= want) return '口味对上了 —— 别再加辣，加多了照样扣钱';
        return '他要「' + G.wantText({ chili: want, extra: null }) + '」—— 点右边红色「辣」罐' +
          (want >= 2 ? '（两下）' : '（一下）');
      },
      done: function (S, D) {
        if (!D) return false;
        if (!D.dish) return true;                          // 已经出锅/烧糊：别把教程卡死
        var want = tutWantChili(D);
        /* 「不辣」下单时这一步没有任何要点的东西，done 会立刻成立——
           结果提示只闪一帧，玩家根本没看到“别放辣椒”就跳到颠锅了。
           这里给一个最短停留时间，让这句话真能在屏幕上待住。 */
        if (want <= 0) return (Date.now() - tutIAt) >= 1600;
        return ((D.season && D.season.chili) || 0) >= want;
      } },

    /* 6 颠锅 8 下 */
    { text: '点下面「🔥 颠锅」翻炒 8 下', scr: ['scServe'],
      sel: '#btnToss', lock: true,
      textFn: function (D) {
        if (!D || !D.dish) return null;
        var need = (G.CFG && G.CFG.stirNeed) || 8, n = D.stirCount || 0;
        if (n >= need) return '翻匀了 —— 再颠就白费劲，等火候进绿区';
        return '点下面「🔥 颠锅」翻炒 · 已翻 ' + n + '/' + need;
      },
      done: function (S, D) {
        if (!D) return true;
        if (!D.dish) return true;
        var need = (G.CFG && G.CFG.stirNeed) || 8;
        return (D.stirCount || 0) >= need;
      } },

    /* 7 出锅：还是同一个键 —— 熟了它自己变成「✅ 出锅」，高亮因此不会跑丢 */
    { text: '火候进绿区 —— 点同一个绿键「✅ 出锅」上桌', scr: ['scServe'],
      sel: '#btnToss', lock: true,
      textFn: function (D) {
        if (!D || !D.dish) return null;
        var bd = G.band ? G.band() : null;
        if (bd && D.doneness < bd[0]) return '还差一点火候：再点「🔥 颠锅」把熟度顶进绿区';
        return '绿区到了 —— 点这个已经变绿的「✅ 出锅」上桌';
      },
      done: function (S, D) { return !(D && D.dish); } },

    /* 8 收钱：钱落在桌上（#cashPile），不收就白干 */
    { text: '钱落在桌上了 —— 点右下角「💰 收」把它收进兜里', scr: ['scServe'], lock: true,
      sel: '', selFn: function () {
        return (global.UI && UI.cashNow && UI.cashNow() > 0) ? '#cashPile' : '#orderBubble';
      },
      done: function () { return !(global.UI && UI.cashNow && UI.cashNow() > 0); } },

    /* 9 巡检 → 收摊 → 逃跑
       教程第一晚只教一条完整闭环：出摊 → 下锅 → 撒辣 → 颠锅 → 出锅 → 收钱 → 收摊 → 回家。
       所以收完第一单的钱，这一步的 enter 就主动吹哨（Game.__alert），不再让新手先卖满 8 单：
       以前那段“再卖到 8 单”很磨人，而且高亮只能盯着一根红条，什么也教不了。 */
    { text: '巡检来了！按住「收摊」把锅端走，收完立刻按住屏幕冲刺甩掉他',
      scr: ['scServe', 'scRide'], sel: '#btnPack', lock: true, place: 'top',
      /* 这步跨两个阶段：第二阶段高亮必须换成「猛瞪」，
         否则玩家被追时还在被指着一个已经消失的收摊按钮。 */
      selFn: function (S) {
        var p = (S && S.phase) || '';
        if (p === 'chase' || p === 'ride') return '#btnBoost';
        return '#btnPack';
      },
      textFn: function () {
        var p = (global.Game && Game.S && Game.S.phase) || '';
        if (p === 'chase' || p === 'ride') return '被追上了！按住右下角「⚡ 猛瞪」加速甩开他';
        return null;
      },
      enter: function (S) {
        var f = document.getElementById('alarmFlash');
        if (f) { f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
        try {
          /* 示教巡检只在教程夜开：不然教程卡住/跨夜后，这一步会把真实的一晚强行塞一次巡检。 */
          var safe = !!(global.Game && Game.tutSafe && Game.tutSafe());
          if (safe && S && S.phase === 'serve' && global.Game && Game.__alert) Game.__alert();
        } catch (e) {}
      },
      done: function (S) { return S.phase === 'result'; } },

    /* 10 结算 → 回家 */
    { text: '看「带回」是多少 —— 这是今晚赚到的', scr: ['scResult'],
      sel: '#btnNext', lock: true,
      done: function (S) { return S.phase === 'home' || S.phase === 'up'; } },

    /* 11 回屋升级：唯一“不做就慢性失败”的系统，放在最后一步。
       死锁修正：第一晚到这一步手上只有一千多，最便宜的锅还差 ¥748，旧版 done() 只认
       “买了”或“出门了” —— 玩家站在面板里既买不起又不知道能走，看起来就是卡死。
       现在改成“打开看过 + 回屋”就算过，钱不够不是玩家的错。 */
    { text: '点「升级装备」看一眼：车和锅值不值得攒钱', scr: ['scHome', 'scUp'],
      sel: '#btnUp',
      selFn: function () {
        if (tutScreen() !== 'scUp') return null;
        if (document.querySelector('#upList .up-row.can .u-buy')) return '#upList .up-row.can .u-buy';
        /* 一样都买不起：不指那个点不动的行，改指“回屋”，让人知道路在哪 */
        return '#upBack';
      },
      enter: function () { tutUpSeen = false; },
      textFn: function () {
        if (tutScreen() !== 'scUp') return null;
        if (document.querySelector('#upList .up-row.can')) {
          return '有买得起的就点一下：车优先（少撞就少丢钱），其次锅（绿区变宽）';
        }
        return '这些还都买不起 —— 点下面「回屋 · 出去攒钱」，先多摆几晚再来';
      },
      done: function (S) {
        var s = tutScreen();
        if (s === 'scUp') { tutUpSeen = true; return false; }
        if (s === 'scHome') return tutUpSeen && (Date.now() - tutIAt) >= 600;   // 看过就放行
        if (s) return true;                     // 设置/榜单/城市：看过也算过
        return !!(S && (S.phase === 'ride' || S.phase === 'serve' ||
          S.phase === 'alert' || S.phase === 'chase' || S.phase === 'result'));
      } }
  ];
  var tutI = 0, tutActive = false, tutHL = null, tutClickOK = false, tutSelNow = '', tutIAt = 0;
  var tutUpSeen = false;   // 第 11 步：是否已经打开过升级面板（决定“回屋”能不能算过）

  var tutLockOn = null;
  /* 追逐/骑车是“按住”操作：这两屏永远不能锁，否则按住加速根本按不下去
     （真机反馈：躲避城管时点加速一直提示“点高亮地方”，然后就被抓）。 */
  function tutHoldNow() {
    var p = (global.Game && Game.S && Game.S.phase) || '';
    return p === 'ride' || p === 'chase' || p === 'alert';
  }
  function tutLock(on) {
    /* 幂等：旧版每 16Hz 都 toggle 一次 body 类，`body.tut-lock *{pointer-events:none}`
       会让整棵 DOM 每次都重算样式（教程期掉帧的主因之一）。 */
    on = !!on;
    if (!global.document || !document.body || tutLockOn === on) return;
    tutLockOn = on;
    document.body.classList.toggle('tut-lock', on);
  }
  /* ---- 引导层：聚光洞 + 手指 ---- */
  var spotEl = null, arrowEl = null, dimBits = null;
  /* 全屏压暗：四块“布”拼出洞口（上/下/左/右），每块都是 body 直挂 + 内联背景。
     box-shadow:0 0 0 9999px 与 clip-path:polygon(evenodd,…) 在真机 Chrome 上都不上屏，
     只有最普通的 div+background 实测能画出来。 */
  function tutDimShow(l, t, w, h) {
    if (!dimBits) return;
    var k = Math.round(l) + ',' + Math.round(t) + ',' + Math.round(w) + ',' + Math.round(h);
    if (dimBits.__k === k) return;
    dimBits.__k = k;
    var L = Math.max(0, Math.round(l)), T = Math.max(0, Math.round(t));
    var R = Math.max(0, innerWidth - (L + Math.round(w))), B = Math.max(0, innerHeight - (T + Math.round(h)));
    var W = Math.round(w), H = Math.round(h);
    dimBitsSet(dimBits[0], 0, 0, '100%', T);
    dimBitsSet(dimBits[1], 0, T + H, '100%', B);
    dimBitsSet(dimBits[2], 0, T, L, H);
    dimBitsSet(dimBits[3], L + W, T, R, H);
  }
  function dimBitsSet(el, left, top, w, h) {
    if (!el) return;
    var kk = left + ',' + top + ',' + w + ',' + h;
    if (el.__k === kk) return;
    el.__k = kk;
    el.style.display = 'block';
    el.style.left = left + 'px'; el.style.top = top + 'px';
    el.style.width = (typeof w === 'number' ? w + 'px' : w);
    el.style.height = (typeof h === 'number' ? h + 'px' : h);
  }
  function tutSpotInit() {
    if (spotEl || !global.document) return;
    spotEl = document.createElement('div'); spotEl.id = 'tutSpot';
    arrowEl = document.createElement('div'); arrowEl.id = 'tutArrow'; arrowEl.textContent = '👆';
    dimBits = [];
    for (var bi = 0; bi < 4; bi++) {
      var bit = document.createElement('div');
      bit.style.cssText = 'position:fixed;display:none;pointer-events:none;z-index:62;background:rgba(24,12,2,.45)';
      document.body.appendChild(bit);
      dimBits.push(bit);
    }
    document.body.appendChild(spotEl); document.body.appendChild(arrowEl);
  }
  function tutSpotOff() {
    if (spotEl) { spotEl.style.display = 'none'; spotEl.__k = null; spotEl.__rk = null; }
    if (dimBits) {
      for (var bi2 = 0; bi2 < dimBits.length; bi2++) { dimBits[bi2].style.display = 'none'; dimBits[bi2].__k = null; }
      dimBits.__k = null;
    }
    if (arrowEl) { arrowEl.style.display = 'none'; arrowEl.__k = null; }
  }
  var tutSpotInfo = null;
  function tutSpot(el) {
    if (!el || !el.getBoundingClientRect) { tutSpotInfo = null; tutSpotOff(); return; }
    tutSpotInit();
    if (!spotEl) return;
    // 只有真在屏幕上（不是被 .hide 藏掉的其它屏）才高亮。手机的截图里高亮满屏乱跑，
    // 根因就是拿了隐藏屏幕里的元素坐标（display:none 的子元素 getBoundingClientRect 仍可能有值）。
    var live = (el.offsetParent !== null || el.getClientRects().length > 0);
    var boxOf = el.closest ? el.closest('.screen') : null;
    if (boxOf && boxOf.classList.contains('hide')) live = false;
    var r = el.getBoundingClientRect();
    /* 同一目标 + 同一位置：整段跳过（含 elementFromPoint 与所有样式写入）。
       真机卡顿的热点就在这——教程每帧重算一遍聚光位置+手指位置，把 3D 帧抢干了。 */
    var rk = (tutSelNow || '') + '|' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + ',' + Math.round(r.height);
    if (spotEl.__rk === rk && spotEl.style.display === 'block') return;
    spotEl.__rk = rk;
    var hitTag = null;
    // 遮挡判定：目标中心点命中的东西，如果属于“另一块可见屏幕”，就说明目标其实被盖住了。
    // 注意不能用 top !== el 直接判：气泡/文字层是 pointer-events:none，命中的永远是底下 canvas。
    if (live && r.width > 4 && r.height > 4) {
      var cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
      var cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
      try {
        var top = document.elementFromPoint(cx, cy);
        hitTag = top ? (top.id || top.className || top.tagName) : 'null';
        var topScr = top && top.closest ? top.closest('.screen') : null;
        var myScr = el.closest ? el.closest('.screen') : null;
        if (topScr && myScr && topScr !== myScr && !topScr.classList.contains('hide')) live = false;
      } catch (e) {}
    }
    tutSpotInfo = { sel: tutSelNow, tag: el.id || el.className, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), live: live, top: hitTag };
    if (!live || !r.width || !r.height || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) {
      tutSpotOff();
      if (tutHL && !live && tutHL.classList) tutHL.classList.remove('tut-hl');
      return;
    }
    // 目标被屏幕边缘切掉一半时先不画：刹幕动画/进场位移那几帧里，框会在屏幕上猛跳一下
    if (r.top < -1 || r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) { tutSpotOff(); return; }
    var pad = 7;
    tutDimShow(r.left - pad, r.top - pad, r.width + pad * 2, r.height + pad * 2);
    /* 位置没变就不写样式：每次写 left/top 都会让这块 9999px 的遮罩重新合成 */
    var gk = Math.round(r.left - pad) + ',' + Math.round(r.top - pad) + ',' + Math.round(r.width + pad * 2) + ',' + Math.round(r.height + pad * 2);
    if (spotEl.__k !== gk || spotEl.style.display !== 'block') {
      spotEl.__k = gk;
      spotEl.style.display = 'block';
      spotEl.style.left = (r.left - pad) + 'px';
      spotEl.style.top = (r.top - pad) + 'px';
      spotEl.style.width = (r.width + pad * 2) + 'px';
      spotEl.style.height = (r.height + pad * 2) + 'px';
    }
    // 手指：默认停在目标上方往下指。
    // 两个坑：目标上方如果紧贴着另一个按钮（撒料「葱」在「辣」上面、首页「出发摆摊」在「升级装备」上面），
    // 手指就会压在隔壁那颗上，看起来像指错了——所以先探一下上方是不是别人的控件；
    // 小控件（撒料罐这类）干脆只留光圈，不拿手指去盖。
    var toBottom = (r.top - pad) < 104;
    var ccx = Math.round(r.left + r.width / 2);
    var occluded = false;
    try {
      for (var oi = 0; oi < 2; oi++) {
        var py = r.top - (oi ? 14 : 30);
        if (py < 2) { occluded = true; break; }
        var up = document.elementFromPoint(ccx, py);
        if (!up || up === el || (el.contains && el.contains(up))) continue;
        var txt = (up.textContent || '').replace(/\s+/g, '');
        // 上方紧贴着别人（按钮或带字的一行）→ 手指直接压上去就会像“指隔壁”
        if (txt.length || (up.closest && up.closest('button,.card,.dish,.season-btn,.u-buy,.up-row,.place'))) { occluded = true; break; }
      }
    } catch (e) {}
    if (occluded && r.height < 44 && r.width < 96) {
      arrowEl.style.display = 'none';      // 又小又挤（撒料罐这类）：只留光圈，不拿手指去盖
    } else {
      arrowEl.style.display = 'block';
      if (occluded) {
        arrowEl.style.fontSize = '20px';
        if (r.height < 44) {
          // 矮框（首页那排按钮）：手指放进右端内侧，标签在中间，不会被盖，也不会跑到隔壁
          arrowEl.style.left = (r.right - 20) + 'px';
          arrowEl.style.top = Math.round(r.top + (r.height - 22) / 2) + 'px';
        } else {
          // 大目标：手指尖压在自己的上沿上
          arrowEl.style.left = ccx + 'px';
          arrowEl.style.top = (r.top - 16) + 'px';
        }
      } else {
        arrowEl.style.fontSize = '26px';
        arrowEl.style.left = ccx + 'px';
        arrowEl.style.top = toBottom ? (r.bottom + pad + 4) + 'px' : (r.top - pad - 32) + 'px';
      }
      arrowEl.classList.toggle('up', toBottom);
    }
  }
  /* ------------------------------------------------------- 一次性提示（梨个） */
  /* 有些东西塞进主线会把开场撑爆（7→11 步新手读不完），但不教又直接亏钱：
     这类改成“第一次遇到的那一刻弹一句”，弹出过就永久记住（跟存档走）。
     3.2 秒自动消失、pointer-events:none，不锁屏、不挡操作——看过就是看过，不重复烦。 */
  var tipEl = null, tipT = 0, tipTarget = null;
  function tipOnce(key, text, sel) {
    var G2 = global.Game;
    if (!key || !text) return false;
    if (G2 && G2.tipSeen && G2.tipSeen(key)) return false;
    if (G2 && G2.tipMark) G2.tipMark(key);
    tipShow(text, sel);
    return true;
  }
  function tipShow(text, sel) {
    if (!global.document) return;
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.id = 'tipOnce';
      tipEl.style.cssText = 'position:fixed;left:50%;top:30%;transform:translate(-50%,-6px);' +
        'z-index:10070;max-width:min(520px,80vw);padding:9px 16px;border-radius:999px;' +
        'background:rgba(24,15,10,.94);border:2px solid #f3c458;color:#ffe9b8;' +
        'font-weight:800;font-size:15px;line-height:1.35;text-align:center;pointer-events:none;' +
        'box-shadow:0 8px 26px rgba(0,0,0,.5);opacity:0;transition:opacity .18s ease-out,transform .18s ease-out';
      document.body.appendChild(tipEl);
    }
    txt(tipEl, text);
    tipEl.style.opacity = '1';
    tipEl.style.transform = 'translate(-50%,0)';
    if (tipTarget) { tipTarget.classList.remove('tut-hl'); tipTarget = null; }
    if (sel) {
      var el = document.querySelector(sel);
      if (el && !el.closest('.hide')) { el.classList.add('tut-hl'); tipTarget = el; }
    }
    clearTimeout(tipT);
    tipT = setTimeout(function () {
      if (tipEl) tipEl.style.opacity = '0';
      if (tipTarget) { tipTarget.classList.remove('tut-hl'); tipTarget = null; }
    }, 3200);
  }

  function tutClear() {
    if (tutHL) { tutHL.classList.remove('tut-hl'); tutHL = null; }
    tutSpotInfo = null;   // 教程结束后 __tut() 不该再报一个“还在高亮”的幽灵位置
    tutSpotOff();
    tutLock(false);
  }
  function tutEnd() {
    tutActive = false;
    tutClear();
    var n = $('tutTip');
    if (n) n.classList.add('hide');
    document.body.classList.remove('tut-tip-on');
    if (global.Game && global.Game.tutDone) global.Game.tutDone();
  }
  function stepSel(st, D) {
    var s = st && st.sel ? st.sel : '';
    if (st && st.selFn) { try { var a = st.selFn(D); if (a) s = a; } catch (e) {} }
    return s;
  }
  function tutRender(S) {
    var st = TUT[tutI];
    /* enter 只允许在教程真的在跑时执行：它是「副作用」，不是渲染。
       以前无条件执行，结果第 6 步的 enter 会调 Game.__alert()——
       教程结束/卡住后每次换屏都往真实的一晚里强塞一次巡检（QA 多日回测第 3 晚 t=10.3s 就被查，根源就在这里）。 */
    var live = tutActive ? st : null;
    if (live && live.enter) { try { live.enter(S, global.Game && global.Game.day ? global.Game.day() : null); } catch (e) {} }
    var n = $('tutTip');
    if (!n) return;
    // 先无条件刷新序号和文案（哪怕这一步不属于当前屏幕）。
    // 之前先做屏幕过滤再更新文字，导致“换屏后气泡回来了，但文字和 1/7 还停在上一步”。
    var t = $('tutText');
    if (t) {
      var Dt0 = global.Game && global.Game.__D ? global.Game.__D() : null;
      var tt0 = st.text;
      if (st.textFn) { try { tt0 = st.textFn(Dt0) || tt0; } catch (e) {} }
      txt(t, tt0);
      tutTextNow = tt0 || '';   // 记下来：tutTick 只在文字真变了才重写（不跟 textFn 抢）
    }
    var ctr = $('tutStepN'); if (ctr) ctr.textContent = (tutI + 1) + '/' + TUT.length;
    // 只在这一步对应的屏幕显示气泡：之前玩家在第 9 步顺手点开“升级装备”，
    // 教程气泡会盖在升级弹窗上（看起来像坏了），还顺手保持 tut-lock
    if (st.scr && tutScreen() && st.scr.indexOf(tutScreen()) < 0) {
      n.classList.add('hide');
      document.body.classList.remove('tut-tip-on');
      // 关键：这一步不在当前屏幕上时，必须把上一步留下的聚光洞/高亮一起收掉。
      // 不收拾就会出现“气泡已经不在这屏了，但框还钉在上一个屏幕的位置”（用户手机上看到的高亮乱指）。
      if (tutHL) { tutHL.classList.remove('tut-hl'); tutHL = null; }
      tutSpotInfo = null;
      tutSpotOff();
      tutLock(false);
      return;
    }
    n.classList.remove('hide');
    /* 气泡显示期间把「动效 / 声音」两个小工具钮藏起来：
       它是 fixed 右上角，气泡贴在顶部时正好互相压住（首页第一屏最明显）。
       两个钮都不是玩法必需，教程结束自动回来。 */
    document.body.classList.add('tut-tip-on');
    // ride/chase 时气泡默认贴在底部“按住加速”上方，正好盖住车头和前路：这几步挪到顶上
    n.classList.toggle('top', !!st.place);
    if (tutHL) tutHL.classList.remove('tut-hl');
    tutHL = null;
    tutClickOK = false;
    // 目标可以跟状态变（锅能出锅时，高亮从「翻棵」改指「出锅」）
    var useSel = stepSel(st, global.Game && global.Game.__D ? global.Game.__D() : null);
    tutSelNow = useSel || '';
    if (useSel) {
      var el = document.querySelector(useSel);
      if (el) {
        el.classList.add('tut-hl'); tutHL = el;
        tutSpot(el);
        // 关键：必须真的点到这一下才算过（程序化触发也走这条）
        if (st.lock) {
          el.addEventListener('click', function () {
            tutClickOK = true;
            /* 点完立刻判一次：不等下一帧（setTimeout 0 = 等游戏自己的 click 处理器跑完）。
               玩家点中高亮后，高亮必须当场消失进下一步——
               以前要等 tutTick 的下一个节拍，真机上看起来就是“我点了，它还在指”。 */
            setTimeout(function () {
              try {
                var Gg = global.Game;
                tutTick(Gg && Gg.S, (Gg && Gg.__D) ? Gg.__D() : null);
              } catch (e) {}
            }, 0);
          }, { once: true, capture: true });
        }
        // 单次点击的步骤：锁住其它交互，必须点这一下才能往下走
        tutLock(!!st.lock);
      } else {
        tutSpotOff();
        /* 目标还没出现（结算页未渲染 / 客人还没走过来）也不能解锁。
           以前这里一律 tutLock(false)，于是「等第一位客人」的那几十秒整屏都能点，
           玩家随手点了别的菜/别的境，教程就再也对不上（真机反馈“点完了还是没变化”就源于此）。
           保持本步的锁；着手只留右下角「跳过」（.tut-tip 在 CSS 白名单里）。 */
        tutLock(!!st.lock && !tutHoldNow());
      }
    } else {
      tutSpot(null);       // 「按住」类步骤不给聚光洞，只留气泡
      tutLock(false);        // 骑车/追逐是「按住」操作，不能锁
    }
    // 关键：非锁定步骤必须显式解锁。之前只在 st.lock 为真时才动锁，
    // 上一步（锁定步骤）留下的 body.tut-lock 会一直挂着，
    // 第 8 步让它点右下角扫帚时整屏 pointer-events:none，点了完全没反应
    tutLock(!!st.lock && !tutHoldNow());
  }
  var tutDomT = 0;
  var tutTextNow = '';   // 当前气泡文字：textFn 随状态变（翻锅 n/8、口味对不对），只有真变了才写 DOM
  var tutScrSeen = '';   // 上次已知的屏幕：只在“换屏”时同步气泡显隐（每帧跑会强制同步布局）
  function tutTick(S, D) {
    if (!tutActive) return;
    if (tutI >= TUT.length) { tutEnd(); return; }
    var st = TUT[tutI];
    // getBoundingClientRect / querySelector 每帧跑会强制同步布局（tutTick 曾占整局 JS 的 7%）。
    // 教程只需要 ~16Hz 就够跟手，降到 60ms 一次。
    var nowT = (global.performance && performance.now) ? performance.now() : Date.now();
    var doDom = (nowT - tutDomT) >= 60;
    if (doDom) tutDomT = nowT;
    // 聚光洞跟着目标走：屏幕旋转/列表滚动时重算位置（16Hz 足够）
    if (doDom && tutHL) tutSpot(tutHL);
    /* 换屏后立即同步气泡：tutRender 只在本步开始时跑，玩家中途自己换了屏（比如提前收摊
       进了结算页），气泡就会留在上一个屏幕上、盖着新界面的内容。 */
    if (doDom) {
      var scNow = tutScreen();
      if (scNow !== tutScrSeen) {
        tutScrSeen = scNow;
        // 换屏了：整步重渲（文字/序号/高亮/锁一起对齐）。
        // 以前只切气泡的 hide，结果骑车屏上气泡回来了、文字还写着上一步、1/7 也没动。
        tutRender(S);
      }
    }
    // 锁定步骤的维护：
    //   · 目标还在屏幕上、玩家还没点 → 锁住其它交互，等这一下
    //   · 目标已经换屏消失（点了之后界面切走了） → 立刻解锁并放行，交给 done() 判定，避免锁死
    // 注意：这里不能再 return（旧版一看到目标可见就 return），否则下面的“高亮跟着状态换”
    // 永远跑不到，高亮就会钉死在进这一步时渲染的那个元素上。
    if (st.lock) {
      /* 锁只看「本步该不该锁」+「玩家是不是已经点过了」，不再看目标当下是否可见。
         旧版用 visible 做条件，于是两处漏洞：
         ① 目标还没渲染（等客人/结算页正在画）时锁被解掉，整屏可点；
         ② 高亮还有 60ms 的重算延迟，窗口内玩家点别的菜照样生效，
            于是“教程一直在指老地方、界面早就不变了”（真机反馈）。 */
      if (doDom) tutLock(!tutClickOK && !tutHoldNow());
    }
    // 文案跟着状态走：这一步的 textFn 每 60ms 重算一次（翻锅 n/8、口味对上没），变了就换
    // 旧版只在“进这一步/换屏”时算文字，所以点完按钮文字永远是开头那句，看起来像没反应。
    if (doDom && st.textFn) {
      var ttl = null;
      try { ttl = st.textFn(D) || null; } catch (e) { ttl = null; }
      if (ttl && ttl !== tutTextNow) {
        tutTextNow = ttl;
        var tnl = $('tutText');
        if (tnl) txt(tnl, ttl);
      }
    }
    // 目标可能晚于本步渲染才出现，定时补挂高亮
    // （条件里必须带 selFn：只写了 selFn 的步骤以前永远不会跟着状态换高亮）
    if (doDom && (st.sel || st.selFn)) {
      var liveSel = stepSel(st, D);
      var live = liveSel ? document.querySelector(liveSel) : null;
      tutSelNow = liveSel;
      if (live && live !== tutHL) {
        if (tutHL) tutHL.classList.remove('tut-hl');
        live.classList.add('tut-hl'); tutHL = live;
      }
      if (live) tutSpot(live); else { tutSpotInfo = null; tutSpotOff(); }
    }
    var ok = false;
    // show()：这一步现在适不适合弹（比如“扫地”必须锅空着）——不适合就往后放，不弹高亮
    var canShow = true;
    try { if (st.show) canShow = !!st.show(S, D); } catch (e) { canShow = true; }
    if (!canShow) {
      if (tutHL) { tutHL.classList.remove('tut-hl'); tutHL = null; }
      tutLock(false);
      return;
    }
    try { ok = !!st.done(S, D); } catch (e) { ok = false; }
    if (ok) { tutI++; tutIAt = Date.now(); if (tutI >= TUT.length) { tutEnd(); return; } tutRender(S); }
  }
  function tutStart() {
    if (!global.__tutGuard) {
      global.__tutGuard = true;
      document.addEventListener('pointerdown', function (ev) {
        if (!tutActive) return;
        var st = TUT[tutI];
        if (!st || !st.lock || !tutHL) return;
        if (tutHL === ev.target || tutHL.contains(ev.target)) return;
        float('先点高亮的地方 👆', '#ffd08a');
        if (global.UI && UI.shake) UI.shake(0.25);
      }, true);
    }
    if (tutActive) return;
    tutActive = true; tutI = 0; tutIAt = Date.now();
    var b = $('tutSkip');
    if (b && !b.__bound) {
      b.__bound = 1;
      var skip = function (ev) {
        if (ev) { ev.stopPropagation(); if (ev.cancelable) ev.preventDefault(); }
        tutEnd();
        float('教程已跳过 · 随时能重玩', '#ffe0a8');
      };
      b.style.pointerEvents = 'auto';
      b.addEventListener('pointerdown', skip);
      b.addEventListener('click', skip);
    }
    tutRender({ phase: 'home' });
  }
  function tutIsOn() { return tutActive; }
  function curPhase() { return lastPhase; }   // 教程判定要看“当前是哪一屏”，S.phase 只覆盖玩法阶段
  function tutScreen() {
    /* 从“最上层”开始找：结算是盖在首页上的遮罩屏，两者会同时是可见状态，
       旧实现从 scHome 开始找，就把结算页当成了首页——教程气泡于是留在结算页上。 */
    var list = ['scSet', 'scBoard', 'scUp', 'scCityBuy', 'scCity', 'scResult', 'scServe', 'scRide', 'scPick', 'scHome'];
    for (var i = 0; i < list.length; i++) {
      var e = $(list[i]);
      if (e && !e.classList.contains('hide')) return list[i];
    }
    return '';
  }

  function showPhase(p) {  // eslint-disable-line
    if (p === lastPhase) return;
    lastPhase = p;
    // 结算/买店这种「阅读页」要藏掉顶角的工具按钮，否则压在面板上
    if (global.document && document.body) document.body.classList.toggle('page-read', p === 'result' || p === 'cityShop' || p === 'up' || p === 'board' || p === 'pick' || p === 'set' || p === 'lim');
    var map = {
      home: 'scHome', pick: 'scPick', up: 'scUp', board: 'scBoard', set: 'scSet', lim: 'scLim',
      ride: 'scRide', setup: null, serve: 'scServe', alert: 'scServe',
      chase: 'scRide', result: 'scResult',
      city: 'scCity', cityShop: 'scCityBuy'
    };
    ['scHome', 'scPick', 'scSet', 'scUp', 'scBoard', 'scRide', 'scServe', 'scResult', 'scCity', 'scCityBuy', 'scLim', 'alertBox', 'setupTip', 'packBar'].forEach(function (id) {
      var n = $(id);
      if (n) n.classList.add('hide');
    });
    var target = map[p];
    if (target) $(target).classList.remove('hide');
    /* 进设置页就重算一次：存档健康度是实时值，不能只靠按钮回调刷新 */
    if (p === 'set') { try { paintSetStat(); } catch (e) {} }
    // 弹窗类屏（家里/升级/纪录/结算）遮住 HUD，否则金额胶囊会压在面板标题上
    document.body.dataset.phase = p;
    document.body.classList.toggle('modal', p === 'home' || p === 'up' || p === 'board' || p === 'set' || p === 'result' || p === 'pick' || p === 'city' || p === 'cityShop' || p === 'lim');

    $('hud').classList.toggle('on', p === 'ride' || p === 'serve' || p === 'alert' || p === 'chase' || p === 'result');
    $('danger').classList.toggle('on', p === 'alert' || p === 'chase');
    /* 环境床：在街上（摆摊/骑车/被追）满音量；屋里、菜单、结算降到很低——
       不这样做的话，结算页读数字时背景还是一群人说话，很吵。 */
    try {
      var ambMode = (p === 'serve' || p === 'alert' || p === 'ride' || p === 'chase') ? 'night'
        : (p === 'home' ? 'low' : 'low');
      SFX.amb(ambMode);
    } catch (e) {}

    var bg = $('homeBg');
    var showBg = (p === 'home' || p === 'up' || p === 'pick' || p === 'board' || p === 'set' || p === 'city');
    if (bg) bg.classList.toggle('off', !showBg);
    // 纯 3D 摆摊场景，无需 2D 舞台层
    if (showBg) {
      // 室内/菜单界面使用手绘插画背景，暂停 3D 室内渲染省电
      try { World.setCanopy(false); World.resetStall(); World.setPhase('home'); } catch (e) {}
    }
    if (p === 'home') {
      refreshHome();
      // 插屏：回首页时给一次（内部 2 分钟节流，无 ID / 无 SDK 自动跳过）
      try {
        if (global.Ads && !Ads.isBackground()) {
          var lastIs = +(global.__lastInterstitialShown || 0);
          if (Date.now() - lastIs > 120000) {
            Ads.showInterstitial().then(function (r) { if (r === 'shown') global.__lastInterstitialShown = Date.now(); });
          }
        }
      } catch (e) {}
    }
    if (p === 'pick') showPick();
    if (p === 'city') showCity();
    if (p === 'cityShop') showCityBuy();
    if (p === 'up') showUp();
    if (p === 'board') showBoard();
    if (p === 'serve' || p === 'alert') {
      $('scServe').classList.remove('hide');
      if (p === 'alert') $('alertBox').classList.remove('hide');
      $('queuePill').style.display = '';
      // 警报时把巡查条/排队/赌注都让位，只留倒计时和大红按钮
      var al = p === 'alert';
      $('patrolBig').style.visibility = al ? 'hidden' : '';
      $('queuePill').style.visibility = al ? 'hidden' : '';
      if ($('betPill')) $('betPill').style.visibility = al ? 'hidden' : '';
      refreshServeUi(G.day());
    }
    if (p === 'ride' || p === 'chase') {
      $('scRide').classList.remove('hide');
      $('chaseDist').classList.toggle('hide', p !== 'chase');
      $('rideHint').innerHTML = p === 'chase'
        ? '<i>按住下方猛蹬<small>甩开 ' + G.CFG.chaseEscape + ' 米即逃脱</small></i>'
        : '<i>轻点左右屏幕切道<small>自动巡航 · 踩黄箭加速</small></i>';
      $('rideHint').classList.toggle('fade', p === 'ride');
      if ($('btnBoost')) $('btnBoost').textContent = p === 'chase' ? '⚡ 按住猛蹬甩开巡检' : '⚡ 按住加速';
      if ($('laneBtns')) $('laneBtns').style.display = p === 'chase' ? 'none' : '';
      $('rideLbl').textContent = p === 'chase' ? '逃走' : ('前往' + (G.day() ? G.day().place.name : '摊位'));
    }
    if (p === 'setup') {
      $('setupTip').classList.remove('hide');
      $('setupText').textContent = '支摊中…';
      /* 每晚重画菜架：dishPool() 看的是当天，菜是随天数解锁的 */
      if (paintShelf) paintShelf();
    }
    /* 摆摊时也重画一次：限定菜可能在限定面板里刚解锁，回到菜架得立刻看到 */
    if (p === 'serve' && paintShelf) paintShelf();
    if (p === 'serve' && typeof paintLimEntry === 'function') paintLimEntry();
    if (p === 'result') refreshHud();
    refreshHud();
  }

  /* ---------------------------------------------------------------- HUD */
  function refreshHud() {
    var S = G.S, D = G.day();
    var inRun = !!D && ['serve','alert','wait','setup','ride','chase'].indexOf(S.phase) >= 0;
    var takings = inRun ? (D.takings || 0) : 0;
    $('hMoney').textContent = wx(S.money + takings);
    $('hDay').textContent = S.day;
    $('hRep').textContent = Math.round(S.rep);
    var stam = inRun ? D.stamina : G.UP.bike.stamina[S.bike - 1];
    var max = inRun ? D.staminaMax : G.UP.bike.stamina[S.bike - 1];
    $('stamFill').style.width = Math.max(0, Math.min(100, stam / max * 100)) + '%';
    $('stamFill').style.background = stam / max < 0.25 ? '#ff6a4a' : '#57a35a';
    try { adTrafficPaint(); } catch (e) {}
  }

  /* ---------------------------------------------------------------- 各阶段每帧 */
  /* 骑游：路过店门口出现进店按钮 */
  function tourBtn(name, poor, spent) {
    var b = $('tourBtn');
    if (!b) return;
    if (!name) { b.classList.add('hide'); return; }
    b.classList.remove('hide');
    b.textContent = spent ? ('今晚已买过 · ' + name)
      : poor ? ('钱不够 · ' + name)
        : ('进店 · ' + name);
    b.classList.toggle('poor', !!(poor || spent));
  }

  function speedHot(D) {
    var so = document.querySelector('.speedo');
    if (so) so.classList.toggle('hot', !!(D && (D.holdRide || D.sprint)));
  }

  function rideTick(D) {
    var p = Math.max(0, Math.min(1, D.rideDist / G.CFG.rideLen));
    $('rideFill').style.width = (p * 100) + '%';
    $('speedNum').textContent = Math.round(D.speed * 3.6);
    speedHot(D);
    var left = Math.max(0, (D.rideLen || G.CFG.rideLen) - D.rideDist);
    var nm = D.place ? D.place.name : '摊位';
    var dv = G.day();
    if (dv && dv.cityInfo) {
      var cl = (dv.rideLen || G.CFG.rideLen) - (dv.rideDist || 0);
      $('rideLbl').textContent = cl < 0.5 ? ('到了 ' + dv.cityInfo.name) : ('前往' + dv.cityInfo.name + ' · ' + Math.ceil(cl) + 'm');
      return;
    }
    if (D.cityReturn) {
      $('rideLbl').textContent = left < 0.5 ? '到家了' : ('回家 · ' + Math.ceil(left) + 'm');
      return;
    }
    if (D.tour) {
      $('rideLbl').textContent = '街上逛逛 · 找家店停车';
      return;
    }
    $('rideLbl').textContent = left < 0.5 ? ('到了 ' + nm) : ('前往' + nm + ' · ' + Math.ceil(left) + 'm');
  }

  function chaseTick(D) {
    $('rideFill').style.width = Math.max(0, Math.min(100, D.chaserGap / G.CFG.chaseEscape * 100)) + '%';
    $('chaseNum').textContent = Math.max(0, D.chaserGap).toFixed(1);
    $('speedNum').textContent = Math.round(D.speed * 3.6);
    speedHot(D);
    // 巷口提示：既要显示方向，也要显示还剩多少时间（不然只能乱撞）
    var h = G.chaseHint && G.chaseHint();
    var lbl = $('rideLbl');
    if (lbl) {
      if (h) {
        var left = Math.ceil(h.left * 10) / 10;
        lbl.textContent = (h.side < 0 ? '◀ 左巷 ' : '右巷 ▶ ') + left.toFixed(1) + 's';
        lbl.classList.add('alley');
      } else {
        lbl.classList.remove('alley');
      }
    }
    refreshHud();
  }

  function alertTick(D) {
    $('alertTtl').textContent = '巡检来了！ ' + Math.max(0, D.alertT).toFixed(1) + 's';
    $('alertSub').textContent = D.packHeld ? '正在收摊… 按住别松' : '按住「收摊」把锅端走 · 收完才能跑';
    var pb = $('packBar');
    pb.classList.remove('hide');
    sty(pb.firstElementChild, 'width', (D.packProg * 100) + '%');
  }

  function setupTick(p) {
    $('setupFill').style.width = (Math.min(1, p) * 100) + '%';
    if (p > 0.85) $('setupText').textContent = '点火…';
    else if (p > 0.4) $('setupText').textContent = '摆锅…';
  }

  /* 顾客头顶的「要什么菜」气泡：DOM 覆盖层 + 每帧投影定位。
     用 DOM 而不是 3D sprite：近景下 3D 卡片会被锅沿/桌沿裁掉，字号也不可控。 */
  var cbSlots = null;
  function ensureCustBubs() {
    if (cbSlots) return cbSlots;
    var box = $('custBubs');
    if (!box) return null;
    cbSlots = [];
    for (var i = 0; i < 4; i++) {
      var d = document.createElement('div');
      d.className = 'cb';
      d.innerHTML = '<span class=cb-em></span><span class=cb-nm></span><span class=cb-bar><i></i></span>';
      box.appendChild(d);
      cbSlots.push({ el: d, em: d.querySelector('.cb-em'), nm: d.querySelector('.cb-nm'), bar: d.querySelector('.cb-bar i'), key: '' });
    }
    return cbSlots;
  }
  function refreshCustBubs(D) {
    var slots = ensureCustBubs();
    if (!slots) return;
    var q = (D && D.queue) || [];
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i], item = q[i];
      /* 队首的菜名已经在大气泡里了（重复 + 会压住提示条/锅口），小标签只服务排队的人 */
      if (!item || i === 0) { s.el.classList.remove('on'); continue; }
      var p = global.World && World.custHead ? World.custHead(item.slot === undefined ? i : item.slot) : null;
      if (!p) { s.el.classList.remove('on'); continue; }
      if (s.key !== item.dish.id) {
        s.key = item.dish.id;
        s.em.textContent = item.dish.emoji || '🍽';
        s.nm.textContent = item.dish.short || item.dish.name || '';
      }
      var px2 = Math.max(0.07, Math.min(0.93, p.x));
      var py2 = Math.max(0.15, Math.min(0.42, p.y));
      s.el.style.left = (px2 * 100).toFixed(2) + '%';
      s.el.style.top = (py2 * 100).toFixed(2) + '%';
      var r2 = Math.max(0, Math.min(1, item.left / item.max));
      s.bar.style.width = (r2 * 100).toFixed(0) + '%';
      s.el.classList.toggle('hot', r2 < 0.25);
      s.el.classList.toggle('warn', r2 >= 0.25 && r2 < 0.5);
      s.el.classList.add('on');
    }
  }

  function refreshServeUi(D) {
    if (!D) return;
    var front = D.queue && D.queue[0];
    var wantId = front ? front.dish.id : null;
    var dishId = D.dish ? D.dish.id : null;
    var qn = D.queue ? D.queue.length : 0;
    var kind = front ? (front.kind || 'normal') : '';
    var chili = (D.season && D.season.chili) || 0;
    var wantChili = front && front.want ? (front.want.chili || 0) : 0;
    var shelfOff = !!D.dish || D.packProg >= 1;
    // 结构签名：排队人没变、锅没变、辣度没变 → 下面这一大块（菜架 want/disabled、
    // 排队胶囊、气泡文案/身份/菜名）全部跳过，只留每帧都得动的“等餐条”
    var sig = wantId + '|' + dishId + '|' + qn + '|' + kind + '|' + chili + '|' + wantChili + '|' + (shelfOff ? 1 : 0);
    if (sig === lastSvcSig) {
      if (front && G.phase() !== 'alert') {
        var patPct0 = Math.max(0, Math.min(100, front.left / front.max * 100));
        sty($('obPat'), 'width', patPct0 + '%');
        var ob0 = $('orderBubble');
        if (ob0) ob0.classList.toggle('urgent', patPct0 < 30);
      }
      return;
    }
    lastSvcSig = sig;
    if (wantId !== lastWant) {
      lastWant = wantId;
      var sh = $('shelf'), tgt = null;
      Array.prototype.forEach.call(sh.children, function (b) {
        var on = b.getAttribute('data-dish') === wantId;
        b.classList.toggle('want', on);
        if (on) tgt = b;
      });
      /* 客一点单，菜架自己滚到那道菜（用户：`我们希望自己滚动到那个菜上，然后用户可以直接点，
         不要自己手动拖动`）——居中显示，旁边还看得到上一道下一道 */
      if (tgt && sh.scrollTo) {
        var dx = tgt.getBoundingClientRect().left - sh.getBoundingClientRect().left;
        var wantLeft = Math.max(0, sh.scrollLeft + dx - (sh.clientWidth - tgt.offsetWidth) / 2);
        try { sh.scrollTo({ left: wantLeft, behavior: 'smooth' }); }
        catch (e) { sh.scrollLeft = wantLeft; }
      }
    }
    Array.prototype.forEach.call($('shelf').children, function (b) { dis(b, shelfOff); });
    // 扫地的按钮已移除：垃圾机制在 game.js plate() 里停用后，地面永远是干净的，
    // 留一个永远灰着的 🗑 只会让新手以为“我漏了什么”，教程也因此卡死过（见 HANDOFF）
    refreshCustBubs(D);
    var qp = $('queuePill');
    if (qp) htm(qp, '排队 ' + qn + (front ? ' · ' + dishIco(front.dish, 'inl') : ''));
    var ob = $('orderBubble');
    if (ob) {
      if (front && G.phase() !== 'alert') {
        ob.classList.remove('hide');
        var ca = CUST_AVAS[(front.who || 0) % CUST_AVAS.length];
        var obEm = $('obEm');
        if (obEm) obEm.innerHTML = dishIco(front.dish);
        txt($('obName'), ca.name + ' · ' + front.dish.name);
        // 顾客具体要求（辣度 / 加料）单独一行，颜色跟着匹配状态变
        var wk = $('obWant');
        if (wk && front.want) {
          var wt = G.wantText(front.want);
          txt(wk, wt);
          // 还没下锅是中性色；下了锅才分红绿
          var started = !!D.dish;
          var gotC = (D.season && D.season.chili) || 0;
          var okC = started && gotC === (front.want.chili || 0);
          wk.classList.toggle('ok', okC);
          wk.classList.toggle('bad', started && !okC);
        }
        // 身份标签：回头客金色、挑剔客红色（也改气泡边框色）
        var kd = front.kind || 'normal';
        if (ob.classList.contains('k-regular') !== (kd === 'regular')) ob.classList.toggle('k-regular', kd === 'regular');
        if (ob.classList.contains('k-picky') !== (kd === 'picky')) ob.classList.toggle('k-picky', kd === 'picky');
        var ke = $('obKind');
        if (ke) {
          ke.classList.toggle('hide', kd === 'normal');
          if (kd !== 'normal') txt(ke, kd === 'regular' ? '★ 熟客' : '! 挑剔');
        }
        var patPct = Math.max(0, Math.min(100, front.left / front.max * 100));
        // 气泡跟着客人头顶走：以前写死在顶部中间，客人站哪儿都跟他对不上
        var hp = (global.World && World.custHead) ? World.custHead(front.slot === undefined ? 0 : front.slot) : null;
        if (hp) {
          var bx2 = Math.max(0.13, Math.min(0.87, hp.x)) * 100;
          // 教程气泡在第 2 晚占着右上，这时把客人气泡往下压一点，两个不要叠
          var tutOn = (function () { var te = $('tutTip'); return !!(te && !te.classList.contains('hide')); })();
          /* 上限定在 27%：以前 46% 会把气泡压到锅口上（客人就站在锅后头），
             第一人称看锅被挡一半。锅口大约从 38% 开始，27% 刚好留缝。 */
          var capY = tutOn ? 32 : 27;
          var by2 = Math.max(20, Math.min(capY, hp.y * 100 - 3.5));
          memo(ob, 'obp', bx2.toFixed(1) + ',' + by2.toFixed(1), function (v) {
            var a2 = v.split(',');
            ob.style.setProperty('--obx', a2[0] + '%');
            ob.style.setProperty('--oby', a2[1] + '%');
          });
        }
        sty($('obPat'), 'width', patPct + '%');
        ob.classList.toggle('urgent', patPct < 30);
        txt($('obTag'), D.dish ? (D.dish.id === front.dish.id ? '正在炒' : '炒错菜') : '客点');
      } else {
        ob.classList.add('hide');
      }
    }
  }

  /* ---- 热路径去抖 ----
     每帧都会跑的东西：值没变就别碰 DOM。
     Chromium 里 className / textContent / style 即使写入相同值也会产生 mutation 记录，
     60fps 下就是每秒上千次样式重算（实测优化前 1725 次/秒）。 */
  function memo(el, key, val, fn) {
    if (!el) return;
    var m = el.__m || (el.__m = {});
    if (m[key] === val) return;
    m[key] = val;
    fn(val);
  }
  function txt(el, v) { memo(el, 't', v, function () { el.textContent = v; }); }
  function htm(el, v) { memo(el, 'h', v, function () { el.innerHTML = v; }); }
  function cls(el, v) { memo(el, 'c', v, function () {
    // SVG 元素的 className 是只读属性，必须走 setAttribute（否则整个 tick 抛异常）
    if (el.namespaceURI === 'http://www.w3.org/2000/svg') el.setAttribute('class', v);
    else el.className = v;
  }); }
  function sty(el, k, v) { memo(el, 's:' + k, v, function () { el.style[k] = v; }); }
  function styv(el, k, v) { memo(el, 'v:' + k, v, function () { el.style.setProperty(k, v); }); }
  function dis(el, v) { memo(el, 'd', v, function () { el.disabled = v; }); }

  var WOK_CIRC = 2 * Math.PI * 96; // r=96 -> 603.19（里圈：熟度）
  var WOK_CIRC_Z = 2 * Math.PI * 104; // r=104 -> 653.45（外圈：绿区）
  function positionWokHud() {
    var hud = $('wokHud');
    if (!hud || !global.World || !World.wokScreen) return;
    var p = World.wokScreen();
    if (!p || !isFinite(p.x) || !isFinite(p.y)) return;
    var vw = window.innerWidth || 780;
    var vh = window.innerHeight || 360;
    // 贴合 3D 铁锅屏幕投影，同时保证不越过顶栏/底栏边界
    var cx = p.x * vw;
    var cy = p.y * vh;
    // 环跟着锅一起缩：写死 164px 时高位机位下环会大出一圈、悬在锅上面
    var rad = (p.r && isFinite(p.r)) ? p.r : Math.min(vw, vh) * 0.21;
    var size = Math.round(Math.max(96, Math.min(vw * 0.42, rad * 2.42)));
    // 钳进可视区：极端机位下锅的投影会跑到顶栏后面或屏幕外，环整个消失
    var half = size / 2;
    var padX = 8, padTop = 58, padBottom = 108;
    cx = Math.max(half + padX, Math.min(vw - half - padX, cx));
    cy = Math.max(half + padTop, Math.min(vh - half - padBottom, cy));
    sty(hud, 'left', Math.round(cx) + 'px');
    sty(hud, 'top', Math.round(cy) + 'px');
    sty(hud, 'width', size + 'px');
    sty(hud, 'height', size + 'px');
  }

  function serveTick(D) {
    positionWokHud();
    /* 备菜时整块锅边读表（绿弧/指针/提示胶囊）先让位：镜头推到砧板上，它正好压在豆角上 */
    var _hud0 = $('wokHud');
    if (_hud0) _hud0.classList.toggle('hide', !!D.prep);
    if (D.prep) {
      /* 镜头已在砧板特写上：订单气泡/排队气泡会直接盖住食材，先收起来；
         出备菜时把结构签名清掉，下一帧重新渲染气泡与菜架状态 */
      var _ob = $('orderBubble'); if (_ob) _ob.classList.add('hide');
      refreshCustBubs(null);
      lastSvcSig = '';
      return;
    }
    var pct = Math.min(100, Math.max(0, D.doneness || 0));
    var _bd = G.band ? G.band() : [G.CFG.readyMin, G.CFG.readyMax];
    var canServe = !!(D.dish && D.burned01 <= 0.85 && D.doneness >= _bd[0]);   // == Game.canPlate()
    var ready = canServe;
    var hotBurn = !!(D.dish && (D.burned01 > 0 || D.doneness > _bd[1]));
    // 糊透的锅也要能刷（见 game.js washPan 的 scrapped 分支）
    var needWash = (!D.dish && !!D.panDirty) || (!!D.dish && D.burned01 >= 0.85);

    // 贴锅环形熟度弧（只占底部 240° 弧或整圈，这里采用 260° 敞口圆弧，顶部留给视觉）
    var arcSpan = WOK_CIRC * 0.72;
    var arcSpanZ = WOK_CIRC_Z * 0.72;
    var wrZone = $('wrZone');
    // 绿弧跟着当前菜的实际窗口走（不同菜窗口不一样、挑剔客还会收窄）
    var bd = G.band ? G.band() : [G.CFG.readyMin, G.CFG.readyMax];
    if (wrZone) {
      var sig = D.dish ? (bd[0].toFixed(1) + '-' + bd[1].toFixed(1)) : 'idle';
      if (wrZone._sig !== sig) {
        wrZone._sig = sig;
        var zStart = (bd[0] / 100) * arcSpanZ;
        var zLen = Math.max(2, ((bd[1] - bd[0]) / 100) * arcSpanZ);
        wrZone.style.strokeDasharray = zLen.toFixed(1) + ' ' + WOK_CIRC_Z.toFixed(1);
        wrZone.style.strokeDashoffset = (-zStart).toFixed(1);
        // 绿区上下沿各一小段暗线：窗口从这开始、到这结束
        var ea = $('wrEdgeA'), eb = $('wrEdgeB');
        if (ea) { ea.style.strokeDasharray = '2.6 ' + WOK_CIRC_Z.toFixed(1); ea.style.strokeDashoffset = (-(zStart - 1.3)).toFixed(1); }
        if (eb) { eb.style.strokeDasharray = '2.6 ' + WOK_CIRC_Z.toFixed(1); eb.style.strokeDashoffset = (-(zStart + zLen - 1.3)).toFixed(1); }
      }
    }
    var wrFill = $('wrFill');
    if (wrFill) {
      var fLen = D.dish ? (pct / 100) * arcSpan : 0;
      // 进绿区变亮、越过绿区顶（要糊了）变红：一眼能看出“还差多少 / 过没过头”
      var overBand = !!(D.dish && D.doneness > bd[1]);
      sty(wrFill, 'strokeDasharray', fLen.toFixed(1) + ' ' + WOK_CIRC.toFixed(1));
      cls(wrFill, 'wr-fill' + (overBand ? ' over' : hotBurn ? ' hot' : ready ? ' ready' : ''));
    }
    // “你在这里”指针：沿 260° 弧走到当前熟度位置（弧从 3 点钟起顺时针，整圈再转 140°）
    var wdot = $('wrDot'), wdotIn = $('wrDotIn');
    if (wdot) {
      var th = (0.72 * 360 * (pct / 100) - 0) * Math.PI / 180;
      var dx = 110 + 96 * Math.cos(th), dy = 110 + 96 * Math.sin(th);
      var on = !!(D.dish && pct > 0);
      sty(wdot, 'opacity', on ? 1 : 0);
      if (on) {
        wdot.setAttribute('cx', dx.toFixed(1));
        wdot.setAttribute('cy', dy.toFixed(1));
        if (wdotIn) { wdotIn.setAttribute('cx', dx.toFixed(1)); wdotIn.setAttribute('cy', dy.toFixed(1)); }
        cls(wdot, 'wr-dot' + (overBand ? ' over' : hotBurn ? ' hot' : ready ? ' ready' : ''));
      }
      if (wdotIn) sty(wdotIn, 'opacity', on ? 1 : 0);
    }

    var hud = $('wokHud');
    if (hud) {
      hud.classList.toggle('cooking', !!D.dish);
      hud.classList.toggle('ready', ready);
      hud.classList.toggle('hot', hotBurn);
      hud.classList.toggle('dirty', needWash);
    }

    // 镬气翻炒点数（8 颗小火苗豆）
    var pips = $('wokPips');
    if (pips) {
      var st = D.dish ? Math.min(G.CFG.stirNeed, D.stirCount || 0) : 0;
      pips.classList.toggle('hide', !D.dish);
      pips.classList.toggle('done', !!D.dish && st >= G.CFG.stirNeed);
      if (D.dish) {
        for (var pi = 0; pi < pips.children.length; pi++) {
          pips.children[pi].classList.toggle('lit', pi < st);
        }
      }
    }

    // 连击的奖励是“小费”不是客流（game.js comboTip：8 连起 ×1.30）。
    // 很多玩家看到连击数字跳却不知道它有什么用，首次到 3 连时说一句
    if (D.combo >= 3) tipOnce('combo', '连击越高小费越多：8 连起 ×1.30 —— 手顺比多接单更值钱');

    /* 35% 的单子会要「多葱 / 加蛋」，以前一句都没教过：不加 ×0.84，玩家只觉得莫名少钱。
       首次碰到这种单子时，把高亮直接指到对应那个罐子上。 */
    try {
      var fr = D.queue && D.queue[0];
      var ek = fr && fr.want && fr.want.extra;
      if (D.dish && ek && !(D.season && D.season[ek] > 0)) {
        tipOnce('extra', '他要「' + (ek === 'egg' ? '加蛋' : ek === 'scallion' ? '多葱' : '辣子多') +
          '」· 点右边那个罐子；加料到位 ×1.10，忘了 ×0.84', '.sc-' + ek);
      }
    } catch (e) {}

    // 锅口状态短提示
    var ico = '🍳';
    var hint = (G.prepOn && G.prepOn()) ? '先点菜品选料 · 砧板上切好再下锅' : '点下方菜品下锅';
    if (needWash) {
      ico = '🧽';
      hint = '左右擦锅 / 点一下刷锅';
    } else if (D.dish) {
      if (D.burned01 >= 0.85) { ico = '🧽'; hint = '糊透了 · 刷锅倒掉重炒'; }
      else if (D.burned01 > 0) {
        ico = '🥵'; hint = '已经糊味了 · 马上出锅（扣分）';
        // 首次糊味：把“糊=这单价钱腰斩 + 锅脏了得先刷锅”的代价说清楚
        // （胶囊里只写了“扣分”，新手读不出后果）
        tipOnce('burn', '糊味让这单价钱腰斩，锅脏了还得先刷锅——火太大就往小火拉', '#heatRow');
      }
      else if (hotBurn) { ico = '⚠️'; hint = '要糊了！点下面「出锅」或拉小火'; }
      else if (ready) { ico = '🔥'; hint = '火候到了 · 点下面「出锅」'; }
      else {
        ico = dishIco(D.dish);
        var nowV = (G.now ? G.now() : performance.now());
        if (D.verb === 'flip') {
          if (nowV >= D.flipOpenAt && nowV <= D.flipCloseAt) {
            ico = '🍳';
            hint = '就是现在 · 点「翻面」' + (D.flipN || 0) + '/' + D.flipNeed;
          } else {
            hint = '等这一面焦了再翻 · 点右侧翻面 ' + (D.flipN || 0) + '/' + D.flipNeed;
          }
        } else if (D.verb === 'fry') {
          if (nowV < D.fryOpenAt) {
            ico = '⏱️';
            hint = '已下锅 · 这几秒可以腾手去收钱';
          } else if (nowV <= D.fryCloseAt) {
            ico = '🥢';
            hint = '冒泡了 · 点「捞起来」！';
          } else {
            ico = '🥵';
            hint = '炸过了 · 赶快捞！';
          }
        } else {
          var stNow = Math.min(G.CFG.stirNeed, D.stirCount || 0);
          hint = (stNow >= G.CFG.stirNeed ? '翻匀了 · 等熟度进绿区' : ('搓锅翻炒 ' + stNow + '/' + G.CFG.stirNeed));
        }
      }
    }
    var wpi = $('wpIco');
    if (wpi) { if (ico.charAt(0) === '<') wpi.innerHTML = ico; else txt(wpi, ico); }
    txt($('potHint'), hint);

    // 浮现「出锅 ↑」按钮（刷锅合并到常驻「颠锅」大键里，不再单独飘一个）
    // 出锅入口只留底部大按钮（#btnToss 熟了会自动变成「出锅」）。
    // 以前锅边还飘一个圆形「↑出锅」+ 锅口胶囊里的“上滑出锅”，一个动作三处提示，玩家不知道点哪个。
    var plBtn = $('btnPlate');
    if (plBtn) plBtn.classList.add('hide');
    /* 铁板/油炸专用键。铁板鲏鱼与牛柳要「翻面」两次/三次，臭豆腐要「捞起来」，
       以前只能靠点锅面这个隐形操作 —— 现在给一个看得见、按得着的键，
       并且把窗口做成环形倒计时，不用背秒数就知道该什么时候按。 */
    var fbBtn = $('btnFlip');
    if (fbBtn) {
      /* 熟了就把位置让给「出锅」：以前 flip/fry 类（铁板鱿鱼、牛柳、油炋豆腐）
         一直占着翻面键，而 #btnToss 对这两类被无条件隐藏、#btnPlate 又被上面强制 hide，
         结果熟到 100 也没任何能点的出锅键——鲏鱼直接卡死。 */
      var fbShow = !!(D.dish && !needWash && D.burned01 < 0.85 && (D.verb === 'flip' || D.verb === 'fry') && !canServe);
      fbBtn.classList.toggle('hide', !fbShow);
      if (fbShow) {
        var nowV3 = (G.now ? G.now() : 0);
        var fa = D.verb === 'flip' ? D.flipOpenAt : D.fryOpenAt;
        var fz = D.verb === 'flip' ? D.flipCloseAt : D.fryCloseAt;
        var fOpen = nowV3 >= fa && nowV3 <= fz;
        var fProg = fOpen ? (fz - nowV3) / Math.max(1, fz - fa) : 0;
        fbBtn.classList.toggle('open', fOpen);
        styv(fbBtn, '--p', (fProg * 360).toFixed(0) + 'deg');
        var flI = $('flIco'), flL = $('flLbl');
        if (flI) txt(flI, fOpen ? '✨' : (D.verb === 'flip' ? '🍳' : '⏱️'));
        if (flL) txt(flL, D.verb === 'flip'
          ? (fOpen ? '现在翻！' : ('翻面 ' + (D.flipN || 0) + '/' + (D.flipNeed || 2)))
          : (fOpen ? '现在捞！' : '炸到冒泡'));
      }
    }

    // 常驻「颠锅」：下锅后出现，脏锅时变成「刷锅」，熟了变绿提示可以出锅
    var tsBtn = $('btnToss');
    if (tsBtn) {
      var tsShow = (!!D.dish || needWash) && (!D.dish || !(D.verb === 'flip' || D.verb === 'fry') || canServe);
      tsBtn.classList.toggle('hide', !tsShow);
      tsBtn.classList.toggle('ready', canServe);
      tsBtn.classList.toggle('dirty', !!needWash);
      var tsLbl = tsBtn.querySelector('span');
      var tsIco = tsBtn.querySelector('b');
      var burnt = !!(D.dish && D.burned01 > 0);
      if (tsLbl) txt(tsLbl, needWash ? '刷锅' : (canServe ? '出锅' : (burnt ? '没法颠' : '颠锅')));
      if (tsIco) txt(tsIco, needWash ? '🧽' : (canServe ? '✅' : (burnt ? '⚠️' : '🔥')));
    }

    // 底部菜架：炒菜中自动微退，不抢焦点
    var dock = $('serveDock');
    if (dock) dock.classList.toggle('cooking', !!D.dish);

    // 撒料罐 + 0/3 计数
    var sr = $('seasonRow');
    if (sr) {
      var show = !!D.dish && D.burned01 <= 0;
      sr.classList.toggle('hide', !show);
      if (show) {
        var used = D.season ? (D.season.scallion + D.season.chili + D.season.egg) : 0;
        txt($('seasonCap'), '撒料 ' + used + '/3');
        var lock = D.seasonCd > 0 || used >= 3;
        // 不用 disabled：disabled 的按钮不派发 click，玩家点了没有任何反馈，会以为没撒上去
        var frS = D.queue && D.queue[0], wtS = frS && frS.want;
        var needChili = !!(wtS && (wtS.spicy || 0) > ((D.season && D.season.chili) || 0));
        var needExtra = wtS && wtS.extra;
        [].forEach.call(sr.querySelectorAll('.season-btn'), function (b) {
          b.classList.toggle('locked', !!lock);
          var bk = b.getAttribute('data-k');
          var isNeed = !lock && ((bk === 'chili' && needChili) || (needExtra && bk === needExtra && !((D.season && D.season[bk]) > 0)));
          b.classList.toggle('need', !!isNeed);
        });
      }
    }

    // 擂台排名
    var rkEl = $('rivalChip');
    if (rkEl) {
      if (D.rivals) {
        var rk = G.rivalRank();
        rkEl.classList.remove('hide');
        var lead = rk.list[0];
        var gap = Math.round(Math.abs(lead.earn - D.takings));
        // 「4/4·落后 ¥88」没人看得懂：写成“第几名/共几家 · 差多少钱”
        htm(rkEl, '今晚擂台 · 第 ' + rk.rank + '/' + rk.of + ' 摊' +
          (rk.rank === 1 ? ' · 领先 ¥' + gap : ' · 差 ¥' + gap));
        rkEl.classList.toggle('lead', rk.rank === 1);
        rkEl.classList.toggle('gap', rk.rank !== 1);
      } else {
        rkEl.classList.add('hide');
      }
    }

    // 巡查 / 店铺营业倒计时
    var pb = $('patrolBig');
    // 事件「线路检修停电」：只遮画面，按钮与手势全部照旧
    var bo = $('boMask');
    if (bo) bo.classList.toggle('on', !!(D.blackoutEnd && D.blackoutEnd > (D.nightT || 0)));
    var isShop = D.limit > 0;
    var pv = isShop ? (D.shopT / D.limit * 100) : D.patrol;
    txt($('patrolLbl'), isShop ? ('营业 ' + Math.ceil(D.shopT) + 's') : '巡查');
    sty($('patrolFill'), 'width', pv + '%');
    var hot = isShop ? (D.shopT / D.limit < 0.2) : D.patrol > 70;
    pb.classList.toggle('hot', hot);
    /* 巡查临界：从 82% 开始红边心跳 + “嗒”声，越近越密。
       之前只有到 100% 才突然吹哨，玩家往往“莫名其妙被抓”——处罚很重但没预警，
       那不是紧张感，是倒霉。现在给 6~8 秒的可见截止期，跑不跑是玩家自己的决定。 */
    if (!isShop) {
      var crit = D.patrol >= 82;
      var dg = $('danger');
      if (dg) dg.classList.toggle('warn', crit && G.phase() === 'serve');
      if (crit && G.phase() === 'serve') {
        D._tickT = (D._tickT || 0) + 1;
        var gap = D.patrol >= 94 ? 12 : D.patrol >= 88 ? 18 : 26;   // 帧数
        if (D._tickT >= gap) { D._tickT = 0; try { SFX.sfx('tick'); } catch (e) {} }
      } else D._tickT = 0;
    } else {
      var dg2 = $('danger');
      if (dg2) dg2.classList.remove('warn');
    }
    sty($('patrolFill'), 'background', isShop
      ? (hot ? 'linear-gradient(90deg,#ffb03a,#ff4a2a)' : 'linear-gradient(90deg,#7fd07f,#9ad86a)')
      : (D.patrol > 70
        ? 'linear-gradient(90deg,#ffb03a,#ff4a2a)'
        : 'linear-gradient(90deg,#7fd07f,#ffd24a)'));

    // 收摊按钮状态（右下角拇指区 + 长按进度环）
    var btn = $('btnPack');
    var packPct = Math.round(D.packProg * 100);
    btn.classList.toggle('hot', G.phase() === 'alert');
    btn.classList.toggle('packing', D.packProg > 0.01);
    styv(btn, '--pack-p', String(packPct));
    txt(btn, D.packProg > 0.01
      ? '收 ' + packPct + '%'
      : (G.phase() === 'alert' ? '按住收摊！' : '收摊'));
    // 赌注条：待得越久客流越高、被查没收越狠（给「什么时候走」一个实时价格）
    var bet = $('betPill');
    if (bet) {
      if (isShop) {
        txt(bet, '营业中 · 没有巡检');
        cls(bet, 'bet');
      } else {
        var fine = Math.round(D.fineRate * 100);
        var step = D.betStep || 0;
        txt(bet, (D.rushT > 0 ? '🔥爆单 ×2 · ' : '') + '客流 ×' + G.betTraffic().toFixed(2) + ' · 被查没收 ' + fine + '%');
        cls(bet, 'bet' + (D.rushT > 0 ? ' hot' : step >= 5 ? ' hot' : step >= 2 ? ' warm' : ''));
      }
    }
    // 连击倍率：让人看见“手快就多钱”
    var cp = $('comboPill');
    if (cp) {
      var cb = D.combo || 0;
      if (cb <= 0) { cp.classList.add('hide'); }
      else {
        var mul = G.comboMult ? G.comboMult(cb) : (1 + Math.min(cb, 9) * 0.08);
        var tip = G.comboTip ? G.comboTip() : 1;
        cp.classList.remove('hide');
        txt(cp, '连击 ×' + mul.toFixed(2) + (tip > 1.001 ? ' · 小费+' + Math.round((tip - 1) * 100) + '%' : '') + (cb >= 8 ? ' 火爆' : ''));
        cp.classList.toggle('hi', cb >= 5);
      }
    }
    var pb2 = $('packBar');
    if (D.packProg > 0.01) { pb2.classList.remove('hide'); sty(pb2.firstElementChild, 'width', (D.packProg * 100) + '%'); }
    else if (G.phase() !== 'alert') pb2.classList.add('hide');

    refreshServeUi(D);
    // 顶部钱/天/口碑不需要 60fps 刷新（原来每帧重排 3 处 DOM），降到约 12fps
    if ((D._hudN = (D._hudN || 0) + 1) >= 5) { D._hudN = 0; refreshHud(); }
  }

  function beatHit(hit) {
    var t = $('beatTrack');
    t.classList.toggle('hit', !!hit);
    setTimeout(function () { t.classList.remove('hit'); }, 110);
  }

  /* ---------------------------------------------------------------- 结算 */
  function showResult(r) {
    /* 巡查红框只在摆摊时亮：结算是盖在夜市上的遮罩，攒下的 .warn 不清会一直红着，
       玩家会以为“我还在被追” */
    var dgR = $('danger'); if (dgR) dgR.classList.remove('warn');
    var title = r.caught ? '被逮住了' : r.reason === 'escape' ? '甩掉了！' : r.reason === 'close' ? '打烊'
      : r.reason === 'offline' ? '回来晚了' : '收摊回家';
    var icon = r.caught ? '😱 ' : r.reason === 'escape' ? '🏃 ' : r.reason === 'close' ? '🏪 '
      : r.reason === 'offline' ? '📴 ' : '🌙 ';
    var carryVal = (r.carry != null ? r.carry : r.net) || 0;
    $('resTitle').textContent = icon + title + ' · ' + r.place;
    $('resBig').textContent = wx(carryVal);
    countTo($('resBig'), 0, carryVal, 320);
    $('resGain').textContent = wx(r.takings);
    $('resFine').textContent = r.fine > 0 ? '-' + wx(r.fine) : wx(0);
    $('rowFine').classList.toggle('zero', !(r.fine > 0));
    $('rowFine').classList.toggle('fine-hit', r.fine > 0);
    $('rowRent').classList.toggle('zero', !(r.rent > 0));
    $('resRent').textContent = r.rent > 0 ? '-' + wx(r.rent) : wx(0);
    $('resCarry').textContent = wx(r.net);
    // 三笔账永远都列出来（带走 / 没收 / 房租），0 也写出来，账要看得清
    $('rowGain').style.display = '';
    $('rowFine').style.display = '';
    $('rowRent').style.display = '';
    var rvb = $('resRivals');
    if (rvb) {
      if (r.rivals && r.rivals.length) {
        rvb.classList.remove('hide');
        rvb.innerHTML = '<div class="rv-ttl">第 ' + r.rivalRank + ' 名' +
          (r.rivalRank === 1 ? '（街坊多塞了 6%）' : r.rivalRank === 2 ? '（多塞了 3%）' : '') + '</div>' +
          r.rivals.map(function (x, i) {
            return '<div class="rv-row' + (x.me ? ' me' : '') + '"><span>' + (i + 1) + '. ' + x.name + '</span>' +
              '<b>¥' + x.earn + '</b></div>';
          }).join('');
      } else rvb.classList.add('hide');
    }

    $('resBig').style.color = r.caught ? '#b8330f' : r.reason === 'escape' ? '#175c37' : '#221810';
    // 逛街增益的因果：没有这一行，玩家永远不知道那 80 块花得值不值
    var cn = $('resCity');
    if (cn) {
      if (r.offline) {
        /* 中途退出被补结算：把钱、罚款的来由说清楚，不让玩家以为丢档了 */
        cn.classList.remove('hide');
        cn.innerHTML = '📴 这一晚是中途退出的：出锅赚到的钱照给' +
          (r.fine > 0 ? '，但当时正在被巡检查，罚款照扣' : '，没跑掉的罚款不算');
      } else if (r.cityNote) {
        cn.classList.remove('hide');
        cn.innerHTML = '🌃 昨晚去了<b>' + r.cityNote.name + '</b> → ' + r.cityNote.tx;
      } else {
        cn.classList.add('hide');
      }
    }

    // 刀工结算：备菜不只是“多拿一点”，得告诉玩家今晚切得怎么样
    var rp = $('resPrepTip');
    if (rp) {
      var tl = r.prep || null, arr = [], winSum = 0, winN = 0;
      if (tl) Object.keys(tl).forEach(function (k) { arr.push([k, tl[k]]); });
      if (arr.length) {
        arr.sort(function (a, b) { return b[1] - a[1]; });
        var txts = arr.slice(0, 2).map(function (x) { return x[0] + (x[1] > 1 ? ' ×' + x[1] : ''); });
        rp.classList.remove('hide');
        rp.innerHTML = '🔪 今晚刀工：' + txts.join(' · ');
      } else {
        rp.classList.add('hide');
      }
    }
    // 结算的落差：光看一个数字不会兴奋，看“比昨天多多少 / 离纪录差多少”才会
    var last = r.prevCarry || 0, best = r.bestCarry || 0;
    var cmp = $('resCompare');
    if (cmp) {
      var net = Math.round(r.net);
      var parts = [];
      if (last <= 0 && best <= 0) parts.push('<span>第一晚 · 这局就是基准</span>');
      if (last > 0) {
        var d1 = net - last;
        var pct = Math.round(d1 / last * 100);
        parts.push('<span>上局 ' + wx(last) + ' <em class="' + (d1 >= 0 ? 'up' : 'dn') + '">' +
          (d1 >= 0 ? '▲+' : '▼') + pct + '%</em></span>');
      }
      if (best > 0) {
        var toBest = best - net;
        parts.push('<span>最佳 ' + wx(best) + ' <em class="' + (toBest > 0 ? 'near' : 'up') + '">' +
          (toBest > 0 ? '差' + wx(toBest) : '新纪录') + '</em></span>');
      }
      cmp.innerHTML = '<p class="cmp-line">' + parts.join('') + '</p>';
      /* 「差一点」勾子 —— 结算页最值钱的一行。
         只写“今晚带回 ¥X”，玩家不会想再来；写“再赚 ¥2,300 就能换厚底铁锅”，
         或者“明天铁板鱿鱼是爆款”，他才会为了这两个具体数字再开一晚。 */
      try {
        var hook = [];
        var upT = G.UP, Sx = G.S;
        var best = null;
        ['wok', 'bike', 'stall', 'deco'].forEach(function (k) {
          var u = upT[k]; if (!u) return;
          var lv = Sx[k] || 1;
          if (lv >= u.max) return;
          var price = u.price[lv];
          var gap = price - Sx.money;
          if (!best || (gap > 0 && (best.gap <= 0 || gap < best.gap))) {
            best = { gap: gap, name: (u.tier && u.tier[lv]) ? u.tier[lv] : u.name, price: price };
          }
        });
        if (best) {
          if (best.gap <= 0) hook.push('🛠 已经买得起<b>' + best.name + '</b>了，回屋就升');
          else hook.push('🛠 再赚 <b>' + wx(best.gap) + '</b> 就能换<b>' + best.name + '</b>');
        }
        if (G.hotDishOf) {
          var hd = G.hotDishOf((Sx.day || 1) + 1);
          if (hd) hook.push('🔥 明天<b>' + hd.name + '</b>是爆款 · 卖它多拿 35%');
        }
        if (hook.length) cmp.innerHTML += '<p class="cmp-line next">' + hook.join('<span class="dot">·</span>') + '</p>';
        // 新纪录：值得单独一行 + 撒星，这是“再来一晚”最直接的驱动力
        if (r && r.record) {
          var dd = Math.max(0, Math.round(r.net - (r.prevBestNet || 0)));
          cmp.innerHTML = '<p class="cmp-line rec">🎉 新纪录 · 比之前最好的一晚多 ' + wx(dd) + '</p>' + cmp.innerHTML;
          try { SFX.sfx('combo', 3); } catch (e) {}
          // 不用 burst：那是炒菜页的大字腾空（~48px 描边字），放在结算页会盖住整页数字。
          // 结算页要的是“看到这句话”，不是“被砸一下”。
          cmp.classList.remove('recpop');
          void cmp.offsetWidth;
          cmp.classList.add('recpop');
          try { coins(3); } catch (e) {}
        }
      } catch (e) {}
      cmp.classList.remove('hide');
    }
    $('resServed').textContent = r.served;
    $('resPerfect').textContent = r.perfect;
    $('resCombo').textContent = '×' + r.bestCombo;
    $('resRep').textContent = Math.round(r.rep);
    var ad = $('btnAd');
    var canAd = !r.adDoubled && r.carry > 0 && global.Ads && global.Ads.ready && global.Ads.ready();
    ad.style.display = canAd ? '' : 'none';
    ad.textContent = r.adDoubled ? '已翻倍' : '📺 看广告 · 今晚带回翻倍';

    // 今日目标 / 成就
    var gEl = $('resGoal'), aEl = $('resAch');
    if (gEl) {
      if (r.dgoal) {
        gEl.style.display = '';
        gEl.className = 'res-goal' + (r.dgoalHit ? ' hit' : '');
        gEl.textContent = r.dgoalHit
          ? ('🎯 目标达成：' + r.dgoal + ' · +¥' + fmt(r.dgoalPay))
          : ('🎯 今晚目标没完成：' + r.dgoal);
      } else gEl.style.display = 'none';
    }
    if (aEl) {
      aEl.innerHTML = (r.ach && r.ach.length)
        ? r.ach.map(function (a) { return '<span>🏆 ' + a.name + (a.pay ? ' +¥' + fmt(a.pay) : '') + '</span>'; }).join('')
        : '';
    }
    // 广告位 2/3
    var b2 = $('btnAdBoost'), b3 = $('btnAdFine');
    var adOk = global.Ads && global.Ads.ready && global.Ads.ready();
    if (b2) {
      b2.style.display = (adOk && !r.adBoost) ? '' : 'none';
      b2.disabled = false;
      b2.textContent = '📺 明晚客流 +15%';
    }
    if (b3) {
      b3.style.display = (adOk && !r.adFineBack && r.fine > 0) ? '' : 'none';
      b3.disabled = false;
      b3.textContent = '📺 赎回一半没收';
    }
    $('scResult').classList.remove('hide');
    /* 三个广告按钮全隐藏时（没接 SDK 的预览环境），整行不要留白 */
    var acts = $('resActs');
    if (acts) {
      var anyAd = [ad, b2, b3].filter(function (b) { return b && b.style.display !== 'none'; }).length > 0;
      acts.style.display = anyAd ? '' : 'none';
    }
    $('danger').classList.remove('on');
    refreshHud();
  }

  /* 广告回调的可见反馈：成功必须看得见奖励，失败必须看得见原因（233 预览环境里广告会走失败回调） */
  var AD_WHY = {
    duplicate: '这单已经领过了', skipped: '广告跳过了，没拿到', closed: '广告没看完',
    busy: '还有一次广告在处理中', 'no-sdk': '广告组件没加载', unsupported: '当前环境不支持广告（233 预览里就是这样）',
    error: '广告加载失败', throw: '广告调用出错'
  };
  function adWhy(extra) {
    if (!extra) return '广告没完成';
    if (AD_WHY[extra]) return AD_WHY[extra];
    if (String(extra).indexOf('status-') === 0) return '广告没播完（' + extra.slice(7) + '）';
    return '广告没完成（' + extra + '）';
  }
  function adSay(txt, ok) { float(txt, ok ? '#7fd07f' : '#ff9a6a', 0.5, 0.58); }

  function adWatch() {
    if (!global.Ads) return;
    var btn = $('btnAd');
    btn.disabled = true;
    btn.textContent = '加载广告…';
    global.Ads.showRewarded({
      onReward: function () {
        btn.disabled = false; btn.textContent = '📺 看广告 · 带回翻倍';
        G.adDouble(); adSay('翻倍到账！', true);
      },
      onSkip: function (why) { btn.disabled = false; btn.textContent = '📺 看广告 · 带回翻倍'; adSay(adWhy(why), false); },
      onFail: function (why) { btn.disabled = false; btn.textContent = '📺 看广告 · 带回翻倍'; adSay(adWhy(why), false); }
    });
  }

  // 另外两个广告位：明晚客流 / 赎回一半没收
  function adWatchSlot(kind) {
    if (!global.Ads) return;
    var btn = kind === 'boost' ? $('btnAdBoost') : $('btnAdFine');
    if (!btn) return;
    btn.disabled = true;
    var old = btn.textContent;
    btn.textContent = '加载广告…';
    global.Ads.showRewarded({
      onReward: function () {
        btn.disabled = false; btn.textContent = old;
        if (kind === 'boost') G.adBoost(); else G.adFineBack();
        adSay(kind === 'boost' ? '明晚客流 +15%' : '已赎回一半', true);
      },
      onSkip: function (why) { btn.disabled = false; btn.textContent = old; adSay(adWhy(why), false); },
      onFail: function (why) { btn.disabled = false; btn.textContent = old; adSay(adWhy(why), false); }
    });
  }

  /* ---------------------------------------------------------------- 广告位 UI */
  function adConfigured() {
    if (!global.Ads || typeof Ads.state !== 'function') return true;
    try { return Ads.state('rewarded') !== 'unconfigured'; } catch (e) { return true; }
  }
  /* 首页：开摊前 —— 今晚客流 +15%，放在「出发摆摊」上方 */
  function adTrafficPaint() {
    var b = $('adTraffic');
    if (!b) return;
    var show = adConfigured() && G.S.phase === 'home' && !!(G.canAdTrafficNow && G.canAdTrafficNow());
    b.style.display = show ? '' : 'none';
    b.disabled = false;
    var sub = b.querySelector('.ad-cta-sub');
    if (sub) sub.textContent = '多来几个客人 · 每天一次';
  }
  function adTrafficWatch() {
    var b = $('adTraffic');
    if (!b || !global.Ads) return;
    var sub = b.querySelector('.ad-cta-sub');
    b.disabled = true;
    if (sub) sub.textContent = '加载广告…';
    global.Ads.showRewarded({
      onReward: function () { b.disabled = false; G.adTrafficNow(); adTrafficPaint(); adSay('今晚客流 +15%', true); },
      onSkip: function (why) { b.disabled = false; if (sub) sub.textContent = '多来几个客人 · 每天一次'; adSay(adWhy(why), false); },
      onFail: function (why) { b.disabled = false; if (sub) sub.textContent = '多来几个客人 · 每天一次'; adSay(adWhy(why), false); }
    });
  }

  /* 糊锅急救场：只在 game.js 判定“还能救”时弹出 */
  function burnRescue(on) {
    var el = $('adRescue');
    if (!el) return;
    el.classList.toggle('hide', !on);
    if (on) {
      var b = $('btnAdRescue');
      if (b) b.disabled = false;
      var bar = el.querySelector('.ad-save-bar i');
      if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
    }
  }
  function adRescueWatch() {
    var b = $('btnAdRescue');
    if (!b || !global.Ads) return;
    b.disabled = true;
    global.Ads.showRewarded({
      onReward: function () { b.disabled = false; G.adBurnRescue(); adSay('锅救回来了', true); },
      onSkip: function (why) { b.disabled = false; adSay(adWhy(why), false); },
      onFail: function (why) { b.disabled = false; adSay(adWhy(why), false); }
    });
  }

  /* 顾客快走了：让客人再等等 */
  function adWait(on) {
    var el = $('adWait');
    if (!el) return;
    el.classList.toggle('hide', !on);
  }
  function adWaitWatch() {
    var b = $('adWait');
    if (!b || !global.Ads) return;
    b.disabled = true;
    global.Ads.showRewarded({
      onReward: function () { b.disabled = false; G.adPatience(); adSay('客人再等等', true); },
      onSkip: function (why) { b.disabled = false; adSay(adWhy(why), false); },
      onFail: function (why) { b.disabled = false; adSay(adWhy(why), false); }
    });
  }

  /* ---------------------------------------------------------------- 输入 */
  /* 捕获指针：某些浏览器/合成事件下会抛 “No active pointer with the given id”
     （已义测试里就报过）。抛出去会打断整个 pointerdown 回调，导致“按住加速/收摊”整个失效，所以包起来。 */
  function capPtr(node, id) {
    try { node.setPointerCapture && node.setPointerCapture(id); } catch (e) {}
  }

  function bindHold(node, on, off) {
    node.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('button')) return;
      capPtr(node, e.pointerId);
      on();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      node.addEventListener(ev, off);
    });
  }

  function showWin(goal, st) {
    var S = G.S;
    $('winTitle').textContent = goal.title;
    $('winSub').textContent = goal.sub;
    $('winDay').textContent = st.day || S.day;
    $('winMoney').textContent = fmt(st.money || S.money);
    $('winBest').textContent = fmt(st.best || S.best);
    var nx = G.GOALS[Math.min((S.goal || 0), G.GOALS.length - 1)];
    var left = (S.goal || 0) < G.GOALS.length;
    $('winNext').textContent = left
      ? ('下一个目标：' + nx.title + ' · ¥' + (nx.t >= 10000 ? (nx.t / 10000) + ' 万' : nx.t))
      : '你就是这条街的传说。';
    $('btnWinGo').textContent = left ? '继续经营（巡检更凶了）' : '继续玩';
    $('scWin').classList.remove('hide');
    try { SFX.sfx('cash'); } catch (e) {}
  }

  /* ---------------------------------------------------------------- 设置 / 清档 */
  var wipeArm = 0;

  /* 设置页先把「将被删掉的东西」摆出来，别让人误触 */
  /* ---------------------------------------------------------------- 兑换码
     包里只有哈希（src/codes.js，tools/gen-codes.js 生成），明文码在运营手里。
     判真伪在这里，落账/防重用交给 Game.redeem（它负责存档）。
     没有 crypto.subtle 的老 webview 用 fnv 兵底表，同样能兑。 */
  function normCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function fnv1a(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function sha256hex(s) {
    var c = global.crypto;
    if (!c || !c.subtle || !global.TextEncoder) return Promise.resolve(null);
    return c.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (d) {
      var b = new Uint8Array(d), out = '';
      for (var i = 0; i < b.length; i++) out += ('0' + b[i].toString(16)).slice(-2);
      return out;
    }).catch(function () { return null; });
  }
  function codeTip(txt, cls) {
    var t = $('codeTip');
    if (!t) return;
    t.textContent = txt;
    t.className = 'set-stat' + (cls ? ' ' + cls : '');
  }
  function doRedeem() {
    var inp = $('codeIn');
    if (!inp) return;
    var n = normCode(inp.value);
    if (n.length < 6) { codeTip('兑换码太短了，再核一下', 'bad'); return; }
    var C = global.CODES || { sha: [], fnv: [], gift: 50000 };
    sha256hex(n).then(function (h) {
      var okSha = h && C.sha && C.sha.indexOf(h) >= 0;
      var okFnv = !h && C.fnv && C.fnv.indexOf(fnv1a(n)) >= 0;
      if (!okSha && !okFnv) {
        codeTip('这个码不对，检查一下大小写以外有没有多字', 'bad');
        try { SFX.sfx('wrong'); } catch (e) {}
        return;
      }
      var key = h || ('fnv:' + fnv1a(n));
      var r = G.redeem ? G.redeem(key) : { ok: false, why: 'noapi' };
      if (!r.ok) {
        codeTip(r.why === 'used' ? '这个码已经领过了' : '兑换失败，稍后再试', 'bad');
        return;
      }
      inp.value = '';
      codeTip('兑换成功，+¥' + r.gift.toLocaleString(), 'ok');
      try { SFX.sfx('cashier', 300); } catch (e) {}
      try { float('兑换码 +¥' + r.gift, '#ffd47e', 0.5, 0.4); } catch (e) {}
      try { paintSetStat(); refreshHome(); refreshHud(); } catch (e) {}
    });
  }

  function paintSetStat() {    var el = $('setStat');
    if (!el) return;
    var S = G.S || {};
    var dexN = 0;
    try { dexN = Object.keys(S.dex || {}).length; } catch (e) {}
    el.innerHTML = '第 <b>' + (S.day || 1) + '</b> 天 · 手上 ¥<b>' + fmt(S.money || 0) + '</b> · 最高带回 ¥<b>' + fmt(S.best || 0) + '</b><br>' +
      '铁锅 Lv.<b>' + (S.wok || 1) + '</b> · 车 Lv.<b>' + (S.bike || 1) + '</b> · 摊位 Lv.<b>' + (S.stall || 1) + '</b> · 图鉴 <b>' + dexN + '</b> 道';
    paintSaveStat();
  }

  /* 存档健康度：玩家截图一行就能看出是“写不进去”还是“云端没通”。 */
  function agoStr(ms) {
    if (!ms) return '还没存过';
    var d = Math.max(0, Date.now() - ms);
    if (d < 60000) return '刚刚';
    if (d < 3600000) return Math.round(d / 60000) + ' 分钟前';
    if (d < 86400000) return Math.round(d / 3600000) + ' 小时前';
    return Math.round(d / 86400000) + ' 天前';
  }
  function paintSaveStat() {
    var el = $('saveStat');
    if (!el) return;
    var h = null;
    try { h = G.saveHealth ? G.saveHealth() : null; } catch (e) {}
    if (!h) { el.textContent = '—'; return; }
    var kb = h.bytes ? (h.bytes / 1024).toFixed(1) + 'KB' : '—';
    var local = (h.bak || h.err === 'recovered-from-bak')
      ? '<b style="color:#ffc46b">已从备份档恢复</b> · 本机 ' + agoStr(h.at)
      : (h.err
        ? '<b style="color:#ff6b5e">存档失败</b>（' + h.err + '）'
        : '本机 <b>' + agoStr(h.at) + '</b> · ' + kb);
    var c = h.cloud || {};
    var cloud;
    if (!c.available) cloud = '云端 <b>未开通</b>（只存本机，清缓存会丢）';
    else if (c.queued) cloud = '云端 <b>排队中</b>';
    else if (c.lastOkAt) cloud = '云端 <b>' + agoStr(c.lastOkAt) + ' 已同步</b>';
    else if (c.lastCode && c.lastCode !== 'queued') cloud = '云端 <b style="color:#ff6b5e">失败 ' + c.lastCode + '</b>（已试 ' + (c.tries || 1) + ' 次）';
    else cloud = '云端 <b>等待首次同步</b>';
    /* 诊断尾巴：容器如果每次启动换一个域，localStorage 就是空的——
       这是“没换设备但每次都回第一天”最隐蔽的一种成因，得让玩家能截到。 */
    var host = '';
    try { host = (location.host || '').slice(0, 40); } catch (e) {}
    var probe = '可写';
    try { localStorage.setItem('__p', '1'); localStorage.removeItem('__p'); } catch (e) { probe = '<b style="color:#ff6b5e">不可写</b>'; }
    /* 启动次数 / 累计存档次数：两个数只要随重启变大，就说明容器真的把存储留住了 */
    var boots = 0, saves = 0;
    try {
      var hist = JSON.parse(localStorage.getItem('yanshi_hist') || '{}') || {};
      boots = +hist.boots || 0;
      saves = +hist.n || 0;
    } catch (e) {}
    el.innerHTML = local + '<br>' + cloud +
      '<br><span style="opacity:.6;font-size:10.5px">存储 ' + probe + ' · 域 ' + (host || '未知') +
      ' · 第 ' + boots + ' 次启动 · 累计存档 ' + saves + ' 次</span>';
  }

  /* 清档：两下确认（防手滑），清完整页重载。
     不就地重画是因为教程状态、3D 摊位、升级外观、成就弹窗都挂在各自模块里，
     重载一次等于真·从头开始，比逐个 patch 状态靠得住。
     reset() 内部会 save()，写入一份 t=现在 的新档；云端旧档时间更早，启动时不会回灌。 */
  function wipeSave(btn) {
    if (!btn) return;
    var now = Date.now();
    if (!wipeArm || now > wipeArm) {
      wipeArm = now + 6000;
      btn.dataset.tx = btn.textContent;
      btn.textContent = '再点一次，确认清空（6 秒内有效）';
      btn.classList.add('armed');
      try { SFX.sfx('alarm'); } catch (e) {}
      return;
    }
    wipeArm = 0;
    btn.disabled = true;
    btn.textContent = '正在清空…';
    try { G.reset(); } catch (e) {}
    setTimeout(function () {
      try { location.reload(); } catch (e) {
        refreshHome(); showPhase('home');
      }
    }, 360);
  }

  function boot() {
    var S = G.S;
    /* 只做横屏：第一次触摸时尝试锁横屏。
       Android Chrome 能成（需要全屏/页面内嵌），iOS Safari 不支持 screen.orientation.lock，
       失败也无所谓——竖屏有 #rotMask 挡着，不会让玩家看到错位的半屏。 */
    try {
      var once = function () {
        document.removeEventListener('pointerdown', once);
        try {
          var so = global.screen && screen.orientation;
          if (so && so.lock) { var pr = so.lock('landscape'); if (pr && pr.catch) pr.catch(function () {}); }
        } catch (e) {}
      };
      document.addEventListener('pointerdown', once, { passive: true });
    } catch (e) {}
    // 生成素材：favicon / iOS 主屏图标（单文件产物不能指向外部 png，运行时挂 data URI）
    if (ICONS && ICONS.appicon) {
      var lk = document.querySelector('link[rel="icon"]');
      if (!lk) { lk = document.createElement('link'); lk.rel = 'icon'; document.head.appendChild(lk); }
      lk.href = ICONS.appicon;
      if (!document.querySelector('link[rel="apple-touch-icon"]')) {
        var at = document.createElement('link');
        at.rel = 'apple-touch-icon';
        at.href = ICONS.appicon;
        document.head.appendChild(at);
      }
    }
    // 动效三档
    var fb = $('fxBtn');
    if (fb) fb.addEventListener('click', function (ev) { ev.stopPropagation(); cycleFx(); });
    applyFx((G.fx && G.fx()) || 'full');
    // 画面提示开关
    var bb = $('bubBtn');
    if (bb) bb.addEventListener('click', function (ev) { ev.stopPropagation(); toggleBub(); });
    applyBub();

    // ---- 家
    $('btnGo').addEventListener('click', function () { G.goPick(); });
    if ($('adTraffic')) $('adTraffic').addEventListener('click', adTrafficWatch);
    if ($('btnAdRescue')) $('btnAdRescue').addEventListener('click', adRescueWatch);
    if ($('adWait')) $('adWait').addEventListener('click', adWaitWatch);
    $('btnUp').addEventListener('click', function () { showPhase('up'); });
    $('btnBoard').addEventListener('click', function () { showPhase('board'); });
    $('btnSet').addEventListener('click', function () { paintSetStat(); showPhase('set'); });
    $('setBack').addEventListener('click', function () { showPhase('home'); });
    if ($('setWipe')) $('setWipe').addEventListener('click', function () { wipeSave($('setWipe')); });
    if ($('saveNow')) $('saveNow').addEventListener('click', function () {
      try { if (G.save) G.save(); } catch (e) {}
      var c = null;
      try { c = G.saveHealth().cloud; } catch (e) {}
      if (!c || !c.available) {
        paintSaveStat();
        try { UI.float('已存本机（云端未开通）', '#e8c37a'); } catch (e) {}
        return;
      }
      /* 云端可用就顺手强推一次，不给节流拦，让玩家能马上看到结果 */
      try { if (G.cloudSyncNow) G.cloudSyncNow(); } catch (e) {}
      setTimeout(function () {
        paintSaveStat();
        var cc = null;
        try { cc = G.saveHealth().cloud; } catch (e) {}
        var msg = (cc && cc.lastOkAt && (!cc.lastCode || cc.lastCode === 'ok'))
          ? '已存档 · 云端已同步'
          : '已存本机 · 云端失败' + (cc && cc.lastCode ? '（' + cc.lastCode + '）' : '');
        try { UI.float(msg, (cc && cc.lastOkAt) ? '#8ce08a' : '#ff9a6a'); } catch (e) {}
      }, 900);
    });
    if ($('cloudRestore')) $('cloudRestore').addEventListener('click', function () {
      var btn = $('cloudRestore');
      btn.disabled = true; btn.textContent = '正在查云端…';
      var back = function () { btn.disabled = false; btn.textContent = '从云端恢复'; };
      var p = G.cloudRestore ? G.cloudRestore() : null;
      if (!p || !p.then) return back();
      p.then(function (r) {
        back();
        if (r && r.ok) {
          try { UI.float('已从云端恢复到第 ' + r.day + ' 天', '#8ce08a'); } catch (e) {}
          paintSetStat(); try { refreshHome(); refreshHud(); } catch (e) {}
        } else {
          var msg = { unavailable: '这台设备没开通云存档', empty: '云端还没有存档', older: '云端不比本机新，已保留本机进度', error: '读取云端失败' }[r && r.why] || '云端恢复失败';
          try { UI.float(msg, '#ffb37e'); } catch (e) {}
        }
      })['catch'](back);
    });
    if ($('codeBtn')) $('codeBtn').addEventListener('click', doRedeem);
    if ($('codeIn')) $('codeIn').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); doRedeem(); }
    });
    $('upBack').addEventListener('click', function () { showPhase('home'); });
    $('boardBack').addEventListener('click', function () { showPhase('home'); });
    if ($('limBack')) $('limBack').addEventListener('click', function () {
      paintShelf();
      var ph = (G.S && G.S.phase) || 'serve';
      showPhase(ph === 'home' || ph === 'up' || ph === 'board' ? ph : 'serve');
    });
    $('boardReset').addEventListener('click', function () { wipeSave($('boardReset')); });
    // ---- 目标达成结局
    var wg = $('btnWinGo');
    if (wg) wg.addEventListener('click', function () {
      $('scWin').classList.add('hide');
      refreshHome();
    });
    $('pickBack').addEventListener('click', function () { G.backHome(); });
    if ($('btnCity')) $('btnCity').addEventListener('click', function () { G.goCity(); });
    if ($('cityBack')) $('cityBack').addEventListener('click', function () { G.backHome(); });
    if ($('cityGo')) $('cityGo').addEventListener('click', function () { G.goPick(); });
    if ($('cbLeave')) $('cbLeave').addEventListener('click', function () { G.goCity(); });
    if ($('cbBuy')) $('cbBuy').addEventListener('click', function () { G.buyCity(); });
    if ($('tourBtn')) $('tourBtn').addEventListener('click', function () {
      var d = global.Game.day && global.Game.day();
      if (d && d.nearShop) global.Game.enterShop(d.nearShop.id);
    });
    if ($('mini')) {
      $('mini').addEventListener('pointerdown', function (e) { e.preventDefault(); miniHit(); });
    }

    /* ---- 菜架（只摆已解锁的菜；菜多了横向滞动）
       以前这段只在启动时跑一次，于是第 2 天解锁的臭豆腐/炒面不在架上，
       顾客却按 dishPool() 点了臭豆腐 → 玩家根本做不了，只能干等。
       现在抽成 paintShelf()，每晚支摊时重画。 */
    paintShelf = function () {
      var shelf = $('shelf');
      if (!shelf) return;
      shelf.innerHTML = '';
      var pool = (G.dishPool ? G.dishPool() : G.DISHES).slice();
      // 限定入口排第一：它是新内容入口，藏在横向滚动最右边等于没做
      pool.sort(function (a, b) { return (b.limited ? 1 : 0) - (a.limited ? 1 : 0); });
      pool.forEach(function (d) {
        var gi = G.DISHES.indexOf(d);
        var b = document.createElement('button');
        b.className = d.limited ? 'dish lim' : 'dish';
        b.setAttribute('data-dish', d.id);
        b.innerHTML = dishIco(d) +
          '<span class="d-col"><span class="d-name">' + d.name + '</span>' +
          '<span class="d-price">¥' + d.base + '</span></span>' +
          '<span class="d-tip">' + (d.tip || '') + '</span>';
        b.addEventListener('click', function () { (G.tapDish || G.startDish)(gi); });
        shelf.appendChild(b);
      });
      // 下一道还没解锁的菜单：给个念想（限定菜不参与这条，它不看天数）
      var locked = G.DISHES.filter(function (d) { return !d.limited && (d.unlock || 0) > (G.S.day || 1); })[0];
      if (locked) {
        var lb = document.createElement('button');
        lb.className = 'dish locked';
        lb.setAttribute('data-dish', 'lock');
        lb.innerHTML = dishIco(locked) + '<span class="d-col"><span class="d-name">' + locked.name +
          '</span><span class="d-price">第 ' + locked.unlock + ' 天</span></span><span class="d-tip">口碑到就能卖</span>';
        lb.disabled = true;
        shelf.appendChild(lb);
      }
      /* 限定菜入口：还有没解锁的就摆一张“礼物盒”卡（x/4），点开限定面板逐个看广告解锁。
         永久解锁之后不再“每晚一道”，放 4 张锁卡会把常驻菜挤到屏幕外，所以收成一个入口。 */
      var limLeft = G.limitedLeft ? G.limitedLeft() : 0;
      if (limLeft > 0) {
        var limAll = G.limitedList ? G.limitedList().length : 4;
        var ent = document.createElement('button');
        ent.className = 'dish lim-entry';
        ent.setAttribute('data-dish', 'lim');
        ent.innerHTML = '<span class="d-emoji">🎁</span><span class="d-col"><span class="d-name">限定菜</span>' +
          '<span class="d-price">' + (G.limitedGot() || 0) + '/' + limAll + '</span></span>' +
          '<span class="d-tip">看广告解锁 · 永久</span>';
        ent.addEventListener('click', function () { openLim(); });
        shelf.insertBefore(ent, shelf.firstChild);
        // 第一次见到这张卡：一句话说清它是什么，别让玩家以为是个摆设
        if (!(G.S.seenTip && G.S.seenTip.limIntro)) {
          G.S.seenTip = G.S.seenTip || {}; G.S.seenTip.limIntro = 1;
          setTimeout(function () { float('限定菜 · 进去看广告解锁，解锁了就永久能卖', '#ffd68c', 0.6, 0.44); }, 600);
        }
      }
      paintLimEntry();
    };
    paintShelf();

    /* 广告能不能用：以 Ads.state('rewarded') 为准（ready() = state==='ok'），
       卡片文案和点击路径必须读同一个判据，否则会出现“写着看广告、点了扣钱”。 */
    var adDead = false;  /* 本轮会话里广告拉过一次失败，就不再反复弹，直接给现金按钮 */
    function limUnlockMode() {
      if (adDead) return 'cash';
      if (!(global.Ads && typeof Ads.state === 'function')) return 'cash';
      try { return Ads.state('rewarded') === 'ok' ? 'ad' : 'cash'; } catch (e) { return 'cash'; }
    }
    /* 为什么不是“看广告”：要区分三种情形，不然文案会骗人——
       no_runtime = 广告位配了但不在 TapTap 客户端里（浏览器/预览），进客户端就有；
       no_placement = 包里真没配广告位；其余都按现金。 */
    function limWhyCash() {
      if (adDead) return 'no_runtime';
      if (!(global.Ads && typeof Ads.state === 'function')) return 'no_placement';
      var s = '';
      try { s = Ads.state('rewarded'); } catch (e) { s = ''; }
      if (s === 'no_runtime') return 'no_runtime';
      return 'no_placement';
    }

    /* 限定面板：4 道限定菜一屏看完，行内直接“看广告解锁”。
       为什么不做成菜架上的 4 张锁卡：菜架是横向滚动的，锁卡会把它挤出去，
       而且“还没解锁的四道菜”本身就该一起比较单价/玩法，而不是逐晚才见到一道。 */
    function paintLim() {
      var host = $('limList');
      if (!host) return;
      var adsOk = limUnlockMode() === 'ad';
      var list = (G.limitedList ? G.limitedList() : []);
      var got = G.limitedGot ? G.limitedGot() : 0;
      if ($('limCap')) {
        $('limCap').innerHTML = '已解锁 <b>' + got + '/' + list.length + '</b> · ' +
          (adsOk ? '看一条广告解锁一道，解锁后永久进菜架'
            : (limWhyCash() === 'no_runtime'
              ? '看广告解锁：在 TapTap 客户端里打开就有（这里先用现钱也能解）'
              : '本包没有激励广告位 · 先用现钱解锁，解锁后永久有效'));
      }
      host.innerHTML = '';
      list.forEach(function (d) {
        var ok = G.limitedUnlocked ? G.limitedUnlocked(d.id) : false;
        var row = document.createElement('div');
        row.className = 'lim-row' + (ok ? ' got' : '');
        row.innerHTML = '<span class="lim-ico">' + dishIco(d) + '</span>' +
          '<div class="lim-main"><div class="lim-top"><b>' + d.name + '</b>' +
          '<em>¥' + d.base + ' · ' + (d.tip || '') + '</em></div>' +
          '<div class="lim-desc">' + (d.desc || '') + '</div></div>';
        var btn = document.createElement('button');
        btn.className = 'btn' + (ok ? ' ghost' : '');
        btn.disabled = !!ok;
        btn.textContent = ok ? '已解锁 · 常驻' : (adsOk ? '📺 解锁' : '¥' + (G.limitedPrice ? G.limitedPrice(d) : 0) + ' 解锁');
        if (!ok) btn.addEventListener('click', function () { adUnlockDish(d.id, btn); });
        row.appendChild(btn);
        host.appendChild(row);
      });
    }

    function openLim() {
      paintLim();
      showPhase('lim');
    }

    /* 摆摊左栏那颗“🎁 限定菜 0/4”：让“看广告解锁”这个入口一直看得见。
       菜架里那张入口卡仍然保留（晚上挑菜时顺手就能点），但菜架是横向滚动的、
       备菜阶段还会整块淡出，只靠它等于找不到。 */
    function paintLimEntry() {
      var btn = $('limEntry');
      if (!btn) return;
      var left = G.limitedLeft ? G.limitedLeft() : 0;
      var all = G.limitedList ? G.limitedList().length : 4;
      var got = G.limitedGot ? G.limitedGot() : 0;
      var inServe = !$('scServe') || !$('scServe').classList.contains('hide');
      btn.classList.toggle('hide', !(left > 0 && inServe));
      var n = $('limEntryN');
      if (n) n.textContent = got + '/' + all;
      var sub = $('limEntrySub');
      if (sub) sub.textContent = limUnlockMode() === 'ad' ? '看广告解锁' : '点开解锁';
      btn.classList.toggle('pulse', left > 0 && got === 0);
    }
    if ($('limEntry')) $('limEntry').addEventListener('click', function () { openLim(); });

    /* 限定菜解锁：优先广告（复用 Ads.showRewarded，只有 isEnded 才发奖）；
       广告不可用（无 SDK / 未配广告位）就像现钱解锁，让这条内容在预览环境里也能测。 */
    function adUnlockDish(id, btn) {
      var d = G.limitedDish ? G.limitedDish(id) : null;
      if (!d) return;
      if (btn) btn.disabled = true;
      function done() {
        if (btn) btn.disabled = false;
        try { refreshHud(); refreshHome(); } catch (e) {}
        paintShelf(); paintLim(); paintLimEntry();
      }
      var pw = G.limitedPrice ? G.limitedPrice(d) : 0;
      if (limUnlockMode() !== 'ad') {
        var r = G.unlockLimited(id, true);
        if (!r.ok && r.why === 'poor') float('钱不够 · ¥' + pw, '#ffb0a0', 0.5, 0.4);
        done();
        return;
      }
      float('广告加载中…', '#ffe6bd', 0.4, 0.4);
      Ads.showRewarded({
        onReward: function () { G.unlockLimited(id, false); done(); },
        onSkip: function () { float('看完整条才给解锁', '#ffb0a0', 0.5, 0.4); done(); },
        onFail: function () {
          adDead = true;  /* 广告位可能属于旧包/没生效：别让玩家反复点空，直接换成现钱 */
          float('广告暂时看不了 · 可花 ¥' + pw + ' 解锁', '#ffb0a0', 0.6, 0.4);
          done();
        }
      });
    }

    // ---- 备菜台（选料 → 切菜）
    bindPrep();

    // ---- 火
    Array.prototype.forEach.call($('heatRow').children, function (b) {
      b.addEventListener('click', function () { G.setHeat(b.dataset.heat); });
    });

    (function () {
      var sr = $('seasonRow');
      if (!sr) return;
      sr.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.season-btn') : null;
        if (!b) return;
        if (sr._lpUntil && Date.now() < sr._lpUntil) return;   // 刚长按撤过，那一下不要再补一勺
        G.addSeason(b.getAttribute('data-k'));
      });
      /* 撒料只能 3 次、又不能撤 → 「多辣·加蛋」这单误按一下葱就锁死成 ×0.59。
         现在：点计数条撤最近一勺，或用长按撤指定那一罐。 */
      var cap1 = $('seasonCap');
      if (cap1) {
        cap1.style.cursor = 'pointer';
        cap1.title = '点一下撤掉最近一勺';
        cap1.addEventListener('click', function (e) {
          e.stopPropagation();
          G.undoSeason();
        });
      }
      var lpTimer = null;
      [].forEach.call(sr.querySelectorAll('.season-btn'), function (b) {
        b.addEventListener('pointerdown', function () {
          var k = b.getAttribute('data-k');
          clearTimeout(lpTimer);
          lpTimer = setTimeout(function () {
            if (G.undoSeason(k)) sr._lpUntil = Date.now() + 600;
          }, 420);
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
          b.addEventListener(ev, function () { clearTimeout(lpTimer); });
        });
      });
    })();
    // 一个按钮三种身份：颠锅 / 刷锅 / 出锅（长按也走这里，避免手滑点到别处）
    $('btnToss').addEventListener('click', function () {
      var d = G.day();
      if (!d) return;
      if (!d.dish && d.panDirty) { G.washPan(); return; }
      if (d.dish && d.burned01 <= 0.85 && d.doneness >= G.band()[0]) { G.plate(); return; }
      G.toss();
    });
    if ($('btnPlate')) $('btnPlate').addEventListener('click', function () { G.plate(); });
    // 翻面 / 捞起来：走同一个 stir 分支（flip 与 fry 在 stir 里各自处理）
    $('btnFlip').addEventListener('click', function () { G.stir(1); });
    // 扫地：地上的残渣堆
    var lb = $('btnLitter');
    if (lb) lb.addEventListener('click', function () { G.clearLitter(); });
    // 首次触摸唤醒语音（移动端要求手势内 resume AudioContext）
    document.addEventListener('pointerdown', function () {
      try { if (global.Voice) Voice.unlock(); } catch (e) {}
    }, { passive: true });
    // 鼓点条本身也能点：手在下面，别为了让手指跑到小按钮上才失败
    var beatTrack = $('beatTrack');
    if (beatTrack) {
      beatTrack.addEventListener('pointerdown', function (e) {
        e.preventDefault(); e.stopPropagation(); G.toss();
      });
    }

    // ---- 收摊（按住）
    var packBtn = $('btnPack');
    packBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      packBtn.setPointerCapture && capPtr(packBtn, e.pointerId);
      G.holdPack(true);
    });
    ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach(function (ev) {
      packBtn.addEventListener(ev, function () { G.holdPack(false); });
    });
    // 手指滑出按钮/窗口也要松手，否则会一直收摊
    ['pointerup', 'pointercancel'].forEach(function (ev) {
      window.addEventListener(ev, function () { G.holdPack(false); });
      document.addEventListener(ev, function () { G.holdPack(false); });
    });
    window.addEventListener('blur', function () { G.holdPack(false); G.holdRide(false); G.sprint(false); });

    // ---- 骑行 / 追逐：轻点左右半屏丝滑切道；按住「⚡ 加速」按钮冲刺
    $('scRide').addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('button')) return;
      if (G.phase() === 'ride') {
        G.lane(e.clientX < window.innerWidth * 0.5 ? -1 : 1);
      } else if (G.phase() === 'chase') {
        G.sprint(true);
      }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      $('scRide').addEventListener(ev, function () { if (G.phase() === 'chase') G.sprint(false); });
    });
    var boostBtn = $('btnBoost');
    if (boostBtn) {
      var boostOn = function (e) {
        e.preventDefault(); e.stopPropagation();
        boostBtn.classList.add('on');
        boostBtn.textContent = '⚡ 加速中…';
        try { if (e.pointerId != null) boostBtn.setPointerCapture(e.pointerId); } catch (err) {}
        if (G.phase() === 'chase') G.sprint(true); else G.holdRide(true);
      };
      var boostOff = function () {
        boostBtn.classList.remove('on');
        boostBtn.textContent = G.phase() === 'chase' ? '⚡ 按住猛蹬甩开巡检' : '⚡ 按住加速';
        G.holdRide(false); G.sprint(false);
      };
      boostBtn.addEventListener('pointerdown', boostOn);
      /* 真机长按会弹系统菜单/选中文字，一弹就把按住打断——直接禁掉 */
      boostBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      /* 真机上手一抬就没了加速 = 「按住不生效」。收紧触发：手指移到按钮外不该松手，
         只认松手/取消/捕获丢失（pointerleave 已移除） */
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) {
        boostBtn.addEventListener(ev, boostOff);
      });
    }
    // 沙盘切换钮
    if ($('btnSbHome')) {
      $('btnSbHome').addEventListener('click', function (e) {
        e.stopPropagation();
        G.backHome();
      });
    }
    if ($('btnSbAlert')) {
      $('btnSbAlert').addEventListener('click', function (e) {
        e.stopPropagation();
        if (G.triggerTestAlert) G.triggerTestAlert();
      });
    }

    // 煤气灶火候拉杆：支持上下拖拽切换三档
    (function setupFlameValve() {
      var fv = $('flameValve');
      var tr = $('fvTrack');
      if (!fv || !tr) return;
      var dragging = false;
      function applyY(clientY) {
        var r = tr.getBoundingClientRect();
        var ratio = (clientY - r.top) / Math.max(1, r.height);
        var k = ratio < 0.34 ? 'high' : (ratio > 0.66 ? 'low' : 'mid');
        if (G.day() && G.day().heat && G.day().heat.key !== k) G.setHeat(k);
      }
      tr.addEventListener('pointerdown', function (e) {
        e.preventDefault(); e.stopPropagation();
        dragging = true;
        tr.setPointerCapture && capPtr(tr, e.pointerId);
        applyY(e.clientY);
      });
      tr.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        applyY(e.clientY);
      });
      function endDrag() { dragging = false; }
      tr.addEventListener('pointerup', endDrag);
      tr.addEventListener('pointercancel', endDrag);
    })();

    // ---- 骑行左右切道
    ['btnLaneL', 'btnLaneR'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      var dir = id === 'btnLaneL' ? -1 : 1;
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault(); e.stopPropagation();
        G.lane(dir);
      });
    });
    if (global.addEventListener) {
      global.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'a') G.lane(-1);
        if (e.key === 'ArrowRight' || e.key === 'd') G.lane(1);
      });
    }

    // ---- 结算
    $('btnNext').addEventListener('click', function () { G.nextDay(); });
    $('btnAd').addEventListener('click', adWatch);
    if ($('btnAdBoost')) $('btnAdBoost').addEventListener('click', function () { adWatchSlot('boost'); });
    if ($('btnAdFine')) $('btnAdFine').addEventListener('click', function () { adWatchSlot('fine'); });
    if ($('btnRank')) $('btnRank').addEventListener('click', function () { showPhase('board'); });

    // ---- 键盘
    document.addEventListener('keydown', function (e) {
      var p = G.phase();
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (e.code === 'Space') e.preventDefault();
        if (e.code === 'Space' && (p === 'serve' || p === 'alert')) G.toss();
        else if (p === 'chase') G.sprint(true);
        else if (p === 'ride') G.holdRide(true);
        else if (e.code === 'Space' && p === 'home') G.goPick();
      }
      if (e.code === 'KeyF' && (p === 'serve' || p === 'alert')) {
        var order = ['low', 'mid', 'high'];
        var cur = G.day() ? G.day().heat.key : 'mid';
        G.setHeat(order[(order.indexOf(cur) + 1) % 3]);
      }
      if (e.code === 'KeyE' && (p === 'serve' || p === 'alert')) G.plate();
      if (e.code === 'KeyP' && (p === 'serve' || p === 'alert')) G.holdPack(true);
      var pd = (G.tapDish || G.startDish);
      if (e.code === 'Digit1' && (p === 'serve' || p === 'alert')) pd(0);
      if (e.code === 'Digit2' && (p === 'serve' || p === 'alert')) pd(1);
      if (e.code === 'Digit3' && (p === 'serve' || p === 'alert')) pd(2);
      /* 备菜台开着时，空格 = 切一刀（手机上点「切」，键盘上不用找鼠标） */
      if (e.code === 'Space' && G.prepState && G.prepState()) {
        var pst = G.prepState();
        if (pst && pst.step === 'work') { e.preventDefault(); G.prepCut(); }
      }
    });
    document.addEventListener('keyup', function (e) {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { G.holdRide(false); G.sprint(false); }
      if (e.code === 'KeyP') G.holdPack(false);
    });

    // ---- 统一铁锅手势控制器（取代原来三处重复监听，避免一次点击双触发）：
    //   1. 锅脏时：在锅面左右擦拭或轻点即可刷锅
    //   2. 炒菜时：在锅面左右/画圈搓动翻炒（带金色锅铲拖尾），轻点也能翻一下
    //   3. 熟度进绿区时：向上快速一扬直接出锅（同时保留锅边「出锅 ↑」单点钮）
    (function setupWokGesture() {
      var cv = $('wokTrail');
      var ctx = cv ? cv.getContext('2d') : null;
      var pts = [];
      var rafTrail = 0;

      function resizeTrail() {
        if (!cv) return;
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = Math.round(window.innerWidth * dpr);
        cv.height = Math.round(window.innerHeight * dpr);
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      resizeTrail();
      window.addEventListener('resize', resizeTrail);

      function drawTrail() {
        if (!ctx || !cv) { rafTrail = 0; return; }
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        var now = performance.now();
        pts = pts.filter(function (p) { return now - p.t < 240; });
        if (pts.length > 1) {
          for (var i = 1; i < pts.length; i++) {
            var p0 = pts[i - 1], p1 = pts[i];
            if (p1.brk) continue;
            var a = Math.max(0, 1 - (now - p1.t) / 240);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = p1.wash
              ? ('rgba(130, 224, 255,' + (a * 0.78).toFixed(2) + ')')
              : p1.up
                ? ('rgba(120, 240, 154,' + (a * 0.9).toFixed(2) + ')')
                : ('rgba(255, 206, 98,' + (a * 0.85).toFixed(2) + ')');
            ctx.lineWidth = 4 + a * 7;
            ctx.lineCap = 'round';
            ctx.stroke();
          }
          rafTrail = requestAnimationFrame(drawTrail);
        } else {
          rafTrail = 0;
        }
      }
      function pushPt(x, y, opts) {
        if (!ctx) return;
        pts.push({ x: x, y: y, t: performance.now(), brk: !!(opts && opts.brk), wash: !!(opts && opts.wash), up: !!(opts && opts.up) });
        if (!rafTrail) rafTrail = requestAnimationFrame(drawTrail);
      }

      var on = false, acc = 0, lx = 0, ly = 0, sx = 0, sy = 0, moved = 0, stTime = 0, washAcc = 0;
      function inServe() {
        var p = G.phase();
        return (p === 'serve' || p === 'alert') && !!G.day();
      }
      function blocky(t) {
        return !!(t && t.closest && t.closest('.serve-dock,.flame-valve,.season-row,.btn-pack,.wok-plate-btn,.wok-wash-btn,.order-bubble,.serve-top,#hud,.sandbox-bar,#alertBox,button'));
      }
      var gpid = -1;   // 只跟踪第一个按下的手指，避免多指位移互相污染
      document.addEventListener('pointerdown', function (e) {
        if (!inServe() || blocky(e.target)) return;
        if (gpid !== -1) return;
        var D = G.day();
        if (!D.dish && !D.panDirty) return;
        on = true; gpid = e.pointerId; acc = 0; washAcc = 0; moved = 0;
        sx = lx = e.clientX; sy = ly = e.clientY;
        stTime = performance.now();
        pushPt(lx, ly, { brk: true, wash: !D.dish && D.panDirty });
      }, { passive: true });

      document.addEventListener('pointermove', function (e) {
        if (!on) return;
        var D = G.day();
        if (!D) { on = false; return; }
        var dx = e.clientX - lx, dy = e.clientY - ly;
        lx = e.clientX; ly = e.clientY;
        var d = Math.hypot(dx, dy);
        moved += d;
        var isWash = !D.dish && D.panDirty;
        var isReady = !!(D.dish && D.doneness >= G.band()[0] && D.burned01 <= 0.85);
        pushPt(lx, ly, { wash: isWash, up: isReady && (sy - ly > 42) });

        if (isWash) {
          washAcc += d;
          if (washAcc > 54) {
            on = false;
            G.washPan();
          }
          return;
        }
        if (D.dish) {
          acc += d;
          while (acc > 44) {
            acc -= 44;
            G.stir(1);
          }
        }
      }, { passive: true });

      function end(e) {
        if (!on) return;
        if (e && e.pointerId !== undefined && gpid !== -1 && e.pointerId !== gpid) return;
        on = false; gpid = -1;
        var D = G.day();
        if (!D) return;
        var totalUp = sy - ly;
        var totalHoriz = Math.abs(lx - sx);
        var dt = performance.now() - stTime;
        // 熟度达标时：快速向上扬手直接出锅
        if (D.dish && D.doneness >= G.band()[0] && D.burned01 <= 0.85 && totalUp > 58 && totalUp > totalHoriz * 1.15 && dt < 520) {
          G.plate();
          return;
        }
        if (moved < 20) {
          if (!D.dish && D.panDirty) G.washPan();
          else if (D.dish) G.stir(0.9);
          else collectCash();      // 空锅时点台面 = 收钱（桌上有钞票才有效）
        }
      }
      document.addEventListener('pointerup', end, { passive: true });
      document.addEventListener('pointercancel', end, { passive: true });
      document.addEventListener('lostpointercapture', end, { passive: true });
    })();

    if (E && E.report) E.report(function (m) { /* console */ });

    refreshHome();
    showPhase('home');
  }

  function heatChanged(k) {
    var fv = $('flameValve');
    if (fv) fv.setAttribute('data-heat', k);
    var hr = $('heatRow');
    if (hr) {
      Array.prototype.forEach.call(hr.children, function (b) {
        b.classList.toggle('on', b.dataset.heat === k);
      });
    }
  }

  global.UI = {
    boot: boot, showPhase: showPhase, refreshHome: refreshHome, refreshHud: refreshHud,
    showPick: showPick, showCity: showCity, showCityBuy: showCityBuy, showMini: showMini, miniHit: miniHit, tourBtn: tourBtn, showResult: showResult,
    burnRescue: burnRescue, adWait: adWait, adTrafficPaint: adTrafficPaint,
    rideTick: rideTick, chaseTick: chaseTick, alertTick: alertTick,
    // 调试用：直接跳到教程第 n 步（headless 验证某一步的交互是否被锁住）
    __tutGo: function (n) { tutI = n | 0; tutActive = true; tutRender(null); },
    /* 调试用：强制重画备菜气泡（rAF 监听万一被卡住时也能对上） */
    __pwTick: function () { return _pwTick; },
    __prepRepaint: function () {
      prepKey = '';
      var bd = $('pbLimBody'); if (bd) bd.setAttribute('data-sig', '');
      var pb = $('pbPad'); if (pb) pb.removeAttribute('data-sig');
      var s2 = G.prepState && G.prepState();
      var el = $('prepBub');
      if (s2 && el) el.classList.remove('hide');
      if (s2) paintPrep(s2);
      if (s2) prepAnchor();
      return { key: prepKey, err: prepErr };
    },
    __tut: function () {
      var st = TUT[tutI] || null;
      return { i: tutI, n: TUT.length, active: tutActive, scr: tutScreen(), phase: lastPhase,
        sel: tutSelNow || (st ? (st.sel || '') : ''), spot: tutSpotInfo,
        hl: tutHL ? (tutHL.id ? '#' + tutHL.id : '.' + String(tutHL.className).replace(/\s+/g, '.')) : null,
        text: (($('tutText') || {}).textContent) || '',
        dish: tutHL ? (tutHL.getAttribute('data-dish') || null) : null };
    },
    setupTick: setupTick, serveTick: serveTick, beatHit: beatHit, heatChanged: heatChanged,
    showWin: showWin, countTo: countTo,
    float: float, notice: notice, burst: burst, coins: coins, shake: shake, cashPile: cashPile, clearCash: clearCash, applyFx: applyFx, cycleFx: cycleFx, applyBub: applyBub, toggleBub: toggleBub,
    /* 桌上还没收的零钱：教程“点右下👉收钱”那一步靠它判定真收进去了（不收就白干） */
    cashNow: function () { return cashSum; },
    comboBoom: comboBoom, seize: seize, LANE: LANE, upFx: upFx,
    tutStart: tutStart, tutEnd: tutEnd, tutTick: tutTick, tutIsOn: tutIsOn,
    /* 一次性提示：QA 可直接调（tipOnce 自带去重，看过就不再弹） */
    tipOnce: tipOnce, tipShow: tipShow,
    // 云存档合并完成后由 game.js 调用：本地档已经换了，界面要跟着重画
    afterCloudMerge: function () { try { refreshHome(); refreshHud(); showBoard(); } catch (e) {} }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { G.boot(); });
  else G.boot();
})(window);
