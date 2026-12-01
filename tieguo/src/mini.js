/* src/mini.js — 采购小游戏（canvas 2D，六个小游戏：抓娃娃 / 颠勺 / 拧螺栓 / 砍价 / 控水温 / 卡拍子）
   设计口径：小游戏只影响「明天的手感」，收益口径不变（tries 决定满分，cash 每分奖金由 game.js 结算）。
   每个游戏都自带：真实物理或真实节奏、命中/失误演出（抖屏 + 粒子 + 分档音效）、结算印章。 */
(function (global) {
  var doc = global.document;
  var G, UI, SFX;

  var ST = {
    open: false, mode: '', cfg: null, W: 0, H: 0, dpr: 1,
    cv: null, g: null, raf: 0, last: 0, t: 0,
    score: 0, tries: 0, over: false, overT: 0,
    parts: [], shake: 0, toast: '', toastT: 0, toastCol: '#ffd166',
    hold: false, game: null, ptr: { x: 0, y: 0, down: false }
  };

  /* ---------------------------------------------------------------- 小工具 */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function snd(name) { try { SFX.sfx(name); } catch (e) {} }

  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function txt(g, s, x, y, o) {
    o = o || {};
    g.save();
    g.font = (o.weight || 800) + ' ' + (o.size || 14) + 'px ' + (o.font || '"PingFang SC","Microsoft YaHei",system-ui,sans-serif');
    g.fillStyle = o.color || '#ffe9c4';
    g.textAlign = o.align || 'left';
    g.textBaseline = o.baseline || 'alphabetic';
    if (o.shadow) { g.shadowColor = o.shadow; g.shadowBlur = 8; }
    g.fillText(s, x, y);
    g.restore();
  }

  /* 粒子 */

  /* ---- 材质/色彩小工具（六局共用） ---- */
  function sh(hex, k) {                    // k>0 提亮，k<0 压暗
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g2 = (n >> 8) & 255, b = n & 255;
    if (k >= 0) { r += (255 - r) * k; g2 += (255 - g2) * k; b += (255 - b) * k; }
    else { r *= 1 + k; g2 *= 1 + k; b *= 1 + k; }
    return 'rgb(' + (r | 0) + ',' + (g2 | 0) + ',' + (b | 0) + ')';
  }
  function vg(g, x, y0, y1, stops) {
    var q = g.createLinearGradient(x, y0, x, y1);
    for (var i = 0; i < stops.length; i++) q.addColorStop(stops[i][0], stops[i][1]);
    return q;
  }
  function hg(g, x0, x1, y, stops) {
    var q = g.createLinearGradient(x0, y, x1, y);
    for (var i = 0; i < stops.length; i++) q.addColorStop(stops[i][0], stops[i][1]);
    return q;
  }
  function rg(g, x, y, r0, r1, stops) {
    var q = g.createRadialGradient(x, y, r0, x, y, r1);
    for (var i = 0; i < stops.length; i++) q.addColorStop(stops[i][0], stops[i][1]);
    return q;
  }
  var _noiseCv = null;
  function noisePat(g) {
    if (!_noiseCv) {
      _noiseCv = document.createElement('canvas');
      _noiseCv.width = _noiseCv.height = 72;
      var c = _noiseCv.getContext('2d');
      for (var i = 0; i < 1400; i++) {
        c.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.055).toFixed(3) + ')';
        c.fillRect((Math.random() * 72) | 0, (Math.random() * 72) | 0, 1, 1);
      }
      for (var j = 0; j < 700; j++) {
        c.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.07).toFixed(3) + ')';
        c.fillRect((Math.random() * 72) | 0, (Math.random() * 72) | 0, 1, 1);
      }
    }
    return g.createPattern(_noiseCv, 'repeat');
  }
  function shadow(g, x, y, rx, ry, a) {     // 柔和接地阴影
    g.fillStyle = rg(g, x, y, 0, rx, [[0, 'rgba(0,0,0,' + a + ')'], [0.6, 'rgba(0,0,0,' + (a * 0.45) + ')'], [1, 'rgba(0,0,0,0)']]);
    g.save(); g.translate(x, y); g.scale(1, ry / rx); g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
  }
  function metal(g, x, y, w, h, base, r) {
    g.fillStyle = vg(g, x, y, y + h, [[0, sh(base, 0.42)], [0.32, sh(base, 0.06)], [0.62, sh(base, -0.16)], [1, sh(base, 0.16)]]);
    rr(g, x, y, w, h, r); g.fill();
  }

  function burst(n, x, y, color, spd, life) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = rnd(spd * 0.35, spd);
      ST.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.25,
        life: life || 0.7, t: 0, color: color, r: rnd(1.6, 3.4) });
    }
  }
  function stepParts(dt) {
    for (var i = ST.parts.length - 1; i >= 0; i--) {
      var p = ST.parts[i];
      p.t += dt;
      if (p.t >= p.life) { ST.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.vx *= 0.99;
    }
  }
  function drawParts(g) {
    for (var i = 0; i < ST.parts.length; i++) {
      var p = ST.parts[i], k = 1 - p.t / p.life;
      g.globalAlpha = Math.max(0, k);
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(p.x, p.y, p.r * (0.4 + k * 0.6), 0, 6.2832);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function toast(s, col) { ST.toast = s; ST.toastT = 0.95; ST.toastCol = col || '#ffd166'; }
  function addScore(n, x, y, col) { ST.score = clamp(ST.score + n, 0, ST.cfg.tries); if (x != null) burst(10, x, y, col || '#ffd166', 220); }
  function hud() {
    if (!ST.cfg) return;
    var el = doc.getElementById('mgTries'), sc = doc.getElementById('mgScore');
    if (el) el.textContent = triesText();
    if (sc) sc.textContent = scoreText();
  }
  function triesText() {
    var m = ST.mode;
    if (m === 'relay') return '漏 ' + ST.tries + ' 次就结束';
    if (m === 'claw') return '剩 ' + ST.tries + ' 爪';
    if (m === 'haggle') return '还能砍 ' + ST.tries + ' 回';
    if (m === 'rhythm') return '漏 ' + ST.tries + ' 拍就结束';
    return '剩 ' + ST.tries + ' 回';
  }
  function scoreText() {
    var u = (ST.cfg && ST.cfg.unit) || '分', u2 = { '个': '个', '下': '下', '次': '次', '把': '把', '拍': '拍' };
    var m = ST.mode;
    if (m === 'claw') return '抓到 ' + ST.score + ' 个';
    if (m === 'relay') return '接住 ' + ST.score + ' 下';
    if (m === 'haggle') return '砍成 ' + ST.score + ' 回';
    if (m === 'temp') return '稳了 ' + ST.score + ' 把';
    if (m === 'wrench') return '拧好 ' + ST.score + ' 个';
    if (m === 'rhythm') return '踩中 ' + ST.score + ' 拍';
    return ST.score + (u2[u] || u);
  }

  /* ---------------------------------------------------------------- 覆盖层 */
  function ensureDom() {
    if (doc.getElementById('mg')) return;
    var d = doc.createElement('div');
    d.id = 'mg';
    d.className = 'mg hide';
    d.innerHTML =
      '<div class="mg-box">' +
        '<div class="mg-head">' +
          '<b id="mgName">抓娃娃</b><span id="mgTip"></span>' +
          '<span class="mg-hud"><i id="mgTries">剩 3 爪</i><i id="mgScore">抓到 0 个</i></span>' +
        '</div>' +
        '<div class="mg-cv-wrap"><canvas id="mgc"></canvas></div>' +
        '<div class="mg-foot"><span id="mgHint"></span><button class="mg-btn" id="mgAct">放爪</button></div>' +
      '</div>';
    doc.body.appendChild(d);
    var cv = d.querySelector('#mgc');
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('pointerleave', onUp);
    var ab = d.querySelector('#mgAct');
    ab.addEventListener('click', function () { act(); });
    // 需要“按住”的模式（控水温），主按钮也能长按加火
    ab.addEventListener('pointerdown', function (e) { if (ST.mode === 'temp') { e.preventDefault(); ST.hold = true; } });
    ab.addEventListener('pointerup', function () { if (ST.mode === 'temp') ST.hold = false; });
    ab.addEventListener('pointerleave', function () { if (ST.mode === 'temp') ST.hold = false; });
    ab.addEventListener('pointercancel', function () { if (ST.mode === 'temp') ST.hold = false; });
  }

  function canvasPoint(e) {
    var r = ST.cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (ST.W / r.width), y: (e.clientY - r.top) * (ST.H / r.height) };
  }
  function onDown(e) {
    if (!ST.open) return;
    e.preventDefault();
    var p = canvasPoint(e);
    ST.ptr.x = p.x; ST.ptr.y = p.y; ST.ptr.down = true; ST.hold = true;
    if (ST.game && ST.game.down) ST.game.down(p.x, p.y);
  }
  function onMove(e) {
    if (!ST.open) return;
    var p = canvasPoint(e);
    ST.ptr.x = p.x; ST.ptr.y = p.y;
    if (ST.game && ST.game.move) ST.game.move(p.x, p.y);
  }
  function onUp() {
    if (!ST.open) return;
    ST.ptr.down = false; ST.hold = false;
    if (ST.game && ST.game.up) ST.game.up();
  }
  function act() {
    if (ST.over || !ST.game || !ST.game.act) return;
    ST.game.act();
  }

  /* ------------------------------------------------------------ 开一局 */
  function open(cityId, done) {
    G = global.Game; UI = global.UI; SFX = global.Audio || global.SFX || {};
    ensureDom();
    var cfg = G.miniOf(cityId);
    if (!cfg) return false;
    var mode = cfg.mode;
    ST.cfg = cfg; ST.mode = mode; ST.score = 0; ST.tries = cfg.tries; ST.over = false; ST.overT = 0;
    ST.parts = []; ST.shake = 0; ST.toast = ''; ST.toastT = 0; ST.t = 0; ST.hold = false;
    ST.onEnd = done || null;
    ST.cv = doc.getElementById('mgc');
    ST.g = ST.cv.getContext('2d');
    var host = doc.getElementById('mg');
    host.classList.remove('hide');
    host.classList.add('live');
    ST.open = true;
    doc.getElementById('mgName').textContent = cfg.name;
    doc.getElementById('mgTip').textContent = cfg.tip || '';
    var btn = doc.getElementById('mgAct');
    btn.textContent = mode === 'claw' ? '放爪' : mode === 'temp' ? '按住加热'
      : mode === 'relay' ? '抛 / 接' : mode === 'wrench' ? '拧一下' : mode === 'rhythm' ? '—' : '开始';
    btn.style.display = (mode === 'rhythm' || mode === 'haggle') ? 'none' : '';
    doc.getElementById('mgHint').textContent = HINTS[mode] || '';
    ST.game = GAMES[mode] ? GAMES[mode]() : null;
    if (!ST.game) { return false; }
    resize();            // 先量尺寸，再 init（否则布局拿到 W/H = 0）
    ST.game.init();
    hud();
    ST.last = performance.now();
    ST.raf = requestAnimationFrame(loop);
    return true;
  }

  function resize() {
    var wrap = ST.cv.parentNode;
    var w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    ST.W = w; ST.H = h;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    ST.dpr = dpr;
    ST.cv.width = Math.round(w * dpr);
    ST.cv.height = Math.round(h * dpr);
    ST.cv.style.width = w + 'px';
    ST.cv.style.height = h + 'px';
    ST.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function loop(now) {
    if (!ST.open) return;
    var dt = Math.min(0.05, (now - ST.last) / 1000);
    ST.last = now;
    ST.t += dt;
    if (ST.toastT > 0) ST.toastT -= dt;
    if (ST.shake > 0) ST.shake = Math.max(0, ST.shake - dt * 42);
    if (!ST.over && ST.game && ST.game.update) ST.game.update(dt);
    stepParts(dt);
    render();
    if (ST.over) {
      ST.overT += dt;
      if (ST.overT > 1.15 && !ST.fired) {
        ST.fired = true;
        close();
        if (G && G.miniDone) G.miniDone(ST.score);
        return;
      }
    }
    ST.raf = requestAnimationFrame(loop);
  }

  function render() {
    var g = ST.g;
    if (!g) return;
    g.save();
    if (ST.shake > 0) g.translate(rnd(-ST.shake, ST.shake), rnd(-ST.shake, ST.shake));
    if (ST.game && ST.game.draw) ST.game.draw(g, ST.W, ST.H);
    drawParts(g);
    g.restore();
    if (ST.toastT > 0) {
      var a = Math.min(1, ST.toastT / 0.45);
      g.save();
      g.globalAlpha = a;
      g.font = '900 22px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
      g.textAlign = 'center';
      g.lineWidth = 5; g.strokeStyle = 'rgba(24,14,8,.85)';
      g.strokeText(ST.toast, ST.W / 2, ST.H * 0.22);
      g.fillStyle = ST.toastCol;
      g.fillText(ST.toast, ST.W / 2, ST.H * 0.22);
      g.restore();
    }
    if (ST.over) drawOver(g);
  }

  function drawOver(g) {
    var k = clamp(ST.overT / 0.3, 0, 1);
    g.save();
    g.globalAlpha = k * 0.55;
    g.fillStyle = '#160d06';
    g.fillRect(0, 0, ST.W, ST.H);
    g.globalAlpha = k;
    var max = ST.cfg.tries, r = max ? ST.score / max : 0;
    var grade = r >= 0.99 ? '完美' : r >= 0.6 ? '优秀' : ST.score > 0 ? '还行' : '空手';
    var col = r >= 0.99 ? '#ffd166' : r >= 0.6 ? '#9be08a' : ST.score > 0 ? '#ffe9c4' : '#ff9a7a';
    g.translate(ST.W / 2, ST.H * 0.5);
    g.rotate(-0.06);
    var s = 1 + (1 - k) * 0.5;
    g.scale(s, s);
    g.font = '900 46px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 9; g.strokeStyle = 'rgba(24,14,8,.9)';
    g.strokeText(grade, 0, 0);
    g.fillStyle = col; g.fillText(grade, 0, 0);
    g.font = '800 15px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
    g.lineWidth = 6;
    var sub = scoreText() + (max ? ' · ×' + (1 + 0.55 * r).toFixed(2) + ' 明天效果' : '');
    g.strokeText(sub, 0, 42);
    g.fillStyle = '#ffe9c4'; g.fillText(sub, 0, 42);
    g.restore();
  }

  function close() {
    ST.open = false;
    if (ST.raf) cancelAnimationFrame(ST.raf);
    ST.raf = 0;
    ST.fired = false;
    ST.game = null;
    var host = doc.getElementById('mg');
    if (host) { host.classList.remove('live'); host.classList.add('hide'); }
  }

  function end() {
    if (ST.over) return;
    ST.over = true; ST.overT = 0;
    var max = ST.cfg.tries;
    if (ST.score >= max) { snd('win'); burst(26, ST.W / 2, ST.H * 0.4, '#ffd166', 340, 1.0); }
    else if (ST.score > 0) snd('coin');
    else snd('lose');
    hud();
  }

  var HINTS = {
    claw: '左右拖动对准，点「放爪」；爪子抓力有限，贵的滑',
    relay: '菜落回锅口那一刻点画面，别让它掉地上',
    wrench: '指针扫到黄区按一下，后面越来越窄',
    haggle: '选砍价幅度，砍太狠老板翻脸',
    temp: '按住加火、松手降温，把水温稳在绿区',
    rhythm: '拍子落到判定线时点对应轨道'
  };

  /* ============================================================ 游戏 1：抓娃娃 */
  var DOLL = [
    { body: '#e8a87c', ear: '#c98a5e', face: '#6f4226', muzzle: '#f8ddc2', name: '小熊', grip: 0.80, r: 33 },
    { body: '#f2efe6', ear: '#2f2a26', face: '#2f2a26', muzzle: '#ffffff', name: '熊猫', grip: 0.55, r: 35 },
    { body: '#e9855f', ear: '#c9663f', face: '#5f2b16', muzzle: '#fdf1e0', name: '狐狸', grip: 0.32, r: 38 }
  ];

  function clawGame() {
    var cv = null;
    var st = {
      doll: [], claw: { x: 0, y: 0, y0: 0, state: 'ready', tx: 0, vy: 0, holding: null },
      chute: 0, anim: 0, drop: 0, lastGrab: null, target: null
    };

    function layout(W, H) {
      st.chute = 40;
      var floor = H - 26;                       // 与地板线对齐
      var cols = 7;
      var left = 104, right = W - 16;
      var cellW = (right - left) / cols;
      st.doll = [];
      for (var i = 0; i < cols; i++) {
        // 一列一摞：中间高、两边矮，靠得住的堆法
        var depth = 1 + (Math.random() < 0.72 ? 1 : 0) + (i > 0 && i < cols - 1 && Math.random() < 0.3 ? 1 : 0);
        var x = left + cellW * (i + 0.5) + rnd(-4, 4);
        var bottom = floor;
        for (var L = 0; L < depth; L++) {
          var t = pick([0, 0, 1, 2]);
          var D = DOLL[t];
          var y = bottom - D.r * 0.92;
          st.doll.push({ x: x + rnd(-9, 9), y: y, r: D.r, t: t, jig: rnd(0, 6.28), held: false, gone: false });
          bottom = y - D.r * 0.52;
        }
      }
      st.floor = floor - 6;
    }

    function init() { layout(ST.W, ST.H); st.claw.x = ST.W * 0.55; st.claw.y0 = 58; st.claw.y = 58; }

    function grabChance() { return 1; }

    function act() {
      if (ST.over || st.claw.state !== 'ready') return;
      if (ST.tries <= 0) return;
      st.claw.state = 'down';
      snd('click');
    }

    function update(dt) {
      var c = st.claw, W = ST.W, H = ST.H;
      for (var bi = 0; bi < st.doll.length; bi++) {
        var bd = st.doll[bi];
        if (bd.blinkT == null) bd.blinkT = rnd(0.6, 4);
        bd.blinkT -= dt;
        if (bd.blinkT <= 0) { bd.blinkT = rnd(2.2, 5.5); bd.blink = 0.16; }
        if (bd.blink > 0) bd.blink = Math.max(0, bd.blink - dt);
      }
      if (st.anim > 0) st.anim = Math.max(0, st.anim - dt);
      // 拖拽跟随（未放爪时）
      if (c.state === 'ready') {
        if (ST.ptr.down) c.x += (ST.ptr.x - c.x) * Math.min(1, dt * 14);
        c.x = clamp(c.x, st.chute + 18, W - 18);
      }
      if (c.holding) { c.holding.x = c.x; c.holding.y = c.y + 26; }
      if (c.state === 'down') {
        c.y += 320 * dt;
        // 碰到娃娃
        var hit = null;
        for (var i = 0; i < st.doll.length; i++) {
          var d = st.doll[i];
          if (d.gone) continue;
          var dx = Math.abs(d.x - c.x), dy = Math.abs(d.y - (c.y + 16));
          if (dx < d.r * 0.9 && dy < d.r * 0.95) { hit = d; break; }
        }
        if (hit || c.y >= H - 44) {
          c.y = hit ? hit.y - 20 : H - 44;
          c.state = 'close';
          st.drop = 0;
          c.hit = hit;
        }
      } else if (c.state === 'close') {
        st.drop += dt;
        if (st.drop >= 0.22) {
          var d = c.hit;
          if (d) {
            var ch = DOLL[d.t].grip;
            if (Math.random() < ch) {
              d.held = true; c.holding = d;
              toast('抓住了！', '#a8e6a0');
              snd('coin');
              burst(12, d.x, d.y, '#ffd166', 200);
            } else {
              toast('滑掉了…', '#ff9a7a');
              st.shake = 5;
              snd('tossMiss');
              burst(8, d.x, d.y, '#8a7658', 150);
            }
          } else {
            toast('空爪', '#c9b898');
            snd('tossMiss');
          }
          c.state = 'up';
        }
      } else if (c.state === 'up') {
        c.y -= 300 * dt;
        if (c.holding) { c.holding.x = c.x; c.holding.y = c.y + 26; }
        if (c.y <= c.y0) {
          c.y = c.y0;
          if (c.holding) c.state = 'move'; else { c.state = 'ready'; ST.tries--; hud(); if (ST.tries <= 0) end(); }
        }
      } else if (c.state === 'move') {
        c.x += (st.chute - c.x) * Math.min(1, dt * 6);
        if (Math.abs(c.x - st.chute) < 4) {
          c.x = st.chute;
          var d = c.holding;
          d.gone = true; d.held = false;
          c.holding = null;
          addScore(1, st.chute, c.y + 40, '#ffd166');
          toast('入袋 +1', '#ffd166');
          snd('coin');
          c.state = 'ready';
          ST.tries--;
          hud();
          if (ST.tries <= 0) { setTimeout(function () { end(); }, 380); }
        }
      }
    }

    /* ---- 娃娃：绒布质感 ---- */
    function drawDoll(g, d) {
      if (d.gone) return;
      var D = DOLL[d.t];
      var br = 1 + Math.sin(ST.t * 1.7 + d.jig) * 0.022;      // 待机呼吸
      var r = d.r * br;
      // 接地阴影
      shadow(g, d.x, d.y + d.r * 0.98, d.r * 1.05, d.r * 0.34, 0.34);
      g.save();
      g.translate(d.x, d.y);
      if (d.held) { g.translate(Math.sin(ST.t * 11) * 1.4, 0); g.rotate(Math.sin(ST.t * 9) * 0.05); }
      g.scale(d.held ? 0.93 : 1, d.held ? 0.97 : 1);

      var body = D.body, dark = sh(body, -0.20), light = sh(body, 0.24);
      var soft = rg(g, -r * 0.35, -r * 0.55, r * 0.1, r * 2.1,
        [[0, light], [0.55, body], [1, dark]]);

      // 耳朵（左右各一，带内耳）
      [-1, 1].forEach(function (sgn) {
        var ex = sgn * r * 0.66, ey = -r * 0.74;
        g.fillStyle = rg(g, ex - sgn * r * 0.1, ey - r * 0.12, 0, r * 0.52, [[0, sh(D.ear, 0.3)], [1, sh(D.ear, -0.12)]]);
        g.beginPath(); g.arc(ex, ey, r * 0.40, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(0,0,0,.08)';
        g.beginPath(); g.arc(ex, ey + r * 0.05, r * 0.19, 0, 6.2832); g.fill();
      });

      // 手脚（让它读成玩偶，而不是一张脸）
      g.fillStyle = sh(body, -0.10);
      [-1, 1].forEach(function (sgn) {
        g.beginPath(); g.ellipse(sgn * r * 0.82, r * 0.12, r * 0.26, r * 0.34, sgn * 0.25, 0, 6.2832); g.fill();
        g.beginPath(); g.ellipse(sgn * r * 0.42, r * 0.86, r * 0.30, r * 0.22, 0, 0, 6.2832); g.fill();
      });

      // 身体（下圆上窄的绒布团）
      g.fillStyle = soft;
      rr(g, -r, -r * 0.92, r * 2, r * 2.02, r * 0.88); g.fill();
      // 顶部柔光
      g.fillStyle = rg(g, 0, -r * 0.62, 0, r * 0.95, [[0, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]);
      rr(g, -r, -r * 0.92, r * 2, r * 2.02, r * 0.88); g.fill();
      // 边缘暗部（体积）
      g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1.6;
      rr(g, -r + 0.8, -r * 0.92 + 0.8, r * 2 - 1.6, r * 2.02 - 1.6, r * 0.86); g.stroke();
      // 绒线缝合（嘴部扇形接缝，小细节）
      g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 1;
      g.beginPath(); g.arc(0, r * 0.12, r * 0.62, 0.2, Math.PI - 0.2); g.stroke();

      // 口鼻区
      g.fillStyle = D.muzzle || sh(body, 0.34);
      g.beginPath(); g.ellipse(0, r * 0.26, r * 0.42, r * 0.29, 0, 0, 6.2832); g.fill();
      // 腮红
      g.fillStyle = 'rgba(255,150,150,.22)';
      g.beginPath(); g.ellipse(-r * 0.55, r * 0.12, r * 0.20, r * 0.13, 0, 0, 6.2832); g.fill();
      g.beginPath(); g.ellipse(r * 0.55, r * 0.12, r * 0.20, r * 0.13, 0, 0, 6.2832); g.fill();

      // 眼睛：闭眼时画弧
      var eyeOpen = !(d.blink > 0);
      g.strokeStyle = D.face; g.fillStyle = D.face; g.lineCap = 'round';
      [-1, 1].forEach(function (sgn) {
        var ex2 = sgn * r * 0.33, ey2 = -r * 0.18;
        if (eyeOpen) {
          g.beginPath(); g.arc(ex2, ey2, r * 0.135, 0, 6.2832); g.fill();
          g.fillStyle = 'rgba(255,255,255,.85)';
          g.beginPath(); g.arc(ex2 + r * 0.04, ey2 - r * 0.05, r * 0.032, 0, 6.2832); g.fill();
          g.fillStyle = D.face;
        } else {
          g.lineWidth = Math.max(1.4, r * 0.075);
          g.beginPath(); g.arc(ex2, ey2 + r * 0.05, r * 0.13, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
        }
      });
      // 鼻子 + 嘴
      g.fillStyle = D.face;
      g.beginPath(); g.ellipse(0, r * 0.14, r * 0.13, r * 0.10, 0, 0, 6.2832); g.fill();
      g.strokeStyle = 'rgba(70,40,25,.55)'; g.lineWidth = Math.max(1.1, r * 0.05);
      g.beginPath(); g.arc(0, r * 0.24, r * 0.17, 0.35, Math.PI - 0.35); g.stroke();

      // 高光（左上）
      g.fillStyle = rg(g, -r * 0.55, -r * 0.62, 0, r * 0.55, [[0, 'rgba(255,255,255,.30)'], [1, 'rgba(255,255,255,0)']]);
      g.beginPath(); g.arc(-r * 0.5, -r * 0.58, r * 0.5, 0, 6.2832); g.fill();
      g.restore();
    }

    /* ---- 机身 ---- */
    function drawCabinet(g, W, H) {
      // 背板：暗红绒布 + 顶部灯箱溢光
      g.fillStyle = vg(g, 0, 0, H, [[0, '#3a1a16'], [0.42, '#4a2418'], [1, '#24120d']]);
      g.fillRect(0, 0, W, H);
      g.fillStyle = rg(g, W * 0.5, -H * 0.25, 20, H * 1.05, [[0, 'rgba(255,180,90,.28)'], [0.45, 'rgba(255,120,120,.09)'], [1, 'rgba(0,0,0,0)']]);
      g.fillRect(0, 0, W, H);
      // 背板竖向压线，增加纵深
      g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1;
      for (var vx = 26; vx < W; vx += 34) { g.beginPath(); g.moveTo(vx, 30); g.lineTo(vx, H - 20); g.stroke(); }
      // 颗粒感
      g.save(); g.globalAlpha = 0.5; g.fillStyle = noisePat(g); g.fillRect(0, 0, W, H); g.restore();
    }

    function drawMarquee(g, W) {
      var top = 0, hgt = 34;
      g.fillStyle = vg(g, 0, top, top + hgt, [[0, '#5e1622'], [0.5, '#8e2430'], [1, '#4a1018']]);
      g.fillRect(0, top, W, hgt);
      // 内凹压线
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, top + hgt); g.lineTo(W, top + hgt); g.stroke();
      g.strokeStyle = 'rgba(255,200,140,.22)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, top + hgt + 2); g.lineTo(W, top + hgt + 2); g.stroke();
      // 霓虹字
      g.save();
      g.shadowColor = 'rgba(255,90,170,.9)'; g.shadowBlur = 14;
      txt(g, '抓娃娃', 16, top + 22, { size: 16, weight: 900, color: '#ffd9ec' });
      g.restore();
      txt(g, '100 元 / 3 爪', 106, top + 22, { size: 10, weight: 700, color: 'rgba(255,220,200,.55)' });
      // 跑马灯泡（暖白 + 闪烁）
      var n = 20;
      for (var i = 0; i < n; i++) {
        var x = 14 + i * ((W - 28) / (n - 1));
        var on = 0.5 + 0.5 * Math.sin(ST.t * 5 - i * 0.55);
        g.fillStyle = rg(g, x, top + hgt * 0.5, 0, 7, [[0, 'rgba(255,236,180,' + (0.55 + on * 0.45) + ')'], [1, 'rgba(255,180,80,0)']]);
        g.beginPath(); g.arc(x, top + hgt * 0.5, 7, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(255,248,220,' + (0.35 + on * 0.6) + ')';
        g.beginPath(); g.arc(x, top + hgt * 0.5, 2.3, 0, 6.2832); g.fill();
      }
    }

    function drawChute(g, W, H) {
      var bx = st.chute, bw = 62, by = H - 62, bh = 52;
      // 取物口箱体
      g.fillStyle = vg(g, bx - bw / 2, by, by + bh, [[0, 'rgba(0,0,0,.72)'], [1, 'rgba(0,0,0,.93)']]);
      rr(g, bx - bw / 2, by, bw, bh, 9); g.fill();
      // 口内渐亮（有光从里面透出来）
      g.fillStyle = rg(g, bx, by + bh * 0.55, 2, bw * 0.7, [[0, 'rgba(255,190,110,.34)'], [1, 'rgba(255,150,90,0)']]);
      rr(g, bx - bw / 2 + 3, by + 3, bw - 6, bh - 6, 7); g.fill();
      // 挡板（画出来让口有厚度）
      g.fillStyle = 'rgba(255,209,102,.13)';
      rr(g, bx - bw / 2 + 5, by + bh - 16, bw - 10, 11, 4); g.fill();
      // 边框金属
      g.strokeStyle = vg(g, 0, by, by + bh, [[0, sh('#a8783c', 0.35)], [1, sh('#a8783c', -0.2)]]);
      g.lineWidth = 2.4; rr(g, bx - bw / 2, by, bw, bh, 9); g.stroke();
      txt(g, '取物口', bx, by + bh * 0.42, { size: 9.5, align: 'center', weight: 800, color: 'rgba(255,233,196,.8)' });
    }

    function drawGlass(g, W, H) {
      // 玻璃整体色（轻微冷调）
      g.fillStyle = vg(g, 0, 30, 0 + H, [[0, 'rgba(160,200,255,.06)'], [0.55, 'rgba(160,200,255,.012)'], [1, 'rgba(120,170,255,.05)']]);
      g.fillRect(0, 30, W, H - 30);
      // 两条斜向反光
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = hg(g, W * 0.02, W * 0.30, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,.075)'], [1, 'rgba(255,255,255,0)']]);
      g.beginPath();
      g.moveTo(W * 0.10, 30); g.lineTo(W * 0.24, 30); g.lineTo(W * 0.04, H); g.lineTo(W * -0.10, H);
      g.closePath(); g.fill();
      g.fillStyle = hg(g, W * 0.62, W * 0.86, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,.05)'], [1, 'rgba(255,255,255,0)']]);
      g.beginPath();
      g.moveTo(W * 0.72, 30); g.lineTo(W * 0.80, 30); g.lineTo(W * 0.62, H); g.lineTo(W * 0.54, H);
      g.closePath(); g.fill();
      g.restore();
      // 玻璃底部脏/反光带
      g.fillStyle = vg(g, 0, H - 26, H, [[0, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.05)']]);
      g.fillRect(0, H - 26, W, 26);
    }

    function drawFloor(g, W, H) {
      var fy = H - 26;
      g.fillStyle = vg(g, 0, fy, H, [[0, '#4b2d1a'], [1, '#2a180e']]);
      g.fillRect(0, fy, W, H - fy);
      g.strokeStyle = 'rgba(0,0,0,.20)'; g.lineWidth = 1;
      for (var x = -20; x < W + 20; x += 26) { g.beginPath(); g.moveTo(x, fy); g.lineTo(x - 12, H); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.05)';
      g.fillRect(0, fy, W, 1.5);
    }


    function drawShelf(g, W, H) {
      var sy = H * 0.30;
      // 支架
      g.fillStyle = 'rgba(0,0,0,.25)';
      rr(g, 24, sy + 9, W - 48, 6, 3); g.fill();
      g.fillStyle = vg(g, 0, sy, sy + 10, [[0, '#7a5130'], [1, '#3c2515']]);
      rr(g, 24, sy, W - 48, 9, 4); g.fill();
      g.fillStyle = 'rgba(255,255,255,.10)'; rr(g, 26, sy + 1, W - 52, 2, 1); g.fill();
      // 展示品（不参与抓取，画淡一点）
      var n = 6, ts = [0, 2, 1, 0, 2, 1];
      for (var i = 0; i < n; i++) {
        var x = 58 + i * ((W - 116) / (n - 1));
        var D = DOLL[ts[i]], r = 17;
        var bob = Math.sin(ST.t * 1.2 + i) * 1.2;
        g.save();
        g.globalAlpha = 0.72;
        g.translate(x, sy - r * 0.95 + bob);
        g.fillStyle = sh(D.ear, -0.05);
        g.beginPath(); g.arc(-r * 0.62, -r * 0.72, r * 0.42, 0, 6.2832); g.fill();
        g.beginPath(); g.arc(r * 0.62, -r * 0.72, r * 0.42, 0, 6.2832); g.fill();
        g.fillStyle = rg(g, -r * 0.3, -r * 0.4, r * 0.1, r * 1.9, [[0, sh(D.body, 0.26)], [1, sh(D.body, -0.18)]]);
        rr(g, -r, -r * 0.9, r * 2, r * 1.9, r * 0.85); g.fill();
        g.fillStyle = D.muzzle || sh(D.body, 0.3);
        g.beginPath(); g.ellipse(0, r * 0.28, r * 0.44, r * 0.3, 0, 0, 6.2832); g.fill();
        g.fillStyle = D.face;
        g.beginPath(); g.arc(-r * 0.33, -r * 0.16, r * 0.13, 0, 6.2832); g.fill();
        g.beginPath(); g.arc(r * 0.33, -r * 0.16, r * 0.13, 0, 6.2832); g.fill();
        g.beginPath(); g.ellipse(0, r * 0.3, r * 0.12, r * 0.09, 0, 0, 6.2832); g.fill();
        g.restore();
      }
      // 货架灯条
      g.fillStyle = rg(g, W / 2, sy + 6, 4, W * 0.55, [[0, 'rgba(255,200,120,.16)'], [1, 'rgba(255,180,90,0)']]);
      g.fillRect(24, sy, W - 48, 34);
      txt(g, '展示品 · 不参与抓取', 30, sy + 22, { size: 9, weight: 700, color: 'rgba(255,233,196,.4)' });
    }

    function drawClawRail(g, c, W) {
      // 顶部滑轨
      g.fillStyle = vg(g, 0, 40, 48, [[0, '#8b93a1'], [0.5, '#5a616c'], [1, '#3d434c']]);
      g.fillRect(0, 40, W, 8);
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 41, W, 1.5);
      // 滑块
      g.fillStyle = vg(g, c.x - 16, 32, 48, [[0, '#c3cad6'], [0.6, '#7d8593'], [1, '#4a505a']]);
      rr(g, c.x - 16, 38, 32, 14, 4); g.fill();
      g.fillStyle = 'rgba(255,255,255,.28)'; rr(g, c.x - 13, 40, 26, 3, 2); g.fill();
    }

    function drawClaw(g, c, W, H) {
      if (c.state === 'ready') {
        // 目标位置投影，帮助瞄准
        var near = null, nd = 1e9;
        for (var i = 0; i < st.doll.length; i++) {
          var d = st.doll[i];
          if (d.gone) continue;
          var dd = Math.abs(d.x - c.x);
          if (dd < nd) { nd = dd; near = d; }
        }
        if (near && nd < near.r * 1.3) shadow(g, near.x, near.y + near.r * 0.98, near.r * 1.15, near.r * 0.38, 0.30);
        else shadow(g, c.x, st.floor + 2, 26, 8, 0.22);
      }
      // 钢索
      var sway = c.state === 'move' ? Math.sin(ST.t * 6) * 2 : 0;
      g.strokeStyle = vg(g, 0, 48, c.y, [[0, 'rgba(200,210,225,.5)'], [1, 'rgba(230,236,248,.95)']]);
      g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(c.x, 48); g.quadraticCurveTo(c.x + sway, (48 + c.y) / 2, c.x + sway * 0.4, c.y - 12); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(c.x - 0.8, 48); g.quadraticCurveTo(c.x + sway - 0.8, (48 + c.y) / 2, c.x + sway * 0.4 - 0.8, c.y - 12); g.stroke();

      g.save();
      g.translate(c.x + sway * 0.4, c.y);
      // 爪壳
      g.fillStyle = vg(g, -12, -14, 16, [[0, '#e6ebf4'], [0.42, '#aab3c2'], [1, '#6d7482']]);
      rr(g, -12, -13, 24, 15, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,.45)'; rr(g, -9, -11, 18, 4, 2); g.fill();
      // 螺栓
      g.fillStyle = '#41464f';
      [-7, 7].forEach(function (bx2) { g.beginPath(); g.arc(bx2, 0, 1.7, 0, 6.2832); g.fill(); });
      // 爪指
      var open = c.state === 'close' || c.state === 'up' || c.state === 'move' ? (c.holding ? 0.5 : 1) : 0.24;
      var spread = 6 + open * 10;
      var curl = c.holding ? 0.55 : 0;
      g.lineCap = 'round';
      [-1, 1].forEach(function (sgn) {
        g.strokeStyle = vg(g, 0, 0, 22, [[0, '#eef2f8'], [1, '#8f97a4']]);
        g.lineWidth = 3.4;
        g.beginPath();
        g.moveTo(sgn * 4, 2);
        g.quadraticCurveTo(sgn * (spread + 2), 8, sgn * (spread - curl * 5), 16);
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(sgn * 4.4, 2.6);
        g.quadraticCurveTo(sgn * (spread + 2.2), 8.2, sgn * (spread - curl * 5 + 0.4), 15.6);
        g.stroke();
      });
      g.restore();
    }

    function draw(g, W, H) {
      drawCabinet(g, W, H);
      drawShelf(g, W, H);
      drawFloor(g, W, H);
      for (var i = 0; i < st.doll.length; i++) drawDoll(g, st.doll[i]);
      drawChute(g, W, H);
      drawMarquee(g, W);
      drawClawRail(g, st.claw, W);
      drawGlass(g, W, H);
      drawClaw(g, st.claw, W, H);
      // 瞄准虚线
      if (st.claw.state === 'ready' && ST.ptr.down) {
        g.save();
        g.strokeStyle = 'rgba(255,209,102,.42)'; g.lineWidth = 1.6; g.setLineDash([5, 6]);
        g.lineDashOffset = -(ST.t * 26) % 11;
        g.beginPath(); g.moveTo(st.claw.x, st.claw.y + 16); g.lineTo(st.claw.x, H - 14); g.stroke();
        g.restore();
      }

    }

    return { init: init, update: update, draw: draw, act: act };
  }

  /* ============================================================ 游戏 2：颠勺 */
  function relayGame() {
    var s = { panX: 0, panY: 0, food: null, catches: 0, missed: 0, flash: 0, panT: 0, lastDir: 1 };

    function init() {
      s.panX = ST.W / 2; s.panY = ST.H * 0.70;
      s.food = { x: s.panX, y: s.panY - 14, vx: 0, vy: 0, r: 14, live: false, spin: 0 };
      s.catches = 0; s.missed = 0;
    }

    function tossUp(power) {
      var f = s.food;
      f.live = true;
      s.lastDir = Math.random() < 0.5 ? -1 : 1;
      f.vx = s.lastDir * rnd(30, 70 + Math.min(90, ST.score * 22));
      f.vy = -power;
      s.panT = 0.18;
      snd('toss');
      burst(6, s.panX, s.panY, '#ffb066', 150, 0.4);
    }

    function act() {
      if (ST.over) return;
      var f = s.food;
      if (!f.live) { tossUp(460); return; }
      // 在锅内口附近按下 → 接住
      var nearPan = f.y > s.panY - 96 && f.y < s.panY + 14 && Math.abs(f.x - s.panX) < 68;
      if (nearPan && f.vy > 0) {
        s.catches++;
        addScore(1, f.x, f.y, '#ffd166');
        toast('接住 ' + s.catches + ' 下', '#a8e6a0');
        snd('toss');
        s.panT = 0.16;
        f.vy = -(440 + Math.min(150, s.catches * 22));
        f.y = s.panY - 8;
      } else {
        // 空抖：锅一抖，菜偏一点
        s.panT = 0.14;
        f.vx += (Math.random() < 0.5 ? -1 : 1) * 26;
        toast(f.vy < 0 ? '早了点 · 等它落下' : '时机差一点', '#c9b898');
        snd('click');
      }
    }

    function update(dt) {
      var f = s.food;
      if (s.panT > 0) s.panT = Math.max(0, s.panT - dt);
      if (!f.live) return;
      f.vy += 980 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.spin += dt * 8;
      if (f.x < 16) { f.x = 16; f.vx = Math.abs(f.vx) * 0.6; }
      if (f.x > ST.W - 16) { f.x = ST.W - 16; f.vx = -Math.abs(f.vx) * 0.6; }
      // 落回锅
      if (f.vy > 0 && f.y > s.panY - 8 && Math.abs(f.x - s.panX) < 72) {
        // 没接住：掉回锅里也算漏（要求玩家点）
        f.y = s.panY - 6;
        s.missed++;
        ST.tries--;
        hud();
        toast('漏了', '#ff9a7a');
        s.shake = 6;
        snd('tossMiss');
        burst(8, f.x, f.y, '#8a3a26', 160, 0.5);
        if (ST.tries <= 0) { f.live = false; end(); return; }
        tossUp(480);
      } else if (f.y > ST.H + 40) {
        f.live = false;
        s.missed++;
        ST.tries--;
        hud();
        if (ST.tries <= 0) end(); else tossUp(460);
      }
    }

    function draw(g, W, H) {
      // 背景：夜市后厨（砖墙 + 挂锅 + 灶台）
      var grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#1b1108'); grd.addColorStop(0.5, '#33200f'); grd.addColorStop(1, '#140d07');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      // 砖墙（错缝 + 每块砖的色差与高光）
      var bH = 26, bW = 62;
      for (var ry = 0, rj = 0; ry < H * 0.70; ry += bH, rj++) {
        for (var rx = (rj % 2 ? -bW / 2 : 0); rx < W; rx += bW) {
          var tint = 0.80 + ((Math.round(rx) * 7 + ry * 13) % 11) * 0.020;
          g.fillStyle = 'rgba(' + Math.round(84 * tint) + ',' + Math.round(54 * tint) + ',' + Math.round(38 * tint) + ',.9)';
          rr(g, rx + 1.6, ry + 1.6, bW - 3.2, bH - 3.2, 3); g.fill();
          g.fillStyle = 'rgba(255,214,170,.055)';
          rr(g, rx + 2.4, ry + 2.2, bW - 6, 3, 2); g.fill();
          g.fillStyle = 'rgba(0,0,0,.10)';
          rr(g, rx + 2.4, ry + bH - 6, bW - 6, 3, 2); g.fill();
        }
      }
      // 墙面暗角 + 灯下亮区
      g.fillStyle = rg(g, W * 0.5, H * 0.28, 24, W * 0.72, [[0, 'rgba(255,186,110,.12)'], [0.55, 'rgba(255,150,70,.04)'], [1, 'rgba(0,0,0,.46)']]);
      g.fillRect(0, 0, W, H * 0.70);
      // 挂杆
      var railY = H * 0.15;
      g.fillStyle = metal(g, W * 0.08, railY, W * 0.84, 5, '#8a8f98', 3);
      g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(W * 0.08, railY + 1, W * 0.84, 1.2);
      // 挂着的锅（金属渐变 + 沿口高光）
      [[0.16, 46, 14, -0.30], [0.32, 34, 10, 0.26], [0.46, 40, 12, -0.12]].forEach(function (it) {
        var hx = W * it[0], cy2 = railY + 8 + it[1] * 0.6;
        g.strokeStyle = 'rgba(150,160,172,.45)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(hx, railY + 4); g.lineTo(hx, cy2 - it[2] * 0.6); g.stroke();
        g.save(); g.translate(hx, cy2); g.rotate(it[3]);
        g.fillStyle = vg(g, 0, -it[2], it[2], [[0, '#63676e'], [0.5, '#3b3e44'], [1, '#1e2024']]);
        g.beginPath(); g.ellipse(0, 0, it[1], it[2], 0, 0, 6.2832); g.fill();
        // 锅身厚度 + 木柄
        g.fillStyle = 'rgba(0,0,0,.55)';
        g.beginPath(); g.ellipse(0, it[2] * 0.34, it[1] * 0.96, it[2] * 0.72, 0, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(255,226,186,.18)';
        g.beginPath(); g.ellipse(0, -it[2] * 0.12, it[1] * 0.72, it[2] * 0.5, 0, 0, 6.2832); g.fill();
        g.fillStyle = vg(g, 0, -3, 4, [[0, '#7a5230'], [1, '#3d2714']]);
        rr(g, it[1] * 0.9, -3, it[1] * 0.85, 6, 3); g.fill();
        g.strokeStyle = 'rgba(226,232,240,.34)'; g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(0, -it[2] * 0.18, it[1] * 0.84, it[2] * 0.66, 0, Math.PI * 1.04, Math.PI * 1.96); g.stroke();
        g.restore();
      });
      // 厨具挂架
      [0.62, 0.70, 0.78].forEach(function (sx, i2) {
        var hx = W * sx;
        g.strokeStyle = 'rgba(160,170,182,.5)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(hx, railY + 4); g.lineTo(hx, railY + 26); g.stroke();
        g.fillStyle = vg(g, hx - 9, railY + 24, railY + 42, [[0, 'rgba(150,156,166,.75)'], [1, 'rgba(70,74,82,.75)']]);
        g.beginPath(); g.ellipse(hx, railY + 32, i2 === 1 ? 9 : 7, i2 === 1 ? 9 : 5, 0, 0, 6.2832); g.fill();
      });
      // 两盏红灯笼（金盖 + 高光 + 穗子）
      [-1, 1].forEach(function (sx) {
        var lx = W / 2 + sx * W * 0.40, ly = H * 0.26 + Math.sin(ST.t * 1.6 + sx) * 2.5;
        var lg2 = g.createRadialGradient(lx, ly, 4, lx, ly, 74);
        lg2.addColorStop(0, 'rgba(255,120,60,.28)'); lg2.addColorStop(1, 'rgba(255,120,60,0)');
        g.fillStyle = lg2; g.beginPath(); g.arc(lx, ly, 74, 0, 6.2832); g.fill();
        g.strokeStyle = 'rgba(90,70,50,.9)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, ly - 18); g.stroke();
        g.fillStyle = vg(g, lx - 16, 0, lx + 16, [[0, '#ff8a5a'], [0.4, '#e8472e'], [1, '#9e2418']]);
        g.beginPath(); g.ellipse(lx, ly, 16, 20, 0, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(255,235,200,.30)';
        g.beginPath(); g.ellipse(lx - 5, ly - 5, 4.5, 8, -0.2, 0, 6.2832); g.fill();
        g.fillStyle = '#e0b45a';
        rr(g, lx - 9, ly - 22, 18, 5, 2.5); g.fill();
        rr(g, lx - 9, ly + 17, 18, 5, 2.5); g.fill();
        for (var ts2 = 0; ts2 < 4; ts2++) {
          g.strokeStyle = 'rgba(220,150,70,.65)'; g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(lx - 5 + ts2 * 3.4, ly + 22);
          g.quadraticCurveTo(lx - 5 + ts2 * 3.4 + Math.sin(ST.t * 2 + ts2), ly + 32, lx - 5 + ts2 * 3.4, ly + 38); g.stroke();
        }
      });
      // 灶火暖光（底部）
      var fl = 0.5 + Math.sin(ST.t * 9) * 0.12 + Math.sin(ST.t * 23) * 0.06;
      var fg = g.createRadialGradient(W / 2, H * 0.85, 10, W / 2, H * 0.85, H * 0.75);
      fg.addColorStop(0, 'rgba(255,150,60,' + (0.26 * fl) + ')');
      fg.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = fg; g.fillRect(0, 0, W, H);
      // 锅
      var px = s.panX, py = s.panY + (s.panT > 0 ? -7 : 0);
      g.save();
      // 灶台
      g.fillStyle = 'rgba(0,0,0,.45)';
      rr(g, px - 158, py + 22, 316, 28, 9); g.fill();
      // 火舌
      for (var fi = 0; fi < 7; fi++) {
        var fa = 0.5 + 0.5 * Math.sin(ST.t * 12 + fi * 1.7);
        g.fillStyle = 'rgba(255,' + Math.round(120 + fa * 70) + ',40,' + (0.20 + fa * 0.30) + ')';
        g.beginPath();
        g.moveTo(px - 96 + fi * 32, py + 20);
        g.quadraticCurveTo(px - 88 + fi * 32, py + 2 - fa * 16, px - 80 + fi * 32, py + 20);
        g.fill();
      }
      // 木柄（缠布）
      g.strokeStyle = '#3a2414'; g.lineWidth = 8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(px + 130, py + 2); g.lineTo(px + 178, py - 32); g.stroke();
      g.strokeStyle = 'rgba(150,110,70,.55)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(px + 132, py + 1); g.lineTo(px + 176, py - 31); g.stroke();
      // 锅体：金属锅身 + 内壁 + 沿口
      g.fillStyle = vg(g, px, py - 24, py + 74, [[0, '#6a6156'], [0.28, '#463d34'], [0.62, '#241e19'], [1, '#0e0b09']]);
      g.beginPath(); g.ellipse(px, py + 14, 147, 55, 0, 0, 6.2832); g.fill();
      // 锅身金属反光弧
      g.save();
      g.beginPath(); g.ellipse(px, py + 14, 147, 55, 0, 0, 6.2832); g.clip();
      g.fillStyle = rg(g, px - 58, py + 6, 6, 120, [[0, 'rgba(255,232,200,.20)'], [1, 'rgba(255,200,150,0)']]);
      g.fillRect(px - 150, py - 44, 300, 120);
      g.fillStyle = rg(g, px + 70, py + 40, 6, 90, [[0, 'rgba(255,140,60,.16)'], [1, 'rgba(255,120,40,0)']]);
      g.fillRect(px - 150, py - 44, 300, 120);
      g.restore();
      // 内壁（深色 + 焦痕）
      g.fillStyle = rg(g, px - 10, py - 4, 6, 150, [[0, '#171310'], [0.7, '#0c0a08'], [1, '#050403']]);
      g.beginPath(); g.ellipse(px, py, 147, 38, 0, 0, 6.2832); g.fill();
      // 沿口：外圈暗 + 内圈高光
      g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 5;
      g.beginPath(); g.ellipse(px, py, 147, 38, 0, 0, 6.2832); g.stroke();
      g.strokeStyle = 'rgba(255,208,150,.5)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(px, py - 1, 146, 37, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      g.strokeStyle = 'rgba(255,238,210,.22)'; g.lineWidth = 1.4;
      g.beginPath(); g.ellipse(px, py + 1, 147, 38, 0, Math.PI * 0.08, Math.PI * 0.92); g.stroke();
      // 锅底窜出的火苗（在锅体之后，才有被火包住的感觉）
      // 灶膛光晕
      g.fillStyle = rg(g, px, py + 74, 6, 210, [[0, 'rgba(255,150,60,.42)'], [0.5, 'rgba(255,110,30,.16)'], [1, 'rgba(255,90,20,0)']]);
      g.fillRect(px - 220, py + 30, 440, 150);
      for (var fk = 0; fk < 3; fk++) {
        var fbx = px - 82 + fk * 82;
        for (var fj = 0; fj < 3; fj++) {
          var fa2 = 0.4 + 0.6 * Math.sin(ST.t * (9 + fj * 2) + fk * 2 + fj);
          var fxj = fbx + (fj - 1) * 13 + Math.sin(ST.t * 5 + fk) * 3;
          var fh = 22 + fj * 7 + fa2 * 18;
          g.fillStyle = vg(g, 0, py + 74 - fh, py + 74, [[0, 'rgba(255,246,190,' + (0.55 + fa2 * 0.35) + ')'], [0.45, 'rgba(255,186,70,.75)'], [1, 'rgba(255,110,30,.15)']]);
          g.beginPath();
          g.moveTo(fxj - 8, py + 74);
          g.bezierCurveTo(fxj - 7, py + 74 - fh * 0.55, fxj - 3, py + 74 - fh * 0.8, fxj, py + 74 - fh);
          g.bezierCurveTo(fxj + 3, py + 74 - fh * 0.8, fxj + 7, py + 74 - fh * 0.55, fxj + 8, py + 74);
          g.closePath(); g.fill();
        }
      }
      // 锅内油光
      var oil = g.createRadialGradient(px - 24, py + 4, 6, px, py + 6, 132);
      oil.addColorStop(0, 'rgba(255,182,92,' + (0.22 + 0.08 * Math.sin(ST.t * 8)) + ')');
      oil.addColorStop(1, 'rgba(120,60,20,.04)');
      g.fillStyle = oil;
      g.beginPath(); g.ellipse(px, py + 4, 128, 28, 0, 0, 6.2832); g.fill();
      // 锅沿高光 + 内壁
      g.strokeStyle = 'rgba(255,198,132,.42)'; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(px, py, 146, 37, 0, 0, 6.2832); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3;
      g.beginPath(); g.ellipse(px, py, 132, 30, 0, 0, 6.2832); g.stroke();
      g.restore();
      // 菜
      var f = s.food;
      if (f.live) {
        g.save();
        g.translate(f.x, f.y);
        g.rotate(f.spin);
        g.fillStyle = '#e0b86a';
        g.beginPath(); g.ellipse(0, 0, f.r, f.r * 0.8, 0, 0, 6.2832); g.fill();
        g.fillStyle = '#a8842f';
        g.beginPath(); g.ellipse(-2, -2, f.r * 0.55, f.r * 0.4, 0, 0, 6.2832); g.fill();
        g.restore();
        // 落点指示
        if (f.vy > 0) {
          g.globalAlpha = 0.35;
          g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.setLineDash([3, 4]);
          g.beginPath(); g.arc(px, py - 6, 26, 0, 6.2832); g.stroke();
          g.setLineDash([]);
          g.globalAlpha = 1;
        }
      } else {
        // 静止：菜摆在锅里，冒热气
        g.save();
        g.translate(s.panX, s.panY - 10);
        g.fillStyle = 'rgba(224,184,106,.95)';
        g.beginPath(); g.ellipse(0, 0, 30, 16, 0.2, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(168,132,47,.9)';
        g.beginPath(); g.ellipse(-4, -2, 16, 8, 0.2, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(120,200,110,.9)';
        g.beginPath(); g.ellipse(12, -4, 5, 3, 0.6, 0, 6.2832); g.fill();
        g.restore();
        for (var sm = 0; sm < 3; sm++) {
          var ph2 = (ST.t * 0.7 + sm * 0.33) % 1;
          g.globalAlpha = 0.18 * (1 - ph2);
          g.fillStyle = '#ffe9c4';
          g.beginPath(); g.arc(s.panX + Math.sin(ph2 * 6 + sm) * 10, s.panY - 24 - ph2 * 46, 4 + ph2 * 9, 0, 6.2832); g.fill();
        }
        g.globalAlpha = 1;
        // 落点提示圈
        g.strokeStyle = 'rgba(255,209,102,.35)'; g.lineWidth = 2; g.setLineDash([5, 6]);
        g.beginPath(); g.arc(s.panX, s.panY - 8, 46, 0, 6.2832); g.stroke();
        g.setLineDash([]);
        txt(g, '点画面把菜抛起来', W / 2, s.panY - 96, { align: 'center', size: 13, color: 'rgba(255,233,196,.8)', weight: 800 });
      }
      // 连击
      if (s.catches > 1) {
        txt(g, '×' + s.catches, 20, 30, { size: 24, weight: 900, color: '#ffd166', shadow: 'rgba(0,0,0,.6)' });
      }
    }

    return { init: init, update: update, draw: draw, act: act };
  }

  /* ==================================================== 游戏 3：拧螺栓（时机） */
  function wrenchGame() {
    var s = { ang: 0, spd: 1.7, dir: 1, win: [0.34, 0.22, 0.14], hit: 0, wob: 0, done: 0, cool: 0 };

    function init() { s.ang = 0; s.spd = 1.7; s.dir = 1; s.hit = 0; s.done = 0; s.cool = 0; }

    function act() {
      if (ST.over || s.cool > 0) return;
      var w = s.win[Math.min(s.done, s.win.length - 1)];
      var center = Math.PI * 1.5;
      var d = Math.abs(((s.ang - center + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (d < w) {
        s.done++;
        addScore(1, ST.W / 2, ST.H / 2, '#9be08a');
        toast('咔哒 · 拧紧 ' + s.done, '#a8e6a0');
        snd('click');
        burst(12, ST.W / 2, ST.H / 2, '#ffd166', 220);
        s.shake = 4;
        if (s.done >= ST.cfg.tries) { end(); return; }
        ST.tries--;
        hud();
      } else {
        toast('滑牙了', '#ff9a7a');
        snd('tossMiss');
        s.wob = 0.4; s.shake = 6;
        ST.tries--;
        hud();
        if (ST.tries <= 0) end();
      }
      s.cool = 0.28;
      s.spd = 1.7 + s.done * 0.5;
    }

    function update(dt) {
      if (s.cool > 0) s.cool = Math.max(0, s.cool - dt);
      s.ang += s.spd * s.dir * dt;
      if (s.wob > 0) s.wob = Math.max(0, s.wob - dt * 1.6);
    }

    function draw(g, W, H) {
      var grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#241a14'); grd.addColorStop(1, '#161010');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      var cx = W / 2, cy = H * 0.52, R = Math.min(W, H) * 0.33;
      // 机台面板（拉丝金属 + 螺栓 + 缝）
      g.fillStyle = vg(g, 0, 0, H, [[0, '#33393f'], [0.42, '#262b31'], [1, '#161a1e']]);
      g.fillRect(0, 0, W, H);
      for (var bl = 0; bl < H; bl += 3) {
        g.fillStyle = 'rgba(255,255,255,' + (0.010 + 0.006 * Math.sin(bl * 0.7)).toFixed(3) + ')';
        g.fillRect(0, bl, W, 1);
      }
      g.fillStyle = 'rgba(255,255,255,.045)'; g.fillRect(0, H * 0.14, W, 1);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, H * 0.14 + 1, W, 2);
      // 四角螺栓
      [[14, 12], [W - 14, 12], [14, H - 12], [W - 14, H - 12]].forEach(function (c2) {
        g.fillStyle = rg(g, c2[0] - 1, c2[1] - 1, 0, 7, [[0, 'rgba(222,228,236,.9)'], [1, 'rgba(90,96,104,.9)']]);
        g.beginPath(); g.arc(c2[0], c2[1], 5, 0, 6.2832); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(c2[0] - 3, c2[1]); g.lineTo(c2[0] + 3, c2[1]); g.stroke();
      });
      // 进度指示灯
      for (var led = 0; led < ST.cfg.tries; led++) {
        var on = led < s.done;
        var lx2 = cx - (ST.cfg.tries - 1) * 11 + led * 22, ly2 = H * 0.11;
        g.fillStyle = on ? rg(g, lx2, ly2, 0, 12, [[0, 'rgba(140,255,170,.95)'], [1, 'rgba(60,180,110,0)']]) : 'rgba(255,255,255,.13)';
        g.beginPath(); g.arc(lx2, ly2, 7, 0, 6.2832); g.fill();
        g.fillStyle = on ? '#b6ffcf' : 'rgba(210,220,232,.38)';
        g.beginPath(); g.arc(lx2, ly2, 3.2, 0, 6.2832); g.fill();
      }
      // 垫圈投影
      shadow(g, cx, cy + R * 1.02, R * 1.5, R * 0.46, 0.42);
      g.save();
      g.translate(cx, cy);
      g.rotate(Math.sin(ST.t * 3) * 0.008 + (s.wob > 0 ? Math.sin(ST.t * 60) * 0.035 * s.wob : 0));
      // 底盘：薄金属圆板（带内凹与高光）
      g.fillStyle = rg(g, 0, 0, R * 0.2, R * 1.16, [[0, 'rgba(120,132,146,.55)'], [0.75, 'rgba(70,78,88,.55)'], [1, 'rgba(26,30,36,.35)']]);
      g.beginPath(); g.arc(0, 0, R * 1.12, 0, 6.2832); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1.6;
      g.beginPath(); g.arc(0, 0, R * 1.12, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, R * 1.12, Math.PI * 0.05, Math.PI * 0.95); g.stroke();
      // 六角螺母
      g.beginPath();
      for (var h6 = 0; h6 < 6; h6++) {
        var a6 = (h6 / 6) * 6.2832 - Math.PI / 2;
        var p6x = Math.cos(a6) * R * 0.92, p6y = Math.sin(a6) * R * 0.92;
        if (h6 === 0) g.moveTo(p6x, p6y); else g.lineTo(p6x, p6y);
      }
      g.closePath();
      g.fillStyle = vg(g, 0, -R * 0.92, R * 0.92, [[0, '#aeb6c1'], [0.28, '#8a929d'], [0.62, '#5c636d'], [1, '#3b4149']]);
      g.fill();
      // 外沿厚度
      g.strokeStyle = 'rgba(16,20,25,.75)'; g.lineWidth = 3; g.stroke();
      // 上侧两个面的棱边高光（真实螺母的受光）
      g.strokeStyle = 'rgba(255,255,255,.30)'; g.lineWidth = 1.3;
      for (var h8 = 0; h8 < 2; h8++) {
        var a8 = (h8 / 6) * 6.2832 - Math.PI / 2, a9 = ((h8 + 1) / 6) * 6.2832 - Math.PI / 2;
        g.beginPath();
        g.moveTo(Math.cos(a8) * R * 0.92, Math.sin(a8) * R * 0.92);
        g.lineTo(Math.cos(a9) * R * 0.92, Math.sin(a9) * R * 0.92);
        g.stroke();
      }
      // 中心孔（丝杆）
      g.fillStyle = rg(g, 0, 0, 0, R * 0.42, [[0, '#06080b'], [0.7, '#12161b'], [1, '#262c33']]);
      g.beginPath(); g.arc(0, 0, R * 0.40, 0, 6.2832); g.fill();
      // 内螺纹
      g.strokeStyle = 'rgba(170,186,202,.22)'; g.lineWidth = 1.6;
      for (var th = 1; th <= 5; th++) {
        g.beginPath(); g.arc(0, 0, R * 0.40 * (th / 5.8), ST.t * 0.5, ST.t * 0.5 + 5.0); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,.30)'; g.lineWidth = 1.4;
      g.beginPath(); g.arc(0, 0, R * 0.41, Math.PI * 1.02, Math.PI * 1.98); g.stroke();
      g.restore();
      // 目标区
      var w = s.win[Math.min(s.done, s.win.length - 1)];
      g.save();
      g.translate(cx, cy);
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,196,72,.14)'; g.lineWidth = R * 0.24;
      g.beginPath(); g.arc(0, 0, R * 1.30, Math.PI * 1.5 - w, Math.PI * 1.5 + w); g.stroke();
      g.strokeStyle = 'rgba(255,214,110,.95)'; g.lineWidth = R * 0.11;
      g.beginPath(); g.arc(0, 0, R * 1.30, Math.PI * 1.5 - w, Math.PI * 1.5 + w); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.6;
      g.beginPath(); g.arc(0, 0, R * 1.30 + R * 0.06, Math.PI * 1.5 - w, Math.PI * 1.5 + w); g.stroke();
      // 指针：镀铬扳手
      g.rotate(s.ang);
      g.fillStyle = rg(g, 0, -R * 1.28, 0, R * 0.40, [[0, 'rgba(255,150,90,.34)'], [1, 'rgba(255,140,80,0)']]);
      g.beginPath(); g.arc(0, -R * 1.28, R * 0.40, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(255,255,255,.10)';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-R * 0.10, -R * 1.42); g.lineTo(R * 0.10, -R * 1.42); g.closePath(); g.fill();
      g.fillStyle = vg(g, 0, -R * 1.42, 0, [[0, '#f2f6fa'], [0.5, '#b7bfc9'], [1, '#7c848f']]);
      rr(g, -R * 0.055, -R * 1.16, R * 0.11, R * 1.10, R * 0.05); g.fill();
      // 开口叉头（U 形）
      g.fillStyle = vg(g, 0, -R * 1.44, 0, [[0, '#eef3f8'], [0.5, '#b9c1cb'], [1, '#828b96']]);
      g.beginPath();
      g.moveTo(-R * 0.17, -R * 1.44);
      g.lineTo(R * 0.17, -R * 1.44);
      g.lineTo(R * 0.17, -R * 1.20);
      g.lineTo(R * 0.05, -R * 1.20);
      g.lineTo(R * 0.05, -R * 1.30);
      g.lineTo(-R * 0.05, -R * 1.30);
      g.lineTo(-R * 0.05, -R * 1.20);
      g.lineTo(-R * 0.17, -R * 1.20);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(40,46,54,.5)'; g.lineWidth = 1.1; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.35)';
      rr(g, -R * 0.15, -R * 1.43, R * 0.10, R * 0.20, R * 0.02); g.fill();
      g.restore();
      // 中央盖帽
      g.fillStyle = rg(g, cx - 3, cy - 4, 1, R * 0.20, [[0, '#eef2f7'], [0.6, '#a3abb6'], [1, '#5b626b']]);
      g.beginPath(); g.arc(cx, cy, R * 0.17, 0, 6.2832); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.4;
      g.beginPath(); g.arc(cx, cy, R * 0.17, 0, 6.2832); g.stroke();
      txt(g, '拧紧 ' + s.done + '/' + ST.cfg.tries, cx, H - 9, { align: 'center', size: 11, color: 'rgba(230,238,246,.62)', weight: 700 });
    }

    return { init: init, update: update, draw: draw, act: act };
  }

  /* ==================================================== 游戏 4：砍价（谈判） */
  function haggleGame() {
    var s = { price: 0, base: 0, patience: 100, mood: 'smile', rounds: 0, say: '', sayT: 0, btns: [] };

    function init() {
      s.base = 100; s.price = 100; s.patience = 100; s.rounds = 0; s.mood = 'smile';
      s.say = '这批货 100，你要几斤？'; s.sayT = 3;
    }

    function offer(kind) {
      if (ST.over) return;
      var cuts = { soft: [0.08, 14, '行吧，算你便宜点'], mid: [0.2, 28, '哎…那就让一步'], hard: [0.42, 52, '你抢啊！'] };
      var c = cuts[kind];
      s.patience -= c[1] + rnd(-4, 4);
      var cut = Math.round(s.price * c[0]);
      s.price -= cut;
      s.rounds++;
      s.say = c[2]; s.sayT = 2.2;
      snd(kind === 'hard' ? 'bump' : 'coin');
      burst(8, ST.W * 0.6, ST.H * 0.42, kind === 'hard' ? '#ff9a7a' : '#ffd166', 150, 0.5);
      if (s.patience <= 0) {
        s.mood = 'angry';
        s.say = '不卖了！走人！';
        s.sayT = 1.6;
        ST.shake = 8;
        setTimeout(function () { end(); }, 420);
        return;
      }
      s.mood = s.patience < 40 ? 'angry' : s.patience < 70 ? 'squint' : 'smile';
      addScore(1, ST.W * 0.6, ST.H * 0.42, '#ffd166');
      toast('砍下 ¥' + cut + ' · 现价 ¥' + s.price, '#a8e6a0');
      ST.tries--;
      hud();
      if (s.rounds >= 4 || ST.tries <= 0) setTimeout(function () { end(); }, 700);
    }

    function down(x, y) {
      for (var i = 0; i < s.btns.length; i++) {
        var b = s.btns[i];
        if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) { offer(b.k); return; }
      }
    }

    function update(dt) { if (s.sayT > 0) s.sayT -= dt; }

    function draw(g, W, H) {
      // 夜色 + 远处街景散景
      g.fillStyle = vg(g, 0, 0, H, [[0, '#141a24'], [0.42, '#241a16'], [1, '#120c09']]);
      g.fillRect(0, 0, W, H);
      for (var bz = 0; bz < 26; bz++) {
        var bx2 = ((bz * 137) % W), by2 = H * 0.18 + ((bz * 71) % Math.round(H * 0.34));
        var bc = ['rgba(255,196,110,', 'rgba(255,140,90,', 'rgba(140,200,255,'][bz % 3];
        g.fillStyle = bc + (0.05 + (bz % 4) * 0.02).toFixed(3) + ')';
        g.beginPath(); g.arc(bx2, by2, 10 + (bz % 5) * 4, 0, 6.2832); g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(0, H * 0.30, W, H * 0.70);
      // 篷布：条纹 + 每道褶皱的明暗 + 波浪下摆投影
      var nSt = 15, sw = W / nSt, awnH = 20;
      for (var i = 0; i < nSt; i++) {
        var x0 = i * sw;
        g.fillStyle = i % 2 ? vg(g, 0, 0, awnH + 6, [[0, '#c25339'], [1, '#8f3222']])
                            : vg(g, 0, 0, awnH + 6, [[0, '#f0e6cf'], [1, '#cabd9f']]);
        g.fillRect(x0, 0, sw + 0.6, awnH);
      }
      // 波浪下摆（椭圆弧，不再是半圆）
      for (var i2 = 0; i2 < nSt; i2++) {
        var cx0 = i2 * sw + sw / 2;
        g.fillStyle = i2 % 2 ? vg(g, 0, awnH, awnH + 10, [[0, '#a83d29'], [1, '#7d2a1c']])
                             : vg(g, 0, awnH, awnH + 10, [[0, '#e6dbc1'], [1, '#b8ab8e']]);
        g.beginPath(); g.ellipse(cx0, awnH, sw / 2 + 0.3, sw * 0.30, 0, 0, Math.PI); g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,.20)'; g.fillRect(0, awnH - 1, W, 2.5);
      g.fillStyle = 'rgba(0,0,0,.14)';
      for (var i3 = 0; i3 < nSt; i3++) {
        g.fillRect(i3 * sw, 0, 0.8, awnH);
      }
      // 支柱
      [10, W - 14].forEach(function (px2) {
        g.fillStyle = hg(g, px2, px2 + 5, 0, [[0, '#5d5347'], [0.45, '#8b7d6b'], [1, '#4a4238']]);
        g.fillRect(px2, 20, 5, H * 0.56);
      });
      // 篷下灯泡串
      // 棚架横杆
      g.fillStyle = vg(g, 0, awnH + 4, awnH + 10, [[0, '#6d6055'], [1, '#3d342c']]);
      g.fillRect(0, awnH + 4, W, 5);
      g.fillStyle = 'rgba(255,240,210,.10)'; g.fillRect(0, awnH + 4, W, 1);
      for (var lb = 0; lb < 7; lb++) {
        var lx3 = 46 + lb * (W - 92) / 6, ly3 = 40 + Math.sin(ST.t * 1.4 + lb) * 1.4;
        g.fillStyle = rg(g, lx3, ly3, 0, 34, [[0, 'rgba(255,206,130,.30)'], [1, 'rgba(255,190,110,0)']]);
        g.beginPath(); g.arc(lx3, ly3, 34, 0, 6.2832); g.fill();
        g.fillStyle = rr(g, lx3 - 1, 20, 2, 12, 1);
        g.fillStyle = 'rgba(90,80,70,.85)'; g.fillRect(lx3 - 0.8, awnH + 6, 1.6, ly3 - awnH - 6);
        g.fillStyle = rg(g, lx3 - 1.8, ly3 - 1.8, 0, 7.5, [[0, '#fff6dc'], [1, '#ffb44e']]);
        g.beginPath(); g.arc(lx3, ly3, 5.6, 0, 6.2832); g.fill();
      }
      // 台面（木板 + 木纹 + 前沿高光）
      var tY = H - 92;
      g.fillStyle = vg(g, 0, tY, tY + 26, [[0, '#8a5c33'], [0.35, '#6d4626'], [1, '#3a2415']]);
      rr(g, 0, tY, W, 26, 5); g.fill();
      g.strokeStyle = 'rgba(255,224,180,.10)'; g.lineWidth = 1;
      for (var gr2 = 0; gr2 < 7; gr2++) {
        g.beginPath(); g.moveTo(0, tY + 3 + gr2 * 3.4);
        g.bezierCurveTo(W * 0.3, tY + 1 + gr2 * 3.4, W * 0.7, tY + 5 + gr2 * 3.4, W, tY + 2 + gr2 * 3.4);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,235,200,.22)'; g.fillRect(0, tY, W, 1.6);
      g.fillStyle = 'rgba(0,0,0,.30)'; g.fillRect(0, tY + 26, W, 6);
      // 木箱（木纹 + 钉子 + 顶沿）
      [0.06, 0.20, 0.84].forEach(function (cxb, bi) {
        var bx3 = W * cxb, bw3 = 62, bh3 = 52, by3 = tY - bh3 + 4;
        shadow(g, bx3 + bw3 / 2, tY + 2, bw3 * 0.8, 9, 0.30);
        g.fillStyle = vg(g, 0, by3, by3 + bh3, [[0, '#9a6a3e'], [0.45, '#7d5029'], [1, '#4a2d16']]);
        rr(g, bx3, by3, bw3, bh3, 4); g.fill();
        g.strokeStyle = 'rgba(46,28,14,.55)'; g.lineWidth = 1.6;
        rr(g, bx3 + 2, by3 + 2, bw3 - 4, bh3 - 4, 3); g.stroke();
        g.strokeStyle = 'rgba(255,220,180,.10)';
        for (var wg = 0; wg < 5; wg++) {
          g.beginPath(); g.moveTo(bx3 + 4, by3 + 9 + wg * 9);
          g.bezierCurveTo(bx3 + bw3 * 0.35, by3 + 7 + wg * 9, bx3 + bw3 * 0.7, by3 + 11 + wg * 9, bx3 + bw3 - 4, by3 + 8 + wg * 9);
          g.stroke();
        }
        [[6, 8], [bw3 - 8, 8], [6, bh3 - 8], [bw3 - 8, bh3 - 8]].forEach(function (n) {
          g.fillStyle = 'rgba(210,200,180,.5)';
          g.beginPath(); g.arc(bx3 + n[0], by3 + n[1], 1.6, 0, 6.2832); g.fill();
        });
        // 箱里的货
        for (var kk = 0; kk < 3; kk++) {
          var fx = bx3 + 14 + kk * 17, fy = by3 + 6;
          g.fillStyle = ['#d9613f', '#e0b04a', '#5f9a48'][(bi + kk) % 3];
          g.beginPath(); g.arc(fx, fy, 8, 0, 6.2832); g.fill();
          g.fillStyle = 'rgba(255,255,255,.26)';
          g.beginPath(); g.arc(fx - 2.4, fy - 3, 2.6, 0, 6.2832); g.fill();
        }
      });
      // 竹篮（装鱼虾）
      [0.42, 0.53, 0.64].forEach(function (cxn, ni) {
        var bx4 = W * cxn, bw4 = 58, by4 = tY - 28;
        shadow(g, bx4 + bw4 / 2, tY + 2, bw4 * 0.7, 8, 0.28);
        g.fillStyle = vg(g, 0, by4, by4 + 30, [[0, '#c9a164'], [0.5, '#a67f45'], [1, '#6d5129']]);
        g.beginPath(); g.moveTo(bx4, by4 + 4);
        g.quadraticCurveTo(bx4 + bw4 / 2, by4 + 34, bx4 + bw4, by4 + 4);
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(70,50,24,.45)'; g.lineWidth = 1.2;
        for (var bwl = 0; bwl < 4; bwl++) {
          g.beginPath(); g.moveTo(bx4 + 6, by4 + 8 + bwl * 6);
          g.quadraticCurveTo(bx4 + bw4 / 2, by4 + 16 + bwl * 7, bx4 + bw4 - 6, by4 + 8 + bwl * 6); g.stroke();
        }
        g.fillStyle = 'rgba(52,38,20,.55)';
        rr(g, bx4 - 2, by4, bw4 + 4, 7, 3); g.fill();
        // 鱼/虾剪影
        for (var fs = 0; fs < 3; fs++) {
          g.fillStyle = ni % 2 ? 'rgba(210,152,120,.95)' : 'rgba(150,170,180,.95)';
          g.beginPath();
          g.ellipse(bx4 + 14 + fs * 15, by4 + 2, 7, 3.4, fs % 2 ? 0.3 : -0.2, 0, 6.2832); g.fill();
        }
      });
      // 老板
      var bx = W * 0.28, by = H * 0.40;
      g.save();
      g.translate(bx, by);
      g.scale(1.32, 1.32);
      // 身体（背心 + 围裙 + 袖子阴影）
      g.fillStyle = vg(g, -34, 0, 44, [[0, '#6b462c'], [1, '#3a2415']]);
      rr(g, -34, 4, 68, H * 0.26, 16); g.fill();
      // 衬衫（条纹带褶皱）
      g.fillStyle = vg(g, -25, 8, 60, [[0, '#fbf6ea'], [1, '#ddd3bd']]);
      rr(g, -25, 10, 50, 44, 7); g.fill();
      g.strokeStyle = 'rgba(196,84,58,.5)'; g.lineWidth = 2;
      for (var ap = 0; ap < 3; ap++) {
        g.beginPath(); g.moveTo(-25, 18 + ap * 12);
        g.quadraticCurveTo(0, 20 + ap * 12, 25, 18 + ap * 12); g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,.10)'; rr(g, 6, 10, 19, 44, 7); g.fill();
      // 围裙
      g.fillStyle = vg(g, 0, 40, 90, [[0, '#8d5b34'], [1, '#5a3820']]);
      rr(g, -20, 40, 40, 40, 8); g.fill();
      // 脖子
      g.fillStyle = '#d9ae86';
      g.fillRect(-7, 2, 14, 10);
      // 头（球面明暗）
      g.fillStyle = rg(g, -8, -22, 4, 30, [[0, '#ffe2c4'], [0.55, '#f2c9a2'], [1, '#d09a72']]);
      g.beginPath(); g.arc(0, -14, 24, 0, 6.2832); g.fill();
      // 耳朵
      [-1, 1].forEach(function (sg) {
        g.fillStyle = '#eec09a';
        g.beginPath(); g.arc(sg * 23, -12, 5.5, 0, 6.2832); g.fill();
      });
      // 腮红
      [-1, 1].forEach(function (sg) {
        g.fillStyle = 'rgba(226,120,96,.22)';
        g.beginPath(); g.ellipse(sg * 15, -6, 6.5, 4.4, 0, 0, 6.2832); g.fill();
      });
      // 草帽（帽檐 + 帽顶 + 帽带 + 檐下阴影）
      g.fillStyle = vg(g, 0, -30, -22, [[0, '#3a2a18'], [1, 'rgba(58,42,24,0)']]);
      g.beginPath(); g.ellipse(0, -26, 26, 8, 0, 0, 6.2832); g.fill();
      g.fillStyle = vg(g, 0, -38, -26, [[0, '#f2e2b6'], [0.6, '#e2cd9a'], [1, '#c9ae78']]);
      g.beginPath(); g.ellipse(0, -30, 35, 8.5, 0, 0, 6.2832); g.fill();
      g.fillStyle = vg(g, 0, -52, -30, [[0, '#f7eccb'], [1, '#dcc48c']]);
      g.beginPath(); g.ellipse(0, -34, 17, 15, 0, Math.PI, 0); g.fill();
      g.strokeStyle = 'rgba(180,150,100,.55)'; g.lineWidth = 1;
      for (var stra = 0; stra < 3; stra++) {
        g.beginPath(); g.ellipse(0, -34, 17 - stra * 4.5, 15 - stra * 4.2, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      }
      g.fillStyle = 'rgba(196,84,58,.85)';
      rr(g, -17, -31, 34, 3.6, 1.8); g.fill();
      // 眼睛
      g.fillStyle = '#2b1c12';
      if (s.mood === 'smile') {
        g.lineWidth = 2.4; g.strokeStyle = '#2b1c12';
        g.beginPath(); g.arc(-9, -14, 4, Math.PI, 0); g.stroke();
        g.beginPath(); g.arc(9, -14, 4, Math.PI, 0); g.stroke();
        g.beginPath(); g.arc(0, -4, 6, 0, Math.PI); g.stroke();
      } else if (s.mood === 'squint') {
        g.fillRect(-13, -16, 8, 3); g.fillRect(5, -16, 8, 3);
        g.lineWidth = 2.4; g.strokeStyle = '#2b1c12';
        g.beginPath(); g.moveTo(-6, -3); g.lineTo(6, -3); g.stroke();
      } else {
        g.beginPath(); g.arc(-9, -16, 3.6, 0, 6.2832); g.fill();
        g.beginPath(); g.arc(9, -16, 3.6, 0, 6.2832); g.fill();
        g.lineWidth = 2.4; g.strokeStyle = '#2b1c12';
        g.beginPath(); g.arc(0, 0, 6, Math.PI, 0); g.stroke();
      }
      g.restore();
      // 报价木牌（挂在篷下）
      var sbx = bx + 132, sby = by + 10, sbw = 112, sbh = 56;
      g.strokeStyle = 'rgba(150,140,120,.6)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(sbx - 38, sby - sbh / 2); g.lineTo(sbx - 30, awnH + 6); g.stroke();
      g.beginPath(); g.moveTo(sbx + 38, sby - sbh / 2); g.lineTo(sbx + 30, awnH + 6); g.stroke();
      shadow(g, sbx, sby + sbh / 2 - 2, sbw * 0.6, 8, 0.34);
      g.fillStyle = vg(g, 0, sby - sbh / 2, sby + sbh / 2, [[0, '#9a6a3e'], [0.5, '#7a4f2a'], [1, '#4e3018']]);
      rr(g, sbx - sbw / 2, sby - sbh / 2, sbw, sbh, 7); g.fill();
      g.strokeStyle = 'rgba(40,24,12,.5)'; g.lineWidth = 1.6;
      rr(g, sbx - sbw / 2 + 3, sby - sbh / 2 + 3, sbw - 6, sbh - 6, 5); g.stroke();
      g.fillStyle = 'rgba(255,224,180,.12)';
      rr(g, sbx - sbw / 2 + 4, sby - sbh / 2 + 4, sbw - 8, 2, 1); g.fill();
      txt(g, '¥' + s.price, sbx, sby + 11, { size: 32, weight: 900, color: '#ffe08a', align: 'center', shadow: 'rgba(0,0,0,.55)' });
      txt(g, '开价 ¥' + s.base, sbx, sby + 27, { size: 10.5, color: 'rgba(255,236,204,.62)', align: 'center', weight: 700 });
      // 老板耐心（体温计式条 + 图标）
      var pw = 128, px = W - 168, py = 52;
      g.fillStyle = 'rgba(0,0,0,.42)';
      rr(g, px - 2, py - 2, pw + 4, 13, 6); g.fill();
      g.fillStyle = 'rgba(255,255,255,.06)'; rr(g, px, py, pw, 9, 4.5); g.fill();
      var pcol = s.patience > 60 ? '#7fd68f' : s.patience > 30 ? '#ffd166' : '#ff6b4a';
      var pg2 = hg(g, px, px + pw, 0, [[0, sh(pcol, -0.18)], [1, sh(pcol, 0.24)]]);
      g.fillStyle = pg2; rr(g, px, py, Math.max(2, pw * s.patience / 100), 9, 4.5); g.fill();
      g.fillStyle = 'rgba(255,255,255,.28)';
      rr(g, px + 1, py + 1, Math.max(2, pw * s.patience / 100) - 2, 2.6, 1.3); g.fill();
      txt(g, '老板耐心', px, py - 6, { size: 9.5, color: 'rgba(255,233,196,.62)', weight: 700 });
      // 台词
      if (s.sayT > 0) {
        g.save();
        g.globalAlpha = Math.min(1, s.sayT);
        shadow(g, bx, by - 104, 130, 26, 0.30);
        g.fillStyle = vg(g, 0, by - 120, by - 80, [[0, '#fffaf0'], [1, '#efe2c9']]);
        rr(g, bx - 118, by - 120, 236, 40, 11); g.fill();
        g.fillStyle = '#efe2c9';
        g.beginPath(); g.moveTo(bx - 44, by - 83); g.lineTo(bx - 20, by - 83); g.lineTo(bx - 46, by - 64); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)';
        rr(g, bx - 112, by - 116, 224, 2, 1); g.fill();
        txt(g, s.say, bx, by - 94, { size: 13.5, color: '#42301f', align: 'center', weight: 800 });
        g.restore();
      }
      // 铜秤（中间填一块生活气）
      var scx = W * 0.755, scy = tY - 4;
      shadow(g, scx, scy + 2, 40, 8, 0.30);
      g.fillStyle = vg(g, 0, scy - 10, scy + 4, [[0, '#c9a24a'], [1, '#7d6122']]);
      rr(g, scx - 30, scy - 8, 60, 9, 4); g.fill();
      g.strokeStyle = 'rgba(230,200,130,.55)'; g.lineWidth = 1.4;
      rr(g, scx - 30, scy - 8, 60, 9, 4); g.stroke();
      g.fillStyle = vg(g, 0, scy - 34, scy - 8, [[0, '#e0c078'], [1, '#8f6f2a']]);
      g.beginPath(); g.moveTo(scx - 2, scy - 8); g.lineTo(scx, scy - 36); g.lineTo(scx + 2, scy - 8); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(240,220,170,.75)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(scx, scy - 34); g.lineTo(scx - 20, scy - 12); g.moveTo(scx, scy - 34); g.lineTo(scx + 18, scy - 14); g.stroke();
      g.fillStyle = 'rgba(200,170,100,.9)';
      g.beginPath(); g.ellipse(scx - 21, scy - 10, 9, 3.4, 0, 0, 6.2832); g.fill();
      g.beginPath(); g.ellipse(scx + 19, scy - 12, 8, 3.2, 0, 0, 6.2832); g.fill();
      // 三个按钮
      s.btns = [];
      var kinds = [['soft', '轻轻砍 -8%', '#7fc48a'], ['mid', '正常砍 -20%', '#ffd166'], ['hard', '狠砍 -42%', '#ff6b4a']];
      var bw = Math.min(214, (W - 80) / 3), bh = 44, byy = H - 58;
      var x0 = (W - (bw * 3 + 20)) / 2;
      for (var k = 0; k < 3; k++) {
        var x = x0 + k * (bw + 10), w2 = bw;
        var dis = ST.over || ST.tries <= 0;
        g.save();
        g.globalAlpha = dis ? 0.45 : 1;
        g.fillStyle = 'rgba(255,248,232,.10)';
        rr(g, x, byy, w2, bh, 12); g.fill();
        g.strokeStyle = kinds[k][2]; g.lineWidth = 1.8;
        rr(g, x, byy, w2, bh, 12); g.stroke();
        txt(g, kinds[k][1], x + w2 / 2, byy + bh * 0.63, { size: 13.5, align: 'center', weight: 900, color: kinds[k][2] });
        g.restore();
        s.btns.push({ x: x, y: byy, w: w2, h: bh, k: kinds[k][0] });
      }
    }

    return { init: init, update: update, draw: draw, down: down };
  }

  /* ==================================================== 游戏 5：控水温（按住） */
  function tempGame() {
    var s = { temp: 26, lo: 0, hi: 0, zoneW: 26, sec: 0, hold: 0, over: false, steam: [] };

    function init() { s.temp = 26; s.sec = 0; s.hold = 0; rollZone(); }

    function rollZone() {
      s.lo = 52 + rnd(0, 16);
      s.hi = s.lo + s.zoneW;
      s.zoneW = Math.max(14, s.zoneW - 3);   // 越到后面越窄
    }

    function update(dt) {
      var heating = ST.hold ? 46 : -30;
      s.temp = clamp(s.temp + heating * dt, 10, 100);
      var inZone = s.temp >= s.lo && s.temp <= s.hi;
      if (inZone) {
        s.sec += dt;
        if (s.sec >= 1) {
          s.sec -= 1;
          addScore(1, ST.W * 0.62, ST.H * 0.5, '#ffd166');
          toast('稳住了 +1', '#a8e6a0');
          snd('bell');
          rollZone();
          if (ST.score >= ST.cfg.tries) { end(); return; }
          ST.tries--;
          hud();
        }
      } else if (s.temp > s.hi + 18 && Math.random() < dt * 1.4) {
        toast('要溢锅了！', '#ff9a7a');
        s.shake = 3;
      }
      // 蒸汽
      if (s.temp > s.lo - 8 && Math.random() < dt * 26) {
        s.steam.push({ x: ST.W * 0.58 + rnd(-60, 60), y: ST.H * 0.44, r: rnd(2, 5), t: 0 });
      }
      for (var i = s.steam.length - 1; i >= 0; i--) {
        var p = s.steam[i];
        p.t += dt; p.y -= 26 * dt; p.x += Math.sin(p.t * 4 + p.r) * 8 * dt;
        if (p.t > 1.5) s.steam.splice(i, 1);
      }
    }

    function draw(g, W, H) {
      // 澡堂：釉面瓷砖墙 + 灯笼光 + 水汽
      g.fillStyle = vg(g, 0, 0, H, [[0, '#12212e'], [0.55, '#16293a'], [1, '#0a1620']]);
      g.fillRect(0, 0, W, H);
      var tW2 = 56, tH2 = 46;
      for (var ty2 = 0, tj = 0; ty2 < H; ty2 += tH2, tj++) {
        for (var tx2 = (tj % 2 ? -tW2 / 2 : 0); tx2 < W; tx2 += tW2) {
          var tv = 0.92 + ((Math.round(tx2) * 5 + ty2 * 3) % 7) * 0.02;
          g.fillStyle = 'rgba(' + Math.round(30 * tv) + ',' + Math.round(56 * tv) + ',' + Math.round(74 * tv) + ',.95)';
          rr(g, tx2 + 1.5, ty2 + 1.5, tW2 - 3, tH2 - 3, 4); g.fill();
          g.fillStyle = 'rgba(190,225,255,.035)';
          rr(g, tx2 + 3, ty2 + 3, tW2 - 10, 4, 2); g.fill();
          g.fillStyle = 'rgba(0,0,0,.10)';
          rr(g, tx2 + 3, ty2 + tH2 - 7, tW2 - 6, 4, 2); g.fill();
        }
      }
      // 墙面受光（右上暖光）
      g.fillStyle = rg(g, W * 0.82, H * 0.1, 20, W * 0.75, [[0, 'rgba(255,196,130,.16)'], [1, 'rgba(255,180,110,0)']]);
      g.fillRect(0, 0, W, H);
      g.fillStyle = rg(g, 0, H, 40, H * 0.9, [[0, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']]);
      g.fillRect(0, 0, W, H);
      // 水管 + 铜龙头（右上）
      var pY = H * 0.16;
      g.fillStyle = vg(g, 0, pY, pY + 9, [[0, '#9aa4ad'], [0.5, '#6e777f'], [1, '#3f474e']]);
      rr(g, W * 0.62, pY, W * 0.36, 9, 4); g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(W * 0.62, pY + 1, W * 0.36, 1.6);
      [0.66, 0.80].forEach(function (fx) {
        var fx2 = W * fx;
        g.fillStyle = vg(g, fx2 - 5, pY, pY + 18, [[0, '#b98b3e'], [0.55, '#8d6526'], [1, '#5d431a']]);
        rr(g, fx2 - 5, pY + 6, 10, 16, 3); g.fill();
        g.strokeStyle = 'rgba(255,226,160,.4)'; g.lineWidth = 1.2;
        rr(g, fx2 - 5, pY + 6, 10, 16, 3); g.stroke();
        g.fillStyle = 'rgba(190,230,255,.18)';
        g.fillRect(fx2 - 3.5, pY + 34, 7, H * 0.3);
      });
      // 木桶（梯形 + 木板 + 三道铜箍）
      var cx = W * 0.60, cy = H * 0.50, tubW = 300, tubH = 104;
      var wet = clamp((s.temp - 20) / 80, 0, 1);
      shadow(g, cx, cy + tubH - 6, tubW * 0.62, 20, 0.42);
      var topW = tubW, botW = tubW * 0.82, topY = cy - 24, botY = cy + tubH - 12;
      // 桶身
      g.beginPath();
      g.moveTo(cx - topW / 2, topY);
      g.quadraticCurveTo(cx - botW / 2 - 6, topY + (botY - topY) * 0.6, cx - botW / 2, botY);
      g.lineTo(cx + botW / 2, botY);
      g.quadraticCurveTo(cx + botW / 2 + 6, topY + (botY - topY) * 0.6, cx + topW / 2, topY);
      g.closePath();
      g.fillStyle = hg(g, cx - topW / 2, cx + topW / 2, 0, [[0, '#5f3c22'], [0.22, '#94663a'], [0.55, '#805232'], [1, '#4a2d18']]);
      g.fill();
      // 木板竖纹
      g.save(); g.clip();
      for (var pl = 0; pl < 13; pl++) {
        var plx = cx - topW / 2 + 10 + pl * (topW - 20) / 12;
        g.strokeStyle = 'rgba(40,24,12,.30)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(plx, topY); g.lineTo(plx - 6, botY); g.stroke();
        g.strokeStyle = 'rgba(255,214,170,.07)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(plx + 2, topY); g.lineTo(plx - 4, botY); g.stroke();
      }
      g.restore();
      // 铜箍
      [0.16, 0.52, 0.88].forEach(function (hp) {
        var hy = topY + (botY - topY) * hp, hw = topW - (topW - botW) * hp;
        g.fillStyle = vg(g, 0, hy - 5, hy + 5, [[0, '#d8b271'], [0.45, '#a9832f'], [1, '#6a4f18']]);
        rr(g, cx - hw / 2 - 1, hy - 5, hw + 2, 10, 3); g.fill();
        g.fillStyle = 'rgba(255,244,200,.30)'; g.fillRect(cx - hw / 2, hy - 4.4, hw, 1.6);
        [0.18, 0.82].forEach(function (rp) {
          g.fillStyle = 'rgba(60,44,16,.6)';
          g.beginPath(); g.arc(cx - hw / 2 + hw * rp, hy, 1.8, 0, 6.2832); g.fill();
        });
      });
      // 桶口沿
      g.fillStyle = vg(g, 0, topY - 9, topY + 5, [[0, '#a9793f'], [1, '#5f3c22']]);
      rr(g, cx - topW / 2 - 4, topY - 9, topW + 8, 13, 6); g.fill();
      g.fillStyle = 'rgba(255,226,186,.18)'; rr(g, cx - topW / 2 - 2, topY - 8, topW + 4, 2, 1); g.fill();
      // 水面
      g.save();
      g.beginPath(); rr(g, cx - topW / 2 + 2, topY - 4, topW - 4, 30, 8); g.clip();
      g.fillStyle = vg(g, 0, topY - 4, topY + 26, [[0, 'rgba(150,220,250,' + (0.55 + wet * 0.2) + ')'], [1, 'rgba(30,96,150,' + (0.65 + wet * 0.2) + ')']]);
      g.fillRect(cx - topW / 2, topY - 6, topW, 34);
      // 波纹
      g.strokeStyle = 'rgba(220,246,255,.55)'; g.lineWidth = 1.6;
      for (var rp2 = 0; rp2 < 3; rp2++) {
        g.beginPath();
        for (var wx2 = 0; wx2 <= topW - 16; wx2 += 8) {
          var wy2 = topY + 4 + rp2 * 7 + Math.sin(wx2 * 0.11 + ST.t * (3 + rp2) + rp2) * (1.2 + wet * 1.6);
          if (wx2 === 0) g.moveTo(cx - topW / 2 + 8 + wx2, wy2);
          else g.lineTo(cx - topW / 2 + 8 + wx2, wy2);
        }
        g.globalAlpha = 0.5 - rp2 * 0.14;
        g.stroke();
      }
      g.globalAlpha = 1;
      // 水面高光条
      g.fillStyle = 'rgba(255,255,255,.18)';
      rr(g, cx - topW / 2 + 14, topY - 1, topW * 0.34, 3, 1.6); g.fill();
      g.restore();
      // 气泡
      for (var bb = 0; bb < 9; bb++) {
        var ph = (ST.t * (0.5 + wet * 0.6) + bb * 0.31) % 1;
        g.globalAlpha = (0.10 + wet * 0.32) * (1 - ph);
        g.fillStyle = '#e6f8ff';
        g.beginPath(); g.arc(cx - topW / 2 + 24 + bb * 26, topY + 16 - ph * 20, 1.8 + (bb % 3), 0, 6.2832); g.fill();
      }
      g.globalAlpha = 1;
      // 蒸汽
      for (var i = 0; i < s.steam.length; i++) {
        var p = s.steam[i];
        g.globalAlpha = Math.max(0, 0.42 - p.t / 3.4);
        g.fillStyle = rg(g, p.x, p.y, 0, p.r * (2.4 + p.t * 1.6), [[0, 'rgba(226,244,255,.85)'], [1, 'rgba(200,230,255,0)']]);
        g.beginPath(); g.arc(p.x, p.y, p.r * (2.4 + p.t * 1.6), 0, 6.2832); g.fill();
      }
      g.globalAlpha = 1;
      // 温度计（玻璃管 + 刻度板 + 绿区）
      var tx = W * 0.13, ty = H * 0.14, th = H * 0.56, tw = 18;
      g.fillStyle = 'rgba(8,16,22,.55)';
      rr(g, tx - 14, ty - 16, tw + 44, th + 52, 12); g.fill();
      g.strokeStyle = 'rgba(150,200,230,.18)'; g.lineWidth = 1.4;
      rr(g, tx - 14, ty - 16, tw + 44, th + 52, 12); g.stroke();
      txt(g, '水温', tx - 6, ty - 22, { size: 10, weight: 800, color: 'rgba(200,232,255,.7)' });
      // 玻璃管
      g.fillStyle = 'rgba(240,252,255,.10)';
      rr(g, tx, ty, tw, th, tw / 2); g.fill();
      var yOf = function (v) { return ty + th - (th * clamp(v, 10, 100) / 100); };
      // 绿区
      g.fillStyle = 'rgba(124,220,140,.20)';
      rr(g, tx, yOf(s.hi), tw, yOf(s.lo) - yOf(s.hi), 2); g.fill();
      g.strokeStyle = 'rgba(140,240,160,.75)'; g.lineWidth = 1.4;
      rr(g, tx, yOf(s.hi), tw, yOf(s.lo) - yOf(s.hi), 2); g.stroke();
      // 水银
      var tcol = s.temp > s.hi ? '#ff7a56' : s.temp < s.lo ? '#5aa9e6' : '#7cffb0';
      var mh = Math.max(6, ty + th - yOf(s.temp));
      g.fillStyle = hg(g, tx, tx + tw, 0, [[0, sh(tcol, -0.3)], [0.45, sh(tcol, 0.18)], [1, sh(tcol, -0.12)]]);
      rr(g, tx + 3, yOf(s.temp), tw - 6, mh, (tw - 6) / 2); g.fill();
      // 球泡
      g.fillStyle = rg(g, tx + tw / 2 - 3, ty + th + 4, 1, 12, [[0, sh(tcol, 0.35)], [1, sh(tcol, -0.15)]]);
      g.beginPath(); g.arc(tx + tw / 2, ty + th + 10, 11, 0, 6.2832); g.fill();
      // 玻璃反光
      g.fillStyle = 'rgba(255,255,255,.30)';
      rr(g, tx + 3.5, ty + 6, 2.6, th - 20, 1.3); g.fill();
      txt(g, Math.round(s.temp) + '°', tx + tw / 2, ty - 4, { size: 13, align: 'center', weight: 900, color: tcol, shadow: 'rgba(0,0,0,.6)' });
      // 刻度
      g.strokeStyle = 'rgba(214,238,255,.26)'; g.lineWidth = 1.2;
      for (var tk = 10; tk <= 100; tk += 10) {
        var ty3 = yOf(tk), big = tk % 20 === 0;
        g.beginPath(); g.moveTo(tx + tw + 2, ty3); g.lineTo(tx + tw + (big ? 9 : 5), ty3); g.stroke();
        if (big) txt(g, tk + '', tx + tw + 13, ty3 + 3.5, { size: 8, color: 'rgba(214,238,255,.45)', weight: 700 });
      }
      // 加热指示
      if (ST.hold) {
        g.fillStyle = rg(g, cx, ty + th + 26, 4, 70, [[0, 'rgba(255,140,60,.34)'], [1, 'rgba(255,120,40,0)']]);
        g.beginPath(); g.arc(cx, ty + th + 26, 70, 0, 6.2832); g.fill();
      }
      // 进度
      var need = ST.cfg.tries;
      txt(g, '稳住 ' + (s.sec / 1).toFixed(1) + 's · 目标 ' + Math.max(0, need - ST.score) + ' 次', cx, H - 12, { size: 11, align: 'center', color: 'rgba(220,240,255,.65)', weight: 700 });
      txt(g, ST.hold ? '加火中…' : '按住加热', W - 16, 24, { size: 11.5, align: 'right', weight: 800, color: ST.hold ? '#ffb066' : 'rgba(220,240,255,.55)' });
    }

    return { init: init, update: update, draw: draw };
  }

  /* ==================================================== 游戏 6：卡拍子（节奏） */
  function rhythmGame() {
    var s = { lanes: 3, notes: [], t: 0, spawnT: 1.0, lineY: 0, judgeT: 0, judge: '', miss: 0 };

    function init() {
      s.notes = []; s.t = 0; s.spawnT = 0.8; s.judgeT = 0; s.judge = '';
      s.lineY = ST.H * 0.74;
    }

    function spawn() {
      var lane = 1;
      if (ST.score > 0 && Math.random() < 0.55) lane = pick([0, 2]);
      s.notes.push({ lane: lane, y: -16, vy: 210 + ST.score * 16, hit: false, dead: false });
    }

    function down(x) {
      if (ST.over) return;
      var lane = x < ST.W / 3 ? 0 : x < ST.W * 2 / 3 ? 1 : 2;
      var best = null, bd = 1e9;
      for (var i = 0; i < s.notes.length; i++) {
        var n = s.notes[i];
        if (n.dead || n.hit) continue;
        var d = Math.abs(n.y - s.lineY);
        if (n.lane === lane && d < bd) { bd = d; best = n; }
      }
      if (best && bd < 46) {
        best.hit = true; best.dead = true;
        var perfect = bd < 15;
        addScore(1, laneX(lane), s.lineY, perfect ? '#ffd166' : '#9be08a');
        s.judge = perfect ? '完美' : '好'; s.judgeT = 0.55;
        toast(perfect ? '完美一拍' : '踩中', perfect ? '#ffd166' : '#a8e6a0');
        snd(perfect ? 'toss' : 'click');
        burst(perfect ? 14 : 8, laneX(lane), s.lineY, perfect ? '#ffd166' : '#9be08a', 220, 0.5);
        if (ST.score >= ST.cfg.tries) { end(); return; }
        ST.tries--;
        hud();
      } else {
        // 空踩：不算失误，只提示拍子没对上
        s.judge = '空踩'; s.judgeT = 0.4;
        snd('tossMiss');
        s.shake = 2;
      }
    }

    function laneX(i) { return ST.W * (i / 3) + ST.W / 6; }

    function update(dt) {
      s.t += dt;
      s.spawnT -= dt;
      if (s.spawnT <= 0 && !ST.over) { spawn(); s.spawnT = Math.max(0.55, 1.15 - ST.score * 0.08); }
      for (var i = 0; i < s.notes.length; i++) {
        var n = s.notes[i];
        if (n.dead) continue;
        n.y += n.vy * dt;
        if (n.y > ST.H + 24) {
          n.dead = true;
          ST.tries--;
          hud();
          s.judge = '漏了'; s.judgeT = 0.5;
          toast('漏了一拍', '#ff9a7a');
          if (ST.tries <= 0) { end(); return; }
        }
      }
      if (s.judgeT > 0) s.judgeT -= dt;
    }

    function draw(g, W, H) {
      // 夜店：深紫渐变 + 顶部灯架 + 背墙霓虹
      g.fillStyle = vg(g, 0, 0, H, [[0, '#1b0f2c'], [0.45, '#241236'], [1, '#0a0512']]);
      g.fillRect(0, 0, W, H);
      // 灯架
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, W, 16);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, 15, W, 1);
      // 音柱（左/右）
      [14, W - 62].forEach(function (spx) {
        g.fillStyle = vg(g, 0, H * 0.34, H, [[0, '#241a2c'], [1, '#0d0812']]);
        rr(g, spx, H * 0.34, 48, H * 0.60, 8); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1.4;
        rr(g, spx, H * 0.34, 48, H * 0.60, 8); g.stroke();
        for (var sp = 0; sp < 4; sp++) {
          var spyy = H * 0.40 + sp * H * 0.13;
          g.fillStyle = rg(g, spx + 24, spyy, 2, 20, [[0, 'rgba(120,90,160,.30)'], [1, 'rgba(120,90,160,0)']]);
          g.beginPath(); g.arc(spx + 24, spyy, 20, 0, 6.2832); g.fill();
          g.fillStyle = 'rgba(30,20,40,.9)';
          g.beginPath(); g.arc(spx + 24, spyy, 15, 0, 6.2832); g.fill();
          g.strokeStyle = 'rgba(180,150,220,.22)'; g.lineWidth = 1.2;
          g.beginPath(); g.arc(spx + 24, spyy, 15, 0, 6.2832); g.stroke();
        }
      });
      // 背墙霓虹灯管
      [['#ff5fae', 0.30], ['#7cc4ff', 0.52], ['#ffd166', 0.74]].forEach(function (nb, ni) {
        var nx = W * nb[1], ny = H * 0.22;
        g.strokeStyle = nb[0]; g.lineWidth = 3; g.globalAlpha = 0.30 + 0.16 * Math.sin(ST.t * 3 + ni * 2);
        g.beginPath(); g.moveTo(nx - 46, ny); g.lineTo(nx + 46, ny); g.stroke();
        g.globalAlpha = 0.12;
        g.lineWidth = 12;
        g.beginPath(); g.moveTo(nx - 46, ny); g.lineTo(nx + 46, ny); g.stroke();
        g.globalAlpha = 1;
      });
      // 舞台光锥
      for (var sl = 0; sl < 3; sl++) {
        var lg = rg(g, W * (0.26 + sl * 0.24), -30, 8, H * 1.2, [[0, ['rgba(255,90,170,.22)', 'rgba(120,120,255,.20)', 'rgba(255,190,90,.18)'][sl]], [1, 'rgba(0,0,0,0)']]);
        g.fillStyle = lg; g.fillRect(0, 0, W, H);
      }
      var ly = s.lineY;
      // 三条轨道：地板条 + 按键踏板
      for (var i = 0; i < 3; i++) {
        var x = W * (i / 3), w = W / 3, cxm = x + w / 2;
        var laneC = ['#7cc4ff', '#ffd166', '#ff9ad1'][i];
        g.fillStyle = vg(g, 0, 0, H, [[0, 'rgba(255,255,255,.005)'], [0.5, 'rgba(255,255,255,.030)'], [1, 'rgba(255,255,255,.012)']]);
        g.fillRect(x, 16, w, H - 16);
        // 轨道中线（发光）
        g.fillStyle = 'rgba(255,255,255,.045)';
        g.fillRect(cxm - 26, 16, 52, H - 16);
        g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, 16, 1.2, H - 16);
        // 踏板
        var pw2 = 68, ph2 = 30, py2 = ly - ph2 / 2;
        g.fillStyle = 'rgba(0,0,0,.45)';
        rr(g, cxm - pw2 / 2, py2 + 3, pw2, ph2, 10); g.fill();
        g.fillStyle = vg(g, 0, py2, py2 + ph2, [[0, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,.05)']]);
        rr(g, cxm - pw2 / 2, py2, pw2, ph2, 10); g.fill();
        g.strokeStyle = laneC; g.lineWidth = 2;
        g.globalAlpha = 0.75;
        rr(g, cxm - pw2 / 2, py2, pw2, ph2, 10); g.stroke();
        g.globalAlpha = 1;
        g.fillStyle = rg(g, cxm, ly, 4, 44, [[0, 'rgba(255,255,255,.10)'], [1, 'rgba(255,255,255,0)']]);
        g.beginPath(); g.arc(cxm, ly, 44, 0, 6.2832); g.fill();
        txt(g, i === 0 ? '←' : i === 2 ? '→' : '·', cxm, ly + 6, { size: 16, align: 'center', color: 'rgba(255,255,255,.72)', weight: 900 });
      }
      // 判定线
      var lgL = hg(g, 0, W, 0, [[0, 'rgba(255,209,102,.15)'], [0.5, 'rgba(255,225,160,.9)'], [1, 'rgba(255,209,102,.15)']]);
      g.fillStyle = lgL; g.fillRect(0, ly - 1.4, W, 2.8);
      g.fillStyle = 'rgba(255,220,140,.18)'; g.fillRect(0, ly + 1.6, W, 6);
      // 音符
      for (var k = 0; k < s.notes.length; k++) {
        var n = s.notes[k];
        if (n.dead) continue;
        var nx2 = laneX(n.lane);
        var ncol = n.lane === 0 ? '#7cc4ff' : n.lane === 2 ? '#ff9ad1' : '#ffd166';
        // 尾迹
        g.fillStyle = rg(g, nx2, n.y - 16, 2, 22, [[0, 'rgba(255,240,210,.22)'], [1, 'rgba(255,240,210,0)']]);
        rr(g, nx2 - 15, n.y - 34, 30, 34, 15); g.fill();
        // 主体
        g.fillStyle = vg(g, 0, n.y - 8, n.y + 8, [[0, sh(ncol, 0.45)], [0.5, ncol], [1, sh(ncol, -0.28)]]);
        rr(g, nx2 - 21, n.y - 8, 42, 16, 8); g.fill();
        g.fillStyle = 'rgba(255,255,255,.55)';
        rr(g, nx2 - 15, n.y - 5.4, 22, 3, 1.5); g.fill();
        g.strokeStyle = sh(ncol, -0.35); g.lineWidth = 1.2;
        rr(g, nx2 - 21, n.y - 8, 42, 16, 8); g.stroke();
      }
      if (s.judgeT > 0) {
        g.save();
        g.globalAlpha = Math.min(1, s.judgeT / 0.25);
        txt(g, s.judge, W / 2, ly - 62, { size: 20, align: 'center', weight: 900, color: s.judge === '完美' ? '#ffd166' : s.judge === '好' ? '#9be08a' : '#ff9a7a', shadow: 'rgba(0,0,0,.7)' });
        g.restore();
      }
      txt(g, '点对应轨道', W - 14, 20, { size: 11, align: 'right', weight: 700, color: 'rgba(255,233,196,.5)' });
    }

    return { init: init, update: update, draw: draw, down: down };
  }

  var GAMES = { claw: clawGame, relay: relayGame, wrench: wrenchGame, haggle: haggleGame, temp: tempGame, rhythm: rhythmGame };

  global.Mini = {
    open: open, close: close,
    isOpen: function () { return ST.open; },
    __st: function () { return ST; }
  };
})(window);
