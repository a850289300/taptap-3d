/* src/audio.js */
/* src/audio.js —— 全程序化音效 + 循环 BGM（WebAudio 合成，零音频资源、不影响单文件体积） */
(function (global) {
  'use strict';

  var AC = global.AudioContext || global.webkitAudioContext;
  var ctx = null, master = null, sfxBus = null, musBus = null, musFilter = null;
  var noiseBuf = null, sizzle = null, sizzleGain = null;
  var muted = false, failed = false;
  var KEY = 'ys3d_sound_v1';

  /* ---------------------------------------------------------------- 基础 */
  function init() {
    if (ctx || failed || !AC) return !!ctx;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
      musFilter = ctx.createBiquadFilter();
      musFilter.type = 'lowpass'; musFilter.frequency.value = 2600; musFilter.Q.value = 0.6;
      musBus = ctx.createGain(); musBus.gain.value = 0.0; musBus.connect(musFilter); musFilter.connect(master);
      // 噪声源（蒸汽/滋滋/拉链/喇叭底噪共用）
      var len = Math.floor(ctx.sampleRate * 1.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) { failed = true; return false; }
  }

  function unlock() {
    if (muted) return;
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    startMusic();
  }

  /* ------------------------------------------------ 真·音频素材（Maker 生成）
     单文件包不能引用外部 mp3，所以素材只能 base64 内嵌（tools/mk-audio.js 压出来的）。
     解码是异步的：没解好就先不出声，绝不阻塞游戏——所有 playSmp 都是「有就播，没有就跳过」。 */
  var smpBuf = {}, smpBusy = {};
  function smpData() { return global.AUDIO_DATA || null; }
  function smpDecode(name) {
    if (smpBuf[name] !== undefined || smpBusy[name]) return;
    var d = smpData();
    var it = d && d[name];
    if (!it || !ctx) return;
    smpBusy[name] = 1;
    try {
      var bin = global.atob(it.b64), n = bin.length, u8 = new Uint8Array(n);
      for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
      ctx.decodeAudioData(u8.buffer, function (b) {
        smpBuf[name] = b;
        delete smpBusy[name];
        if (name === 'mus' || name === 'amb' || name === 'wok') startMusic();
      }, function () {
        smpBuf[name] = null;     // 解码失败 → 退回程序化音乐
        delete smpBusy[name];
      });
    } catch (e) { delete smpBusy[name]; }
  }
  function playSmp(name, opt) {
    opt = opt || {};
    if (muted || !init()) return 0;
    if (smpBuf[name] === undefined) { smpDecode(name); return 0; }
    var b = smpBuf[name];
    if (!b) return 0;
    try {
      var src = ctx.createBufferSource();
      src.buffer = b;
      var g = ctx.createGain();
      g.gain.value = opt.gain == null ? 0.9 : opt.gain;
      src.connect(g); g.connect(opt.bus || sfxBus);
      src.start();
      return 1;
    } catch (e) { return 0; }
  }

  /* 背景音乐三层（全部是 Maker 生成的真音频，base64 内嵌在 audio-data.js）
     · mus —— 主曲（Suno，121s 无缝循环），顶掉原来那套程序化循环乐；
     · amb —— 夜市环境声（人群/叫卖/碗碟，60s loop），永远垫在最底下；
     · wok —— 锅气滋滋（20s loop），只在炒菜冒烟时叠一层。
     都直连 master，不走 musBus 的 lowpass：那条滤镜是给「家里闷一点」的程序化乐配的，
     真曲子进去会又糊又小声。 */
  var LAYERS = { mus: null, amb: null, wok: null };   // { src, gain }
  var wokWanted = false;
  function layerLevel(name) {
    var p = song.phase;
    if (name === 'mus') return p === 'home' ? 0.30 : 0.36;
    if (name === 'amb') return p === 'home' ? 0.20 : 0.15;
    return wokWanted ? 0.15 : 0.0001;
  }
  function startLayer(name) {
    if (!ctx || muted) return false;
    if (smpBuf[name] === undefined) { smpDecode(name); return false; }
    if (!smpBuf[name]) return false;
    if (LAYERS[name]) return true;
    try {
      var src = ctx.createBufferSource();
      src.buffer = smpBuf[name]; src.loop = true;
      var g = ctx.createGain(); g.gain.value = 0.0001;
      src.connect(g); g.connect(master);
      src.start();
      LAYERS[name] = { src: src, gain: g };
      g.gain.setTargetAtTime(layerLevel(name), ctx.currentTime, 0.9);
      return true;
    } catch (e) { return false; }
  }
  function stopLayer(name) {
    var L = LAYERS[name];
    if (!L) return;
    try { L.src.stop(); } catch (e) {}
    LAYERS[name] = null;
  }
  function stopLayers() { stopLayer('mus'); stopLayer('amb'); stopLayer('wok'); }
  function refreshLayers() {
    if (!ctx) return;
    Object.keys(LAYERS).forEach(function (k) {
      var L = LAYERS[k];
      if (L) { try { L.gain.gain.setTargetAtTime(layerLevel(k), ctx.currentTime, 0.7); } catch (e) {} }
    });
  }
  /* 锅气层：炒菜时给 true，收火给 false（素材还没解好就等下次） */
  function setWok(on) {
    wokWanted = !!on;
    if (!ctx || muted) return;
    if (wokWanted) startLayer('wok');
    var L = LAYERS.wok;
    if (L) { try { L.gain.gain.setTargetAtTime(layerLevel('wok'), ctx.currentTime, 0.25); } catch (e) {} }
  }

  /* 报数额：优先用系统 TTS（TapTap 容器里不一定有，没有就只留钱匣声）。
     节流 1.1s，避免连点收钱时像复读机。 */
  var TTS_OK = !!(global.speechSynthesis && global.SpeechSynthesisUtterance);
  var lastSpeak = -9;
  function speak(text) {
    if (!TTS_OK || muted) return;
    var now = (global.performance && performance.now ? performance.now() : Date.now()) / 1000;
    if (now - lastSpeak < 1.1) return;
    lastSpeak = now;
    try {
      var u = new global.SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN'; u.rate = 1.15; u.pitch = 1.05; u.volume = 0.9;
      global.speechSynthesis.cancel();
      global.speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* 单个振荡器音符 */
  function tone(o, env) {
    var C = env ? env.ctx : ctx;
    if (!C || (muted && !env)) return;
    var bus = env ? env.bus : (o.bus === 'mus' ? musBus : sfxBus);
    var t = C.currentTime + (o.delay || 0);
    var osc = C.createOscillator();
    var g = C.createGain();
    osc.type = o.type || 'sine';
    var f = o.f || 440, f2 = o.f2 == null ? f : o.f2;
    osc.frequency.setValueAtTime(f, t);
    if (f2 !== f) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + (o.dur || 0.2));
    var peak = (o.gain == null ? 0.25 : o.gain);
    var atk = o.attack == null ? 0.005 : o.attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (o.dur || 0.2));
    osc.connect(g);
    g.connect(bus);
    osc.start(t); osc.stop(t + (o.dur || 0.2) + 0.02);
  }

  /* 一段噪声（带滤波扫频） */
  function noise(o, env) {
    var C = env ? env.ctx : ctx, NB = env ? env.buf : noiseBuf;
    if (!C || !NB || (muted && !env)) return;
    var bus = env ? env.bus : (o.bus === 'mus' ? musBus : sfxBus);
    var t = C.currentTime + (o.delay || 0);
    var src = C.createBufferSource();
    src.buffer = NB; src.loop = true;
    var flt = C.createBiquadFilter();
    flt.type = o.type || 'bandpass';
    flt.frequency.setValueAtTime(o.f || 1200, t);
    if (o.f2) flt.frequency.exponentialRampToValueAtTime(Math.max(60, o.f2), t + (o.dur || 0.2));
    flt.Q.value = o.q == null ? 1.2 : o.q;
    var g = C.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain == null ? 0.2 : o.gain), t + (o.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (o.dur || 0.2));
    src.connect(flt); flt.connect(g); g.connect(bus);
    src.start(t); src.stop(t + (o.dur || 0.2) + 0.02);
  }

  /* ---------------------------------------------------------------- 音效 */
  var NOTE = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };

  var S = {
    click: function () { tone({ type: 'square', f: 700, f2: 900, dur: 0.05, gain: 0.10 }); },

    // 切菜：刀落砧板（高频瞬态 + 木头闷响），完美那刀更脆
    chop: function () {
      noise({ type: 'bandpass', f: 2600, f2: 900, dur: 0.07, gain: 0.20, q: 1.1, attack: 0.002 });
      tone({ type: 'triangle', f: 300, f2: 190, dur: 0.07, gain: 0.12 });
      noise({ type: 'lowpass', f: 420, dur: 0.10, gain: 0.10, q: 0.8, delay: 0.012 });
    },
    chopSoft: function () {
      noise({ type: 'lowpass', f: 1500, f2: 500, dur: 0.08, gain: 0.12, q: 0.9, attack: 0.004 });
      tone({ type: 'triangle', f: 220, f2: 150, dur: 0.08, gain: 0.08 });
    },

    /* 打蛋：磕蛋（脆、短、硬）+ 打散（筷子刮碙的湿黏声）。
       以前四个备菜动作全放同一个 'click'，打蛋听着像点按钮 */
    crack: function () {
      noise({ type: 'bandpass', f: 3400, f2: 1600, dur: 0.05, gain: 0.20, q: 1.7, attack: 0.001 });
      tone({ type: 'triangle', f: 980, f2: 520, dur: 0.045, gain: 0.11 });
      noise({ type: 'lowpass', f: 700, f2: 260, dur: 0.09, gain: 0.08, q: 0.9, delay: 0.012 });
    },
    whisk: function () {
      noise({ type: 'bandpass', f: 1500, f2: 2800, dur: 0.20, gain: 0.12, q: 1.0, attack: 0.01 });
      noise({ type: 'bandpass', f: 2400, f2: 1200, dur: 0.16, gain: 0.07, q: 1.4, delay: 0.06 });
      tone({ type: 'sine', f: 420, f2: 300, dur: 0.12, gain: 0.05, delay: 0.02 });
    },

    /* 过水：泡开（水涌上来的闷响）+ 沥水（一串水滴落回盆里） */
    soak: function () {
      noise({ type: 'bandpass', f: 480, f2: 1300, dur: 0.30, gain: 0.16, q: 0.7, attack: 0.02 });
      noise({ type: 'bandpass', f: 2200, f2: 900, dur: 0.22, gain: 0.07, q: 1.2, delay: 0.05 });
      tone({ type: 'sine', f: 190, f2: 120, dur: 0.24, gain: 0.06 });
    },
    drain: function () {
      for (var i = 0; i < 4; i++) {
        var d = i * 0.055;
        tone({ type: 'sine', f: 700 + i * 120, f2: 1400 + i * 120, dur: 0.05, gain: 0.07, delay: d });
        noise({ type: 'bandpass', f: 2600, f2: 1600, dur: 0.04, gain: 0.06, q: 1.6, delay: d });
      }
      noise({ type: 'lowpass', f: 900, f2: 400, dur: 0.18, gain: 0.05, q: 0.7, delay: 0.02 });
    },

    /* 抹膜 / 开壳：手抹过去的一声“唰” */
    wipe: function () {
      noise({ type: 'bandpass', f: 900, f2: 2600, dur: 0.17, gain: 0.15, q: 0.8, attack: 0.008 });
      noise({ type: 'highpass', f: 3600, f2: 1600, dur: 0.13, gain: 0.06, q: 1.0, delay: 0.03 });
      tone({ type: 'triangle', f: 320, f2: 210, dur: 0.10, gain: 0.05 });
    },

    // 点火：气声 + 低频轰一下
    ignite: function () {
      noise({ type: 'bandpass', f: 320, f2: 2400, dur: 0.34, gain: 0.16, q: 0.9 });
      tone({ type: 'sine', f: 130, f2: 72, dur: 0.3, gain: 0.18 });
    },

    // 翻锅命中：锅铲轻刮 + 猛火窜起 + 油花爆炒「哧啦呼」，告别刺耳「噔噔噔」
    toss: function (step) {
      var st = Math.max(0, Math.min(8, (step | 0)));
      var mul = 1 + st * 0.045;
      // 1) 锅底猛火窜起（低中频气流呼一声）
      noise({ type: 'bandpass', f: 240, f2: 880, dur: 0.24, gain: 0.22, q: 0.75, attack: 0.012 });
      // 2) 热油爆香滋啦声（高频宽带瞬态）
      noise({ type: 'bandpass', f: 3400, f2: 1800, dur: 0.28, gain: 0.24, q: 0.7, attack: 0.008, delay: 0.015 });
      // 3) 铁锅轻碰回响（随翻炒次数温和爬升，第 8 下清脆收尾）
      tone({ type: 'triangle', f: 420 * mul, f2: 640 * mul, dur: 0.075, gain: 0.09 });
      tone({ type: 'sine', f: 880 * mul, f2: 1046 * mul, dur: 0.09, gain: st >= 8 ? 0.11 : 0.07, delay: 0.025 });
    },
    tossMiss: function () {
      // 没踩准点：闷一点的锅勺磕碰 + 短滋声
      noise({ type: 'bandpass', f: 1400, f2: 700, dur: 0.14, gain: 0.11, q: 1.4 });
      tone({ type: 'triangle', f: 240, f2: 170, dur: 0.09, gain: 0.08 });
    },

    // 骑行：吃加速带（往上的呼一声）/ 撞到泡沫箱（闷响）
    whoosh: function () {
      noise({ type: 'highpass', f: 700, f2: 2600, dur: 0.28, gain: 0.13, q: 0.6 });
      tone({ type: 'sine', f: 420, f2: 780, dur: 0.22, gain: 0.10 });
    },
    bump: function () {
      tone({ type: 'square', f: 130, f2: 60, dur: 0.22, gain: 0.24 });
      noise({ type: 'lowpass', f: 900, f2: 180, dur: 0.3, gain: 0.2, q: 0.9 });
    },

    // 出锅：铃声 + 双音
    plate: function () {
      tone({ type: 'sine', f: NOTE(84), dur: 0.26, gain: 0.22 });
      tone({ type: 'sine', f: NOTE(88), dur: 0.34, gain: 0.16, delay: 0.055 });
      noise({ type: 'bandpass', f: 3200, dur: 0.16, gain: 0.07, q: 0.8 });
    },

    coin: function (n) {
      if (playSmp('coin_drop', { gain: 0.85 })) return;
      var c = Math.max(1, Math.min(5, n || 3));
      for (var i = 0; i < c; i++) {
        tone({ type: 'square', f: NOTE(88), dur: 0.07, gain: 0.07, delay: i * 0.045 });
      }
    },

    /* 到账：真录音（硬币落铁盒 + 手机收款叮咚），大额换另一条。
       素材没解好时退回原来的合成声，保证任何情况下都有反馈。 */
    cashier: function (amount) {
      var n = Math.max(0, Math.round(amount || 0));
      /* 摊主人声已全部关掉：金额不再念，只靠飘字 + 现金音效 */
      if (playSmp(n >= 200 ? 'cash_big' : 'cash_in', { gain: 1.0 })) return;
      tone({ type: 'sine', f: 2093, dur: 0.16, gain: 0.15 });
      tone({ type: 'sine', f: 2637, dur: 0.22, gain: 0.11, delay: 0.02 });
      tone({ type: 'triangle', f: 230, f2: 120, dur: 0.18, gain: 0.13, delay: 0.08 });
      noise({ type: 'bandpass', f: 1800, f2: 600, dur: 0.2, gain: 0.09, q: 1.1, delay: 0.06 });
    },

    /* 结账提示（下单确认/小费） */
    ding: function () { if (!playSmp('checkout_ding', { gain: 0.7 })) S.bell(); },
    tip: function () { playSmp('tip_coin', { gain: 0.8 }); },

    /* 连击阶梓：每爬一级音高往上跳一个五度，级别越高越“炸”。
       lv 1→3 级（连击 3/6/10），没有它的话连击只是个数字，玩家听不出自己在起飞 */
    combo: function (lv) {
      var base = [72, 76, 79, 84][Math.max(0, Math.min(3, (lv || 1) - 1))];
      [0, 4, 7].forEach(function (d, i) {
        tone({ type: 'square', f: NOTE(base + d), dur: 0.10, gain: 0.085, delay: i * 0.035 });
      });
      if ((lv || 1) >= 3) {
        tone({ type: 'triangle', f: NOTE(base + 12), dur: 0.30, gain: 0.12, delay: 0.11 });
        noise({ type: 'bandpass', f: 3000, dur: 0.22, gain: 0.06, q: 1.2, delay: 0.10 });
      }
    },

    // 巡查接近满：心跳式的短促“嗒”，越近越密（由 UI 控制间隔）
    tick: function () {
      tone({ type: 'square', f: 1500, dur: 0.035, gain: 0.05 });
      tone({ type: 'sine', f: 620, dur: 0.06, gain: 0.07, delay: 0.02 });
    },

    // 糊锅：嘶——长噪声
    burn: function () {
      noise({ type: 'lowpass', f: 1400, f2: 260, dur: 0.55, gain: 0.26, q: 0.7 });
      tone({ type: 'sawtooth', f: 150, f2: 70, dur: 0.4, gain: 0.10 });
    },

    // 巡检喇叭：三声“嘟嘟嘟”扫频（摊主不再喊话，全靠这个报警）
    alarm: function () {
      for (var i = 0; i < 3; i++) {
        tone({ type: 'sawtooth', f: 560, f2: 880, dur: 0.22, gain: 0.20, delay: i * 0.26 });
        tone({ type: 'square', f: 300, f2: 430, dur: 0.22, gain: 0.09, delay: i * 0.26 });
      }
    },

    // 收摊：拉链声
    pack: function () { noise({ type: 'bandpass', f: 1500, f2: 380, dur: 0.30, gain: 0.16, q: 2.2 }); },

    // 车铃
    bell: function () {
      tone({ type: 'sine', f: 2350, dur: 0.34, gain: 0.13 });
      tone({ type: 'sine', f: 3140, dur: 0.28, gain: 0.07 });
      tone({ type: 'sine', f: 2350, dur: 0.30, gain: 0.10, delay: 0.19 });
    },

    // 甩掉巡检：上行三音
    win: function () {
      [72, 76, 79, 84].forEach(function (n, i) {
        tone({ type: 'triangle', f: NOTE(n), dur: 0.26, gain: 0.18, delay: i * 0.085 });
      });
    },

    // 被追/被抓：下行
    lose: function () {
      [67, 63, 58].forEach(function (n, i) {
        tone({ type: 'sawtooth', f: NOTE(n), dur: 0.30, gain: 0.14, delay: i * 0.11 });
      });
    },

    // 升级：上行
    upgrade: function () {
      [72, 74, 79].forEach(function (n, i) {
        tone({ type: 'square', f: NOTE(n), dur: 0.14, gain: 0.10, delay: i * 0.07 });
      });
    },

    // 客人走掉：小下滑
    leave: function () { tone({ type: 'triangle', f: 440, f2: 300, dur: 0.16, gain: 0.09 }); },

    // 到账/结算
    cash: function () {
      noise({ type: 'bandpass', f: 2400, dur: 0.14, gain: 0.08, q: 1.5 });
      [76, 79, 84, 88].forEach(function (n, i) {
        tone({ type: 'square', f: NOTE(n), dur: 0.12, gain: 0.09, delay: 0.05 + i * 0.06 });
      });
    },

    // 100 万达成
    fanfare: function () {
      [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [79, 0.5], [84, 0.62]].forEach(function (p) {
        tone({ type: 'triangle', f: NOTE(p[0]), dur: 0.42, gain: 0.20, delay: p[1] });
        tone({ type: 'sine', f: NOTE(p[0] - 12), dur: 0.42, gain: 0.10, delay: p[1] });
      });
    }
  };

  /* ------------------------------------------------- 锅里的滋滋声（常驻） */
  function sizzleOn() {
    if (!ctx || muted || sizzle) return;
    try {
      sizzle = ctx.createBufferSource();
      sizzle.buffer = noiseBuf; sizzle.loop = true;
      var flt = ctx.createBiquadFilter();
      flt.type = 'bandpass'; flt.frequency.value = 2100; flt.Q.value = 0.8;
      sizzleGain = ctx.createGain(); sizzleGain.gain.value = 0.0001;
      sizzle.connect(flt); flt.connect(sizzleGain); sizzleGain.connect(sfxBus);
      sizzle.start();
    } catch (e) { sizzle = null; }
  }
  function sizzleLevel(v) {
    if (!ctx || muted) return;
    if (v > 0.01) sizzleOn();
    if (sizzleGain) {
      try { sizzleGain.gain.setTargetAtTime(v * 0.16, ctx.currentTime, 0.06); } catch (e) {}
    }
  }
  function sizzleOff() {
    if (!sizzle) return;
    try {
      sizzleGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
      var s = sizzle; sizzle = null; sizzleGain = null;
      setTimeout(function () { try { s.stop(); } catch (e) {} }, 260);
    } catch (e) { sizzle = null; sizzleGain = null; }
  }

  /* ------------------------------------------------- 环境床（夜市底噪）
     之前只有 sfx + BGM、没有环境声：关掉音乐玩的时候整条街是死的（连风都没有）。
     两层循环噪声：①低频人声嗡鸣（lowpass 620）——“远处一堆人在说话”的糊声；
     ②高一点的人声带（bandpass 1400）用 0.11Hz 的 LFO 缓慢涨落，像人群一阵一阵。
     全程序合成，不加任何音频资源。 */
  var ambG = null, ambLfo = null, ambMode = '';
  function ambBuild() {
    if (ambG || !ctx) return;
    try {
      var a1 = ctx.createBufferSource(); a1.buffer = noiseBuf; a1.loop = true;
      var f1 = ctx.createBiquadFilter(); f1.type = 'lowpass'; f1.frequency.value = 620; f1.Q.value = 0.6;
      var g1 = ctx.createGain(); g1.gain.value = 1;
      a1.connect(f1); f1.connect(g1);

      var a2 = ctx.createBufferSource(); a2.buffer = noiseBuf; a2.loop = true;
      a2.playbackRate.value = 1.7;
      var f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1400; f2.Q.value = 0.9;
      var g2 = ctx.createGain(); g2.gain.value = 0.32;
      a2.connect(f2); f2.connect(g2);

      ambLfo = ctx.createOscillator();
      ambLfo.type = 'sine'; ambLfo.frequency.value = 0.11;
      var lfoGain = ctx.createGain(); lfoGain.gain.value = 0.18;
      ambLfo.connect(lfoGain); lfoGain.connect(g2.gain);

      ambG = ctx.createGain(); ambG.gain.value = 0.0001;
      g1.connect(ambG); g2.connect(ambG); ambG.connect(master);
      a1.start(); a2.start(); ambLfo.start();
    } catch (e) { ambG = null; }
  }
  // mode: 'night' 摆摊/骑车在街上；'low' 屋里/结算；'off' 完全关
  function amb(mode) {
    if (muted || !init()) { ambMode = mode || 'off'; return; }
    ambMode = mode || 'off';
    if (ambMode === 'off') {
      if (ambG) { try { ambG.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.35); } catch (e) {} }
      return;
    }
    ambBuild();
    if (!ambG) return;
    var target = ambMode === 'low' ? 0.020 : 0.055;
    try { ambG.gain.setTargetAtTime(target, ctx.currentTime, 0.6); } catch (e) {}
  }
  function ambOff() {
    if (ambG && ctx) { try { ambG.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); } catch (e) {} }
  }

  /* ---------------------------------------------------------------- 音乐 */
  // 4 小节循环：C - G - Am - F（温暖明亮的夜市五声进行，按场景切三套编曲）
  var PROG = [
    { root: 48, triad: [60, 64, 67], mel: [72, 74, 76, 79, 81, 79, 76, 74] }, // C
    { root: 43, triad: [59, 62, 67], mel: [74, 76, 79, 81, 79, 76, 74, 71] }, // G
    { root: 45, triad: [60, 64, 69], mel: [76, 79, 81, 84, 81, 79, 76, 72] }, // Am
    { root: 41, triad: [60, 65, 69], mel: [74, 72, 74, 76, 79, 76, 74, 72] }  // F
  ];
  var song = {
    step: 0, next: 0, phase: 'home', intensity: 0.72,
    timer: null, running: false, bufs: {}, srcs: {}, gains: {}, rendering: false, failed: false
  };
  var BPM = { home: 80, serve: 104, ride: 118 };

  function playStep(step, t, env, style) {
    var bar = Math.floor(step / 8) % 4;
    var beat = step % 8;
    var ch = PROG[bar];
    var it = env ? 1 : song.intensity;
    // 关键修复：离线渲染时必须用 t 作为延时，之前误写成 0 导致整首歌堆在第 0 秒！
    var dt = env ? t : (t - ctx.currentTime);
    if (dt < -0.05) return;
    function hit(opt) { opt.bus = 'mus'; opt.delay = Math.max(0, dt + (opt.off || 0)); tone(opt, env); }
    function hitN(opt) { opt.bus = 'mus'; opt.delay = Math.max(0, dt + (opt.off || 0)); noise(opt, env); }

    if (style === 'home') {
      // 屋里：温暖柔和的夜市小调（电钢铺底 + 慢速拨弦）
      if (beat === 0) {
        ch.triad.forEach(function (n, idx) {
          hit({ type: 'sine', f: NOTE(n), dur: 1.15, gain: 0.11 * it, attack: 0.03, off: idx * 0.018 });
        });
        hit({ type: 'sine', f: NOTE(ch.root), dur: 0.9, gain: 0.24 * it, attack: 0.02 });
      }
      if (beat === 0 || beat === 2 || beat === 4 || beat === 6) {
        hit({ type: 'triangle', f: NOTE(ch.mel[beat]), dur: 0.42, gain: 0.13 * it, attack: 0.01 });
      }
      if (beat === 4) hit({ type: 'sine', f: NOTE(ch.root + 7), dur: 0.45, gain: 0.15 * it });
      return;
    }

    if (style === 'ride') {
      // 骑行/追逐：明快动感节拍（四拍底鼓 + 反拍军鼓 + 弹跳贝斯 + 轻快主旋律）
      if (beat % 2 === 0) hit({ type: 'sine', f: 115, f2: 46, dur: 0.14, gain: 0.42 * it });
      if (beat === 2 || beat === 6) hitN({ type: 'bandpass', f: 2200, dur: 0.09, gain: 0.16 * it, q: 1.1 });
      hitN({ type: 'highpass', f: 6800, dur: 0.035, gain: (beat % 2 ? 0.075 : 0.04) * it });
      // 弹跳八分贝斯
      var bNote = (beat % 2 === 0) ? ch.root : (ch.root + 12);
      hit({ type: 'triangle', f: NOTE(bNote), dur: 0.18, gain: 0.24 * it });
      // 主旋律（带律动空拍）
      if (beat !== 3) {
        var mn = ch.mel[beat];
        hit({ type: 'triangle', f: NOTE(mn), dur: 0.20, gain: (beat % 2 === 0 ? 0.18 : 0.13) * it });
        if (beat === 0 || beat === 4) hit({ type: 'sine', f: NOTE(mn + 12), dur: 0.15, gain: 0.07 * it });
      }
      return;
    }

    // serve：烟火气夜市炒菜曲（轻快五声主旋律 + 切分打击 + 温暖和弦）
    if (beat === 0 || beat === 4) {
      hit({ type: 'sine', f: 102, f2: 48, dur: 0.15, gain: 0.36 * it });
      hit({ type: 'sine', f: NOTE(ch.root), dur: 0.32, gain: 0.28 * it });
    }
    if (beat === 2 || beat === 6) hitN({ type: 'bandpass', f: 2600, dur: 0.07, gain: 0.11 * it, q: 1.4 });
    hitN({ type: 'highpass', f: 6500, dur: 0.04, gain: 0.055 * it });
    if (beat === 0 || beat === 3 || beat === 6) {
      ch.triad.forEach(function (n) { hit({ type: 'sine', f: NOTE(n), dur: 0.24, gain: 0.075 * it }); });
    }
    if (beat !== 5) {
      var sn = ch.mel[(beat + bar) % 8];
      hit({ type: 'triangle', f: NOTE(sn), dur: 0.24, gain: (beat % 2 === 0 ? 0.18 : 0.12) * it });
      hit({ type: 'sine', f: NOTE(sn + 12), dur: 0.14, gain: 0.055 * it });
    }
  }

  function renderMusic() {
    if (!ctx || song.rendering || song.running) return;
    var OAC = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!OAC) { startFallbackMusic(); return; }
    song.rendering = true;
    var list = [['home', BPM.home], ['serve', BPM.serve], ['ride', BPM.ride]];
    var idx = 0;
    function next() {
      if (idx >= list.length) { song.rendering = false; startMusic(); return; }
      var name = list[idx][0], bpm = list[idx][1];
      var spb = 60 / bpm / 2, steps = 32, dur = steps * spb; // 精准循环长度，无静音断层
      var oc;
      try { oc = new OAC(1, Math.ceil(dur * 44100), 44100); } catch (e) { song.rendering = false; startFallbackMusic(); return; }
      var nbuf = oc.createBuffer(1, Math.ceil(44100 * 1.2), 44100);
      var nd = nbuf.getChannelData(0);
      for (var k = 0; k < nd.length; k++) nd[k] = Math.random() * 2 - 1;
      var bus = oc.createGain(); bus.gain.value = 0.85; bus.connect(oc.destination);
      var env = { ctx: oc, bus: bus, buf: nbuf };
      for (var st = 0; st < steps; st++) playStep(st, st * spb, env, name);
      oc.startRendering().then(function (b) {
        song.bufs[name] = b; idx++; next();
      }, function () { song.rendering = false; song.failed = true; startFallbackMusic(); });
    }
    next();
  }

  function startFallbackMusic() {
    if (song.timer || !ctx || muted) return;
    song.running = true;
    try { musBus.gain.setTargetAtTime(0.55, ctx.currentTime, 0.3); } catch (e) {}
    song.step = 0;
    song.next = ctx.currentTime + 0.05;
    song.timer = setInterval(function () {
      if (!ctx || muted || document.hidden) return;
      var k = song.phase === 'home' ? 'home' : (song.phase === 'serve' || song.phase === 'alert' ? 'serve' : 'ride');
      var spb = 60 / (BPM[k] || 100) / 2;
      while (song.next < ctx.currentTime + 0.16) {
        playStep(song.step, song.next, null, k);
        song.step = (song.step + 1) % 32;
        song.next += spb;
      }
    }, 60);
  }

  function applyPhase() {
    if (!ctx) return;
    var k = song.phase === 'home' ? 'home' : (song.phase === 'serve' || song.phase === 'alert' ? 'serve' : 'ride');
    var it = song.phase === 'home' ? 0.52 : song.phase === 'ride' || song.phase === 'chase' ? 0.88 : 0.92;
    song.intensity = it;
    if (song.running) {
      Object.keys(song.gains).forEach(function (key) {
        var g = song.gains[key];
        try { g.gain.setTargetAtTime(key === k ? it : 0.0001, ctx.currentTime, 0.28); } catch (e) {}
      });
    }
    try { musFilter.frequency.setTargetAtTime(song.phase === 'home' ? 2200 : 3800, ctx.currentTime, 0.4); } catch (e) {}
    refreshLayers();
  }

  function startMusic() {
    if (!ctx || muted) return;
    /* 先起真音频三层：主曲 + 环境声（没解好就跳过，不阻塞） */
    var track = startLayer('mus');
    startLayer('amb');
    if (wokWanted) startLayer('wok');
    if (track) {
      /* 有真曲子了 → 程序化循环乐彻底退场（否则两层旋律打架） */
      stopSongSources();
      refreshLayers();
      return;
    }
    /* 素材还没解好/解码失败时，先让程序化乐顶着，解好会回调 startMusic 重来 */
    if (song.running && song.srcs.ride) { applyPhase(); return; }
    song.running = false;
    if (!song.bufs.ride) {
      if (!song.rendering && !song.failed) renderMusic();
      return;
    }
    ['home', 'serve', 'ride'].forEach(function (k) {
      if (song.srcs[k]) { try { song.srcs[k].stop(); } catch (e) {} }
      var src = ctx.createBufferSource();
      src.buffer = song.bufs[k]; src.loop = true;
      var g = ctx.createGain(); g.gain.value = 0.0001;
      src.connect(g); g.connect(musBus);
      try { src.start(); } catch (e) {}
      song.srcs[k] = src; song.gains[k] = g;
    });
    song.running = true;
    try { musBus.gain.setTargetAtTime(0.62, ctx.currentTime, 0.4); } catch (e) {}
    applyPhase();
  }

  function stopSongSources() {
    if (song.timer) { clearInterval(song.timer); song.timer = null; }
    Object.keys(song.srcs).forEach(function (k) {
      try { song.srcs[k].stop(); } catch (e) {}
    });
    song.srcs = {}; song.gains = {}; song.running = false;
  }

  function stopMusic() {
    stopLayers();
    stopSongSources();
  }

  /* ---------------------------------------------------------------- 对外 */
  var API = {
    unlock: unlock,
    sfx: function (name, arg) {
      if (muted || failed) return;
      if (!ctx) return;
      var fn = S[name];
      if (fn) { try { fn(arg); } catch (e) {} }
    },
    sizzle: function (v) { setWok(v > 0.05); if (v > 0.01) { if (!ctx) return; } sizzleLevel(v); },
    sizzleOff: sizzleOff,
    // 0=家里 1=骑车 0.8=炒菜
    setPhase: function (phase) {
      song.phase = phase;
      if (!ctx) return;
      applyPhase();
    },
    isMuted: function () { return muted; },
    // 自检：直接调单个音效并返回异常文本（sfx() 里的 try 会把错误吞掉）
    __call: function (n, a) {
      try {
        if (!ctx) init();
        if (!ctx) return 'no ctx';
        if (!S[n]) return 'no sfx ' + n;
        S[n](a);
        return 'ok';
      } catch (e) { return 'THROW ' + (e && e.message || e); }
    },
    amb: amb,
    // 自检用：证明音频引擎真的在跑（不是静默失败）
    debug: function () {
      return {
        ok: !!ctx, state: ctx ? ctx.state : 'none', failed: failed,
        music: song.running,
        layers: Object.keys(LAYERS).filter(function (k) { return !!LAYERS[k]; }),
        layerLv: (function () {
          var o = {};
          Object.keys(LAYERS).forEach(function (k) { if (LAYERS[k]) o[k] = +LAYERS[k].gain.gain.value.toFixed(3); });
          return o;
        })(), intensity: song.intensity,
        bufs: Object.keys(song.bufs).length, rendering: song.rendering, tempo: BPM[song.phase] || 0,
        musGain: musBus ? +musBus.gain.value.toFixed(2) : null,
        /* 每条已渲染循环的 RMS：>0.01 即证明里面真有声音，
           不是“bufs 有数字但全静音”的假通过 */
        rms: (function () {
          var o = {};
          Object.keys(song.bufs).forEach(function (k) {
            var d = song.bufs[k].getChannelData(0), s = 0, n = Math.min(d.length, 22050);
            for (var i = 0; i < n; i += 4) s += d[i] * d[i];
            o[k] = +Math.sqrt(s / Math.ceil(n / 4)).toFixed(3);
          });
          return o;
        })()
      };
    },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem(KEY, muted ? '0' : '1'); } catch (e) {}
      if (muted) {
        S.sizzleOffClick && null;
        ambOff();
        setWok(false);
        stopLayers();
        if (sizzleGain && ctx) { try { sizzleGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch (e) {} }
        if (musBus && ctx) { try { musBus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15); } catch (e) {} }
      } else {
        if (init() && ctx.state === 'suspended') ctx.resume();
        if (musBus && ctx) { try { musBus.gain.setTargetAtTime(0.5, ctx.currentTime, 0.5); } catch (e) {} }
        startMusic();
        if (ambMode && ambMode !== 'off') amb(ambMode);
      }
      return muted;
    },
    toggleMute: function () { return API.setMuted(!muted); },
    /* 调试/自测用：已解码的素材名、BGM 是否在放 */
    __smp: function () {
      var out = [];
      for (var k in smpBuf) if (smpBuf[k]) out.push(k);
      return { ready: out, hasData: !!smpData(), layers: Object.keys(LAYERS).filter(function (k) { return !!LAYERS[k]; }), wok: wokWanted };
    }
  };

  // 读档
  try { if (localStorage.getItem(KEY) === '0') muted = true; } catch (e) {}

  // 页面隐藏时别出声
  try {
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) { try { ctx.suspend(); } catch (e) {} }
      else { try { if (!muted) ctx.resume(); } catch (e) {} }
    }, { passive: true });
  } catch (e) {}

  global.SFX = API;
})(window);
