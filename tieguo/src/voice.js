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

  function data() { return global.VOICE_DATA || {}; }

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
  }

  function b64ToBytes(s) {
    var bin = global.atob(s), n = bin.length, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // 取（并缓存）某个片段的 AudioBuffer
  function buf(key) {
    if (V.bufs[key]) return V.bufs[key];
    var d = data()[key];
    if (!d) return null;
    var c = ac();
    if (!c) return null;
    var bytes = b64ToBytes(d.b64);
    var len = bytes.length >> 1;
    var ab = c.createBuffer(1, len, d.r || 8000);
    var ch = ab.getChannelData(0);
    // 小端 int16 → float32
    for (var i = 0; i < len; i++) {
      var lo = bytes[i * 2], hi = bytes[i * 2 + 1];
      var v = (hi << 8) | lo;
      if (v >= 0x8000) v -= 0x10000;
      ch[i] = v / 32768;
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
    var t = c.currentTime + (opt.delay || 0.02);
    var gap = opt.gap == null ? 0.06 : opt.gap;
    var played = 0;
    for (var i = 0; i < keys.length; i++) {
      var b = buf(keys[i]);
      if (!b) continue;
      var src = c.createBufferSource();
      src.buffer = b;
      var g = c.createGain();
      g.gain.value = V.vol * (opt.gain || 1);
      src.connect(g); g.connect(c.destination);
      src.start(t);
      t += b.duration + gap;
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

  /* 点单：老板，来一份 + 菜名 + 辣度 +（加料） */
  function order(dish, want) {
    if (!dish) return;
    var now = Date.now();
    if (now - V.lastAt < 900) return;    // 同一瞬间别抢话
    V.lastAt = now;
    var keys = ['hello'];
    if (data()[dish.id]) keys.push(dish.id);
    if (want) {
      keys.push(want.chili >= 2 ? 'chili2' : want.chili === 1 ? 'chili1' : 'chili0');
      if (want.extra === 'egg') keys.push('extraEgg');
      else if (want.extra === 'scallion') keys.push('extraScallion');
    }
    play(keys, { gap: 0.05 });
  }

  function say(key, opt) {
    if (!key) return;
    play([key], opt || {});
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
    unlock: unlock, order: order, say: say, stopAll: stopAll,
    setEnabled: setEnabled, setVolume: setVolume,
    enabled: function () { return V.enabled; },
    ready: function () { return !!ac(); },
    keys: function () { return Object.keys(data()); }
  };
})(window);
