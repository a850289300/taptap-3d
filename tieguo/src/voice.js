/**
 * 顾客语音：把离线 TTS 片段拼成一句话播放
 *
 * 数据在 src/voice-data.js（node tools/gen-voice.js 生成），8kHz 16bit 单声道 PCM。
 * 拼接而不是预生成整句：12 菜 × 3 辣 × 2 加料 = 72 种组合，整句要 3MB+，片段只要 530KB。
 *
 * 兼容：TapTap 客户端和浏览器都要能出声，所以统一走 WebAudio；
 * 首次播放必须在用户手势之后，否则 AudioContext 是 suspended。
 */
(function (global) {
  var V = {
    ctx: null,
    bufs: {},          // key -> AudioBuffer
    vol: 0.95,
    enabled: true,
    lastAt: 0,         // 上次点单语音时间，防同一瞬间叠两条
    players: [],       // 正在播的 source，切场景时可全部掐掉
    _warned: false
  };

  /* 角色音色：同一批 TTS 片段，靠 播放速率（=音高+语速）+ 低通 + 音量 分出几种人。
     用户反馈「人物说话的声音太单调了，应该有几种声音，根据角色来」。
     0/1/2 对应 game.js 里顾客的 who（三种体型）：0 年轻人、1 中年人、2 大叔。 */
  var PROFILES = {
    0: { rate: 1.09, gain: 1.00, lp: 5200 },   // 年轻人：亮、快
    1: { rate: 0.96, gain: 1.02, lp: 3600 },   // 中年：平
    2: { rate: 0.85, gain: 1.08, lp: 2700 },   // 大叔：低沉、慢、响
    boss: { rate: 0.93, gain: 0.95, lp: 3000 },// 老板自己（旁白/吆喝）
    kid: { rate: 1.18, gain: 0.92, lp: 6000 }  // 小孩/女生更尖
  };
  var curProf = PROFILES[0];

  /* 真人音色（ElevenLabs）：按顾客立绘分四套，每套 23 条，见 src/voice-role.js。
     用户要求「男生用男声、老人用老人的声音」——不再靠变速伪装。 */
  /* 立绘 → 真人音色；同时给出“组建回退时的合成音色”，
     保证真人片段还没解码完的第一次点单也不会出现“男客女声”（旧版用随机 who，男客常分到女声）。 */
  var ROLE_OF_FIG = {
    customer_a_young_woman: 'xy',   // 小雪：年轻女
    customer_c_student: 'xu',       // 小宇：青年男
    customer_b_middle_man: 'lw',    // 老王：中年男
    customer_d_worker: 'lw',        // 工人也归中年男
    customer_e_elderly_woman: 'zy'  // 张姨：老年女
  };
  var ROLE_PROF = { xy: 0, xu: 1, lw: 2, zy: 2 };   // 合成音色回退：女=0(亮)、青年男=1(平)、中年/老年=2(沉)
  var R = { cur: null, buf: {}, busy: {} };

  function roleData(role) {
    if (role === 'boss') return global.BOSS_VOICE || null;   // 老板：ElevenLabs 真人音（src/boss-voice.js）
    var all = global.VOICE_ROLE || {};
    return all[role] || null;
  }

  function decodeRole(role, key) {
    var id = role + '/' + key;
    if (R.buf[id]) return R.buf[id];
    if (R.busy[id]) return null;
    var d = roleData(role);
    if (!d || !d[key]) return null;
    var c = ac();
    if (!c) return null;
    R.busy[id] = 1;
    try {
      var b64 = d[key].split(',')[1];
      var bin = global.atob(b64), n = bin.length, out = new Uint8Array(n);
      for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
      var p = c.decodeAudioData(out.buffer, function (b) { R.buf[id] = trimSilence(b); R.busy[id] = 0; },
        function () { R.busy[id] = 0; });
      if (p && p.then) p.then(function (b) { R.buf[id] = trimSilence(b); R.busy[id] = 0; }).catch(function () { R.busy[id] = 0; });
    } catch (e) { R.busy[id] = 0; }
    return null;
  }


  /* 掐掉首尾静音：TTS 每条都带 0.3~0.6s 空白，四段拼起来能白等两秒 */
  function trimSilence(b) {
    var ch = b.getChannelData(0), n = ch.length, th = 0.008, a = 0, z = n - 1, i;
    for (i = 0; i < n; i++) { if (Math.abs(ch[i]) > th) { a = i; break; } }
    for (i = n - 1; i >= 0; i--) { if (Math.abs(ch[i]) > th) { z = i; break; } }
    var pad = Math.min(Math.round(b.sampleRate * 0.02), 2000);
    a = Math.max(0, a - pad); z = Math.min(n - 1, z + pad);
    var len = z - a + 1;
    if (len >= n || len < b.sampleRate * 0.05) return b;
    var c = ac(); if (!c) return b;
    var nb = c.createBuffer(1, len, b.sampleRate);
    try { nb.copyToChannel(ch.subarray(a, z + 1), 0); } catch (e) { return b; }
    return nb;
  }

  function prepare(role) {
    var d = roleData(role);
    if (!d) return;
    for (var k in d) decodeRole(role, k);
  }

  /* 用某个顾客的立绘切换当前音色（fig 是 world.js 里 userData.fig） */
  function use(fig) {
    var role = ROLE_OF_FIG[fig] || null;
    R.cur = role;
    if (role) prepare(role);
    return role;
  }

  /* 按音色播一串片段；还没解码完返回 0，由调用方走旧 PCM 兜底 */
  function playRole(role, keys, opt) {
    opt = opt || {};
    if (!V.enabled || !role) return 0;
    var c = ac();
    if (!c) return 0;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    var bufs = [], i;
    for (i = 0; i < keys.length; i++) {
      var b = R.buf[role + '/' + keys[i]];
      if (!b) { decodeRole(role, keys[i]); continue; }
      bufs.push(b);
    }
    if (!bufs.length) return 0;
    var t = c.currentTime + (opt.delay || 0.02);
    var gap = (opt.gap == null ? 0.03 : opt.gap);
    var rate = opt.rate || 1;
    for (i = 0; i < bufs.length; i++) {
      var src = c.createBufferSource();
      src.buffer = bufs[i];
      try { src.playbackRate.value = rate; } catch (e) {}
      var g = c.createGain();
      g.gain.value = V.vol * (opt.gain || 1);
      src.connect(g); g.connect(c.destination);
      src.start(t);
      t += bufs[i].duration / rate + gap;
      (function (s) {
        V.players.push(s);
        s.onended = function () { var k = V.players.indexOf(s); if (k >= 0) V.players.splice(k, 1); };
      })(src);
    }
    R.lastMs = Math.round((t - c.currentTime) * 1000);
    return R.lastMs;
  }

  function data() { return global.VOICE_DATA || {}; }
  function mdata() { return global.MONEY_DATA || {}; }

  function ac() {
    if (V.ctx) return V.ctx;
    var C = global.AudioContext || global.webkitAudioContext;
    if (!C) return null;
    try { V.ctx = new C(); } catch (e) { return null; }
    return V.ctx;
  }

  // 用户第一次点屏幕时喊醒音频（iOS/TapTap 都要求手势内 resume）
  function unlock() {
    var c = ac();
    if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    prepare('boss');   // 老板的到账/吆喝要第一时间可用，别等到第一次播才解码
  }

  function b64ToBytes(s) {
    var bin = global.atob(s), n = bin.length, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // G.711 µ-law 查表：8bit → float32（voice-data / money-voice 用，体积是 16bit PCM 的一半）
  var ULAW = null;
  function ulawTable() {
    if (ULAW) return ULAW;
    var t = new Float32Array(256);
    for (var i = 0; i < 256; i++) {
      var u = ~i & 0xff;
      var sign = u & 0x80;
      var exp = (u >> 4) & 0x07;
      var man = u & 0x0f;
      var mag = (((man << 3) + 0x84) << exp) - 0x84;
      t[i] = (sign ? -mag : mag) / 32768;
    }
    ULAW = t;
    return t;
  }

  // 取（并缓存）某个片段的 AudioBuffer
  function buf(key) {
    if (V.bufs[key]) return V.bufs[key];
    var d = data()[key] || mdata()[key];
    if (!d) return null;
    var c = ac();
    if (!c) return null;
    var bytes = b64ToBytes(d.b64);
    var ulaw = d.c === 'ulaw';
    var len = ulaw ? bytes.length : (bytes.length >> 1);
    var ab = c.createBuffer(1, len, d.r || 8000);
    var ch = ab.getChannelData(0);
    if (ulaw) {
      var tb = ulawTable();
      for (var j = 0; j < len; j++) ch[j] = tb[bytes[j]];
    } else {
    // 小端 int16 → float32
    for (var i = 0; i < len; i++) {
      var lo = bytes[i * 2], hi = bytes[i * 2 + 1];
      var v = (hi << 8) | lo;
      if (v >= 0x8000) v -= 0x10000;
      ch[i] = v / 32768;
    }
    }
    V.bufs[key] = ab;
    return ab;
  }

  /* 依次播放一串片段，返回总时长（毫秒） */
  function play(keys, opt) {
    opt = opt || {};
    if (!V.enabled) return 0;
    var c = ac();
    if (!c) return 0;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    var pf = opt.prof || curProf;
    var t = c.currentTime + (opt.delay || 0.02);
    var gap = (opt.gap == null ? 0.06 : opt.gap) / Math.max(0.6, pf.rate);
    var played = 0;
    for (var i = 0; i < keys.length; i++) {
      var b = buf(keys[i]);
      if (!b) continue;
      var src = c.createBufferSource();
      src.buffer = b;
      try { src.playbackRate.value = pf.rate; } catch (e) {}
      var lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = pf.lp;
      lp.Q.value = 0.7;
      var g = c.createGain();
      g.gain.value = V.vol * (opt.gain || 1) * pf.gain;
      src.connect(lp); lp.connect(g); g.connect(c.destination);
      src.start(t);
      t += b.duration / Math.max(0.6, pf.rate) + gap;
      played++;
      (function (s) {
        V.players.push(s);
        s.onended = function () {
          var k = V.players.indexOf(s);
          if (k >= 0) V.players.splice(k, 1);
        };
      })(src);
    }
    return played ? Math.round((t - c.currentTime) * 1000) : 0;
  }

  /* 切换当前说话人的音色：传 who（0/1/2）或音色名 */
  function profile(p) {
    var k = p == null ? 0 : p;
    curProf = PROFILES[k] || PROFILES[0];
    return curProf;
  }

  /* 点单：老板，来一份 + 菜名 + 辣度 +（加料）；who 决定音色 */
  function order(dish, want, who, fig) {
    if (!dish) return;
    var now = Date.now();
    if (now - V.lastAt < 900) return;    // 同一瞬间别抢话
    V.lastAt = now;
    var role = fig ? use(fig) : R.cur;
    var keys = ['hello'];
    keys.push(dish.id);
    if (want) {
      keys.push(want.chili >= 2 ? 'chili2' : want.chili === 1 ? 'chili1' : 'chili0');
      if (want.extra === 'egg') keys.push('extraEgg');
      else if (want.extra === 'scallion') keys.push('extraScallion');
    }
    if (role && playRole(role, keys, { gap: 0.03 })) return;
    /* 兜底：音色片段还没解码完（首次点单）走旧 PCM——但必须用这个角色自己的音色，
       不能用随机 who，否则男客会拿到女声。 */
    var pfRole = ROLE_PROF[role];
    profile(pfRole != null ? pfRole : (who == null ? 1 : who));
    var old = ['hello'];
    if (data()[dish.id]) old.push(dish.id);
    if (want) {
      old.push(want.chili >= 2 ? 'chili2' : want.chili === 1 ? 'chili1' : 'chili0');
      if (want.extra === 'egg') old.push('extraEgg');
      else if (want.extra === 'scallion') old.push('extraScallion');
    }
    play(old, { gap: 0.05 });
  }

  function say(key, opt) {
    if (!key) return;
    if (R.cur && playRole(R.cur, [key], opt || {})) return;
    var pf2 = ROLE_PROF[R.cur];
    if (pf2 != null) profile(pf2);      // 回退合成音也要跟这个人的性别一致
    play([key], opt || {});
  }

  /* 到账播报：「到账 + 三百八十二 + 元」。
     WebView 里没有 speechSynthesis，所以用录好的音节拼（tools/gen-voice.js）。
     中文数字读法：零一二三…、十百千万；万段缺位补一个“零”。 */
  function numKeys(n, p) {
    p = p || 'm_';
    var D = [], U = ['', p + '10', p + '100', p + '1000'];
    for (var k = 0; k < 10; k++) D.push(p + k);
    function sect(x) {
      var t = [], zero = false;
      var d = [Math.floor(x / 1000), Math.floor(x / 100) % 10, Math.floor(x / 10) % 10, x % 10];
      for (var i = 0; i < 4; i++) {
        if (d[i] === 0) { if (t.length) zero = true; continue; }
        if (zero) { t.push(p + '0'); zero = false; }
        t.push(D[d[i]]);
        if (i < 3) t.push(U[3 - i]);
      }
      return t;
    }
    var wan = Math.floor(n / 10000), low = n % 10000, t = [];
    if (wan) {
      t = sect(wan); t.push(p + '10000');
      if (low && low < 1000) t.push(p + '0');
    }
    if (low || !wan) t = t.concat(sect(low));
    if (t[0] === p + '1' && t[1] === p + '10') t.shift();   // 一十三 → 十三
    return t;
  }
  function money(n) {
    n = Math.round(n || 0);
    if (n <= 0) return 0;
    if (n > 99999999) n = 99999999;
    /* 首选老板的真人音（ElevenLabs）：到账 + 三百八十二 + 元 */
    var boss = ['b_at'].concat(numKeys(n, 'b_'), ['b_yuan']);
    var ms = playRole('boss', boss, { gap: 0.02, gain: 1.05, rate: 1.15 });
    if (ms) return ms;
    /* 兜底：真人音还没解码完时走旧 PCM 音节 */
    var keys = ['m_at'].concat(numKeys(n), ['m_yuan']);
    return play(keys, { gap: 0.012, prof: { rate: 1.0, gain: 1.15, lp: 7000 } });
  }

  /* 老板吆喝：open 开张 / yes 应单 / done 出锅 / close 收摊 / hawk 揽客 */
  var SHOUT_KEY = { open: 'b_open', yes: 'b_yes', done: 'b_done', close: 'b_close', hawk: 'b_hawk' };
  var shoutAt = {};
  function shout(kind, minGap) {
    var key = SHOUT_KEY[kind];
    if (!key || !V.enabled) return 0;
    var now = Date.now();
    if (now - (shoutAt[kind] || 0) < (minGap == null ? 6000 : minGap)) return 0;
    shoutAt[kind] = now;
    return playRole('boss', [key], { gain: 1.05 });
  }
  // 换场景/收摊时掐掉正在播的
  function stopAll() {
    for (var i = V.players.length - 1; i >= 0; i--) {
      try { V.players[i].stop(); } catch (e) {}
    }
    V.players.length = 0;
  }

  function setEnabled(on) {
    V.enabled = !!on;
    if (!V.enabled) stopAll();
  }
  function setVolume(v) { V.vol = Math.max(0, Math.min(1, v)); }

  global.Voice = {
    unlock: unlock, order: order, say: say, money: money, shout: shout, stopAll: stopAll,
    setEnabled: setEnabled, setVolume: setVolume, profile: profile,
    use: use, prepare: prepare, roleOf: function (fig) { return ROLE_OF_FIG[fig] || null; },
    /* 客人一出现就先把这套真人片段挂去解码，等走到摊前点单时已经能用真人声（
       否则第一次点单必然走 PCM 兜底，听起来就不是同一个人） */
    preload: function (fig) { var r = ROLE_OF_FIG[fig] || null; if (r) prepare(r); return r; },
    lastMs: function () { return R.lastMs || 0; },
    _roled: function (role) { var d = roleData(role) || {}, n = 0, k; for (k in d) if (R.buf[role + '/' + k]) n++; return n; },
    enabled: function () { return V.enabled; },    ready: function () { return !!ac(); },
    // 自检：某个金额会被拆成哪些音节（不发声）
    _num: function (n) { return numKeys(Math.round(n || 0)); },
    keys: function () { return Object.keys(data()); }
  };
})(window);
