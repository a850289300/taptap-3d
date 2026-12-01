/* src/art.js */
/* art.js — 低多边形美术库（全程序化，无外部资源）
- 设计口径：少色相、高饱和、明度分层；夜市要亮，靠灯 + 发光招牌 + 地面光池，不靠拉高曝光。
- 对外：Art.C / Art.TX / Art.M / Art.box ... / Art.person() / Art.stall() / Art.street() / Art.home() / Art.chaser() / Art.bikeRig()
 */
(function (global) {
  'use strict';
  var T = global.THREE;
  if (!T) return;

  var C = {
    woodA: 0xc07a34, woodB: 0x8f5324, woodC: 0xe0a05a, woodDeep: 0x6b4423,
    metal: 0xaab4bf, metalDark: 0x6f7a86, chrome: 0xe3eaf0,
    cream: 0xf7ecd7, paper: 0xfff4e2,
    red: 0xd8432a, redDark: 0x8d2415, orange: 0xef8b3c, gold: 0xf0b429,
    teal: 0x2f6473, blue: 0x35618f, green: 0x6aa84f, leaf: 0x5f9c56,
    asphalt: 0x5b6069, asphalt2: 0x4b5058, curb: 0xa39c92, walk: 0x8b857b, walk2: 0x7a746b,
    wallA: 0xe6d3b6, wallB: 0xd0b294, wallC: 0xc9a97f, brick: 0xb07a55,
    night: 0x35507d, nightDeep: 0x243a5c,
    skinA: 0xe8b98f, skinB: 0xd9a072, skinC: 0xc98a5e,
    hair: 0x2c2320, hair2: 0x1f1a17
  };

  /* ---------------------------------------------------------------- 程序化贴图 */
  function cv(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return { c: c, x: c.getContext('2d') };
  }

  /* ---------------------------------------------------------------
     店内插画：520×150，canvas 现画。
     低成本但要“像进了屋”：一面墙 + 灯光 + 该店独有的一排东西。
     --------------------------------------------------------------- */
  function shopArt(kind) {
    var W = 520, H = 150;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var c = cv.getContext('2d');
    var pal = {
      arcade: ['#241436', '#5a2a7a', '#ff5fa2', '#3ddcff'],
      supper: ['#2a1508', '#6b3410', '#ffb347', '#ffd88a'],
      bikeshop: ['#101a22', '#1f3946', '#7fd4ff', '#ffe08a'],
      market: ['#16210f', '#2f4a1c', '#9bdc58', '#ffe6a0'],
      bath: ['#161a20', '#33414c', '#cfe9ff', '#ffd9a8'],
      ktv: ['#1b0f2a', '#3f1f63', '#c46bff', '#ffd166']
    }[kind] || ['#1a1410', '#3a2a1c', '#ffd166', '#ffe9c4'];

    // 墙 + 地
    var gd = c.createLinearGradient(0, 0, 0, H);
    gd.addColorStop(0, pal[1]); gd.addColorStop(0.62, pal[0]); gd.addColorStop(1, '#0b0705');
    c.fillStyle = gd; c.fillRect(0, 0, W, H);

    // 顶灯（几个光斑）
    for (var i = 0; i < 4; i++) {
      var lx = 60 + i * 130;
      var g2 = c.createRadialGradient(lx, 8, 2, lx, 8, 70);
      g2.addColorStop(0, 'rgba(255,225,160,.55)');
      g2.addColorStop(1, 'rgba(255,225,160,0)');
      c.fillStyle = g2; c.fillRect(lx - 70, 0, 140, 110);
    }

    // 该店的一排东西
    if (kind === 'arcade') {
      for (var k = 0; k < 4; k++) {
        var x = 30 + k * 120, y = 52;
        c.fillStyle = 'rgba(10,6,14,.85)'; c.fillRect(x, y, 86, 84);
        c.strokeStyle = pal[2]; c.lineWidth = 2; c.strokeRect(x + 3, y + 3, 80, 78);
        c.fillStyle = pal[3]; c.fillRect(x + 12, y + 12, 62, 32);
        c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x + 12, y + 12, 62, 8);
        c.fillStyle = pal[2]; c.fillRect(x + 22, y + 56, 8, 8); c.fillRect(x + 42, y + 56, 8, 8);
      }
    } else if (kind === 'supper') {
      for (var m = 0; m < 3; m++) {
        var bx = 40 + m * 160, by = 46;
        c.fillStyle = 'rgba(60,32,12,.9)'; c.fillRect(bx, by + 30, 120, 56);
        c.fillStyle = pal[2]; c.beginPath(); c.ellipse(bx + 60, by + 30, 58, 12, 0, 0, 7); c.fill();
        c.fillStyle = 'rgba(255,255,255,.28)';
        for (var s = 0; s < 4; s++) { c.beginPath(); c.ellipse(bx + 30 + s * 24, by + 6 - s * 4, 12, 20 + s * 6, 0, 0, 7); c.fill(); }
        c.fillStyle = '#ffcf6b'; c.fillRect(bx + 8, by + 66, 104, 6);
      }
    } else if (kind === 'bikeshop') {
      for (var b2 = 0; b2 < 3; b2++) {
        var fx = 46 + b2 * 160;
        c.strokeStyle = pal[2]; c.lineWidth = 4;
        c.beginPath(); c.arc(fx, 106, 20, 0, 7); c.stroke();
        c.beginPath(); c.arc(fx + 76, 106, 20, 0, 7); c.stroke();
        c.strokeStyle = pal[3]; c.lineWidth = 3;
        c.beginPath(); c.moveTo(fx, 106); c.lineTo(fx + 38, 70); c.lineTo(fx + 76, 106); c.stroke();
        c.fillStyle = 'rgba(255,225,160,.5)'; c.fillRect(fx + 30, 56, 40, 10);
      }
    } else if (kind === 'market') {
      for (var r = 0; r < 2; r++) {
        for (var q = 0; q < 5; q++) {
          var cx2 = 40 + q * 96 + (r ? 30 : 0), cy2 = 60 + r * 44;
          c.fillStyle = q % 2 ? pal[2] : pal[3];
          c.beginPath(); c.ellipse(cx2, cy2, 26, 16, 0, 0, 7); c.fill();
          c.fillStyle = 'rgba(0,0,0,.25)';
          c.beginPath(); c.ellipse(cx2, cy2 + 12, 26, 6, 0, 0, 7); c.fill();
        }
      }
    } else if (kind === 'bath') {
      for (var t = 0; t < 3; t++) {
        var tx = 70 + t * 150;
        c.fillStyle = 'rgba(90,60,36,.85)';
        c.beginPath(); c.ellipse(tx, 112, 44, 14, 0, 0, 7); c.fill();
        c.fillRect(tx - 44, 96, 88, 16);
        c.fillStyle = 'rgba(230,245,255,.28)';
        for (var w = 0; w < 3; w++) {
          c.beginPath(); c.ellipse(tx - 20 + w * 20, 70 - w * 10, 20, 26, 0, 0, 7); c.fill();
        }
      }
    } else if (kind === 'ktv') {
      for (var n = 0; n < 3; n++) {
        var kx = 80 + n * 150;
        c.strokeStyle = pal[2]; c.lineWidth = 3;
        c.beginPath(); c.moveTo(kx, 108); c.lineTo(kx, 92); c.stroke();
        c.fillStyle = pal[3]; c.beginPath(); c.arc(kx, 82, 11, 0, 7); c.fill();
        c.fillStyle = 'rgba(255,209,102,.35)';
        c.beginPath(); c.arc(kx, 82, 26, 0, 7); c.fill();
      }
    }

    // 前景压暗，让上面的字能读
    var fg = c.createLinearGradient(0, H - 46, 0, H);
    fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = fg; c.fillRect(0, H - 46, W, 46);
    return cv.toDataURL('image/jpeg', 0.82);
  }

  function shopArtFor(kind) { return shopArt(kind); }

  var NEED_SRGB_CONVERT = !(T.ColorManagement && T.ColorManagement.enabled);
  function setSRGB(t) {
    if ('SRGBColorSpace' in T) t.colorSpace = T.SRGBColorSpace;
    else if (T.sRGBEncoding) t.encoding = T.sRGBEncoding;
    return t;
  }
  function tex(canvas, rx, ry) {
    var t = new T.CanvasTexture(canvas);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (rx || ry) t.repeat.set(rx || 1, ry || 1);
    setSRGB(t);
    t.anisotropy = 4;
    return t;
  }

  var TX = {};
  var __txT0 = (typeof performance !== 'undefined' ? performance.now() : 0);

  (function () {
    // 柏油：颗粒 + 修补块 + 油渍 + 裂缝（边角不画硬边，平铺重复才不露缝）
    var r = cv(256, 256);
    r.x.fillStyle = '#3f444d'; r.x.fillRect(0, 0, 256, 256);
    // 细颗粒（大中小三层，远看才有“路面”的颗粒感而不是一块纯色）
    for (var i = 0; i < 5200; i++) {
      var v = 46 + Math.random() * 40;
      r.x.fillStyle = 'rgba(' + (v | 0) + ',' + ((v + 4) | 0) + ',' + ((v + 11) | 0) + ',' + (0.04 + Math.random() * 0.15) + ')';
      r.x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.4, 1 + Math.random() * 2.4);
    }
    for (var i2 = 0; i2 < 260; i2++) {   // 石子高光
      r.x.fillStyle = 'rgba(' + (120 + Math.random() * 50 | 0) + ',' + (120 + Math.random() * 46 | 0) + ',' + (126 + Math.random() * 40 | 0) + ',' + (0.10 + Math.random() * 0.16) + ')';
      r.x.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
    }
    // 沥青修补块：软边深色不规则斑（离四边留 18px，不跨边界）
    for (var pt = 0; pt < 3; pt++) {
      var cx = 40 + Math.random() * 176, cy = 40 + Math.random() * 176;
      var rad = 18 + Math.random() * 26;
      var pg = r.x.createRadialGradient(cx, cy, rad * 0.25, cx, cy, rad);
      pg.addColorStop(0, 'rgba(26,28,34,.55)');
      pg.addColorStop(0.75, 'rgba(30,32,38,.34)');
      pg.addColorStop(1, 'rgba(30,32,38,0)');
      r.x.fillStyle = pg;
      r.x.beginPath();
      for (var sa = 0; sa < 9; sa++) {
        var an = sa / 9 * Math.PI * 2;
        var rr = rad * (0.72 + Math.random() * 0.36);
        var px = cx + Math.cos(an) * rr, py = cy + Math.sin(an) * rr;
        if (sa === 0) r.x.moveTo(px, py); else r.x.lineTo(px, py);
      }
      r.x.closePath(); r.x.fill();
    }
    // 油渍：夜宵街的地面不可能干净（软边、低透，重复时看不出周期）
    for (var ol = 0; ol < 7; ol++) {
      var ox = 20 + Math.random() * 216, oy = 20 + Math.random() * 216, orr = 8 + Math.random() * 22;
      var og = r.x.createRadialGradient(ox, oy, 0, ox, oy, orr);
      og.addColorStop(0, 'rgba(14,12,10,.30)');
      og.addColorStop(0.6, 'rgba(18,15,12,.16)');
      og.addColorStop(1, 'rgba(18,15,12,0)');
      r.x.fillStyle = og;
      r.x.beginPath(); r.x.arc(ox, oy, orr, 0, 7); r.x.fill();
    }
    // 裂缝：主裂 + 两条细裂
    r.x.strokeStyle = 'rgba(38,40,46,.42)'; r.x.lineWidth = 1.4;
    for (var k = 0; k < 5; k++) {
      r.x.beginPath();
      var x = Math.random() * 256, y = Math.random() * 256;
      r.x.moveTo(x, y);
      for (var s = 0; s < 5; s++) { x += (Math.random() - .5) * 46; y += (Math.random() - .5) * 46; r.x.lineTo(x, y); }
      r.x.stroke();
    }
    r.x.strokeStyle = 'rgba(46,48,54,.26)'; r.x.lineWidth = 0.7;
    for (var k2 = 0; k2 < 7; k2++) {
      r.x.beginPath();
      var x2 = Math.random() * 256, y2 = Math.random() * 256;
      r.x.moveTo(x2, y2);
      for (var s2 = 0; s2 < 4; s2++) { x2 += (Math.random() - .5) * 26; y2 += (Math.random() - .5) * 26; r.x.lineTo(x2, y2); }
      r.x.stroke();
    }
    TX.road = tex(r.c, 3, 26);

    // 灰泥墙面：大颗粒噪点 + 长年水渍，低多边形墙面靠它才不像纸板
    var pw = cv(256, 256);
    pw.x.fillStyle = '#efe4d0'; pw.x.fillRect(0, 0, 256, 256);
    for (var p1 = 0; p1 < 5200; p1++) {
      var vv = 200 + Math.random() * 46;
      pw.x.fillStyle = 'rgba(' + (vv | 0) + ',' + ((vv - 6) | 0) + ',' + ((vv - 18) | 0) + ',' + (0.05 + Math.random() * 0.14) + ')';
      pw.x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    for (var p2 = 0; p2 < 16; p2++) {
      var gx = Math.random() * 256, gy = Math.random() * 100;
      var gr = pw.x.createLinearGradient(gx, gy, gx, gy + 40 + Math.random() * 90);
      gr.addColorStop(0, 'rgba(120,104,80,.16)');
      gr.addColorStop(1, 'rgba(120,104,80,0)');
      pw.x.fillStyle = gr;
      pw.x.fillRect(gx, gy, 2 + Math.random() * 5, 60 + Math.random() * 100);
    }
    TX.plaster = tex(pw.c, 1, 1);
    // 灰泥细裂纹（画在墙面贴图上，不增加任何 draw call）
    pw.x.strokeStyle = 'rgba(140,124,98,.22)'; pw.x.lineWidth = 0.8;
    for (var ck = 0; ck < 5; ck++) {
      pw.x.beginPath();
      var cx2 = Math.random() * 256, cy2 = Math.random() * 256;
      pw.x.moveTo(cx2, cy2);
      for (var cs = 0; cs < 5; cs++) { cx2 += (Math.random() - .5) * 20; cy2 += Math.random() * 20; pw.x.lineTo(cx2, cy2); }
      pw.x.stroke();
    }

    // 砖墙（旧砖 + 砂浆缝 + 顶亮底暗的倒角 + 缝里苔晖/水渍）
    var bk = cv(256, 256);
    bk.x.fillStyle = '#8d7a68'; bk.x.fillRect(0, 0, 256, 256);
    var bw = 64, bh = 26;
    for (var ry = 0; ry < 256 / bh; ry++) {
      var off = (ry % 2) * (bw / 2);
      for (var rx = -1; rx < 256 / bw + 1; rx++) {
        var bx = rx * bw + off + 2, by = ry * bh + 2, bwd = bw - 4, bht = bh - 4;
        var bb = 118 + Math.random() * 46;
        bk.x.fillStyle = 'rgb(' + (bb | 0) + ',' + ((bb * 0.78) | 0) + ',' + ((bb * 0.66) | 0) + ')';
        bk.x.fillRect(bx, by, bwd, bht);
        // 倒角：上亮下暗，砖才有厚度
        bk.x.fillStyle = 'rgba(255,240,220,.16)'; bk.x.fillRect(bx, by, bwd, 1.6);
        bk.x.fillStyle = 'rgba(40,26,18,.20)'; bk.x.fillRect(bx, by + bht - 2, bwd, 2);
        // 随机缺角（掉渣的旧砖）
        if (Math.random() < 0.16) {
          bk.x.fillStyle = 'rgba(52,38,28,.5)';
          bk.x.fillRect(bx + bwd - 6, by + bht - 6, 5, 5);
        }
      }
    }
    for (var bn = 0; bn < 1400; bn++) {
      bk.x.fillStyle = 'rgba(60,46,36,' + (0.03 + Math.random() * 0.09) + ')';
      bk.x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    // 水渍：从砖缝往下晕开的一小段
    for (var ws = 0; ws < 10; ws++) {
      var wx = Math.random() * 250, wy = Math.random() * 200;
      var wg = bk.x.createLinearGradient(wx, wy, wx, wy + 30 + Math.random() * 40);
      wg.addColorStop(0, 'rgba(64,58,44,.22)');
      wg.addColorStop(1, 'rgba(64,58,44,0)');
      bk.x.fillStyle = wg;
      bk.x.fillRect(wx, wy, 3 + Math.random() * 10, 30 + Math.random() * 40);
    }
    TX.brick = tex(bk.c, 1, 1);

    // 卷帘门：横向波纹 + 锈下摆 + 地缝 + 螺栓 + 贴的小广告（256²，成本多 0 字节）
    var sh = cv(256, 256);
    sh.x.fillStyle = '#9aa0a6'; sh.x.fillRect(0, 0, 256, 256);
    for (var sy = 0; sy < 256; sy += 16) {
      var sg = sh.x.createLinearGradient(0, sy, 0, sy + 16);
      sg.addColorStop(0, 'rgba(255,255,255,.28)');
      sg.addColorStop(0.45, 'rgba(0,0,0,.18)');
      sg.addColorStop(1, 'rgba(255,255,255,.08)');
      sh.x.fillStyle = sg; sh.x.fillRect(0, sy, 256, 16);
    }
    // 竖向锈迹（从波纹凹槽往下流）
    for (var ru = 0; ru < 54; ru++) {
      var rx2 = Math.random() * 256;
      sh.x.fillStyle = 'rgba(150,96,52,' + (0.05 + Math.random() * 0.15) + ')';
      sh.x.fillRect(rx2, Math.random() * 256, 1 + Math.random() * 3, 8 + Math.random() * 60);
    }
    // 锈下摆：门底一道沉重的褐色渐变
    var rg = sh.x.createLinearGradient(0, 200, 0, 256);
    rg.addColorStop(0, 'rgba(126,78,42,0)');
    rg.addColorStop(1, 'rgba(126,78,42,.42)');
    sh.x.fillStyle = rg; sh.x.fillRect(0, 200, 256, 56);
    // 门底缝（阴影）
    sh.x.fillStyle = 'rgba(24,24,28,.55)'; sh.x.fillRect(0, 252, 256, 4);
    // 螺栓一排
    for (var bo = 0; bo < 4; bo++) {
      sh.x.fillStyle = 'rgba(60,62,70,.5)';
      sh.x.beginPath(); sh.x.arc(24 + bo * 66, 26, 2.4, 0, 7); sh.x.fill();
    }
    // 撕了一半的小广告
    for (var ad = 0; ad < 3; ad++) {
      var ax = 40 + Math.random() * 170, ay = 70 + Math.random() * 120;
      var aw = 22 + Math.random() * 26, ah = 16 + Math.random() * 20;
      sh.x.fillStyle = 'rgba(246,238,220,' + (0.5 + Math.random() * 0.3) + ')';
      sh.x.fillRect(ax, ay, aw, ah);
      sh.x.fillStyle = 'rgba(120,90,70,.5)';
      for (var ln = 0; ln < 3; ln++) sh.x.fillRect(ax + 3, ay + 4 + ln * 5, aw - 6 - Math.random() * 6, 1.6);
    }
    TX.shutter = tex(sh.c, 1, 1);

    // 人行道石板（256²：缝 + 单块色差 + 磨损 + 口香糖点 + 湿痕）
    var pv = cv(256, 256);
    pv.x.fillStyle = '#a9a49a'; pv.x.fillRect(0, 0, 256, 256);
    for (var pa = 0; pa < 2; pa++) for (var pb = 0; pb < 2; pb++) {
      var gpv = 152 + Math.random() * 24;
      pv.x.fillStyle = 'rgb(' + (gpv | 0) + ',' + ((gpv - 4) | 0) + ',' + ((gpv - 15) | 0) + ')';
      pv.x.fillRect(pa * 128 + 3, pb * 128 + 3, 122, 122);
      // 石板自身的倒角与斜光
      var lg = pv.x.createLinearGradient(pa * 128, pb * 128, pa * 128 + 128, pb * 128 + 128);
      lg.addColorStop(0, 'rgba(255,252,244,.14)');
      lg.addColorStop(1, 'rgba(40,36,30,.12)');
      pv.x.fillStyle = lg;
      pv.x.fillRect(pa * 128 + 3, pb * 128 + 3, 122, 122);
    }
    pv.x.strokeStyle = 'rgba(70,66,58,.55)'; pv.x.lineWidth = 3;
    pv.x.strokeRect(0, 0, 256, 256);
    pv.x.beginPath(); pv.x.moveTo(128, 0); pv.x.lineTo(128, 256); pv.x.moveTo(0, 128); pv.x.lineTo(256, 128); pv.x.stroke();
    for (var pn = 0; pn < 2600; pn++) {
      pv.x.fillStyle = 'rgba(60,56,50,' + (0.03 + Math.random() * 0.09) + ')';
      pv.x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    // 口香糖/污点：深色小团
    for (var gm = 0; gm < 26; gm++) {
      pv.x.fillStyle = 'rgba(48,44,40,' + (0.24 + Math.random() * 0.3) + ')';
      pv.x.beginPath(); pv.x.arc(Math.random() * 256, Math.random() * 256, 1.4 + Math.random() * 2.6, 0, 7); pv.x.fill();
    }
    // 湿痕：软边暗斑（夜市地面常年黏）
    for (var wt = 0; wt < 5; wt++) {
      var wx2 = 30 + Math.random() * 196, wy2 = 30 + Math.random() * 196, wr = 14 + Math.random() * 26;
      var wgd = pv.x.createRadialGradient(wx2, wy2, 0, wx2, wy2, wr);
      wgd.addColorStop(0, 'rgba(58,54,48,.22)');
      wgd.addColorStop(1, 'rgba(58,54,48,0)');
      pv.x.fillStyle = wgd; pv.x.beginPath(); pv.x.arc(wx2, wy2, wr, 0, 7); pv.x.fill();
    }
    TX.pave = tex(pv.c, 1, 1);


    // 木纹：256² + 年轮 + 结节 + 钉子 + 磨白的边（柜台就在镜头前，一笔都不能含糊）
    var w = cv(256, 256);
    var wbase = w.x.createLinearGradient(0, 0, 256, 256);
    wbase.addColorStop(0, '#b9752d');
    wbase.addColorStop(0.5, '#ad6a26');
    wbase.addColorStop(1, '#b97a34');
    w.x.fillStyle = wbase; w.x.fillRect(0, 0, 256, 256);
    for (var j = 0; j < 16; j++) {
      var dark = Math.random() < 0.72;
      w.x.strokeStyle = dark
        ? 'rgba(' + (66 + Math.random() * 34) + ',' + (34 + Math.random() * 22) + ',10,' + (0.12 + Math.random() * 0.26) + ')'
        : 'rgba(' + (214 + Math.random() * 34) + ',' + (160 + Math.random() * 30) + ',96,' + (0.06 + Math.random() * 0.14) + ')';
      w.x.lineWidth = 1.6 + Math.random() * 3.4;
      w.x.beginPath();
      var yy = Math.random() * 256;
      w.x.moveTo(0, yy);
      w.x.bezierCurveTo(84, yy + (Math.random() - .5) * 14, 172, yy + (Math.random() - .5) * 14, 256, yy + (Math.random() - .5) * 8);
      w.x.stroke();
    }
    // 木结：几圈同心椭圆
    for (var kn = 0; kn < 3; kn++) {
      var kx = 30 + Math.random() * 196, ky = 30 + Math.random() * 196;
      for (var kc = 0; kc < 4; kc++) {
        w.x.strokeStyle = 'rgba(74,38,12,' + (0.28 - kc * 0.06) + ')';
        w.x.lineWidth = 1.1;
        w.x.beginPath(); w.x.ellipse(kx, ky, 5 + kc * 3.4, 2.6 + kc * 2.2, 0.2, 0, 7); w.x.stroke();
      }
      w.x.fillStyle = 'rgba(70,34,10,.5)';
      w.x.beginPath(); w.x.ellipse(kx, ky, 3.2, 1.8, 0.2, 0, 7); w.x.fill();
    }
    // 钉子
    for (var nl = 0; nl < 6; nl++) {
      w.x.fillStyle = 'rgba(60,60,64,.55)';
      w.x.beginPath(); w.x.arc(Math.random() * 256, Math.random() * 256, 1.6, 0, 7); w.x.fill();
    }
    // 磨损高光（被手臂蹭亮的那一片）
    for (var hn = 0; hn < 4; hn++) {
      var hx = Math.random() * 256, hy = Math.random() * 256, hr = 18 + Math.random() * 40;
      var hg = w.x.createRadialGradient(hx, hy, 0, hx, hy, hr);
      hg.addColorStop(0, 'rgba(255,226,170,.16)');
      hg.addColorStop(1, 'rgba(255,226,170,0)');
      w.x.fillStyle = hg; w.x.beginPath(); w.x.arc(hx, hy, hr, 0, 7); w.x.fill();
    }
    TX.wood = tex(w.c, 1, 1);

    // 雨棚条纹
    var st = cv(64, 64);
    st.x.fillStyle = '#f7ecd7'; st.x.fillRect(0, 0, 64, 64);
    st.x.fillStyle = '#d8432a'; st.x.fillRect(0, 0, 32, 64);
    TX.stripe = tex(st.c, 3, 1);

    // 光斑（软）
    function blob(size, inner) {
      var b = cv(size, size);
      var g = b.x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, 'rgba(255,255,255,' + inner + ')');
      g.addColorStop(0.45, 'rgba(255,255,255,' + inner * 0.5 + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      b.x.fillStyle = g; b.x.fillRect(0, 0, size, size);
      return tex(b.c);
    }
    TX.blobSoft = blob(128, 0.55);
    TX.blob = blob(128, 0.9);

    // 烟雾团（一点纹理起伏，不然蒸汽像纯白圆）
    var sm = cv(128, 128);
    var g2 = sm.x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g2.addColorStop(0, 'rgba(255,255,255,.95)');
    g2.addColorStop(0.5, 'rgba(255,255,255,.42)');
    g2.addColorStop(1, 'rgba(255,255,255,0)');
    sm.x.fillStyle = g2; sm.x.beginPath(); sm.x.arc(64, 64, 62, 0, 7); sm.x.fill();
    for (var q = 0; q < 26; q++) {
      sm.x.fillStyle = 'rgba(255,255,255,' + (0.03 + Math.random() * 0.05) + ')';
      sm.x.beginPath(); sm.x.arc(30 + Math.random() * 70, 30 + Math.random() * 70, 8 + Math.random() * 22, 0, 7); sm.x.fill();
    }
    TX.smoke = tex(sm.c);

    // 瓷砖（墙裙）
    var tl = cv(128, 128);
    tl.x.fillStyle = '#e9e2d4'; tl.x.fillRect(0, 0, 128, 128);
    for (var a = 0; a < 4; a++) for (var b2 = 0; b2 < 4; b2++) {
      tl.x.fillStyle = (a + b2) % 2 ? '#f4eee2' : '#e6ddcd';
      tl.x.fillRect(a * 32 + 1, b2 * 32 + 1, 30, 30);
    }
    TX.tile = tex(tl.c, 2, 2);
  global.__TXGEN = (typeof performance !== 'undefined' ? performance.now() - __txT0 : 0);
  })();

  var signCache = {};
  // 招牌：文字贴图（自发光，夜市最出彩的一层）
  function signTex(text, opt) {
    opt = opt || {};
    var key = text + '|' + (opt.bg || '') + (opt.fg || '') + (opt.size || '') + '|' + (opt.res || 2) + (opt.flip ? '|f' : '');
    if (signCache[key]) return signCache[key];
    // 贴图分辨率跟着牌子尺寸走：原来统一 256 宽，3m 的牌子近看就糊成马赛克
    var sc = opt.res || 2;
    var W = 256 * sc, H = 96 * sc;
    var o = cv(W, H);
    o.x.fillStyle = opt.bg || '#1b1b22';
    o.x.fillRect(0, 0, W, H);
    if (opt.border !== false) {
      o.x.strokeStyle = opt.borderColor || 'rgba(255,220,160,.85)';
      o.x.lineWidth = 6 * sc;
      o.x.strokeRect(5 * sc, 5 * sc, W - 10 * sc, H - 10 * sc);
    }
    o.x.font = 'bold ' + ((opt.size || 58) * sc) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    o.x.textAlign = 'center';
    o.x.textBaseline = 'middle';
    o.x.shadowColor = opt.glow || 'rgba(255,180,90,.95)';
    o.x.shadowBlur = 18 * sc;
    o.x.fillStyle = opt.fg || '#ffe6a8';
    o.x.fillText(text, W / 2, H / 2 + 3 * sc);
    o.x.shadowBlur = 0;
    o.x.fillText(text, W / 2, H / 2 + 3 * sc);
    var t = tex(o.c);
    t.anisotropy = 8;
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    // 背面那一份是绕 Y 轴转 180° 的，转过去文字会左右镜像；
    // 把贴图自己再镜像一次，两边就都读得正
    if (opt.flip) { t.wrapS = T.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
    signCache[key] = t;
    return t;
  }

  /* ---------------------------------------------------------------- 材质 */
  function mat(o) {
    var m = new T.MeshStandardMaterial(o);
    if (NEED_SRGB_CONVERT) {
      if (m.color) m.color.convertSRGBToLinear();
      if (m.emissive) m.emissive.convertSRGBToLinear();
    }
    return m;
  }
  function basic(o) {
    var m = new T.MeshBasicMaterial(o);
    if (NEED_SRGB_CONVERT && m.color) m.color.convertSRGBToLinear();
    return m;
  }
  function flat(color, rough, extra) {
    var o = { color: color, roughness: rough == null ? 0.82 : rough, flatShading: true };
    if (extra) for (var k in extra) o[k] = extra[k];
    return mat(o);
  }

  var M = {
    wood: mat({ map: TX.wood, color: 0xd6c7b2, roughness: 0.84 }),
    wood2: mat({ map: TX.wood, color: 0xb98c5e, roughness: 0.8 }),
    woodDeep: mat({ color: C.woodDeep, roughness: 0.85, flatShading: true }),
    road: mat({ map: TX.road, color: 0x9aa6b4, roughness: 0.44, metalness: 0.22 }),
    curb: mat({ color: C.curb, roughness: 0.88, flatShading: true }),
    plaster: mat({ map: TX.plaster, color: 0xd8c9ac, roughness: 0.94 }),
    plaster2: mat({ map: TX.plaster, color: 0xc7b191, roughness: 0.94 }),
    plaster3: mat({ map: TX.plaster, color: 0xbfc6c1, roughness: 0.94 }),
    brickT: mat({ map: TX.brick, color: 0xe0c3a6, roughness: 0.92 }),
    shutterT: mat({ map: TX.shutter, color: 0xc3c8cd, roughness: 0.72, metalness: 0.28 }),
    pave: mat({ map: TX.pave, color: 0xbdb8ad, roughness: 0.92 }),
    walk: mat({ map: TX.tile, color: 0x9a948b, roughness: 0.9 }),
    stripe: mat({ map: TX.stripe, roughness: 0.86 }),
    metal: mat({ map: null, color: C.chrome, roughness: 0.34, metalness: 0.55 }),
    metalDark: mat({ color: C.metalDark, roughness: 0.6, metalness: 0.3 }),
    iron: mat({ color: 0x4a4f57, roughness: 0.7, metalness: 0.25, flatShading: true }),
    cream: flat(C.cream, 0.62),
    paper: flat(C.paper, 0.9),
    red: flat(C.red, 0.66),
    redDark: flat(C.redDark, 0.7),
    orange: flat(C.orange, 0.6),
    gold: mat({ color: C.gold, roughness: 0.35, metalness: 0.5 }),
    teal: flat(C.teal, 0.72),
    blue: flat(C.blue, 0.72),
    green: flat(C.green, 0.74),
    leaf: flat(C.leaf, 0.8),
    dark: flat(0x3b3530, 0.8),
    black: flat(0x24211f, 0.85),
    skinA: mat({ color: C.skinA, roughness: 0.78, flatShading: false }),
    skinB: mat({ color: C.skinB, roughness: 0.78, flatShading: false }),
    skinC: mat({ color: C.skinC, roughness: 0.78, flatShading: false }),
    hair: flat(C.hair, 0.86),
    fire: basic({ color: 0xff8a2a }),
    fireCore: basic({ color: 0xffd77a }),
    bulb: basic({ color: 0xfff0c8 }),
    neonWarm: basic({ color: 0xffd9a0 }),
    glass: mat({ color: 0x9fd0e8, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.42 }),
    rice: flat(0xefdfb6, 0.85),
    noodle: flat(0xe0b070, 0.8),
    squid: flat(0xd6604f, 0.7),
    veg: flat(0x6fb04f, 0.75),
    meat: flat(0xa85a2c, 0.7),
    chili: flat(0xcf3a22, 0.62),
    water: mat({ color: 0x8fc9d8, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.7 })
  };

  // 每张贴图在世界上占多少米一格：box()/plane() 会按尺寸重算 UV。
  // 之前所有带贴图的方块都是整面 0~1，128m 长的人行道把石板拉成了 64m 一块。
  var TILE = {
    brickT: 1.15, plaster: 2.8, plaster2: 2.8, plaster3: 2.8,
    pave: 1.6, shutterT: 2.6, wood: 2.8, wood2: 2.8, stripe: 1.5, walk: 0.9
  };
  Object.keys(TILE).forEach(function (k) {
    if (M[k] && M[k].userData) M[k].userData.tile = TILE[k];
  });
  // 立面贴图：抹灰墙 + 污渍 + 砖补丁 + 水痕 + 海报 + 落水管 + 电表箱
  // 程序化生成，零外部图片，每栋楼随机取一张，消除"纯色方块楼"
  function facadeCanvas(seed) {
    var rnd = (function (a) { return function () { a = (a * 9301 + 49297) % 233280; return a / 233280; }; })(seed * 7919 + 13);
    var W = 256, H = 384;
    var o = cv(W, H), x = o.x;
    var pal = [
      ["#d9c9ac", "#c2ad88"], ["#cdbda0", "#b39d78"], ["#c6c2b6", "#a8a294"],
      ["#b9a58c", "#9c876c"], ["#d3c3b4", "#b8a292"], ["#c9c0ad", "#aca189"]
    ][seed % 6];
    x.fillStyle = pal[0]; x.fillRect(0, 0, W, H);
    // 竖向渐变：越靠下越脏越暗（雨水冲刷）
    var gr = x.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, "rgba(255,255,255,.05)");
    gr.addColorStop(0.55, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(60,40,20,.22)");
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    // 细颗粒
    for (var i = 0; i < 1800; i++) {
      var v = rnd();
      x.fillStyle = v > 0.5 ? "rgba(255,255,255,.05)" : "rgba(40,28,16,.05)";
      x.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    // 大块污渍
    for (var b = 0; b < 9; b++) {
      var bx = rnd() * W, by = rnd() * H, br = 14 + rnd() * 46;
      var rg = x.createRadialGradient(bx, by, 2, bx, by, br);
      rg.addColorStop(0, "rgba(96,72,44,.16)");
      rg.addColorStop(1, "rgba(96,72,44,0)");
      x.fillStyle = rg; x.beginPath(); x.arc(bx, by, br, 0, 6.284); x.fill();
    }
    // 砖补丁（一片一块，露出砖缝）
    if (rnd() < 0.7) {
      var px = rnd() * (W - 90), py = rnd() * (H - 120), pw = 54 + rnd() * 70, ph = 40 + rnd() * 80;
      x.fillStyle = "rgba(176,120,92,.5)"; x.fillRect(px, py, pw, ph);
      x.strokeStyle = "rgba(90,56,40,.42)"; x.lineWidth = 1;
      for (var ry = py; ry < py + ph; ry += 9) { x.beginPath(); x.moveTo(px, ry); x.lineTo(px + pw, ry); x.stroke(); }
      for (var rr = 0; rr < ph / 9; rr++) {
        var off = (rr % 2) * 11;
        for (var rx = px + off; rx < px + pw; rx += 22) {
          x.beginPath(); x.moveTo(rx, py + rr * 9); x.lineTo(rx, py + rr * 9 + 9); x.stroke();
        }
      }
    }
    // 假如是砖墙这一类，就整体补一层砖缝
    if (seed % 6 === 3) {
      x.strokeStyle = "rgba(88,56,40,.24)"; x.lineWidth = 1.2;
      for (var yy = 0; yy < H; yy += 12) {
        x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke();
        for (var xx = (yy / 12) % 2 ? 14 : 0; xx < W; xx += 28) {
          x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx, yy + 12); x.stroke();
        }
      }
    }
    // 楼层分隔线
    [0.34, 0.67].forEach(function (f) {
      x.fillStyle = "rgba(255,255,255,.10)"; x.fillRect(0, H * f, W, 3);
      x.fillStyle = "rgba(40,26,14,.14)"; x.fillRect(0, H * f + 3, W, 3);
    });
    // 雨水下流的水痕
    for (var w2 = 0; w2 < 7; w2++) {
      var sx2 = rnd() * W, sw = 2 + rnd() * 6, sy2 = rnd() * 60, sh = 80 + rnd() * 240;
      var lg = x.createLinearGradient(0, sy2, 0, sy2 + sh);
      lg.addColorStop(0, "rgba(58,44,28,.16)");
      lg.addColorStop(1, "rgba(58,44,28,0)");
      x.fillStyle = lg; x.fillRect(sx2, sy2, sw, sh);
    }
    // 小广告 / 海报
    var POSTERS = ["招工", "租房", "开锁", "特价", "夜宵", "搬家"];
    for (var p2 = 0; p2 < 3; p2++) {
      if (rnd() < 0.35) continue;
      var w3 = 26 + rnd() * 34, h3 = 34 + rnd() * 42;
      var px2 = rnd() * (W - w3 - 8) + 4, py2 = 40 + rnd() * (H - h3 - 90);
      x.save(); x.translate(px2, py2); x.rotate((rnd() - 0.5) * 0.12);
      x.fillStyle = rnd() < 0.5 ? "rgba(246,238,218,.92)" : "rgba(232,120,92,.88)";
      x.fillRect(0, 0, w3, h3);
      x.fillStyle = "rgba(48,32,20,.72)";
      x.font = "bold " + Math.round(w3 / 2.4) + "px sans-serif";
      x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(POSTERS[(rnd() * POSTERS.length) | 0], w3 / 2, h3 * 0.36);
      x.fillRect(w3 * 0.18, h3 * 0.58, w3 * 0.64, 2);
      x.fillRect(w3 * 0.24, h3 * 0.7, w3 * 0.5, 2);
      x.restore();
    }
    // 落水管
    if (rnd() < 0.65) {
      var dx = rnd() < 0.5 ? 6 + rnd() * 10 : W - 10 - rnd() * 10;
      x.fillStyle = "rgba(120,116,110,.85)"; x.fillRect(dx, 0, 5, H);
      x.fillStyle = "rgba(255,255,255,.22)"; x.fillRect(dx, 0, 1.5, H);
      for (var cy2 = 30; cy2 < H; cy2 += 52) { x.fillStyle = "rgba(70,66,60,.7)"; x.fillRect(dx - 2, cy2, 9, 3); }
    }
    // 电表箱 / 空调支架
    if (rnd() < 0.6) {
      var mx = 30 + rnd() * (W - 90), my = 60 + rnd() * 120;
      x.fillStyle = "rgba(178,178,172,.92)"; x.fillRect(mx, my, 26, 32);
      x.strokeStyle = "rgba(70,70,66,.6)"; x.lineWidth = 1.5; x.strokeRect(mx + 0.5, my + 0.5, 25, 31);
      x.fillStyle = "rgba(60,60,58,.55)"; x.fillRect(mx + 4, my + 6, 18, 3); x.fillRect(mx + 4, my + 14, 18, 3);
    }
    return o.c;
  }
  var facadeMats = (function () {
    var arr = [];
    for (var i = 0; i < 6; i++) arr.push(mat({ map: tex(facadeCanvas(i)), color: 0xffffff, roughness: 0.94 }));
    return arr;
  })();
  var wallMats = facadeMats.concat([M.plaster3, M.brickT, flat(C.wallA, 0.9)]);

  /* 窗玻璃调色盘：固定几份材质，避免每扇窗一个新材质把合批拆碎 */
  var WIN_MATS = (function () {
    var litT = ['#ffd79a', '#ffc97a', '#ffe6bb'];
    var dimT = ['#3a4352', '#4a4a55', '#2f3844'];
    var out = [], outDim = [];
    litT.forEach(function (c) { out.push(basic({ color: new T.Color(c) })); });
    dimT.forEach(function (c) { outDim.push(basic({ color: new T.Color(c) })); });
    return { lit: out, dim: outDim };
  })();

  /* 楼上窗户阵列：整面楼只靠它才能不像一块蛋糕 */
  function windowGrid(g, w, h, d, ryFace) {
    var y0 = 4.0, yStep = 2.35, cols = Math.max(2, Math.round(w / 1.9));
    var rows = Math.max(1, Math.floor((h - y0 - 0.9) / yStep) + 1);
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (Math.random() < 0.16) continue;
        var lit = Math.random() < 0.55;
        var mm = lit ? WIN_MATS.lit[(Math.random() * 3) | 0] : WIN_MATS.dim[(Math.random() * 3) | 0];
        var win = plane(1.02, 1.28, mm);
        win.rotation.y = ryFace;
        win.position.set(-d / 2 - 0.035, y0 + r * yStep, (c - (cols - 1) / 2) * (w / cols));
        g.add(win);
        // 窗框（两道窗台线不比窗本身贵多少，质感差很多）
        if (r === 0 || Math.random() < 0.4) {
          var sill = box(0.1, 0.07, 1.24, flat(0xb9a68c, 0.9), -d / 2 - 0.05, y0 + r * yStep - 0.68, (c - (cols - 1) / 2) * (w / cols));
          g.add(sill);
        }
      }
    }
    // 楼层腰线（深一档的分隔带）
    for (var fr = 0; fr <= rows; fr++) {
      var fy = y0 + fr * yStep - 0.95;
      if (fy < 3.2) continue;
      g.add(box(0.08, 0.13, w * 0.98, flat(0xb5a189, 0.9), -d / 2 - 0.06, fy, 0));
    }
    // 顶楼水箱 / 天线：楼天际线有起伏才不假
    if (Math.random() < 0.45) {
      var tk = new T.Group();
      tk.position.set(0, h, 0);
      tk.add(cyl(0.42, 0.42, 0.8, 8, flat(0x8d99a3, 0.9), 0, 0.4, 0));
      tk.add(cyl(0.45, 0.45, 0.08, 8, flat(0x6d7880, 0.9), 0, 0.82, 0));
      [-1, 1].forEach(function (sx2) {
        tk.add(cyl(0.04, 0.04, 0.5, 4, M.metalDark, sx2 * 0.3, 0.05, 0));
      });
      tk.position.z = (Math.random() - 0.5) * w * 0.5;
      tk.position.x = d * (Math.random() - 0.5) * 0.4;
      g.add(tk);
    }
    if (Math.random() < 0.35) {
      var ant = cyl(0.02, 0.02, 2.2, 4, M.metalDark, 0, h + 1.1, (Math.random() - 0.5) * w * 0.4);
      g.add(ant);
      g.add(box(0.5, 0.02, 0.02, M.metalDark, 0, h + 1.9, (Math.random() - 0.5) * w * 0.4));
    }
    // 阳台栅栏（只在部分楼层，避免过密）
    for (var b = 0; b < rows; b++) {
      if (Math.random() > 0.3) continue;
      var by = y0 + b * yStep - 0.78;
      var rl = box(0.08, 0.5, w * 0.92, flat(0x7a6a58, 0.8), -d / 2 - 0.16, by, 0);
      g.add(rl);
      // 晾衣杆 + 几件衣服
      if (Math.random() < 0.5) {
        g.add(cyl(0.015, 0.015, w * 0.6, 4, M.metalDark, -d / 2 - 0.42, by + 0.66, 0));
        for (var cl = 0; cl < 2 + ((Math.random() * 3) | 0); cl++) {
          g.add(box(0.02, 0.36, 0.3, flat([0xd8d2c4, 0x2f4f7a, 0x9c3a30, 0x6b7f52][(Math.random() * 4) | 0], 0.9),
            -d / 2 - 0.42, by + 0.46, (cl - 1.5) * w * 0.14));
        }
      }
    }
  }

  /* ---------------------------------------------------------------- 几何小工具 */
  function box(w, h, d, m, x, y, z, noShadow) {
    var g = new T.BoxGeometry(w, h, d);
    tileUVBox(g, w, h, d, m);
    var o = new T.Mesh(g, m);
    o.position.set(x || 0, y || 0, z || 0);
    if (!noShadow) { o.castShadow = true; o.receiveShadow = true; }
    return o;
  }

  /* 贴图按“世界上多少米一格”铺，而不是整面墙拉一张。
     不这样做，128m 长的人行道会把 256px 石板贴图拉成 64m 一块。
     BoxGeometry 面顺序：px nx py ny pz nz，每面 4 个顶点。 */
  function uvFace(uv, base, su, sv) {
    for (var i = 0; i < 4; i++) {
      var k = base + i;
      uv.setXY(k, uv.getX(k) * su, uv.getY(k) * sv);
    }
  }
  function tileUVBox(g, w, h, d, m) {
    var tile = m && m.userData && m.userData.tile;
    if (!tile || !g.attributes || !g.attributes.uv) return;
    // 薄板/细条不按世界尺寸铺：否则每条板子都只取到贴图里同一列像素，
    // 一排木板就变成“拉丝金属”条纹（柜台/长凳就是这样翻车的）
    if (Math.min(w, h, d) < tile * 0.3) return;
    var uv = g.attributes.uv;
    uvFace(uv, 0, d / tile, h / tile);    // px/nx：u 沿 z，v 沿 y
    uvFace(uv, 8, w / tile, d / tile);    // py/ny：u 沿 x，v 沿 z
    uvFace(uv, 16, w / tile, h / tile);   // pz/nz：u 沿 x，v 沿 y
    uv.needsUpdate = true;
  }
  function tileUVPlane(g, w, h, m) {
    var tile = m && m.userData && m.userData.tile;
    if (!tile || !g.attributes || !g.attributes.uv) return;
    var uv = g.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tile), uv.getY(i) * (h / tile));
    uv.needsUpdate = true;
  }
  function cyl(rt, rb, h, seg, m, x, y, z, noShadow) {
    var o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), m);
    o.position.set(x || 0, y || 0, z || 0);
    if (!noShadow) { o.castShadow = true; o.receiveShadow = true; }
    return o;
  }
  function ico(r, m, detail) {
    var o = new T.Mesh(new T.IcosahedronGeometry(r, detail || 0), m);
    o.castShadow = true; o.receiveShadow = true;
    return o;
  }
  function sph(r, m, seg) {
    var o = new T.Mesh(new T.SphereGeometry(r, seg || 10, (seg || 10) - 2), m);
    o.castShadow = true; o.receiveShadow = true;
    return o;
  }
  function plane(w, h, m) {
    var g = new T.PlaneGeometry(w, h);
    tileUVPlane(g, w, h, m);
    return new T.Mesh(g, m);
  }
  function cone(r, h, m, seg) {
    var o = new T.Mesh(new T.ConeGeometry(r, h, seg || 6), m);
    o.castShadow = true;
    return o;
  }

  /* 街边店面：不动原有楼体，只在墙面上挂一套“门面”
     （招牌 + 竖向灯箱 + 雨棚 + 两只灯笼 + 门前光斑 + 台阶）
     这样不会跟已有的建筑/摊位打架，远处也能一眼认出是哪家店 */
  function shopFront(opt) {
    var g = new T.Group();
    var kind = opt.kind || 'shop';
    var tint = {
      arcade: 0xf0b4e0, supper: 0xf2c48a, bikeshop: 0xb9dcf2,
      market: 0xd6e8a8, bath: 0xcfe0ee, ktv: 0xd8b8f2
    }[kind] || 0xe8d6b4;

    // 门洞（贴在墙上，比墙略凸）
    g.add(box(2.1, 1.9, 0.1, flat(0x4a382a, 0.92), 0, 0.95, 0.06));
    g.add(box(1.8, 1.6, 0.08, flat(0xa8dcec, 0.5), 0, 0.82, 0.1));
    // 门里透出的光
    var inLight = new T.Mesh(new T.PlaneGeometry(1.7, 1.5),
      new T.MeshBasicMaterial({ color: 0xffe0a8, transparent: true, opacity: 0.35, depthWrite: false }));
    inLight.position.set(0, 0.82, 0.12);
    g.add(inLight);

    // 横招牌
    var sign = signBoard(3.1, 0.74, opt.name, { bg: '#241a14', fg: '#ffe6a8', res: 2 });
    sign.position.set(0, 2.66, 0.12);
    g.add(sign);
    // 竖向灯箱（朝街心横着伸出，从远处就能看见）
    var box2 = new T.Mesh(new T.PlaneGeometry(1.5, 0.46),
      new T.MeshBasicMaterial({ map: signTex(opt.spot || '营业中', { bg: '#8d2318', fg: '#ffe6c4', res: 1 }) }));
    box2.rotation.y = Math.PI / 2;
    box2.position.set(0, 2.06, 0.62);
    g.add(box2);

    // 雨棚（斜的，往街心伸 1.1m）
    var aw = box(3.7, 0.09, 1.1, flat(tint, 0.9), 0, 2.24, 0.62);
    aw.rotation.x = -0.26;
    g.add(aw);
    g.add(box(3.7, 0.2, 0.06, flat(tint, 0.75), 0, 2.1, 1.16));

    // 灯笼
    [-1, 1].forEach(function (s2) {
      var l = new T.Mesh(new T.SphereGeometry(0.16, 8, 6), flat(0xd8402c, 0.92));
      l.position.set(s2 * 1.62, 1.94, 0.5);
      l.scale.y = 1.25;
      g.add(l);
    });

    // 台阶 + 门前光斑
    g.add(box(2.7, 0.12, 1.1, flat(0xcfc2ac, 0.95), 0, 0.06, 0.75));
    var pool = new T.Mesh(new T.CircleGeometry(1.55, 16),
      new T.MeshBasicMaterial({ color: 0xffcf88, transparent: true, opacity: 0.26, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.031, 1.0);
    g.add(pool);
    g.traverse(function (o) { if (o.isMesh) o.castShadow = false; });
    return g;
  }

  // 双面招牌：薄盒子体。盒子的 -Z 面 UV 天然是正方向的，
  // 所以「绕 Y 轴转 180° 再镜像贴图」那套老做法可以彻底不要了
  function signBoard2(w, h, text, opt) {
    // 不能用盒子+材质数组：街道组最后会走 mergeStatic，数组材质会让这一格整块被丢掉
    // 也不用「转 180° 再镜像贴图」：贴图 repeat 翻转在同一张 CanvasTexture 上会打架
    // 正解是几何自身镜像——转 π 之后再把 x 方向 scale 取 -1，两个负号抵消，字就正了
    var m = new T.MeshBasicMaterial({ map: signTex(text, opt) });
    var gp = new T.Group();
    gp.add(new T.Mesh(new T.PlaneGeometry(w, h), m));
    return gp;
  }

  function signBoard(w, h, text, opt) {
    var m = new T.MeshBasicMaterial({ map: signTex(text, opt) });
    var o = new T.Mesh(new T.PlaneGeometry(w, h), m);
    return o;
  }

  /* ---------------------------------------------------------------- 3D 写实贴图与精细人物模型 */
  var faceTexCache = {}, clothTexCache = {}, hairTexCache = {};

  function hairTex(hex) {
    if (hairTexCache[hex]) return hairTexCache[hex];
    var o = cv(128, 128), x = o.x;
    var r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
    x.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
    x.fillRect(0, 0, 128, 128);
    // 纵向发丝（对比度压到 ±4）：原来的 ±9 在圆顶上会变成“斑马头盔”，
    // 因为 UV 竖线贴到球面上就变成一圈圈经线
    for (var i = 0; i < 128; i += 3) {
      var d = ((i * 29) % 9) - 4;
      x.fillStyle = 'rgb(' + Math.max(0, Math.min(255, r + d)) + ',' + Math.max(0, Math.min(255, g + d)) + ',' + Math.max(0, Math.min(255, b + d)) + ')';
      x.fillRect(i, 0, 2, 128);
    }
    var hl = x.createLinearGradient(0, 32, 0, 68);
    hl.addColorStop(0, 'rgba(255,240,220,0)');
    hl.addColorStop(0.5, 'rgba(255,235,210,0.14)');
    hl.addColorStop(1, 'rgba(255,240,220,0)');
    x.fillStyle = hl;
    x.fillRect(0, 32, 128, 36);
    var t = tex(o.c, 2, 1);
    hairTexCache[hex] = t;
    return t;
  }

  // 头骨必须和脸盖片走同一条着色路径（都用 map）：一头 color 着色、一头 sRGB 贴图，
  // 亮度会差一格，脸上就出现一块矩形色块。这里给纯肤色做 4x4 贴图，按色号缓存复用。
  var skinMatCache = {};
  // 这个 three 版本里“color 着色”比“贴图着色”暗一档（mat() 手工做了 sRGB→线性转换）。
  // 肤色统一走贴图，并把数值压到 0.86，既去掉矩形色块，也保住原来的黄褐色调。
  var SKIN_TONE = 0.86;
  function skinRGB(skinHex) {
    return [
      Math.round(((skinHex >> 16) & 255) * SKIN_TONE),
      Math.round(((skinHex >> 8) & 255) * SKIN_TONE),
      Math.round((skinHex & 255) * SKIN_TONE)
    ];
  }
  function skinTexMat(skinHex) {
    if (skinMatCache[skinHex]) return skinMatCache[skinHex];
    var rgb3 = skinRGB(skinHex), rr = rgb3[0], gg = rgb3[1], bb = rgb3[2];
    var o = cv(4, 4), x = o.x;
    x.fillStyle = 'rgb(' + rr + ',' + gg + ',' + bb + ')';
    x.fillRect(0, 0, 4, 4);
    var m = mat({ map: tex(o.c), color: 0xffffff, roughness: 0.76, flatShading: false });
    skinMatCache[skinHex] = m;
    return m;
  }

  function faceTex(skinHex, variant) {
    var key = skinHex + '|' + variant;
    if (faceTexCache[key]) return faceTexCache[key];
    // 极简五官：写实那套（眼白/虹膜/双高光/卧蚕）在低多边形脸上会变成两颗白方块，
    // 这里只留四笔：发际线柔影 + 眉 + 实心眼 + 嘴线，立体感交给 3D 鼻楔。
    var o = cv(512, 256), x = o.x;
    var rgb3 = skinRGB(skinHex), r = rgb3[0], g = rgb3[1], b = rgb3[2];
    var base = 'rgb(' + r + ',' + g + ',' + b + ')';
    x.fillStyle = base; x.fillRect(0, 0, 512, 256);

    // 发际线柔影：只压上沿，和发帽下沿相接，正好把球面盖片的顶边藏进头发里
    var hs = x.createLinearGradient(0, 30, 0, 96);
    hs.addColorStop(0, 'rgba(30,21,17,0.40)');
    hs.addColorStop(0.6, 'rgba(30,21,17,0.09)');
    hs.addColorStop(1, 'rgba(30,21,17,0)');
    x.fillStyle = hs; x.fillRect(0, 30, 512, 66);

    var ink = variant === 2 ? '#2b1e17' : '#241a15';
    // 八种脸靠“眉粗细 / 眼高矮 / 嘴型 / 眼镜”区分，全是画在贴图上的，零几何成本
    var browW = variant === 6 ? 16 : (variant === 5 ? 8 : 11);
    var browY = variant === 5 ? 132 : 128;
    var eyeRx = variant === 4 ? 23 : (variant === 7 ? 17 : 19);
    var eyeRy = variant === 4 ? 15 : (variant === 5 ? 9 : (variant === 7 ? 10 : 12));
    var eyeY = 152;
    // 眉
    x.strokeStyle = ink; x.lineWidth = browW; x.lineCap = 'round';
    [-1, 1].forEach(function (sd) {
      x.beginPath();
      x.moveTo(256 + sd * 54 - 27, browY);
      x.quadraticCurveTo(256 + sd * 54, browY - 9, 256 + sd * 54 + 27, browY - 3);
      x.stroke();
    });
    // 眼：实心小椭圆（不做眼白）
    x.fillStyle = ink;
    [-1, 1].forEach(function (sd) {
      x.beginPath(); x.ellipse(256 + sd * 54, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2); x.fill();
    });
    // 双眼皮 / 眼袋：v4  youthful，v5 显老
    if (variant === 4 || variant === 5) {
      x.strokeStyle = variant === 4 ? 'rgba(60,38,28,0.45)' : 'rgba(60,38,28,0.30)';
      x.lineWidth = 3;
      [-1, 1].forEach(function (sd) {
        x.beginPath();
        x.moveTo(256 + sd * 54 - eyeRx + 2, eyeY - eyeRy - 6);
        x.quadraticCurveTo(256 + sd * 54, eyeY - eyeRy - 11, 256 + sd * 54 + eyeRx - 2, eyeY - eyeRy - 6);
        x.stroke();
      });
    }
    // 眼镜：一副细框 + 鼻梁，最省事的“换脸”
    if (variant === 7) {
      x.strokeStyle = '#3b3230'; x.lineWidth = 6;
      [-1, 1].forEach(function (sd) {
        x.beginPath();
        x.ellipse(256 + sd * 54, eyeY, eyeRx + 11, eyeRy + 11, 0, 0, Math.PI * 2);
        x.stroke();
      });
      x.beginPath(); x.moveTo(256 - 12, eyeY - 2); x.lineTo(256 + 12, eyeY - 2); x.stroke();
    }
    // 嘴：宽嘴 / 下垂嘴 / 平嘴 / 微笑
    x.strokeStyle = variant === 3 ? '#7d3d30' : '#5c3428';
    x.lineWidth = variant === 6 ? 11 : 9;
    var mouthL = variant === 6 ? 20 : 13;
    x.beginPath();
    if (variant === 5) { x.moveTo(256 - 20, 214); x.quadraticCurveTo(256, 204, 256 + 20, 214); }
    else if (variant === 7) { x.moveTo(256 - 18, 212); x.lineTo(256 + 18, 212); }
    else { x.moveTo(256 - mouthL - 11, 212); x.quadraticCurveTo(256, 219, 256 + mouthL + 11, 212); }
    x.stroke();

    // 四边渐隐到纯肤色：盖片边界不能露出来
    var FW = 34;
    [[0, 0, FW, 256, 'l'], [512 - FW, 0, FW, 256, 'r'], [0, 0, 512, FW, 't'], [0, 256 - FW, 512, FW, 'b']].forEach(function (edge) {
      var gd;
      if (edge[4] === 'l') gd = x.createLinearGradient(0, 0, FW, 0);
      else if (edge[4] === 'r') gd = x.createLinearGradient(512, 0, 512 - FW, 0);
      else if (edge[4] === 't') gd = x.createLinearGradient(0, 0, 0, FW);
      else gd = x.createLinearGradient(0, 256, 0, 256 - FW);
      gd.addColorStop(0, base);
      gd.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
      x.fillStyle = gd;
      x.fillRect(edge[0], edge[1], edge[2], edge[3]);
    });

    var t = tex(o.c);
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    faceTexCache[key] = t;
    return t;
  }


  function clothTex(hex, style) {
    var key = hex + '|' + style;
    if (clothTexCache[key]) return clothTexCache[key];
    // 256x256 烘培衣褶与自然织物贴图（带领口暗影、侧腰褶皱、开襟/翻领/口袋细节）
    var o = cv(256, 256), x = o.x;
    var r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
    x.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
    x.fillRect(0, 0, 256, 256);

    // 细腻平纹布料质感
    x.fillStyle = 'rgba(255,255,255,0.025)';
    for (var sy = 0; sy < 256; sy += 3) x.fillRect(0, sy, 256, 1);
    x.fillStyle = 'rgba(0,0,0,0.03)';
    for (var sx = 0; sx < 256; sx += 3) x.fillRect(sx, 0, 1, 256);

    // 烘培自然衣物明暗褶皱（领口下暗影 + 腰侧软褶）
    var topSh = x.createLinearGradient(0, 0, 0, 48);
    topSh.addColorStop(0, 'rgba(0,0,0,0.22)');
    topSh.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = topSh; x.fillRect(0, 0, 256, 48);
    var botSh = x.createLinearGradient(0, 210, 0, 256);
    botSh.addColorStop(0, 'rgba(0,0,0,0)');
    botSh.addColorStop(1, 'rgba(0,0,0,0.24)');
    x.fillStyle = botSh; x.fillRect(0, 210, 256, 46);
    x.strokeStyle = 'rgba(0,0,0,0.10)'; x.lineWidth = 4;
    x.beginPath();
    x.moveTo(68, 95); x.quadraticCurveTo(86, 130, 74, 185);
    x.moveTo(188, 95); x.quadraticCurveTo(170, 130, 182, 185);
    x.stroke();

    if (style === 'denim') {
      x.strokeStyle = 'rgba(255,255,255,0.04)'; x.lineWidth = 1;
      for (var d = -256; d < 512; d += 5) {
        x.beginPath(); x.moveTo(d, 0); x.lineTo(d + 256, 256); x.stroke();
      }
      x.strokeStyle = 'rgba(218,176,98,0.32)'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke();
    } else if (style === 'jacket') {
      // 夹克翻领 + 白色内搭 + 金属拉链 + 对称胸袋
      x.fillStyle = '#efe9de';
      x.beginPath(); x.moveTo(110, 0); x.lineTo(146, 0); x.lineTo(138, 256); x.lineTo(118, 256); x.closePath(); x.fill();
      x.fillStyle = 'rgba(18,14,12,0.34)';
      x.fillRect(108, 0, 4, 256); x.fillRect(144, 0, 4, 256);
      x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 2;
      x.strokeRect(74, 118, 26, 28); x.strokeRect(156, 118, 26, 28);
      x.fillStyle = 'rgba(0,0,0,0.16)';
      x.fillRect(74, 118, 26, 7); x.fillRect(156, 118, 26, 7);
    } else if (style === 'stripe') {
      x.fillStyle = 'rgba(255,248,236,0.20)';
      for (var st = 28; st < 232; st += 32) x.fillRect(0, st, 256, 6);
    } else if (style === 'hoodie') {
      x.strokeStyle = 'rgba(248,242,230,0.72)'; x.lineWidth = 2.4;
      x.beginPath(); x.moveTo(120, 14); x.lineTo(120, 82); x.moveTo(136, 14); x.lineTo(136, 82); x.stroke();
      x.strokeStyle = 'rgba(0,0,0,0.20)'; x.lineWidth = 2;
      x.strokeRect(92, 154, 72, 54);
    }
    var t = tex(o.c, 1, 1);
    clothTexCache[key] = t;
    return t;
  }

  // 共享平滑躯干轮廓（自然溜肩，不再宽平僵硬）
  var TORSO_GEO = (function () {
    var pts = [
      [0.158, -0.28], [0.168, -0.20], [0.158, -0.04],
      [0.184, 0.12], [0.186, 0.20], [0.135, 0.255], [0.068, 0.275]
    ].map(function (p) { return new T.Vector2(p[0], p[1]); });
    return new T.LatheGeometry(pts, 22);
  })();

  var shirts = [0x395575, 0xa84838, 0x4b6e52, 0xc28b42, 0x5d4c6e, 0x2f525c, 0x9e6340, 0x3b4856, 0x8f4958,
   0xb4653c, 0x6d7f4a, 0x8c3f52, 0x2f6b78, 0xd0a15a, 0x545b6b, 0xa5583f];
  var pantsC = [0x2f3b52, 0x262c38, 0x423a32, 0x363b42, 0x283542, 0x4a4f5c, 0x35404a];

  var shoePool = ['sneaker', 'sneaker', 'slipper', 'slipper', 'slipper', 'boot'];
  var holdPool = ['phone', 'phone', 'bowl', 'bowl', 'bag', null, null];

  function person(o) {
    o = o || {};
    var g = new T.Group();
    var h = o.h || 1.68;
    var s = h / 1.68;
    var shirtHex = o.shirt != null ? o.shirt : shirts[(Math.random() * shirts.length) | 0];
    var pantsHex = o.pants != null ? o.pants : pantsC[(Math.random() * pantsC.length) | 0];
    var cStyle = o.style || (o.armband ? 'jacket' : (['jacket', 'hoodie', 'stripe', 'plain'][(Math.random() * 4) | 0]));
    var shirt = mat({ map: clothTex(shirtHex, cStyle), color: 0xffffff, roughness: 0.86, flatShading: false });
    var shirtPlain = mat({ map: clothTex(shirtHex, 'plain'), color: 0xffffff, roughness: 0.86, flatShading: false });
    var shirtD = mat({ color: shirtHex, roughness: 0.88, flatShading: false });
    shirtD.color.multiplyScalar(0.84);
    var pants = mat({ map: clothTex(pantsHex, 'denim'), color: 0xffffff, roughness: 0.90, flatShading: false });
    var pantsD = mat({ color: pantsHex, roughness: 0.92, flatShading: false });
    pantsD.color.multiplyScalar(0.82);

    var skinPalette = [C.skinA, C.skinB, C.skinC];
    var skinHex = o.skinHex || (o.skin === M.skinB ? C.skinB : (o.skin === M.skinC ? C.skinC : skinPalette[(Math.random() * 3) | 0]));
    // 整只人统一走贴图着色的肤色材质：color 着色的亮度比贴图暗一档，头和脖子会分成两截色
    var skin = skinTexMat(skinHex);
    var faceVariant = o.face != null ? (o.face | 0) : (o.armband ? 3 : ((Math.random() * 8) | 0));   // 4 → 8 种脸，路人不容易撞脸
    // roughness 必须和 skin 一致（0.76）：差 0.04 就会在图面上看出一条“脸色浅一块”的方框边界
    var faceMat = mat({ map: faceTex(skinHex, faceVariant), color: 0xffffff, roughness: 0.76, flatShading: false });

    var build = o.build;
    if (!build) { var br = Math.random(); build = br < 0.22 ? 'fat' : (br < 0.45 ? 'thin' : 'normal'); }
    var bw = build === 'fat' ? 1.12 : (build === 'thin' ? 0.92 : 1.0);
    var bd = build === 'fat' ? 1.12 : (build === 'thin' ? 0.92 : 1.0);
    var lm = build === 'fat' ? 1.06 : (build === 'thin' ? 0.93 : 1.0);

    var hipY = 0.86 * s, shoY = 1.38 * s;
    var legs = [], knees = [];
    var sitting = !!o.sitting;
    var shoeM = mat({ color: 0x262422, roughness: 0.72, flatShading: false });
    var soleM = mat({ color: 0xebe6dc, roughness: 0.85, flatShading: false });
    [-1, 1].forEach(function (side) {
      var pv = new T.Group();
      pv.position.set(side * 0.095 * s * bw, hipY, 0);
      if (sitting) pv.rotation.x = -Math.PI * 0.46;
      pv.add(cyl(0.068 * s * lm, 0.055 * s * lm, 0.43 * s, 12, pants, 0, -0.21 * s, 0));
      var knee = new T.Group();
      knee.position.y = -0.41 * s;
      knee.rotation.x = sitting ? Math.PI * 0.46 : -0.05;
      pv.add(knee);
      knee.add(new T.Mesh(new T.SphereGeometry(0.054 * s * lm, 10, 8), pantsD));
      knee.add(cyl(0.053 * s * lm, 0.042 * s * lm, 0.37 * s, 12, pants, 0, -0.185 * s, 0));
      var shoeKind = o.shoe || shoePool[(Math.random() * shoePool.length) | 0];
      if (shoeKind === "slipper") {
        // 拖鞋：一片底 + 一条人字带，夜里最自然的那种
        knee.add(box(0.108 * s * lm, 0.020 * s, 0.225 * s, soleM, 0, -0.414 * s, 0.040 * s));
        knee.add(box(0.100 * s * lm, 0.022 * s, 0.070 * s, shoeM, 0, -0.396 * s, 0.012 * s));
      } else if (shoeKind === "boot") {
        // 雨靴：直筒厚底，小腿被吃掉一截
        knee.add(cyl(0.056 * s * lm, 0.050 * s * lm, 0.20 * s, 10, shoeM, 0, -0.32 * s, 0.006 * s));
        knee.add(box(0.120 * s * lm, 0.026 * s, 0.235 * s, soleM, 0, -0.418 * s, 0.046 * s));
      } else {
        var shoe = new T.Mesh(new T.SphereGeometry(0.060 * s * lm, 10, 8), shoeM);
        shoe.scale.set(0.95, 0.65, 1.85);
        shoe.position.set(0, -0.39 * s, 0.045 * s);
        knee.add(shoe);
        knee.add(box(0.112 * s * lm, 0.024 * s, 0.21 * s, soleM, 0, -0.418 * s, 0.042 * s));
      }
      pv.userData.keep = true;   // 腿要摆动，不能进合并
      g.add(pv); legs.push(pv); knees.push(knee);
    });

    // 躯干：平滑自然溜肩
    var torso = new T.Mesh(TORSO_GEO, shirt);
    torso.rotation.y = -Math.PI / 2;
    torso.scale.set(s * 0.76 * bd, s, s * bw);
    torso.position.set(0, hipY + 0.26 * s, 0);
    torso.castShadow = true; torso.receiveShadow = true;
    g.add(torso);
    var hem = cyl(0.165 * s * bw, 0.162 * s * bw, 0.042 * s, 16, shirtD, 0, hipY + 0.005 * s, 0);
    hem.scale.z = 0.78 * bd / bw;
    g.add(hem);
    var collar = new T.Mesh(new T.TorusGeometry(0.072 * s, 0.016 * s, 8, 16), shirtD);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, shoY - 0.005 * s, 0);
    g.add(collar);
    if (o.apron) {
      g.add(box(0.32 * s, 0.48 * s, 0.025 * s, mat({ color: o.apron, roughness: 0.9 }), 0, hipY + 0.16 * s, 0.14 * s));
    }

    // 手臂：内收自然衔接溜肩（彻底消除突出球形肩膀）
    var arms = [], elbows = [];
    [-1, 1].forEach(function (side) {
      var pv = new T.Group();
      pv.position.set(side * 0.186 * s * bw, shoY - 0.068 * s, 0);
      pv.rotation.z = -side * 0.09;
      if (sitting) pv.rotation.x = -0.35;
      var shCap = new T.Mesh(new T.SphereGeometry(0.049 * s * lm, 12, 10), shirtPlain);
      shCap.scale.set(0.92, 0.96, 0.92);
      pv.add(shCap);
      pv.add(cyl(0.048 * s * lm, 0.042 * s * lm, 0.27 * s, 12, shirtPlain, 0, -0.135 * s, 0));
      var elbow = new T.Group();
      elbow.position.y = -0.265 * s;
      elbow.rotation.x = sitting ? -0.55 : 0.12;
      pv.add(elbow);
      var cuff = new T.Mesh(new T.TorusGeometry(0.040 * s * lm, 0.008 * s, 8, 14), shirtD);
      cuff.rotation.x = Math.PI / 2;
      elbow.add(cuff);
      elbow.add(cyl(0.037 * s * lm, 0.031 * s * lm, 0.23 * s, 12, skin, 0, -0.12 * s, 0));
      // 手：手掌 + 四指×两节 + 两节拇指（全部并入射色桶，mergeStatic 合掉，draw call 不变）
      var hand = new T.Mesh(new T.SphereGeometry(0.034 * s * lm, 10, 8), skin);
      hand.scale.set(0.92, 0.86, 0.74);
      hand.position.set(0, -0.243 * s, 0.006 * s);
      elbow.add(hand);
      // 两根指节分开建，指头才能微微弯下去；以前三根直方块的“扫把手指”近看是硬的
      for (var fi = 0; fi < 4; fi++) {
        var fw = (0.0130 - fi * 0.0011) * s * lm;
        var fx = (fi - 1.5) * 0.0146 * s * lm;
        var fy = -0.275 * s + fi * 0.0016 * s;
        var p1 = box(fw, 0.019 * s, 0.017 * s, skin, fx, fy, 0.004 * s);
        p1.rotation.x = 0.16 + fi * 0.03;
        elbow.add(p1);
        var p2 = box(fw * 0.9, 0.016 * s - fi * 0.0012 * s, 0.015 * s, skin,
          fx, fy - 0.017 * s, 0.011 * s);
        p2.rotation.x = 0.40 + fi * 0.05;
        elbow.add(p2);
      }
      // 拇指两节：斜扣在掌侧，手就有了“正反”
      var th1 = box(0.015 * s, 0.021 * s, 0.018 * s, skin, -side * 0.024 * s, -0.252 * s, 0.021 * s);
      th1.rotation.z = side * 0.50;
      elbow.add(th1);
      var th2 = box(0.013 * s, 0.017 * s, 0.016 * s, skin, -side * 0.019 * s, -0.269 * s, 0.027 * s);
      th2.rotation.z = side * 0.86;
      elbow.add(th2);
      // 手里拿点东西：整条街上没有一个人手上是空的，才是夜市
      // 全部复用 shoeM / soleM 两个材质桶，合并后不增加 draw call
      if (side > 0 && !o.armband) {
        var hold = o.hold !== undefined ? o.hold : ((o.apron || o.bag) ? null : holdPool[(Math.random() * holdPool.length) | 0]);
        if (hold === 'phone') {
          elbow.add(box(0.046 * s, 0.088 * s, 0.014 * s, shoeM, 0, -0.288 * s, 0.022 * s));
          elbow.add(box(0.034 * s, 0.062 * s, 0.006 * s, soleM, 0, -0.288 * s, 0.030 * s));
        } else if (hold === 'bowl') {
          elbow.add(cyl(0.050 * s, 0.038 * s, 0.046 * s, 10, soleM, 0, -0.286 * s, 0.012 * s));
        } else if (hold === 'bag') {
          elbow.add(box(0.072 * s, 0.125 * s, 0.052 * s, soleM, 0, -0.348 * s, 0.006 * s));
        }
      }
      if (o.armband && side < 0) {
        pv.add(cyl(0.052 * s, 0.049 * s, 0.085 * s, 12, mat({ color: 0xd0251a, roughness: 0.7 }), 0, -0.12 * s, 0));
      }
      g.add(pv); arms.push(pv); elbows.push(elbow);
    });

    if (!o.armband && !o.apron && (o.bag || (!o.noBag && Math.random() < 0.28))) {
      var bagM = mat({ color: [0x3b302a, 0x8a4b2a, 0x2f4b5c, 0xb88940][(Math.random() * 4) | 0], roughness: 0.82 });
      var strap = box(0.032 * s, 0.54 * s, 0.026 * s, bagM, 0, hipY + 0.25 * s, 0.142 * s * bd);
      strap.rotation.z = 0.40;
      g.add(strap);
      g.add(box(0.15 * s, 0.18 * s, 0.075 * s, bagM, 0.19 * s * bw, hipY + 0.02 * s, 0.04 * s));
    }

    // 脖子 + 写实微瘦椭圆头（24x18 高细分 + 烘培五官阴影）
    var neck = cyl(0.052 * s, 0.062 * s, 0.13 * s, 12, skin, 0, shoY + 0.05 * s, 0);
    g.add(neck);
    var headY = shoY + 0.215 * s;
    var head = new T.Group();
    head.position.set(0, headY, 0);
    var R = 0.162 * s;
    var skull = new T.Mesh(new T.SphereGeometry(R, 24, 18), skinTexMat(skinHex));
    skull.rotation.y = -Math.PI / 2;
    skull.scale.set(0.90, 1.15, 0.94);
    skull.castShadow = true; skull.receiveShadow = true;
    head.add(skull);
    // 五官：整头是球、512×256 的脸贴图绕满 360°，正面只分到 1/4，近看就糊成一团。
    // 改成球面盖片（只盖正面约 69°×66°），贴图正面满铺 → 近景五官清楚；
    // 头骨主体用纯肤色，侧面/后脑不再有被拉花的双眼残影。
    if (o.face !== false) {
      var facePatch = new T.Mesh(new T.SphereGeometry(R * 1.006, 24, 18, Math.PI / 2 - 0.60, 1.20, 0.70, 1.18), faceMat);
      facePatch.scale.set(0.90, 1.15, 0.94);
      facePatch.receiveShadow = true;   // 必须和头骨一致，否则发帽投影只落在头骨上，脸变成一块亮方块
      head.add(facePatch);
      // 眼睛/眉毛/嘴由贴图负责（见 faceTex），这里只补“体积”：鼻子一双小楔子
      // 之前塞了 3D 眼球+眉毛，和贴图叠成四只眼+白方块，已撤
      var nose = box(0.0155 * s, 0.023 * s, 0.017 * s, skinTexMat(skinHex), 0, 0.002 * s, R * 0.93);
      nose.rotation.x = 0.10;
      head.add(nose);
    }

    [-1, 1].forEach(function (side) {
      var ear = new T.Mesh(new T.SphereGeometry(0.028 * s, 10, 8), skin);
      ear.position.set(side * (R * 0.88), -0.008 * s, -0.005 * s);
      ear.scale.set(0.55, 1.12, 0.78);
      head.add(ear);
    });

    // 带发丝光泽贴图的自然发型
    var hairCol = [0x1c1714, 0x2b2019, 0x3b281c, 0x242122][(Math.random() * 4) | 0];
    var hairM = mat({ map: hairTex(hairCol), color: 0xffffff, roughness: 0.68, flatShading: false });
    var hairCap = new T.Mesh(new T.SphereGeometry(R * 1.055, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), hairM);
    hairCap.scale.set(0.91, 1.16, 0.98);
    hairCap.position.set(0, 0.016 * s, -0.016 * s);
    hairCap.rotation.x = -0.24;
    hairCap.castShadow = true;
    head.add(hairCap);
    var backHair = new T.Mesh(new T.SphereGeometry(R * 0.99, 16, 12), hairM);
    backHair.scale.set(0.90, 1.04, 0.80);
    backHair.position.set(0, 0.005 * s, -0.052 * s);
    head.add(backHair);
    [-1, 1].forEach(function (side) {
      var sideLock = new T.Mesh(new T.SphereGeometry(R * 0.40, 10, 8), hairM);
      sideLock.scale.set(0.52, 1.38, 0.75);
      sideLock.position.set(side * R * 0.80, 0.032 * s, -0.022 * s);
      head.add(sideLock);
      // 鬓角：发帽边缘原来是硬切线（像戴了顶泳帽），补一片贴着太阳穴的头发压住接缝
      var sideburn = box(0.022 * s, 0.062 * s, 0.030 * s, hairM, side * R * 0.74, -0.010 * s, 0.030 * s);
      sideburn.rotation.z = side * 0.12;
      head.add(sideburn);
    });

    var hStyle = o.hair || (!o.hat ? (Math.random() < 0.28 ? 'pony' : (Math.random() < 0.50 ? 'bun' : 'short')) : 'short');
    if (hStyle === 'pony') {
      var tail = cyl(0.042 * s, 0.020 * s, 0.26 * s, 10, hairM, 0, -0.03 * s, -0.19 * s);
      tail.rotation.x = 0.42;
      head.add(tail);
    } else if (hStyle === 'bun') {
      var bun = new T.Mesh(new T.SphereGeometry(0.060 * s, 12, 10), hairM);
      bun.position.set(0, 0.195 * s, -0.095 * s);
      head.add(bun);
    }

    if (o.hat === 'cap') {
      var capM = mat({ color: o.hatColor || 0x2b3444, roughness: 0.78 });
      var dome = new T.Mesh(new T.SphereGeometry(R * 1.10, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), capM);
      dome.scale.set(0.92, 1.08, 1.0);
      dome.position.set(0, 0.055 * s, 0);
      head.add(dome);
      var visor = cyl(0.140 * s, 0.150 * s, 0.018 * s, 14, capM, 0, 0.095 * s, 0.13 * s);
      visor.scale.set(1.0, 1, 0.85);
      head.add(visor);
    } else if (o.hat === 'bucket') {
      var bm = mat({ color: 0xe6d4ae, roughness: 0.85 });
      head.add(cyl(0.140 * s, 0.160 * s, 0.09 * s, 14, bm, 0, 0.18 * s, 0));
      head.add(cyl(0.215 * s, 0.225 * s, 0.016 * s, 16, bm, 0, 0.138 * s, 0));
    } else if (o.hat === 'band') {
      head.add(cyl(R * 1.02, R * 1.02, 0.042 * s, 16, mat({ color: 0xd8432a, roughness: 0.8 }), 0, 0.07 * s, 0));
    }
    g.add(head);

    g.userData = { legs: legs, knees: knees, arms: arms, elbows: elbows, head: head, headY: headY, s: s, walk: Math.random() * 6.28, mode: 'stand', build: build, sitting: sitting };

    var csh = plane(0.58 * s, 0.48 * s, new T.MeshBasicMaterial({
      map: TX.blobSoft, color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false
    }));
    csh.rotation.x = -Math.PI / 2;
    csh.position.y = 0.012;
    g.add(csh);
    g.userData.shadow = csh;
    g.traverse(function (n) { if (n.isMesh && n !== csh) { n.castShadow = true; } });
    /* 静态部件合并：一个路人原来 ~20 个 draw call，合并后 ~11 个。
       关节（腿/膝/臂/肘/头）必须留独立对象，否则走路摆臂就没了。 */
    [].concat(legs, knees || [], arms || [], elbows || []).forEach(function (o) { if (o && o.userData) o.userData.keep = true; });
    if (head.userData) head.userData.keep = true;
    if (csh.userData) csh.userData.keep = true;   // 透明贴地阴影，合进去会串排序
    // 实测：整人合并 33 → 12；再把每个 keep 关节内部合并一次 → 11
    // （旧注释说“反而 +212”是把车/桌椅一起算进去了，单看人物此时是净减）
    g.userData.head = head;
    [].concat(legs, knees || [], arms || [], elbows || [], [head]).forEach(function (o) { if (o) mergeStatic(o); });
    mergeStatic(g);
    return g;
  }

  /* 巡检：红袖章 + 大盖帽 + 喇叭（挂在 head / arms 关节下，跑动时不悬空） */
  function chaser() {
    var g = person({ shirt: 0x2f4a6b, pants: 0x25313f, hat: 'cap', hatColor: 0x1f2b3a, armband: true, skin: M.skinB, noBag: true });
    var s = g.userData.s;
    // 大盖帽顶 + 帽徽：精准贴合写实头围，绑在 head 上
    var capTop = cyl(0.195 * s, 0.16 * s, 0.068 * s, 14, mat({ color: 0x16202c, roughness: 0.72 }), 0, 0.195 * s, 0.01 * s);
    var badge = box(0.044 * s, 0.044 * s, 0.018 * s, M.gold, 0, 0.145 * s, 0.165 * s);
    g.userData.head.add(capTop);
    g.userData.head.add(badge);
    // 喇叭：绑在左手肘前端
    var meg = new T.Group();
    var body = cyl(0.045 * s, 0.06 * s, 0.16 * s, 8, flat(0xdfe6ec, 0.5), 0, 0, 0);
    body.rotation.x = Math.PI / 2;
    var horn = cone(0.115 * s, 0.18 * s, flat(0xf2f5f8, 0.5), 10);
    horn.rotation.x = -Math.PI / 2;
    horn.position.z = 0.14 * s;
    meg.add(body); meg.add(horn);
    meg.position.set(0, -0.25 * s, 0.08 * s);
    g.userData.elbows[0].add(meg);
    // 右手举着小旗杆 + 红旗：绑在右手肘前端
    var flagG = new T.Group();
    flagG.position.set(0, -0.24 * s, 0.05 * s);
    flagG.rotation.x = -0.35;
    flagG.add(cyl(0.01 * s, 0.01 * s, 0.44 * s, 5, M.metalDark, 0, 0.18 * s, 0));
    flagG.add(box(0.018 * s, 0.17 * s, 0.24 * s, flat(0xd0251a, 0.7), 0, 0.30 * s, 0.12 * s));
    g.userData.elbows[1].add(flagG);
    g.userData.meg = meg;
    return g;
  }

  /* ---------------------------------------------------------------- 锅（平滑熟铁大锅 + 卷边 + 铆钉长木柄 + 锅耳） */
  /* 一口锅的“脏”决定它像不像真铁锅：炭鳞、油膜、火烤退火色、划痕。
     全部烘进一张 canvas：map 给颜色，roughnessMap 给“哪里糙哪里亮油”，
     金属度靠固定值——不额外加流派，整个锅仍是一个 mesh。 */
  var _wokTexCache = null;
  function wokIronTex() {
    if (_wokTexCache) return _wokTexCache;
    var S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d');
    // 底色：中心焦黑，锅壁往上转成退火蓝褐，锅口带一点铜亮
    var gd = x.createLinearGradient(0, S, 0, 0);
    gd.addColorStop(0.00, '#2a1f16');   // 锅心（积碳但能反一点火光）
    gd.addColorStop(0.28, '#2e2319');
    gd.addColorStop(0.55, '#2a2118');
    gd.addColorStop(0.78, '#3d3226');   // 退火色
    gd.addColorStop(0.92, '#5d4a35');
    gd.addColorStop(1.00, '#8a6f4e');   // 锅口磨亮
    x.fillStyle = gd; x.fillRect(0, 0, S, S);
    // 炭鳞：不规则深色斑块（熟铁的鳞片感）
    for (var i = 0; i < 520; i++) {
      var px = Math.random() * S, py = Math.random() * S * 0.86;
      var rr = 2 + Math.random() * 9;
      var a = 0.10 + Math.random() * 0.20;
      x.beginPath(); x.ellipse(px, py, rr, rr * (0.5 + Math.random() * 0.7), Math.random() * 3.14, 0, 6.283);
      x.fillStyle = 'rgba(8,6,4,' + a.toFixed(3) + ')';
      x.fill();
    }
    // 亮油点：锅心附近的反光点
    for (var j = 0; j < 90; j++) {
      var ox = Math.random() * S, oy = S * (0.5 + Math.random() * 0.5);
      x.beginPath(); x.arc(ox, oy, 1 + Math.random() * 3.2, 0, 6.283);
      x.fillStyle = 'rgba(210,180,140,' + (0.04 + Math.random() * 0.10).toFixed(3) + ')';
      x.fill();
    }
    // 刮划痕：沿锅壁方向的细长弧线
    x.lineWidth = 1;
    for (var k = 0; k < 26; k++) {
      var yy = S * (0.25 + Math.random() * 0.7), len = 40 + Math.random() * 220;
      var x0 = Math.random() * S;
      x.beginPath(); x.moveTo(x0, yy); x.quadraticCurveTo(x0 + len * 0.5, yy - 3 + Math.random() * 6, x0 + len, yy);
      x.strokeStyle = 'rgba(160,140,110,' + (0.05 + Math.random() * 0.09).toFixed(3) + ')';
      x.stroke();
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = T.RepeatWrapping; t.repeat.x = 3; t.anisotropy = 4;
    if ('colorSpace' in t && T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    _wokTexCache = t;
    return t;
  }
  // 粗糙度贴图：锅口磨亮（滑）、锅心积碳（糙）
  var _wokRough = null;
  function wokRoughTex() {
    if (_wokRough) return _wokRough;
    var S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d');
    var gd = x.createLinearGradient(0, S, 0, 0);
    gd.addColorStop(0.0, '#c8c8c8');   // 锅心：很糙（哑光积碳）
    gd.addColorStop(0.45, '#a8a8a8');
    gd.addColorStop(0.8, '#6e6e6e');
    gd.addColorStop(1.0, '#3a3a3a');   // 锅口：磨光反光
    x.fillStyle = gd; x.fillRect(0, 0, S, S);
    for (var i = 0; i < 300; i++) {
      x.beginPath(); x.arc(Math.random() * S, Math.random() * S, 1 + Math.random() * 5, 0, 6.283);
      x.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.10).toFixed(3) + ')';
      x.fill();
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = T.RepeatWrapping; t.repeat.x = 3;
    if ('colorSpace' in t && T.NoColorSpace) t.colorSpace = T.NoColorSpace;
    _wokRough = t;
    return t;
  }
  // 油膜羽化遮罩：没这个，锅心就是一个边缘锋利的黑洞
  var _oilA = null;
  function oilAlphaTex() {
    if (_oilA) return _oilA;
    var S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d');
    var gd = x.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.5);
    gd.addColorStop(0.0, '#ffffff');
    gd.addColorStop(0.55, '#c8c8c8');
    gd.addColorStop(0.85, '#3a3a3a');
    gd.addColorStop(1.0, '#000000');
    x.fillStyle = gd; x.fillRect(0, 0, S, S);
    var t = new T.CanvasTexture(c);
    if ('colorSpace' in t && T.NoColorSpace) t.colorSpace = T.NoColorSpace;
    _oilA = t;
    return t;
  }

  function makeWok(r) {
    r = r || 0.42;
    var g = new T.Group();
    // 柔和流畅的 12 点锅弧剖面，36 段平滑着色，彻底告别粗糙灰多边形
    var pts = [
      [0.0, 0.0], [0.22, 0.004], [0.44, 0.018], [0.64, 0.048],
      [0.80, 0.098], [0.91, 0.165], [0.975, 0.245], [1.01, 0.31],
      [1.045, 0.325], [1.03, 0.335], [0.985, 0.315]
    ].map(function (p) { return new T.Vector2(p[0] * r, p[1] * r); });
    var geo = new T.LatheGeometry(pts, 36);
    var wm = mat({ color: 0x8d7a63, map: wokIronTex(), roughnessMap: wokRoughTex(), roughness: 0.62, metalness: 0.78, flatShading: false, side: T.DoubleSide });
    var m = new T.Mesh(geo, wm);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    // 锅心油膜：一层薄薄的高光面，让“热油”看得见（只 1 个圆盘，几乎不花性能）
    var oil = new T.Mesh(new T.CircleGeometry(r * 0.68, 40), mat({ color: 0x2b2016, roughness: 0.10, metalness: 0.95, transparent: true, opacity: 0.55, alphaMap: oilAlphaTex(), depthWrite: false, emissive: 0x3a2410, emissiveIntensity: 0.5 }));
    oil.rotation.x = -Math.PI / 2;
    oil.position.y = r * 0.075;
    g.add(oil);
    // 锅口圆润卷边
    var lip = new T.Mesh(new T.TorusGeometry(r * 1.015, 0.016, 10, 44), mat({ color: 0xa88d63, roughness: 0.28, metalness: 0.9 }));
    lip.rotation.x = Math.PI / 2;
    lip.position.y = r * 0.322;
    g.add(lip);
    // 长木柄（朝右后方伸出，带金属铆钉套箍，符合右手颠锅习惯）
    var hG = new T.Group();
    hG.position.set(r * 0.86, r * 0.31, r * 0.46);
    hG.rotation.set(0, -0.48, 0.24);
    var collar = cyl(0.020, 0.026, 0.09, 12, M.metalDark, 0.045, 0, 0);
    collar.rotation.z = Math.PI / 2;
    hG.add(collar);
    var grip = cyl(0.022, 0.028, 0.28, 12, mat({ map: TX.wood, color: 0x8f5528, roughness: 0.65 }), 0.21, 0, 0);
    grip.rotation.z = Math.PI / 2;
    hG.add(grip);
    var endCap = new T.Mesh(new T.SphereGeometry(0.022, 10, 8), M.metalDark);
    endCap.position.set(0.35, 0, 0);
    hG.add(endCap);
    g.add(hG);
    // 对侧半圆铁锅耳（-x 侧）
    var ear = new T.Mesh(new T.TorusGeometry(0.056, 0.011, 8, 14, Math.PI), M.iron);
    ear.position.set(-r * 1.02, r * 0.30, 0);
    ear.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    g.add(ear);
    // 高级铁锅金边装饰环（Lv.3+ 显示）
    var rim = new T.Mesh(new T.TorusGeometry(r * 1.02, 0.013, 10, 36), M.gold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = r * 0.326;
    rim.visible = false;
    g.add(rim);
    // handleG 必须放进这里的 userData（下面整体赋值会覆盖之前挂的字段）
    g.userData = { body: m, mat: wm, rim: rim, handleG: hG };
    return g;
  }

  /* ---------------------------------------------------------------- 摊位 */
  function stall() {
    var g = new T.Group();
    var W = 4.2, D = 1.7, H = 0.86;   // 宽（沿 z）、深（沿 x）、台面高

    // 台面
    var top = box(D, 0.16, W, M.wood, 0, H, 0);
    g.add(top);
    g.add(box(D + 0.08, 0.06, W + 0.06, M.woodDeep, 0, H - 0.11, 0));
    // 桌腿
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        g.add(cyl(0.07, 0.085, H - 0.09, 6, M.woodDeep, sx * (D / 2 - 0.16), (H - 0.09) / 2, sz * (W / 2 - 0.2)));
      });
    });
    // 前挡布（朝街 = -x）
    var cloth = box(0.05, 0.56, W - 0.22, M.stripe, -D / 2 - 0.01, H - 0.42, 0);
    g.add(cloth);

    // 后挡板（朝摊主一侧，挂勾）
    g.add(box(0.06, 0.5, W - 0.3, M.wood2, D / 2 + 0.02, H - 0.4, 0));

    // 锅嵌在台面靠前
    var wokR = 0.42;
    var wokGroup = new T.Group();
    wokGroup.position.set(-0.14, H + 0.10, 0.35);
    var wok = makeWok(wokR);
    wokGroup.add(wok);
    // 灶圈（留在台面上，颠锅时锅体抬起、灶圈不动）
    var ring = cyl(wokR * 0.94, wokR * 0.84, 0.14, 24, mat({ color: 0x2c3036, roughness: 0.65, metalness: 0.45 }), -0.14, H + 0.06, 0.35);
    g.add(ring);
    // 不锈钢炒菜锅铲：结构连贯，铲头斜搭在锅底右侧，长木柄自然搭出右锅沿
    var spat = new T.Group();
    // 铲子要躺在锅里、柄向右上抬出锅沿——俯视时才能看出“有人握着在铲”
    spat.position.set(0.14, 0.035, -0.04);
    spat.rotation.set(0.06, -0.34, 0.46);
    // 铲头：暗钢而不是亮白（白块跟黑锅对比太跳，像贴了张纸）
    var steelM = mat({ color: 0x767f88, roughness: 0.34, metalness: 0.86, flatShading: false });
    var steelDark = mat({ color: 0x4a525a, roughness: 0.46, metalness: 0.8, flatShading: false });
    // 微翘铲面：前宽后窄的梯形（用缩放后的 box 装，不新增面数）
    var blade = box(0.125, 0.007, 0.108, steelM, -0.16, -0.012, 0);
    blade.rotation.z = -0.22;
    blade.scale.set(1, 1, 1);
    spat.add(blade);
    // 铲口前缘：一条窄折边，让铲头有“收口”的厚度感
    var lipEdge = box(0.030, 0.010, 0.108, steelDark, -0.222, 0.004, 0);
    lipEdge.rotation.z = -0.30;
    spat.add(lipEdge);
    // 铲颈：两段小折弯，代替一根直杆（看起来是“焊接的”，不是插了根铁棍）
    var neckA = cyl(0.0085, 0.0105, 0.055, 8, steelDark, -0.085, 0.004, 0);
    neckA.rotation.z = Math.PI / 2 - 0.34;
    spat.add(neckA);
    var sRod = cyl(0.0075, 0.0085, 0.36, 10, steelM, 0.075, 0, 0);
    sRod.rotation.z = Math.PI / 2;
    spat.add(sRod);
    // 胡桃木圆润握柄
    var sGrip = cyl(0.015, 0.018, 0.20, 10, mat({ map: TX.wood, color: 0x7a441e, roughness: 0.62 }), 0.30, 0, 0);
    sGrip.rotation.z = Math.PI / 2;
    spat.add(sGrip);
    var sHook = new T.Mesh(new T.TorusGeometry(0.014, 0.004, 6, 10), steelM);
    sHook.position.set(0.41, 0, 0);
    spat.add(sHook);
    wokGroup.add(spat);

    /* ---------------- 第一人称炒菜的手 ----------------
       之前锅里只有一把悬空的铲子，看着像「铲子自己在炒」。
       现在给右手（握铲）和左手（扶锅沿）各建一条低面数手臂：
       右手挂在 spat 上 → 翻炒/颠锅动画会自动带着手一起动。
       两条手臂各自 mergeStatic，各只要 1~2 个 draw call。 */
    var skinHand = mat({ color: 0xe9be95, roughness: 0.8 });
    var cuffMat = mat({ color: 0x8f3a28, roughness: 0.9 });
    // 握拳：手是「从侧面捾住柄」的，所以指头要在柄轴方向上排开（局部 Y = 柄轴），
    // 每根手指横跨手柄、向掌心弯下去；镜头在上方时看到的是四道指背 + 拇指。
    function makeFist() {
      var a = new T.Group();
      a.add(cyl(0.032, 0.045, 0.23, 10, skinHand, 0, -0.135, 0));      // 前臂（向外伸）
      a.add(cyl(0.048, 0.052, 0.10, 10, cuffMat, 0, -0.255, 0));       // 袖口
      a.add(box(0.086, 0.105, 0.098, skinHand, 0.004, 0.006, 0));      // 掌（沿柄轴拉长）
      for (var i = 0; i < 4; i++) {                                     // 四道指背：沿柄轴排开
        var fy = -0.036 + i * 0.024;
        a.add(box(0.030, 0.021, 0.092 - i * 0.004, skinHand, 0.040, fy, 0.004));
        a.add(box(0.020, 0.017, 0.070, skinHand, 0.056, fy, -0.008));   // 指节弯向掌心
      }
      a.add(box(0.034, 0.088, 0.030, skinHand, 0.020, -0.004, 0.046));  // 拇指压在柄上
      a.add(box(0.026, 0.052, 0.024, skinHand, 0.006, 0.020, 0.052));   // 拇指第二段
      mergeStatic(a);
      return a;
    }
    // 两只手都放在「锅」的局部坐标系里：锅心＝原点，锅沿半径 wokR。
    // 这样不受铲子自身旋转影响，前臂永远朝锅外伸出去。
    // 手挂在锅柄上（hG 局部 +X 就是柄朝外的方向），差一个 90° 就是手握柄的姿势
    var rHand = makeFist();
    rHand.position.set(0.205, 0, 0);
    rHand.rotation.set(0, 0, 1.52);
    rHand.scale.setScalar(1.08);
    wok.userData.handleG.add(rHand);



    // 菜品容器：按食谱参数化生成（新菜只需在 FOOD_RECIPES 加一条）
    // main=1 的部件共用 foodMat —— world.js 靠改它的颜色表现「生→熟→糊」
    var food = new T.Group();
    food.position.y = wokR * 0.08;
    var foodMat = M.rice.clone();
    var foodMat2 = M.veg.clone();
    var foodMat3 = M.chili.clone();
    /* shape: cube 块 / strip 条 / ring 圈 / ball 粒 / flat 薄片
       s: [wMin,wMax, hMin,hMax, dMin,dMax]  c: 颜色  main: 主料 */
    var FOOD_RECIPES = {
      rice: [{ n: 18, shape: 'cube', s: [0.026, 0.046, 0.014, 0.028, 0.024, 0.042], main: 1 },
             { n: 4, shape: 'cube', s: [0.03, 0.05, 0.018, 0.03, 0.028, 0.046], c: 0xf2c94c },
             { n: 4, shape: 'cube', s: [0.018, 0.028, 0.010, 0.018, 0.016, 0.024], c: 0x4faa4a }],
      noodle: [{ n: 14, shape: 'strip', s: [0.13, 0.19, 0.008, 0.012, 0.024, 0.030], main: 1 },
               { n: 4, shape: 'flat', s: [0.034, 0.048, 0.006, 0.010, 0.026, 0.036], c: 0x4faa4a }],
      squid: [{ n: 10, shape: 'ring', s: [0, 0, 0, 0, 0, 0], main: 1 },
              { n: 3, shape: 'cube', s: [0.028, 0.038, 0.014, 0.020, 0.024, 0.032], c: 0xd23b2a },
              { n: 2, shape: 'flat', s: [0.030, 0.040, 0.008, 0.012, 0.026, 0.034], c: 0xe8dcb0 }],
      chowmein: [{ n: 16, shape: 'strip', s: [0.10, 0.15, 0.006, 0.009, 0.012, 0.017], main: 1 },
                 { n: 5, shape: 'cube', s: [0.016, 0.026, 0.010, 0.016, 0.014, 0.022], c: 0xf3ecd0 },
                 { n: 3, shape: 'flat', s: [0.030, 0.042, 0.006, 0.010, 0.024, 0.032], c: 0x4faa4a }],
      tofu: [{ n: 14, shape: 'cube', s: [0.036, 0.052, 0.028, 0.040, 0.034, 0.048], main: 1 },
             { n: 5, shape: 'cube', s: [0.014, 0.022, 0.010, 0.016, 0.012, 0.020], c: 0xc0392b },
             { n: 3, shape: 'cube', s: [0.010, 0.016, 0.008, 0.012, 0.010, 0.016], c: 0x4faa4a }],
      chicken: [{ n: 12, shape: 'cube', s: [0.038, 0.058, 0.026, 0.040, 0.036, 0.052], main: 1 },
                { n: 6, shape: 'strip', s: [0.040, 0.062, 0.008, 0.012, 0.012, 0.018], c: 0xa8201a },
                { n: 3, shape: 'ball', s: [0.012, 0.018, 0, 0, 0, 0], c: 0xe8dcb0 }],
      beef: [{ n: 12, shape: 'strip', s: [0.075, 0.115, 0.014, 0.020, 0.022, 0.030], main: 1 },
             { n: 4, shape: 'flat', s: [0.030, 0.042, 0.008, 0.012, 0.026, 0.034], c: 0xe8dcb0 },
             { n: 3, shape: 'cube', s: [0.014, 0.022, 0.010, 0.016, 0.014, 0.020], c: 0x2f7a3a }],
      scallop: [{ n: 8, shape: 'ball', s: [0.022, 0.032, 0, 0, 0, 0], main: 1 },
                { n: 9, shape: 'cube', s: [0.010, 0.016, 0.008, 0.012, 0.010, 0.015], c: 0xf3ecd0 },
                { n: 4, shape: 'strip', s: [0.020, 0.034, 0.005, 0.008, 0.010, 0.014], c: 0x4faa4a }],
      stinky: [{ n: 10, shape: 'cube', s: [0.040, 0.056, 0.030, 0.042, 0.038, 0.052], main: 1 },
               { n: 4, shape: 'flat', s: [0.028, 0.040, 0.008, 0.012, 0.024, 0.032], c: 0x9fbf5a },
               { n: 3, shape: 'cube', s: [0.012, 0.018, 0.008, 0.014, 0.012, 0.018], c: 0xd23b2a }],
      hotsour: [{ n: 14, shape: 'strip', s: [0.14, 0.20, 0.005, 0.008, 0.010, 0.014], main: 1 },
                { n: 4, shape: 'ball', s: [0.012, 0.018, 0, 0, 0, 0], c: 0xc9a26a },
                { n: 3, shape: 'flat', s: [0.026, 0.038, 0.005, 0.008, 0.022, 0.030], c: 0xd23b2a }],
      bean: [{ n: 14, shape: 'strip', s: [0.070, 0.105, 0.010, 0.014, 0.012, 0.016], main: 1 },
             { n: 6, shape: 'cube', s: [0.012, 0.018, 0.008, 0.014, 0.012, 0.018], c: 0x8c5a2b },
             { n: 3, shape: 'strip', s: [0.020, 0.030, 0.006, 0.010, 0.010, 0.014], c: 0xa8201a }],
      coldnoodle: [{ n: 8, shape: 'flat', s: [0.070, 0.105, 0.008, 0.012, 0.075, 0.110], main: 1 },
                   { n: 3, shape: 'flat', s: [0.040, 0.060, 0.010, 0.016, 0.040, 0.058], c: 0xf2c94c },
                   { n: 4, shape: 'cube', s: [0.014, 0.022, 0.008, 0.012, 0.014, 0.020], c: 0x4faa4a }]
    };
    var foodGroups = {}, foodPieces = {};
    function regPiece(kind, mesh, x, y0, z) {
      mesh.position.set(x, y0, z);
      mesh.userData = { bx: x, by: y0, bz: z, phase: Math.random() * 6.28, amp: 0.7 + Math.random() * 0.6 };
      foodGroups[kind].add(mesh);
      foodPieces[kind].push(mesh);
    }
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function buildFood(kind) {
      var spec = FOOD_RECIPES[kind];
      if (!spec) return;
      foodGroups[kind] = new T.Group();
      foodPieces[kind] = [];
      for (var pi = 0; pi < spec.length; pi++) {
        var p = spec[pi];
        var mm = p.main ? foodMat
          : (p.c === 0x4faa4a ? foodMat2 : p.c === 0xd23b2a ? foodMat3
            : mat({ color: p.c || 0xd8c08a, roughness: 0.72, metalness: 0.02 }));
        for (var i = 0; i < p.n; i++) {
          var a = Math.random() * 6.28, rr = Math.random() * wokR * 0.56;
          var mesh;
          if (p.shape === 'ring') {
            mesh = new T.Mesh(new T.TorusGeometry(rnd(0.03, 0.045), rnd(0.010, 0.015), 5, 10), mm);
            mesh.rotation.set(Math.PI / 2 + rnd(-0.25, 0.25), rnd(0, 3), 0);
          } else if (p.shape === 'ball') {
            mesh = new T.Mesh(new T.SphereGeometry(rnd(p.s[0], p.s[1]), 6, 5), mm);
            mesh.scale.y = 0.62;
          } else if (p.shape === 'strip') {
            mesh = box(rnd(p.s[0], p.s[1]), rnd(p.s[2], p.s[3]), rnd(p.s[4], p.s[5]), mm);
            mesh.rotation.set(rnd(-0.2, 0.2), rnd(0, 3.14), rnd(-0.2, 0.2));
          } else if (p.shape === 'flat') {
            mesh = box(rnd(p.s[0], p.s[1]), rnd(p.s[2], p.s[3]), rnd(p.s[4], p.s[5]), mm);
            mesh.rotation.set(rnd(-0.08, 0.08), rnd(0, 3.14), rnd(-0.08, 0.08));
          } else {
            mesh = box(rnd(p.s[0], p.s[1]), rnd(p.s[2], p.s[3]), rnd(p.s[4], p.s[5]), mm);
            mesh.rotation.y = Math.random() * 3;
          }
          regPiece(kind, mesh, Math.cos(a) * rr, 0.012 + Math.random() * 0.028, Math.sin(a) * rr);
        }
      }
      foodGroupAdd(kind);
    }
    function foodGroupAdd(kind) {
      food.add(foodGroups[kind]);
      foodGroups[kind].visible = false;
    }
    Object.keys(FOOD_RECIPES).forEach(buildFood);
    if (foodGroups.rice) foodGroups.rice.visible = true;
    food.visible = false;
    wokGroup.add(food);
    g.add(wokGroup);

    // 灶口火（锅底下伸出来）
    var fire = new T.Group();
    fire.position.set(-0.14, H - 0.02, 0.35);
    for (var f = 0; f < 5; f++) {
      var fl = cone(0.05 + Math.random() * 0.04, 0.16 + Math.random() * 0.14,
        f % 2 ? M.fire : M.fireCore, 5);
      fl.position.set((Math.random() - .5) * 0.2, -0.06, (Math.random() - .5) * 0.2);
      fl.rotation.z = (Math.random() - .5) * 0.4;
      fire.add(fl);
    }
    fire.visible = false;
    g.add(fire);

    // 台面摆件：油罐、调料碟、葱花盒、筷子筒、盘子摞
    // 台面上的三只调料罐已由右侧 UI 撒料按钮代替——3D 版留在桌上只会像散落的积木，删掉
    // 盘子摞：以前是 5 个同尺寸白圆柱直接昱着，侧看就是一个白饼浮在桌沿。
    // 改成带盘沿的渐变盘面 + 盘底暗边，并往锅边讲过一点（z -1.2 → -0.95），不再贴着视角里的桌角
    for (var d2 = 0; d2 < 5; d2++) {
      var ply = H + 0.085 + d2 * 0.017;
      g.add(cyl(0.155, 0.128, 0.012, 16, mat({ color: 0xe9dfcb, roughness: 0.72, metalness: 0.03 }), 0.30, ply, -0.95));
      g.add(cyl(0.126, 0.118, 0.004, 16, flat(0xd8cbb2, 0.85), 0.30, ply + 0.008, -0.95));
    }
    // 筷子筒
    g.add(cyl(0.05, 0.055, 0.18, 8, M.wood2, 0.34, H + 0.11, 1.4));
    // 油瓶
    g.add(cyl(0.05, 0.055, 0.22, 10, mat({ color: 0xd9b04a, roughness: 0.3, metalness: 0.1 }), 0.36, H + 0.13, -0.7));
    // 摊角复古暖光台灯（3D 建模，给铁锅与食客打上电影感暖金侧光）
    var dLamp = new T.Group();
    dLamp.position.set(-0.22, H + 0.08, -0.72);
    dLamp.rotation.y = 0.55;
    dLamp.add(cyl(0.09, 0.11, 0.03, 12, M.iron, 0, 0.015, 0));
    dLamp.add(cyl(0.012, 0.014, 0.44, 8, M.iron, 0, 0.23, 0));
    var neckArm = cyl(0.010, 0.010, 0.20, 8, M.iron, 0.06, 0.47, 0);
    neckArm.rotation.z = -0.68;
    dLamp.add(neckArm);
    var dShade = cone(0.11, 0.12, mat({ color: 0x2b2d32, roughness: 0.42, metalness: 0.55 }), 14);
    dShade.position.set(0.14, 0.48, 0);
    dShade.rotation.z = -0.55;
    dLamp.add(dShade);
    var dBulb = sph(0.042, basic({ color: 0xffe4a8 }), 10);
    dBulb.position.set(0.16, 0.44, 0);
    dLamp.add(dBulb);
    g.add(dLamp);

    // 棚架（支摊时才立起来）
    var canopy = new T.Group();
    [-1, 1].forEach(function (sz) {
      [-1, 1].forEach(function (sx) {
        var pole = cyl(0.026, 0.030, 2.3, 6, M.metalDark, sx * (D / 2 - 0.06), 1.15, sz * (W / 2 - 0.12));
        canopy.add(pole);
      });
    });
    var awning = new T.Mesh(new T.BoxGeometry(D + 0.7, 0.07, W + 0.5), M.stripe);
    awning.position.set(-0.30, 2.96, 0);   // 抬高并前移：2.78 时棚沿正好压在镜头上方，横屏会在天空切出一条红带
    awning.rotation.z = -0.06;
    awning.castShadow = true;
    canopy.add(awning);
    // 棚前沿小垂布
    var valance = box(0.04, 0.24, W + 0.5, M.red, -D / 2 - 0.36, 2.64, 0);
    canopy.add(valance);
    // 升级装饰：棚前沿彩灯串（折叠摊 Lv.2+ 点亮）
    var fairy = new T.Group();
    var fColors = [0xffe08a, 0xff7a5a, 0x8ef0b0, 0x9fd0ff];
    for (var fb = -5; fb <= 5; fb++) {
      var fBulb = sph(0.042, basic({ color: fColors[(fb + 10) % fColors.length] }), 6);
      fBulb.position.set(-D / 2 - 0.38, 2.48 - Math.abs(fb % 2) * 0.05, fb * 0.38);
      fairy.add(fBulb);
    }
    fairy.visible = false;
    canopy.add(fairy);
    canopy.visible = false;
    g.add(canopy);

    // 招牌（棚上，自发光；盘店后可切换为老店金匾）
    var sign = new T.Group();
    var board = box(0.08, 0.52, 2.5, M.redDark, 0, 3.24, 0);
    sign.add(board);
    var signTrim = box(0.10, 0.58, 2.58, M.gold, 0, 3.24, 0);
    signTrim.visible = false;
    sign.add(signTrim);
    var face = signBoard(2.42, 0.44, '铁锅炒饭', { bg: '#7a1d10', fg: '#ffd98f', size: 56 });
    face.rotation.y = -Math.PI / 2;
    face.position.set(-0.055, 3.24, 0);
    sign.add(face);
    var face2 = signBoard(2.42, 0.44, '铁锅炒饭', { bg: '#7a1d10', fg: '#ffd98f', size: 56 });
    face2.rotation.y = Math.PI / 2;
    face2.position.set(0.055, 3.24, 0);
    sign.add(face2);
    sign.visible = false;
    g.add(sign);

    // 吊灯泡（挂在偏左侧高处，不挡正视顾客的视线）
    var lampG = new T.Group();
    lampG.position.set(-0.32, 2.68, 1.42);
    lampG.add(cyl(0.008, 0.008, 0.5, 4, M.black, 0, 0.25, 0));
    var bulb = sph(0.075, M.bulb, 10);
    lampG.add(bulb);
    var shade = cone(0.17, 0.16, M.metalDark, 10);
    shade.position.y = 0.09;
    lampG.add(shade);
    g.add(lampG);

    // 蒸汽源位置
    var steamAt = new T.Vector3(-0.14, H + 0.14, 0.35);

    g.userData = {
      wok: wokGroup, wokMesh: wok, spatula: spat,
      food: food, foodGroups: foodGroups, foodPieces: foodPieces, foodMat: foodMat, fire: fire,
      canopy: canopy, fairy: fairy, sign: sign, signTrim: signTrim, signFaces: [face, face2],
      steamAt: steamAt, top: H, parts: [canopy, sign, lampG]
    };
    return g;
  }

  /* ---------------------------------------------------------------- 街道（沿 -Z 延伸） */
  var STORE_SIGNS = ['烧烤', '奶茶', '炸串', '水果', '手机贴膜', '兰州拉面', '卤味', '小炒', '麻辣烫', '修表', '烟酒', '理发'];
  var SIGN_BG = ['#151520', '#2a1220', '#0e2028', '#22150c', '#101a30'];
  var BLADE_SIGNS = ['夜市', '烧烤', '啤酒', '面馆', '龙虾', '炒粉', '卤味', '茶', '牛排', '米粉', '鱿鱼', '包子'];
  var BLADE_BG = ['#b0282f', '#1e6b52', '#1b3f7a', '#c46a12', '#7a1f4f', '#2a2a33'];
  var STALL_SIGNS = ['现炒', '烤串', '糖水', '水果', '炒粉', '鱿鱼', '卤味', '凉皮', '牛肉面', '糖葫芦', '烤冷面', '麻辣烫'];

  /* 竖排竖招牌纹理（骑车迎面就看得见） */
  function bladeTex(text, opt) {
    opt = opt || {};
    var key = 'B' + text + (opt.bg || '') + (opt.fg || '');
    if (signCache[key]) return signCache[key];
    var W = 96, H = 288;
    var o = cv(W, H);
    o.x.fillStyle = opt.bg || '#b0282f';
    o.x.fillRect(0, 0, W, H);
    o.x.strokeStyle = 'rgba(255,232,180,.92)';
    o.x.lineWidth = 5;
    o.x.strokeRect(4, 4, W - 8, H - 8);
    o.x.font = 'bold 68px "PingFang SC","Microsoft YaHei",sans-serif';
    o.x.textAlign = 'center';
    o.x.textBaseline = 'middle';
    o.x.shadowColor = 'rgba(255,190,110,.95)';
    o.x.shadowBlur = 16;
    o.x.fillStyle = opt.fg || '#ffe9b8';
    var ch = text.split('');
    var step = H / (ch.length + 0.5);
    for (var i = 0; i < ch.length; i++) {
      o.x.fillText(ch[i], W / 2, step * (i + 0.78));
      o.x.fillText(ch[i], W / 2, step * (i + 0.78));
    }
    o.x.shadowBlur = 0;
    var t = tex(o.c);
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    signCache[key] = t;
    return t;
  }

  /* 挑出式灯箱：垂直于墙面，沿街骑行时迎面可见 */
  function bladeSign(text, opt) {
    opt = opt || {};
    var g = new T.Group();
    var w = opt.w || 0.46, h = opt.h || 1.6;
    g.add(box(w + 0.06, h + 0.06, 0.1, M.dark, 0, 0, 0));
    var m = basic({ map: bladeTex(text, opt) });
    [1, -1].forEach(function (sz) {
      var p = plane(w, h, m);
      p.position.z = sz * 0.055;
      if (sz < 0) p.rotation.y = Math.PI;
      g.add(p);
    });
    return g;
  }

  /* 路边小摊（靠路牙，骑车迎面就能看到亮帐篷） */
  function streetStall(x, z, ry) {
    var g = new T.Group();
    g.position.set(x, 0.16, z);
    g.rotation.y = ry || 0;
    var w = 1.5, d = 2.2, h = 2.05;
    // 四根支架
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      g.add(cyl(0.03, 0.03, h, 5, M.metalDark, c[0] * w / 2, h / 2, c[1] * d / 2));
    });
    // 帐篷（亮色，低角度看上去最好认）
    var cm = flat([0xe0553a, 0x2f8f6a, 0xd8a02a, 0x3568a8][(Math.random() * 4) | 0], 0.85,
      { emissive: 0x2a1610 });
    var canopy = box(w + 0.18, 0.09, d + 0.18, cm, 0, h + 0.04, 0);
    canopy.rotation.x = 0.035;
    g.add(canopy);
    // 帐篷前沿鲜条
    g.add(box(w + 0.2, 0.16, 0.06, flat(0xfff2d2, 0.8), 0, h - 0.06, d / 2 + 0.09));
    // 台面 + 货
    g.add(box(w * 0.9, 0.08, d * 0.8, flat(0xcf9a5e, 0.85), 0, 0.82, 0));
    var TOP = 0.86;
    var styro = flat(0xf2ece0, 0.75);
    var crateG = flat(0x5f9e3f, 0.8), crateB = flat(0x3568a8, 0.8), crateR = flat(0xb8492f, 0.8);
    // 泡沫箱堆（叠两层，错开）
    for (var f1 = 0; f1 < 2; f1++) {
      var bx = -w * 0.28 + f1 * 0.2, bz = -d * 0.2 + f1 * 0.12;
      g.add(box(0.42, 0.26, 0.34, styro, bx, TOP + 0.13, bz));
      g.add(box(0.42, 0.05, 0.05, flat(0xd8483a, 0.8), bx, TOP + 0.2, bz + 0.18));
    }
    // 泡沫盒小堆（散在右侧）
    for (var f2 = 0; f2 < 3; f2++) {
      g.add(box(0.2, 0.12, 0.16, styro, w * 0.24 + (f2 % 2) * 0.02, TOP + 0.06 + f2 * 0.12, d * 0.16 + f2 * 0.03));
    }
    // 果筐 + 水果堆
    [[-0.04, 0.26, crateG, 0xe8a12a], [0.22, -0.24, crateB, 0xd9553a]].forEach(function (cf) {
      var cx = cf[0] * w, cz = cf[1] * d;
      g.add(box(0.34, 0.2, 0.28, cf[2], cx, TOP + 0.1, cz));
      for (var q = 0; q < 6; q++) {
        var fr = sph(0.055 + Math.random() * 0.02, flat(cf[3], 0.8), 6);
        fr.position.set(cx + (Math.random() - 0.5) * 0.24, TOP + 0.21 + (q > 3 ? 0.07 : 0), cz + (Math.random() - 0.5) * 0.18);
        g.add(fr);
      }
    });
    // 煤气罐 + 小锅
    var gas = cyl(0.11, 0.11, 0.34, 8, flat(0x9aa2a8, 0.6), -w * 0.3, TOP + 0.17, d * 0.24);
    g.add(gas);
    g.add(cyl(0.028, 0.028, 0.07, 6, M.metalDark, -w * 0.3, TOP + 0.37, d * 0.24));
    // 价签小牌
    var pr = signBoard(0.3, 0.16, ['5元', '10元3串', '现炒', '8元'][(Math.random() * 4) | 0], {
      bg: '#fff6e0', fg: '#c0392b', size: 40
    });
    pr.position.set(w * 0.2, TOP + 0.42, d * 0.3);
    pr.rotation.x = -0.22;
    g.add(pr);
    // 摊前塑料凳
    [[-w * 0.42, d * 0.55], [w * 0.46, d * 0.42]].forEach(function (st) {
      var stoolM = flat(Math.random() < 0.5 ? 0xd8483a : 0x3568a8, 0.85);
      g.add(cyl(0.14, 0.12, 0.06, 8, stoolM, st[0], 0.34, st[1]));
      for (var lg = 0; lg < 4; lg++) {
        g.add(cyl(0.014, 0.014, 0.32, 4, M.metalDark,
          st[0] + (lg % 2 ? 0.09 : -0.09), 0.17, st[1] + (lg < 2 ? 0.09 : -0.09)));
      }
    });
    // 摊主（部分摊位有人，背对着街站台后）
    if (Math.random() < 0.72) {
      var vd = person({ shirt: [0xe9e2d2, 0xd8432a, 0x2f6473, 0x5f9e3f][(Math.random() * 4) | 0], hair: 'short' });
      vd.position.set((Math.random() - 0.5) * w * 0.5, 0, -d * 0.52);
      vd.rotation.y = Math.PI + (Math.random() - 0.5) * 0.5;
      vd.scale.setScalar(0.94);
      g.add(vd);
    } else {
      // 没人也要有“在营业”的痕迹：挂着的塑料袋 + 抹布
      var bag = box(0.16, 0.26, 0.1, flat(0xe8e4d8, 0.85), -w * 0.36, 0.66, d * 0.46);
      g.add(bag);
      for (var bk = 0; bk < 3; bk++) g.add(box(0.13, 0.24, 0.02, flat(0xf4f0e4, 0.8), -w * 0.36 + bk * 0.05, 0.64, d * 0.46));
    }
    // 地上的纸箱/水桶
    if (Math.random() < 0.6) {
      var cbox = box(0.36, 0.24, 0.3, flat(0xc7a878, 0.9), w * 0.58, 0.12, d * 0.68);
      cbox.rotation.y = Math.random() * 0.8;
      g.add(cbox);
    }
    if (Math.random() < 0.5) g.add(cyl(0.13, 0.11, 0.26, 8, flat(0x3f7fbf, 0.85), -w * 0.62, 0.13, d * 0.62));
    // 摊头横幅（有字，远看就知道是什么摊）
    var bn = signBoard(w * 0.92, 0.32, STALL_SIGNS[(Math.random() * STALL_SIGNS.length) | 0], {
      bg: ['#c0392b', '#d4821a', '#2f7f5f', '#2b4c8c'][(Math.random() * 4) | 0],
      fg: '#ffe9b8', size: 62
    });
    bn.position.set(0, h - 0.3, d / 2 + 0.14);
    g.add(bn);
    // 油烟/蒸汽（慢速飘动，让摊子看起来在开火）
    var vapM = new T.MeshBasicMaterial({
      map: TX.blobSoft, color: 0xffd8b0, transparent: true, opacity: 0.1,
      blending: T.AdditiveBlending, depthWrite: false
    });
    var vap = plane(0.7, 1.5, vapM);
    vap.position.set(0.1, 1.35, 0.1);
    vap.userData.vapor = 1;
    g.add(vap);
    // 摊上挂的小灯
    var bulb = sph(0.07, M.bulb, 6);
    bulb.position.set(0, h - 0.22, d / 2 - 0.1);
    g.add(bulb);
    var gl = plane(1.3, 1.15, new T.MeshBasicMaterial({
      map: TX.blobSoft, color: 0xffb066, transparent: true, opacity: 0.16,
      blending: T.AdditiveBlending, depthWrite: false
    }));
    gl.rotation.y = 0;
    gl.position.set(0, 1.35, d / 2 + 0.02);
    g.add(gl);
    // 摊前的暖光池（夜市要看得见东西）
    var pool = plane(2.6, 2.6, new T.MeshBasicMaterial({
      map: TX.blobSoft, color: 0xffa45a, transparent: true, opacity: 0.13,
      blending: T.AdditiveBlending, depthWrite: false
    }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.02, 0);
    g.add(pool);
    return g;
  }

  function storefront(w, h, d, opt) {
    var g = new T.Group();
    var wall = wallMats[(Math.random() * wallMats.length) | 0];
    // 关键修复：X 方向是进深 d(3.2)，Z 方向是面宽 w(7.0)，之前写反导致墙体凸出 1.9m 挡住摊位左侧！
    g.add(box(d, h, w, wall, 0, h / 2, 0));
    // 卷帘门 / 玻璃门
    var lit = opt.lit !== false && Math.random() < 0.72;
    var doorH = 2.5;
    var doorM = lit
      ? basic({ color: Math.random() < 0.35 ? 0xffe6b0 : 0xffd79a })
      : M.shutterT;
    var door = box(0.1, doorH, w * 0.56, doorM, -d / 2 - 0.04, doorH / 2 + 0.16, 0);
    g.add(door);
    // 门里透出来的暖光块（比纯色门更像有人）
    if (lit) {
      var glow = plane(w * 0.5, doorH * 0.8, new T.MeshBasicMaterial({
        map: TX.blobSoft, color: 0xffd9a0, transparent: true, opacity: 0.5,
        blending: T.AdditiveBlending, depthWrite: false
      }));
      glow.rotation.y = -Math.PI / 2;
      glow.position.set(-d / 2 - 0.12, doorH / 2 + 0.2, 0);
      g.add(glow);
    }
    // 雨棚
    if (Math.random() < 0.82) {
      var aw = box(1.1, 0.06, w * 0.8, Math.random() < 0.5 ? M.stripe : flat(0xcf6a3a, 0.85), -d / 2 - 0.55, doorH + 0.55, 0);
      aw.rotation.z = 0.1;
      g.add(aw);
    }
    // 挑出式竖招牌：骑车迎面能看到，夜市感的关键
    if (Math.random() < 0.75) {
      var bt = BLADE_SIGNS[(Math.random() * BLADE_SIGNS.length) | 0];
      var bl = bladeSign(bt, {
        bg: BLADE_BG[(Math.random() * BLADE_BG.length) | 0],
        fg: ['#ffe9b8', '#fff4d6', '#a8f0d8'][(Math.random() * 3) | 0]
      });
      bl.position.set(-d / 2 - 0.34, doorH + 1.75, (Math.random() < 0.5 ? -1 : 1) * w * 0.28);
      g.add(bl);
      if (Math.random() < 0.5) bl.scale.setScalar(1.18);
    }
    // 招牌（朝街面 +x 方向？这里是 -x 面）—— 用两面牌，保证从任何角度都看到
    var st = STORE_SIGNS[(Math.random() * STORE_SIGNS.length) | 0];
    var sTexSign = signBoard(w * 0.82, 0.62, st, { res: 2,
      bg: SIGN_BG[(Math.random() * SIGN_BG.length) | 0],
      fg: ['#ffd98f', '#ffe9c0', '#9ef0d0', '#ffb3a0'][(Math.random() * 4) | 0],
      size: 54
    });
    sTexSign.rotation.y = -Math.PI / 2;
    sTexSign.position.set(-d / 2 - 0.08, doorH + 1.02, 0);
    g.add(sTexSign);
    // 招牌灯箱体积
    g.add(box(0.14, 0.72, w * 0.86, M.dark, -d / 2 - 0.02, doorH + 1.02, 0));
    // 整面楼的窗阵列 + 屋顶细节（统一由 windowGrid 生成，避免与手写窗重叠 Z-fighting）
    windowGrid(g, w, h, d, -Math.PI / 2);
    // 空调外机
    if (Math.random() < 0.5) g.add(box(0.5, 0.42, 0.62, flat(0xd8d4cc, 0.8), -d / 2 - 0.3, 3.4, w * 0.24));
    // 侧墙（骑车时正面撞上的那面）——不能空着，加广告条/落水管/小广告
    [1, -1].forEach(function (sz) {
      var zw = sz * (w / 2 + 0.02);
      if (Math.random() < 0.55) {
        var ad = signBoard(0.52, 2.0, ['招租', '开锁', '疏通', '搬家', '夜宵'][(Math.random() * 5) | 0], {
          bg: '#f2e4c0', fg: '#b03028', size: 42
        });
        ad.position.set(sz > 0 ? 0.2 : 0.2, 2.4, zw + sz * 0.03);
        ad.rotation.y = sz > 0 ? 0 : Math.PI;
        g.add(ad);
      }
      // 落水管
      var pipe = cyl(0.055, 0.055, h - 0.2, 5, flat(0x9a8f80, 0.8), -d / 2 + 0.18, (h - 0.2) / 2, zw + sz * 0.05);
      g.add(pipe);
      // 腰线砖带
      g.add(box(d * 0.8, 0.14, 0.06, flat(0x8c6a4a, 0.85), -d / 2 + d * 0.4, 2.9, zw + sz * 0.04));
    });
    return g;
  }

  // 小吃区的塑料桌椅（坐着吃饭的人）——夜里最有烟火气的东西
  function diningSet(x, z, ry) {
    var g = new T.Group();
    g.position.set(x, 0.16, z);
    g.rotation.y = ry || 0;
    g.add(cyl(0.42, 0.42, 0.05, 10, flat(0xf0ece0, 0.8), 0, 0.72, 0));
    g.add(cyl(0.03, 0.03, 0.7, 5, M.metalDark, 0, 0.36, 0));
    g.add(cyl(0.26, 0.26, 0.03, 8, M.metalDark, 0, 0.03, 0));
    for (var i = 0; i < 2 + ((Math.random() * 2) | 0); i++) {
      var a = Math.random() * 6.28, rr = Math.random() * 0.28;
      g.add(cyl(0.035, 0.035, 0.2, 6, flat(0x2f6b3f, 0.5), Math.cos(a) * rr, 0.84, Math.sin(a) * rr));
    }
    g.add(cyl(0.11, 0.08, 0.06, 8, flat(0xf6f2e6, 0.7), 0.18, 0.77, -0.1));
    g.add(box(0.05, 0.02, 0.02, flat(0xc7a878, 0.8), 0.18, 0.79, -0.02));
    var seats = [[0.62, 0], [-0.62, 0], [0, 0.62], [0, -0.62]];
    for (var s2 = 0; s2 < 4; s2++) {
      var sx = seats[s2][0], sz = seats[s2][1];
      g.add(cyl(0.15, 0.13, 0.05, 8, flat(Math.random() < 0.5 ? 0xd8483a : 0x3568a8, 0.85), sx, 0.42, sz));
      for (var lg = 0; lg < 4; lg++) {
        g.add(cyl(0.014, 0.014, 0.4, 4, M.metalDark, sx + (lg % 2 ? 0.09 : -0.09), 0.21, sz + (lg < 2 ? 0.09 : -0.09)));
      }
      if (s2 < 2 && Math.random() < 0.85) {
        var p = person({ h: 1.56, sitting: true, noBag: true, shirt: [0xd8432a, 0x35618f, 0x5f9e3f, 0xe9a825][(Math.random() * 4) | 0] });
        p.position.set(sx, -0.34, sz);
        p.rotation.y = Math.atan2(-sx, -sz);
        if (p.userData.shadow) p.userData.shadow.visible = false;
        g.add(p);
      }
    }
    var pool = plane(2.4, 2.4, new T.MeshBasicMaterial({
      map: TX.blobSoft, color: 0xffa45a, transparent: true, opacity: 0.16,
      blending: T.AdditiveBlending, depthWrite: false
    }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.01, 0);
    g.add(pool);
    return g;
  }

  /* 街道（可重复拼接的“街段”）
     off：本段在 z 轴上的偏移。world.js 会造 3 段（0 / -SEG / -2*SEG）并循环回收，
     所以这里不能有任何“整条街才有的东西”（街尾封口墙、面向镜头的收口店、远景剪影）。 */
  function street(off) {
    off = off || 0;
    var g = new T.Group();
    g.userData.off = off;
    var Z0 = 46 + off, Z1 = -82 + off, LEN = Z0 - Z1, ZC = (Z0 + Z1) / 2;

    // 柏油路
    var road = plane(7.4, LEN, M.road);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, ZC);
    road.receiveShadow = true;
    g.add(road);
    // 湿路面：灯下的长条反光 + 随机水洼（加色混合，不多渲染一遍场景）
    for (var wz = Z0 - 4; wz > Z1; wz -= 13) {
      var stk = plane(2.4, 8.5, new T.MeshBasicMaterial({
        map: TX.blobSoft, color: 0xffbe78, transparent: true, opacity: 0.13,
        blending: T.AdditiveBlending, depthWrite: false
      }));
      stk.rotation.x = -Math.PI / 2;
      stk.position.set(wz % 26 ? 2.5 : -2.5, 0.014, wz - 2.5);
      g.add(stk);
    }
    for (var pd = 0; pd < 14; pd++) {
      var pud = plane(1.1 + Math.random() * 1.8, 1.6 + Math.random() * 3.4, new T.MeshBasicMaterial({
        map: TX.blobSoft, color: 0xa9c6e2, transparent: true, opacity: 0.10 + Math.random() * 0.07,
        blending: T.AdditiveBlending, depthWrite: false
      }));
      pud.rotation.x = -Math.PI / 2;
      pud.position.set((Math.random() - 0.5) * 6.4, 0.015, Z1 + 6 + Math.random() * (LEN - 12));
      g.add(pud);
    }

    // 人行道（抬 0.16）
    [1, -1].forEach(function (sx) {
      var w = box(6.4, 0.16, LEN, M.pave, sx * 6.9, 0.08, ZC);
      w.receiveShadow = true;
      g.add(w);
      // 路缘
      g.add(box(0.22, 0.2, LEN, M.curb, sx * 3.78, 0.1, ZC));
    });
    // 中心虚线
    for (var i = 0; i < Math.floor(LEN / 5); i++) {
      g.add(box(0.16, 0.012, 1.8, flat(0xcfc9b8, 0.9), 0, 0.012, Z0 - 2 - i * 5, true));
    }
    // 两侧店面 + 路边小摊
    var signLights = [];
    for (var z = Z0; z > Z1 + 4; z -= 7.4) {
      [1, -1].forEach(function (sx) {
        var w = 7.0, h = 4.6 + Math.random() * 4.2, d = 3.2;
        var sf = storefront(w, h, d, {});
        /* 立面不要拉成一条平行直墙：每间店随机后退 0~1.8m，楼高也压低一档。
           旧值固定 10.0 + 最高 10.8m，从最右道看就是一条贴着镜头的高速墙面，像在隧道里冲。 */
        var setback = 10.0 + Math.random() * 1.8;
        sf.position.set(sx * setback, 0, z - 3.6);
        sf.rotation.y = sx > 0 ? 0 : Math.PI;   // 用旋转代替负缩放，避免法线/贴图文字镜像翻转
        g.add(sf);
        // 靠路牙的小摊（跳过主角摊位附近 12m，避开架好的摊）
        var nearStall = Math.abs((z - 3.6) - (-56)) < 12 && sx > 0;
        if (!nearStall && Math.random() < 0.62) {
          g.add(streetStall(sx * 4.95, z - 3.6 + (Math.random() - 0.5) * 2.4, sx > 0 ? -Math.PI / 2 : Math.PI / 2));
        }
      });
    }
    // 街道杂项：电线杆与电线、垃圾桶、行道树、停着的单车、消防栓、井盖
    // （夜市能看的就是这些“不完美”的小东西，缺了就像样板间）
    for (var pz = Z0 - 6; pz > Z1 + 6; pz -= 17) {
      [1, -1].forEach(function (sx) {
        if ((Math.round((Z0 - pz) / 17) + (sx > 0 ? 0 : 1)) % 2) return;
        // 摊位附近（+X 侧 z=-56 ±12m）不摆电线杆、树和垃圾桶，彻底杜绝遮挡
        if (sx > 0 && Math.abs(pz - (-56)) < 12) return;
        var pg = new T.Group();
        pg.position.set(sx * 4.15, 0.16, pz);
        // 杆身 + 横担 + 酥瓷瓶
        pg.add(cyl(0.09, 0.12, 7.4, 6, flat(0xb9b2a4, 0.9), 0, 3.7, 0));
        pg.add(box(1.5, 0.09, 0.09, M.metalDark, -sx * 0.5, 6.5, 0));
        [-0.6, 0, 0.6].forEach(function (ox) {
          pg.add(cyl(0.05, 0.05, 0.14, 5, flat(0xd8d2c4, 0.7), -sx * 0.5 + ox, 6.6, 0));
        });
        // 挂在杆子上的小广告牌
        if (Math.random() < 0.55) {
          var ad2 = signBoard(0.42, 0.9, ['租房', '修车', '收废品', '洗脚'][(Math.random() * 4) | 0], {
            bg: '#e8dcc0', fg: '#2f5a8c', size: 40
          });
          ad2.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
          ad2.position.set(-sx * 0.14, 3.4, 0);
          pg.add(ad2);
        }
        // 电线（同侧杆距 34m，左右各拉 17m 完整衔接不悬空断掉）
        [-1, 1].forEach(function (dz) {
          var wire = cyl(0.02, 0.02, 17.2, 4, flat(0x2b2b2b, 0.95), -sx * 0.5, 6.25, dz * 8.6);
          wire.rotation.x = Math.PI / 2;
          wire.rotation.y = 0.012 * dz;
          pg.add(wire);
        });
        g.add(pg);

        // 垃圾桶 / 消防栓 / 行道树 / 单车（随机挑两个）
        if (Math.random() < 0.55) {
          var bn = new T.Group();
          bn.position.set(sx * 4.7, 0.16, pz + 3.4);
          bn.add(cyl(0.26, 0.24, 0.78, 8, flat([0x3f7f4f, 0x2f5f8c, 0x6b6b6b][(Math.random() * 3) | 0], 0.85), 0, 0.39, 0));
          bn.add(cyl(0.28, 0.28, 0.06, 8, flat(0x2a2a2a, 0.9), 0, 0.8, 0));
          bn.add(cyl(0.3, 0.28, 0.04, 8, flat(0x8f8f8f, 0.8), 0, 0.02, 0));
          g.add(bn);
        }
        if (Math.random() < 0.4) {
          var hy = new T.Group();
          hy.position.set(sx * 4.55, 0.16, pz - 2.8);
          hy.add(cyl(0.09, 0.1, 0.72, 6, flat(0xc03a2a, 0.8), 0, 0.36, 0));
          hy.add(cyl(0.07, 0.07, 0.2, 6, flat(0xc03a2a, 0.8), 0, 0.78, 0));
          hy.add(box(0.3, 0.07, 0.08, flat(0xc03a2a, 0.8), 0, 0.55, 0));
          g.add(hy);
        }
        if (Math.random() < 0.62) {
          var tr = new T.Group();
          tr.position.set(sx * 4.85, 0.16, pz - 6.2);
          tr.add(cyl(0.09, 0.12, 1.5, 6, flat(0x6b503a, 0.9), 0, 0.75, 0));
          for (var lf = 0; lf < 3; lf++) {
            var ball = ico(0.55 + Math.random() * 0.2, flat([0x2f5f3a, 0x3a6f45, 0x27502f][(Math.random() * 3) | 0], 0.9), 0);
            ball.position.set((Math.random() - 0.5) * 0.6, 1.75 + lf * 0.42, (Math.random() - 0.5) * 0.6);
            ball.scale.set(1, 0.8, 1);
            tr.add(ball);
          }
          // 树池
          tr.add(box(0.9, 0.14, 0.9, flat(0x8d8478, 0.9), 0, 0.07, 0));
          g.add(tr);
        }
      });
    }
    // 井盖
    for (var mh = 0; mh < 6; mh++) {
      var man = cyl(0.42, 0.42, 0.03, 10, flat(0x4a4f57, 0.95), (Math.random() - 0.5) * 6, 0.018, Z1 + 10 + Math.random() * (LEN - 20));
      g.add(man);
    }

    // 街尾远景楼群：不让街道直接撞进天空变黑洞
    var far = new T.Group();
    far.position.set(0, 0, Z1 - 16);
    for (var fb = 0; fb < 22; fb++) {
      var bw = 6 + Math.random() * 12, bh = 8 + Math.random() * 26, bd = 6 + Math.random() * 8;
      var bx = (Math.random() - 0.5) * 150, bz = -Math.random() * 60;
      far.add(box(bw, bh, bd, flat([0x2f3540, 0x3a4150, 0x262b34][(Math.random() * 3) | 0], 1), bx, bh / 2, bz));
      // 零星亮窗
      for (var fw = 0; fw < 6; fw++) {
        if (Math.random() < 0.55) continue;
        var fwin = plane(0.8, 1.0, WIN_MATS.lit[(Math.random() * 3) | 0]);
        fwin.position.set(bx + (Math.random() - 0.5) * bw * 0.8, 3 + Math.random() * (bh - 4), bz + bd / 2 + 0.02);
        far.add(fwin);
      }
    }
    g.add(far);

    // 路灯（钠灯）：灯杆 + 灯罩 + 灯球 + 地面光池
    for (var lz = Z0 - 4; lz > Z1; lz -= 13) {
      [1, -1].forEach(function (sx, si) {
        if ((Math.round((Z0 - lz) / 13) + si) % 2) return;
        // 避开主角摊位正面视野，防止路灯杆戳在顾客和镜头中间
        if (sx > 0 && Math.abs(lz - (-56)) < 11) return;
        var lg = new T.Group();
        // 灯杆必须站在人行道内沿（4.35），不能佔车道：旧值 3.3 会让最右道直接撞杆
        lg.position.set(sx * 4.35, 0, lz);
        lg.add(cyl(0.07, 0.1, 5.2, 6, M.metalDark, 0, 2.6, 0));
        var arm = cyl(0.05, 0.05, 1.5, 5, M.metalDark, -sx * 0.7, 5.15, 0);
        arm.rotation.z = Math.PI / 2;
        lg.add(arm);
        var head = cone(0.3, 0.28, M.metalDark, 8);
        head.rotation.x = Math.PI;
        head.position.set(-sx * 1.35, 5.0, 0);
        lg.add(head);
        var bulb2 = sph(0.15, M.bulb, 8);
        bulb2.position.set(-sx * 1.35, 4.86, 0);
        lg.add(bulb2);
        // 光池
        var pool = plane(7.5, 7.5, new T.MeshBasicMaterial({
          map: TX.blobSoft, color: 0xffc07a, transparent: true, opacity: 0.30,
          blending: T.AdditiveBlending, depthWrite: false
        }));
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(-sx * 1.35, 0.02, 0);
        lg.add(pool);
        g.add(lg);
      });
    }
    // 跨街灯串
    for (var sz = Z0 - 10; sz > Z1; sz -= 16) {
      var sl = new T.Group();
      sl.position.set(0, 5.4, sz);
      for (var b = -6; b <= 6; b++) {
        var bb = sph(0.055, M.bulb, 6);
        bb.position.set(b * 0.56, -0.12 * Math.abs(b) / 6, 0);
        sl.add(bb);
      }
      var wire = cyl(0.008, 0.008, 7.4, 4, M.black, 0, 0.1, 0);
      wire.rotation.z = Math.PI / 2;
      sl.add(wire);
      g.add(sl);
    }
    // 路边小物：花箱、垃圾桶、电动车、塑料凳
    for (var pz = Z0 - 6; pz > Z1 + 4; pz -= 9.4) {
      var sx2 = pz % 2 > 0 ? 1 : -1;
      if (sx2 > 0 && Math.abs(pz - (-56)) < 11) continue;
      var px = sx2 * (4.4 + Math.random() * 1.4);
      var r = Math.random();
      if (r < 0.34) {
        // 花箱
        var pl2 = new T.Group();
        pl2.position.set(px, 0.16, pz);
        pl2.add(box(0.6, 0.42, 1.0, flat(0xb5763f, 0.85), 0, 0.21, 0));
        for (var q2 = 0; q2 < 4; q2++) {
          var bush = ico(0.2 + Math.random() * 0.1, M.leaf, 0);
          bush.position.set((Math.random() - .5) * 0.4, 0.5 + Math.random() * 0.12, (q2 - 1.5) * 0.22);
          pl2.add(bush);
        }
        g.add(pl2);
      } else if (r < 0.62) {
        // 电动车
        g.add(scooter(px, 0.16, pz, sx2 > 0 ? Math.PI : 0));
      } else if (r < 0.8) {
        // 垃圾桶
        g.add(cyl(0.24, 0.2, 0.78, 8, flat(0x3f6b52, 0.85), px, 0.55, pz));
      } else {
        // 塑料凳
        var stool = new T.Group();
        stool.position.set(px, 0.16, pz);
        stool.add(cyl(0.2, 0.22, 0.06, 8, flat(0xd8432a, 0.8), 0, 0.42, 0));
        for (var lg2 = 0; lg2 < 4; lg2++) {
          var a2 = lg2 * Math.PI / 2 + 0.6;
          stool.add(cyl(0.025, 0.03, 0.42, 5, flat(0xb8342a, 0.8), Math.cos(a2) * 0.15, 0.21, Math.sin(a2) * 0.15));
        }
        g.add(stool);
      }
    }
    // 路边停靠的车（整条街别空得像郊区）
    var parkZ = Z0 - 5;
    while (parkZ > Z1 + 10) {
      [1, -1].forEach(function (sx) {
        if (Math.random() < 0.42) return;
        var zz = parkZ + (Math.random() - 0.5) * 3;
        var nearStall2 = sx > 0 && Math.abs(zz - (-56)) < 19;
        if (nearStall2) return;
        if (Math.abs(zz - 4) < 9) return;   // 出发点附近不摆车，别一上来就贴脸
        var kind = Math.random() < 0.2 ? 'van' : (Math.random() < 0.3 ? 'tri' : 'sedan');
        var cv2 = car(kind);
        // 停在人行道边沿（x≥4.75）：货车宽 1.86，车身内侧 3.82，已跨出路缘，不再侵占车道
        cv2.position.set(sx * (4.75 + Math.random() * 0.26), 0, zz);
        cv2.rotation.y = Math.random() < 0.5 ? 0 : Math.PI;
        g.add(cv2);
      });
      parkZ -= 9.5 + Math.random() * 4;
    }
    // 斑马线 + 井盖（近景要有东西）
    [24, -30].forEach(function (cz) {
      for (var b2 = -3; b2 <= 3; b2++) {
        g.add(box(0.62, 0.014, 3.6, flat(0xcfc9b8, 0.9), b2 * 0.95, 0.013, cz, true));
      }
    });
    for (var mz = Z0 - 9; mz > Z1; mz -= 17) {
      var mh = cyl(0.34, 0.34, 0.02, 10, flat(0x4b515a, 0.9), (Math.random() < 0.5 ? -1.2 : 1.4), 0.012, mz);
      g.add(mh);
    }

    // 跨街横幅：已移除。三块横幅的贴图在合并后呈现水平镜像（GHI 渲染成 IHG 的镜像字形），
    // 排查过贴图 repeat 翻转、rotation.y + scale.x 组合、bz 少写 off 三种成因都没根治，
    // 而它只是装饰——宁可没有，也不能让宣传图里出现镜像字。
    // 小吃区：终点段（-58 ~ -76）再多摆些桌椅和吃宵夜的人，别让街尾空着
    [[5.6, -60], [-5.4, -63], [5.5, -68], [-5.5, -71], [5.3, -75], [-5.3, -77]].forEach(function (pp, pi) {
      g.add(diningSet(pp[0], pp[1] + off, (pi % 2 ? 1 : -1) * 0.5 + (Math.random() - 0.5) * 0.4));
    });

    // 巷口牌坊（每段一座，骑车时有个“到这儿了”的地标）
    (function () {
      var gg = new T.Group();
      gg.position.set(0, 0, -49.5 + off);
      var pm = flat(0x8a3b2a, 0.85);
      var gold = flat(0xd9a94a, 0.6);
      [-1, 1].forEach(function (sx) {
        // 柱脚落在路缘外（3.9）：旧值 3.3 时柱内沿 3.13，最右道 3.05 会擦肩而过、看起来像穿模
        var pegX = sx * 3.9;
        gg.add(box(0.34, 5.4, 0.34, pm, pegX, 2.7, 0));
        gg.add(box(0.62, 0.22, 0.62, gold, pegX, 0.11, 0));
        gg.add(box(0.5, 0.16, 0.5, gold, pegX, 0.55, 0));
      });
      gg.add(box(8.9, 0.85, 0.42, pm, 0, 5.55, 0));
      gg.add(box(9.2, 0.14, 0.5, gold, 0, 6.02, 0));
      gg.add(box(9.2, 0.14, 0.5, gold, 0, 5.1, 0));
      var sg = signBoard2(3.2, 0.92, '老街巷口', { res: 3, bg: '#5c1f14', fg: '#ffd98f', size: 54 });
      sg.position.set(0, 5.55, 0.24);
      gg.add(sg);
      // 灯笼
      [-1, 1].forEach(function (sx) {
        var lm = flat(0xd83a2a, 0.5, { emissive: 0x7a1a0c });
        var lan = sph(0.26, lm, 10);
        lan.scale.set(1, 1.25, 1);
        lan.position.set(sx * 2.6, 4.5, 0);
        gg.add(lan);
        gg.add(cyl(0.03, 0.03, 0.5, 5, M.metalDark, sx * 2.6, 4.95, 0));
        var pool = plane(3.0, 3.0, new T.MeshBasicMaterial({
          map: TX.blobSoft, color: 0xff7a3a, transparent: true, opacity: 0.28,
          blending: T.AdditiveBlending, depthWrite: false
        }));
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(sx * 2.6, 0.02, 0);
        gg.add(pool);
      });
      g.add(gg);
    })();
    // 巷口等吃的人（目的地有人等你，前面才不会空）
    // 全部站在路缘外面（|x| ≥ 3.95）：旧值 2.6 / 3.1 / -3.2 是站在车道里，
    // 骑车会直接从人身上穿过去——和“穿过一堵墙”是同一种出戏。
    [[-4.15, -44], [-4.5, -45.6], [3.98, -43.4], [4.3, -46.2], [-3.95, -42.2]].forEach(function (p) {
      var pp = person({ h: 1.6 + Math.random() * 0.12 });
      pp.position.set(p[0], 0.16, p[1] + off);
      pp.rotation.y = Math.random() * Math.PI * 2;
      pp.userData.mode = 'idle';
      g.add(pp);
    });

    // 远处封口：横向的街 + 高楼剪影
    // 已去掉：街段要能首尾相接循环，封口墙一旦存在，接到第 2 段就会横在路中间。
    // 远景改由 world.js 里的「跟随相机的城市剪影 + 地面雾带」负责，永远在视线尽头。
    return g;
  }

  function scooter(x, y, z, ry) {
    var g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    var body = flat(0x35618f, 0.6);
    g.add(box(0.42, 0.3, 1.3, body, 0, 0.56, 0));
    g.add(box(0.4, 0.12, 0.5, M.black, 0, 0.74, 0.18));
    [-1, 1].forEach(function (sz) {
      var wh = cyl(0.22, 0.22, 0.1, 10, M.black, 0, 0.24, sz * 0.56);
      wh.rotation.z = Math.PI / 2;
      g.add(wh);
    });
    // 车把
    var bar = cyl(0.03, 0.03, 0.5, 5, M.metalDark, 0, 0.95, -0.5);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
    g.add(cyl(0.03, 0.03, 0.42, 5, M.metalDark, 0, 0.72, -0.5));
    return g;
  }

  /* ---------------------------------------------------------------- 三轮车（第一人称车头 + 完整车） */
  /* 路面障碍：要一眼能认出是什么，不能是“浮在路上的方块” */
  function obstacle(kind) {
    var g = new T.Group();
    kind = kind || 'box';
    if (kind === 'box') {
      // 泡沫箱：底下一箱 + 上面斜放一箱，带胶带与盖子缝
      var foam = flat(0xf2efe6, 0.95), foamD = flat(0xdcd8cc, 0.95);
      g.add(box(0.74, 0.42, 0.62, foam, 0, 0.21, 0));
      g.add(box(0.77, 0.06, 0.65, foamD, 0, 0.44, 0));
      g.add(box(0.05, 0.44, 0.64, flat(0xb8b3a6, 0.9), 0, 0.22, 0));   // 合模缝
      var tape = box(0.76, 0.02, 0.1, flat(0xd9c48a, 0.8), 0, 0.45, 0.2);
      g.add(tape);
      var top = box(0.62, 0.34, 0.52, foam, 0.06, 0.65, 0.04);
      top.rotation.y = 0.22; top.rotation.z = 0.04;
      g.add(top);
      // 侧面红字标签
      var tag = signBoard(0.34, 0.16, '生鲜', { bg: '#f6f2e6', fg: '#c0392b', size: 44 });
      tag.position.set(0, 0.24, 0.315);
      g.add(tag);
    } else if (kind === 'crate') {
      // 水果筐：绿筐 + 里面橙子
      var crateM = flat(0x2f7a4a, 0.85);
      g.add(box(0.72, 0.32, 0.56, crateM, 0, 0.16, 0));
      g.add(box(0.68, 0.06, 0.52, flat(0x1f5c36, 0.9), 0, 0.34, 0));
      for (var fi = 0; fi < 7; fi++) {
        var fr = ico(0.075 + Math.random() * 0.02, flat([0xef8b2c, 0xd94f2b, 0xe8c33a][(Math.random() * 3) | 0], 0.85), 0);
        fr.position.set((Math.random() - 0.5) * 0.5, 0.36 + Math.random() * 0.06, (Math.random() - 0.5) * 0.36);
        g.add(fr);
      }
      // 筐沿金属条
      g.add(box(0.74, 0.02, 0.58, flat(0x9aa3a8, 0.6, { metalness: 0.4 }), 0, 0.325, 0));
    } else {
      // 垃圾桶 + 溢出的袋子
      g.add(cyl(0.28, 0.24, 0.72, 10, flat(0x2f5f8c, 0.85), 0, 0.36, 0));
      g.add(cyl(0.31, 0.29, 0.07, 10, flat(0x244a6e, 0.9), 0, 0.73, 0));
      var bag = ico(0.24, flat(0x1c1c1c, 0.95), 0);
      bag.position.set(0.3, 0.2, 0.18); bag.scale.set(1, 0.8, 1);
      g.add(bag);
      var bag2 = ico(0.18, flat(0x2a2a2a, 0.95), 0);
      bag2.position.set(-0.28, 0.16, 0.22); bag2.scale.set(1, 0.75, 1);
      g.add(bag2);
    }
    // 贴地阴影（与人物同一张柔光图）
    var sh = plane(1.35, 1.2, new T.MeshBasicMaterial({
      map: TX.blobSoft, color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false
    }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.011;
    g.add(sh);
    return g;
  }

  function bikeRig() {
    var g = new T.Group();
    var barM = mat({ color: 0x4e555e, roughness: 0.42, metalness: 0.55 });
    var gripM = flat(0x1b1a19, 0.95);
    var gripHi = flat(0x2c2a27, 0.9);      // 握把上的防滑环，靠明度差把“橡胶”读出来
    var skinM = flat(0xe0a878, 0.95);
    var bandM = flat(0x2b3d52, 0.9);
    var chrome = mat({ color: 0xb8c0c8, roughness: 0.28, metalness: 0.85 });
    var bar = cyl(0.030, 0.030, 0.80, 10, barM, 0, 0, 0);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
    [-1, 1].forEach(function (sx) {
      // 握把：加粗 + 三道防滑环 + 金属端环，远看也能认出是“把手”而不是一条黑棍
      var grip = cyl(0.048, 0.048, 0.20, 10, gripM, sx * 0.325, 0, 0);
      grip.rotation.z = Math.PI / 2;
      g.add(grip);
      [-0.055, 0, 0.055].forEach(function (go) {
        var ring = cyl(0.052, 0.052, 0.016, 10, gripHi, sx * 0.325 + go, 0, 0);
        ring.rotation.z = Math.PI / 2;
        g.add(ring);
      });
      var endCap = cyl(0.050, 0.044, 0.022, 10, chrome, sx * 0.425, 0, 0);
      endCap.rotation.z = Math.PI / 2;
      g.add(endCap);
      // 刹车把手（刚前面那块铁片）+ 刹车线
      var lever = box(0.13, 0.022, 0.03, chrome, sx * 0.245, 0.03, -0.055);
      lever.rotation.y = sx * 0.22;
      g.add(lever);
      var cable = cyl(0.008, 0.008, 0.3, 4, flat(0x1a1a1a, 0.9), sx * 0.2, -0.06, -0.11);
      cable.rotation.x = 0.9;
      g.add(cable);
      var hx = sx * 0.325;
      // 手掌（略窄）+ 四根手指从下往前包住握把，避免一大块“面包”糊在车把上
      g.add(box(0.086, 0.070, 0.13, skinM, hx, 0.012, 0.005));
      g.add(box(0.082, 0.016, 0.128, bandM, hx, 0.052, 0.010));
      for (var fi = 0; fi < 4; fi++) {
        var fz = -0.052 + fi * 0.030;
        g.add(box(0.062, 0.026, 0.024, skinM, hx - sx * 0.006, -0.020, fz));
      }
      // 拇指压在握把内侧
      g.add(box(0.026, 0.030, 0.075, skinM, hx - sx * 0.052, 0.004, -0.030));
      // 食指搭在刹车上
      g.add(box(0.03, 0.026, 0.07, skinM, hx - sx * 0.045, 0.028, -0.075));
      // 延伸小臂 + 袖口（宽屏下不再出现“断手”）
      var arm = cyl(0.042, 0.050, 0.36, 6, skinM, hx + sx * 0.04, -0.07, 0.21);
      arm.rotation.x = 1.28; arm.rotation.z = -sx * 0.16;
      g.add(arm);
      var cuff = cyl(0.056, 0.062, 0.16, 6, bandM, hx + sx * 0.07, -0.13, 0.39);
      cuff.rotation.x = 1.28; cuff.rotation.z = -sx * 0.16;
      g.add(cuff);
    });
    // 立管 + 车铃（红色铃碗 + 金属盖，抬高到车把上方才看得见）+ 仪表（小圆表盘）
    g.add(cyl(0.026, 0.030, 0.12, 8, barM, 0, -0.075, 0.02));
    g.add(cyl(0.052, 0.056, 0.030, 12, flat(0xc23a26, 0.55), -0.20, 0.052, 0.01));
    g.add(ico(0.030, chrome, 0).translateX(-0.20).translateY(0.078).translateZ(0.01));
    g.add(box(0.03, 0.03, 0.05, chrome, -0.20, 0.014, 0.01));   // 铃销
    // 小表盘：外壳更小、朝上的表盘做成自发光，阅读成“仪表”而不是一块黑糊糊的盒子
    var dial = box(0.11, 0.055, 0.05, flat(0x2a2d35, 0.55), 0.155, 0.030, -0.03);
    g.add(dial);
    g.add(box(0.115, 0.008, 0.055, chrome, 0.155, 0.060, -0.03));   // 顶边金属条
    g.add(cyl(0.042, 0.042, 0.010, 14, mat({ color: 0xf6f1e2, roughness: 0.35, emissive: 0xffe7b8, emissiveIntensity: 0.85 }), 0.155, 0.062, -0.03).rotateX(Math.PI / 2));
    g.add(box(0.005, 0.026, 0.004, flat(0xd94f2b, 0.7), 0.168, 0.064, -0.03));   // 表针
    // 车头灯（带光晕）+ 灯罩
    g.add(box(0.15, 0.09, 0.1, barM, 0, -0.03, -0.16));
    g.add(cyl(0.05, 0.056, 0.045, 10, mat({ color: 0xfff3d0, roughness: 0.2, emissive: 0xffd98a, emissiveIntensity: 2.2 }), 0, -0.03, -0.21).rotateX(Math.PI / 2));
    var head = glow(0xffd9a8, 0.62, 0.26);
    head.position.set(0, -0.03, -0.62);
    g.add(head);
    // 车把挂着的外卖袋（三轮车主的样子）
    var bagHook = cyl(0.01, 0.01, 0.13, 4, chrome, -0.30, -0.075, 0.02);
    g.add(bagHook);
    var pbag = box(0.19, 0.24, 0.11, flat(0xf0ece2, 0.9), -0.30, -0.20, 0.02);
    pbag.rotation.z = 0.1;
    g.add(pbag);
    g.add(box(0.19, 0.02, 0.11, flat(0xc8c2b4, 0.9), -0.30, -0.09, 0.02));
    // 左前方保温箱上沿（从骑车人视角看得见自己的货）
    g.add(box(0.34, 0.11, 0.26, flat(0xd9dde2, 0.85), -0.52, -0.345, 0.04));
    g.add(box(0.36, 0.03, 0.28, flat(0xb0b6bd, 0.85), -0.52, -0.28, 0.04));
    // 车头主色装饰壳（随升级变色）+ 前叉 + 真实旋转前轮
    var fairingM = mat({ color: 0x2f6b8f, roughness: 0.45, metalness: 0.35, flatShading: true });
    g.add(box(0.30, 0.22, 0.12, fairingM, 0, -0.16, -0.16));
    var wheel = new T.Group();
    wheel.position.set(0, -0.42, -0.48);
    var tire = new T.Mesh(new T.TorusGeometry(0.24, 0.048, 6, 14), M.black);
    tire.rotation.y = Math.PI / 2;
    wheel.add(tire);
    for (var spk = 0; spk < 4; spk++) {
      var sp = box(0.012, 0.44, 0.014, chrome, 0, 0, 0);
      sp.rotation.x = spk * Math.PI / 4;
      wheel.add(sp);
    }
    g.add(wheel);
    // 高级挡风玻璃（Lv.4+ 显示）
    var shield = box(0.68, 0.28, 0.018, M.glass, 0, 0.18, -0.18);
    shield.rotation.x = -0.28;
    shield.visible = false;
    g.add(shield);
    // 车斗前沿（不锈钢框）：下半截画面有“车”的感觉
    g.add(box(0.94, 0.05, 0.06, chrome, 0, -0.16, 0.3));
    g.add(box(0.06, 0.05, 0.3, chrome, -0.45, -0.16, 0.16));
    g.add(box(0.06, 0.05, 0.3, chrome, 0.45, -0.16, 0.16));
    g.userData = { wheel: wheel, fairingMat: fairingM, shield: shield };
    return g;
  }

  function bikeFull() {
    var g = new T.Group();
    var frameM = mat({ color: 0x2f6b8f, roughness: 0.4, metalness: 0.5 });
    // 三轮：前轮 + 后两轮
    var w1 = new T.Mesh(new T.TorusGeometry(0.3, 0.06, 6, 14), M.black);
    w1.position.set(0, 0.3, 0.55);
    w1.rotation.y = Math.PI / 2;
    g.add(w1);
    [-1, 1].forEach(function (sx) {
      var w2 = new T.Mesh(new T.TorusGeometry(0.26, 0.055, 6, 14), M.black);
      w2.position.set(sx * 0.4, 0.26, -0.5);
      w2.rotation.y = Math.PI / 2;
      g.add(w2);
    });
    // 车斗（做高点，别像张桌子）
    g.add(box(0.86, 0.44, 0.72, flat(0x7a4419, 0.86), 0, 0.6, -0.5));
    g.add(box(0.88, 0.05, 0.74, flat(0x5c3312, 0.9), 0, 0.835, -0.5));
    // 车架
    g.add(box(0.1, 0.5, 0.9, frameM, 0, 0.45, 0.1));
    // 坐垫
    g.add(box(0.24, 0.1, 0.34, M.black, 0, 0.76, 0.05));
    // 车把
    var bar = cyl(0.025, 0.025, 0.5, 6, M.metalDark, 0, 0.95, 0.5);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
    // 车把立管 + 前叉（不然车把像飘着）
    g.add(cyl(0.03, 0.03, 0.42, 6, M.metalDark, 0, 0.76, 0.53));
    [-1, 1].forEach(function (sx) {
      var f = cyl(0.018, 0.018, 0.5, 5, M.metalDark, sx * 0.09, 0.3, 0.58);
      f.rotation.x = 0.12;
      g.add(f);
    });
    // 前挡泥板 + 车灯
    var fen = new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 0.1, 12, 1, true, Math.PI * 0.15, Math.PI * 0.7), flat(0x2f6b8f, 0.6));
    fen.position.set(0, 0.3, 0.55);
    fen.rotation.z = Math.PI / 2;
    g.add(fen);
    g.add(cyl(0.06, 0.055, 0.1, 8, flat(0xffe9b8, 0.4, { emissive: 0x6b5a2a }), 0, 0.62, 0.6));
    // 车斗侧面木条
    [-1, 1].forEach(function (sx) {
      g.add(box(0.02, 0.2, 0.66, flat(0x6f3f1a, 0.85), sx * 0.44, 0.55, -0.5));
    });
    // 轮毂
    [[0, 0.3, 0.55], [-0.4, 0.26, -0.5], [0.4, 0.26, -0.5]].forEach(function (p) {
      var hub = cyl(0.09, 0.09, 0.06, 8, M.metalDark, p[0], p[1], p[2]);
      hub.rotation.z = Math.PI / 2;
      g.add(hub);
    });
    // 高级货箱顶棚（Lv.4+ 显示）
    var cargoTop = box(0.90, 0.42, 0.76, frameM, 0, 1.04, -0.5);
    cargoTop.visible = false;
    g.add(cargoTop);
    g.userData = { frameMat: frameM, cargoTop: cargoTop };
    return g;
  }

  /* ---------------------------------------------------------------- 家（小屋一角） */
  function home() {
    var g = new T.Group();
    // 地面
    var floor = box(7.4, 0.1, 7.0, mat({ map: TX.tile, color: 0xb8a68c, roughness: 0.85 }), 0, -0.05, 0);
    floor.receiveShadow = true;
    g.add(floor);
    // 后墙（带窗）
    g.add(box(7.4, 3.4, 0.18, flat(0xe4d3b8, 0.92), 0, 1.7, -3.2));
    // 墙裙
    g.add(box(7.4, 0.9, 0.06, mat({ map: TX.tile, color: 0xd3bda1, roughness: 0.74 }), 0, 0.45, -3.1));
    // 右墙
    g.add(box(0.18, 3.4, 7.0, flat(0xdcc8a9, 0.92), 3.6, 1.7, 0));
    // 左墙 / 前墙 / 天花板（把背景挡干净，不留黑块）
    g.add(box(0.18, 3.4, 7.0, flat(0xe0cdb0, 0.9), -3.6, 1.7, 0));
    var frontWall = box(7.4, 3.4, 0.18, flat(0xe8d8bc, 0.9), 0, 1.7, 3.62);
    frontWall.castShadow = false;
    g.add(frontWall);
    var ceil = box(7.4, 0.14, 7.0, basic({ color: 0xf7ecd8 }), 0, 3.46, 0);
    ceil.castShadow = false;
    g.add(ceil);
    // 房梁（低多边形幌子）
    [-1.2, 1.6].forEach(function (bz) {
      var beam = box(7.4, 0.14, 0.16, M.woodDeep, 0, 3.3, bz);
      beam.castShadow = false;
      g.add(beam);
    });
    // 窗（外面是亮着的夜市）
    var winG = new T.Group();
    winG.position.set(-1.4, 1.9, -3.1);
    winG.add(box(2.0, 1.4, 0.1, M.woodDeep, 0, 0, 0));
    var sky = plane(1.84, 1.24, basic({ color: 0xffb877 }));
    sky.position.z = 0.07;
    winG.add(sky);
    // 窗格里塞一点街景剪影
    winG.add(box(1.84, 0.3, 0.04, flat(0x6d4a2c, 0.9), 0, -0.46, 0.09));
    winG.add(box(0.06, 1.24, 0.06, M.woodDeep, 0, 0, 0.1));
    // 窗台
    winG.add(box(2.2, 0.1, 0.3, M.wood2, 0, -0.72, 0.14));
    g.add(winG);
    // 窗台上的盆栽（挂到 winG 内，稳稳落在窗台上，不再掉进地板下面）
    var pot = cyl(0.1, 0.13, 0.16, 8, flat(0xc06a44, 0.8), 0.7, -0.58, 0.16);
    winG.add(pot);
    var leaf = ico(0.16, M.leaf, 0);
    leaf.position.set(0.7, -0.40, 0.16);
    winG.add(leaf);

    // 工作台（靠右墙）：钱罐、账本、小工具
    var desk = new T.Group();
    desk.position.set(2.1, 0, -1.3);
    desk.add(box(1.9, 0.12, 0.9, M.wood, 0, 0.78, 0));
    desk.add(box(1.7, 0.06, 0.7, M.woodDeep, 0, 0.7, 0));
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        desk.add(cyl(0.04, 0.05, 0.78, 5, M.woodDeep, sx * 0.82, 0.39, sz * 0.36));
      });
    });
    // 钱罐（发亮的）
    var jar = cyl(0.14, 0.12, 0.22, 10, mat({ color: 0xe8b04a, roughness: 0.35, metalness: 0.35 }), -0.4, 0.95, 0.06);
    desk.add(jar);
    desk.add(cyl(0.145, 0.145, 0.04, 10, flat(0x8d6a2a, 0.6), -0.4, 1.08, 0.06));
    // 钞票堆
    for (var i = 0; i < 4; i++) {
      var note = box(0.22, 0.012, 0.12, flat(0x8fbf7a, 0.85), 0.3 + i * 0.01, 0.87 + i * 0.013, 0.1);
      note.rotation.y = (Math.random() - .5) * 0.4;
      desk.add(note);
    }
    // 账本
    desk.add(box(0.3, 0.05, 0.22, flat(0xf2e6cc, 0.9), 0.34, 0.9, -0.2));
    g.add(desk);

    // 接触阴影：没有它所有家具都像悬在地上
    function contact(w, d, x, z, op) {
      var sh = plane(w, d, new T.MeshBasicMaterial({
        map: TX.blobSoft, color: 0x000000, transparent: true, opacity: op || 0.3, depthWrite: false
      }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, 0.014, z);
      return sh;
    }
    g.add(contact(2.3, 1.5, 2.1, -1.3, 0.3));     // 工作台
    g.add(contact(2.1, 1.5, -1.62, -1.85, 0.34)); // 三轮车
    g.add(contact(1.9, 1.05, 0.4, 1.2, 0.3));     // 折叠摊箱

    // 三轮车（靠墙停着，存到 userData 方便升级换色）
    var bk = bikeFull();
    bk.position.set(-1.62, 0, -1.85);
    bk.rotation.y = 0.92;
    g.add(bk);
    g.userData.bike = bk;

    // 折叠摊（收起来的箱子）
    var boxed = new T.Group();
    boxed.position.set(0.4, 0, 1.2);
    boxed.add(box(1.6, 0.5, 0.7, M.wood2, 0, 0.25, 0));
    boxed.add(box(1.66, 0.06, 0.76, M.woodDeep, 0, 0.5, 0));
    boxed.add(box(1.2, 0.06, 0.3, M.red, 0, 0.54, 0.16));
    g.add(boxed);

    // 吊灯（暖）
    var lampG = new T.Group();
    lampG.position.set(0.9, 3.0, -0.6);
    lampG.add(cyl(0.008, 0.008, 0.9, 4, M.black, 0, 0.45, 0));
    lampG.add(cone(0.3, 0.24, flat(0xd8432a, 0.8), 12));
    lampG.add(sph(0.09, M.bulb, 10));
    g.add(lampG);

    // 墙上的价格牌/目标
    var goalBoard = signBoard(1.02, 0.42, '一百万', { bg: '#1c1c24', fg: '#ffd98f', size: 56 });
    goalBoard.position.set(0.42, 2.55, -3.05);
    g.add(goalBoard);

    // 墙上的老海报（斜贴）
    var poster = box(0.82, 1.1, 0.02, flat(0xe8d3a0, 0.9), -2.75, 2.0, -3.08);
    poster.rotation.z = 0.05;
    g.add(poster);
    var poster2 = box(0.5, 0.6, 0.02, flat(0xcf3a22, 0.85), -2.72, 1.9, -3.06);
    g.add(poster2);

    return g;
  }

  /* ---------------------------------------------------------------- 蒸汽 / 火花 / 硬币 */
  function steamSystem(n) {
    var arr = [];
    var geo = new T.PlaneGeometry(1, 1);
    for (var i = 0; i < n; i++) {
      var m = new T.Mesh(geo, new T.MeshBasicMaterial({
        map: TX.blobSoft, color: 0xf2e9dd, transparent: true, opacity: 0,
        depthWrite: false, blending: T.AdditiveBlending
      }));
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.userData = {
        p: Math.random(), life: 2.6 + Math.random() * 2.0,
        dx: (Math.random() - .5) * 0.5, dz: (Math.random() - .5) * 0.4,
        sz: 0.15 + Math.random() * 0.17, rot: Math.random() * 6.28, spin: (Math.random() - .5) * 0.8
      };
      arr.push(m);
    }
    return arr;
  }

  function sparkSystem(n, color) {
    var arr = [];
    for (var i = 0; i < n; i++) {
      var s = new T.Sprite(new T.SpriteMaterial({
        map: TX.blobSoft, color: color || 0xffb14a, transparent: true, opacity: 0,
        blending: T.AdditiveBlending, depthWrite: false
      }));
      s.scale.set(0.1, 0.1, 1);
      s.visible = false;
      s.userData = { v: new T.Vector3(), life: 0, max: 1 };
      arr.push(s);
    }
    return arr;
  }


  /* 低多边形车辆：sedan 轿车 / van 面包车 / tri 三轮货车 / bike 电动车
     车头朝 -z，方便整条街统一方向 */
  function car(kind, color) {
    var g = new T.Group();
    var bodyM = flat(color || [0xf0ead8, 0x9aa7b4, 0x2f3b4d, 0xb0402f, 0x3f6b8a][(Math.random() * 5) | 0], 0.72);
    var darkM = mat({ color: 0x22262e, roughness: 0.5, metalness: 0.3, flatShading: true });
    var glassM = mat({ color: 0x8fb2c8, roughness: 0.25, metalness: 0.4, flatShading: true });
    var lightM = basic({ color: 0xfff3d0 });
    var tailM = basic({ color: 0xff4a2a });
    function wheel(x, z) {
      var w = cyl(0.34, 0.34, 0.2, 10, darkM, x, 0.34, z);
      w.rotation.z = Math.PI / 2;
      g.add(w);
      var hub = cyl(0.13, 0.13, 0.22, 8, flat(0xb9c0c8, 0.5), x, 0.34, z);
      hub.rotation.z = Math.PI / 2;
      g.add(hub);
    }
    if (kind === 'van') {
      g.add(box(1.86, 1.05, 4.7, bodyM, 0, 0.82, 0));
      g.add(box(1.8, 0.86, 3.5, bodyM, 0, 1.72, 0.28));
      g.add(box(1.72, 0.62, 0.1, glassM, 0, 1.72, -1.48));
      [-1, 1].forEach(function (s) {
        g.add(box(0.06, 0.56, 2.4, glassM, s * 0.935, 1.74, 0.3));
        g.add(box(0.04, 0.02, 2.4, darkM, s * 0.94, 1.42, 0.3));
        g.add(box(0.16, 0.14, 0.08, lightM, s * 0.62, 0.86, -2.36));
        g.add(box(0.16, 0.22, 0.06, tailM, s * 0.68, 0.94, 2.36));
      });
      wheel(-0.86, -1.5); wheel(0.86, -1.5); wheel(-0.86, 1.55); wheel(0.86, 1.55);
    } else if (kind === 'tri') {
      // 三轮：后面一个货斗，前面一个座位
      g.add(box(1.0, 0.5, 1.05, bodyM, 0, 0.72, -0.55));
      g.add(box(1.12, 0.62, 1.55, flat(0x6f7c4a, 0.85), 0, 0.72, 0.95));
      g.add(box(1.16, 0.06, 1.6, flat(0x4f5a34, 0.85), 0, 1.04, 0.95));
      g.add(cyl(0.04, 0.04, 0.75, 6, darkM, 0, 0.95, -0.98));
      g.add(box(0.86, 0.05, 0.05, darkM, 0, 1.32, -0.98));
      wheel(0, -1.18);
      wheel(-0.62, 0.95); wheel(0.62, 0.95);
      g.add(box(0.12, 0.12, 0.06, lightM, 0, 0.86, -1.25));
    } else {
      g.add(box(1.76, 0.6, 4.1, bodyM, 0, 0.62, 0));
      g.add(box(1.56, 0.5, 1.95, bodyM, 0, 1.14, 0.1));
      g.add(box(1.46, 0.42, 0.08, glassM, 0, 1.16, -0.9));
      g.add(box(1.46, 0.4, 0.08, glassM, 0, 1.16, 1.06));
      [-1, 1].forEach(function (s) {
        g.add(box(0.08, 0.4, 1.7, glassM, s * 0.79, 1.16, 0.1));
        g.add(box(0.2, 0.14, 0.08, lightM, s * 0.6, 0.68, -2.04));
        g.add(box(0.2, 0.14, 0.06, tailM, s * 0.62, 0.72, 2.04));
      });
      wheel(-0.8, -1.32); wheel(0.8, -1.32); wheel(-0.8, 1.32); wheel(0.8, 1.32);
    }
    // 车下阴影，别像浮着
    var sh = plane(0.9, 1.0, new T.MeshBasicMaterial({
      map: TX.blobSoft, color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false
    }));
    sh.rotation.x = -Math.PI / 2;
    sh.scale.set(kind === 'van' ? 2.1 : 1.9, kind === 'van' ? 5.0 : 4.2, 1);
    sh.position.y = 0.015;
    sh.userData.keep = true;   // 透明阴影单独留
    g.add(sh);
    return g;
  }

  /* ---------------------------------------------------------------- 静态合并
     街道是一次建好就不再变的（建筑/停车/背景摊），却有两千多个 mesh。
     移动端 draw call 才是瓶颈，所以按材质签名烘焙成少量大 mesh。 */
  function matKey(m) {
    return [
      m.type, m.color ? m.color.getHexString() : '-',
      m.emissive ? m.emissive.getHexString() : '-',
      m.roughness != null ? m.roughness : '-',
      m.metalness != null ? m.metalness : '-',
      m.map ? m.map.uuid : '-', m.emissiveMap ? m.emissiveMap.uuid : '-',
      m.flatShading ? 1 : 0, m.transparent ? 1 : 0,
      m.opacity != null ? m.opacity : 1, m.side, m.depthWrite ? 1 : 0,
      m.blending, m.vertexColors ? 1 : 0, m.fog === false ? 0 : 1
    ].join('|');
  }

  function keepAncestor(o) {
    // 有动画的子树（走路的人腿、看向目标的头）整棵跳过
    for (var n = o; n; n = n.parent) if (n.userData && n.userData.keep) return true;
    return false;
  }

  /* 远段代理（LOD）：在雾里的那段街道不需要真店面和人物。
     只给：路面 + 人行道 + 路缘 + 中线 + 两侧暗楼体 + 窗灯亮点 + 跨街灯串。
     同材质的东西会被 mergeStatic 并成一个 mesh，所以整段大约十几个 draw call。 */
  function streetFar(off) {
    off = off || 0;
    var g = new T.Group();
    g.userData.off = off;
    var Z0 = 46 + off, Z1 = -82 + off, LEN = Z0 - Z1, ZC = (Z0 + Z1) / 2;

    var road = plane(7.4, LEN, M.road);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, ZC);
    road.receiveShadow = true;   // 不接收阴影的话，远段路面会比近段亮一截，接缝一眼可见
    g.add(road);

    [1, -1].forEach(function (sx) {
      var pw = box(6.4, 0.16, LEN, M.pave, sx * 6.9, 0.08, ZC);
      pw.receiveShadow = true;
      g.add(pw);
      g.add(box(0.22, 0.2, LEN, M.curb, sx * 3.78, 0.1, ZC));
    });

    for (var i = 0; i < Math.floor(LEN / 5); i++) {
      g.add(box(0.16, 0.012, 1.8, flat(0xcfc9b8, 0.9), 0, 0.012, Z0 - 2 - i * 5, true));
    }

    // 两侧楼体：三种墙面色，近视剪影，不做门窗细节
    var wallCols = [flat(0x5b4a3e, 0.95), flat(0x6a5442, 0.95), flat(0x4d4038, 0.95)];
    var wi = 0;
    for (var z = Z0; z > Z1; z -= 7.4) {
      [1, -1].forEach(function (sx) {
        var h = 5.0 + ((z * 7 + sx * 3) % 9 + 9) % 9 * 0.55;
        g.add(box(7.0, h, 3.2, wallCols[(wi++) % 3], sx * 10.9, h / 2, z - 3.6));
        // 底商透出的暖光（加色平面，比体块便宜）
        var lit = plane(5.6, 2.2, new T.MeshBasicMaterial({
          map: TX.blobSoft, color: 0xffc98a, transparent: true, opacity: 0.30,
          blending: T.AdditiveBlending, depthWrite: false
        }));
        lit.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
        lit.position.set(sx * 9.25, 1.5, z - 3.6);
        g.add(lit);
      });
    }

    // 窗灯点阵：一张程序贴图贴在楼体前，1 个 draw call 就把“这条街还在营业”交代清楚
    var winTex = (function () {
      var c = document.createElement('canvas'); c.width = 128; c.height = 128;
      var x = c.getContext('2d');
      x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128);
      for (var wy = 0; wy < 8; wy++) {
        for (var wx = 0; wx < 4; wx++) {
          if (Math.random() < 0.42) continue;
          x.fillStyle = Math.random() < 0.5 ? 'rgba(255,214,150,0.95)' : 'rgba(255,238,205,0.8)';
          x.fillRect(8 + wx * 30, 8 + wy * 15, 18, 8);
        }
      }
      var t = new T.CanvasTexture(c);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.encoding = T.sRGBEncoding;
      return t;
    })();
    [1, -1].forEach(function (sx) {
      var gp = plane(LEN, 7.2, new T.MeshBasicMaterial({
        map: winTex, color: 0xffcf8a, transparent: true, opacity: 0.85,
        blending: T.AdditiveBlending, depthWrite: false
      }));
      gp.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      gp.position.set(sx * 9.22, 5.4, ZC);
      gp.material.map.repeat.set(LEN / 7.0, 2.2);
      g.add(gp);
    });

    // 跨街灯串：远看就靠这几排小亮点分辨“这是夜市”
    for (var wz = Z0 - 5; wz > Z1 + 4; wz -= 11) {
      g.add(box(11.6, 0.02, 0.02, flat(0x2b2b30, 0.9), 0, 5.5, wz, true));
      for (var b2 = -5; b2 <= 5; b2++) {
        g.add(box(0.1, 0.1, 0.1, flat(0xffd9a0, 0.5), b2, 5.4, wz, true));
      }
    }
    return g;
  }

  /* 远段降级：只留“撑住街景骨架”的大件（路面/人行道/店面体/灯杆/灯串/横幅/牌坊/远景楼），
     丢掉小物件（人、桌椅、塑料凳、垃圾桶、单车、花箱、井盖、水洼）。
     按包围盒最大边长判定，不必改 street() 里的代码。 */
  function sparseTrim(g) {
    var box3 = new T.Box3(), size = new T.Vector3(), drop = [], keep = 0;
    g.children.forEach(function (o) {
      box3.setFromObject(o);
      if (!isFinite(box3.min.x)) return;
      box3.getSize(size);
      var maxd = Math.max(size.x, size.y, size.z);
      if (maxd < 3.0) drop.push(o); else keep++;
    });
    drop.forEach(function (o) { g.remove(o); });
    g.userData.trimmed = drop.length;
    return { drop: drop.length, keep: keep };
  }

  /* 摊位装修（deco Lv1-5）的可见部分。
     之前 deco 只加客流/单价，花了 126 万摊子长得一模一样——“变强”在画面上不存在。

     **摆位规则（重要，改之前先读）**：横屏摆摊只有一个从卖家侧（+x）斜下的机位，
     而木/钢台面（y≈0.94，x 到 -0.85）会遮住前方一条斜带：从台沿算起 x∈[-0.85,-3.2]
     且 y<0.6 的地面完全看不见。第一版把桌椅放在 x=-1.8、灯带放在台沿下方 y=0.89，
     两件都被台面吞掉——玩家花了 126 万看不到任何变化。所以：
       ・要摆在“台面以上”（y≥1.4）或“遮挡带以外”（x≤-3.3 的街面）才看得见；
       ・灯串改挂棚布前沿下方（y≈2.05），桌椅摆到街沿外 x=-3.4。

     按等级给四组能一眼看出来的东西：
       L2 灯箱招牌（自发光灯箱 + 点光）
       L3 棚下灯串 + 街沿两张小桌椅
       L4 不锈钢台面（盖在木台面上的不锈钢板）
       L5 打卡位：霓虹爱心 + 街边立牌 + 盆栽
     每件都挂在顶层 group 的子节点上，world.applyUpgrades 按等级开关可见性。 */
  function deco() {
    var g = new T.Group();
    var H = 0.86, D = 1.7, W = 4.2;
    var parts = {};

    // ---- L2 灯箱招牌：挂在台面左侧、棚下高度，斜朝镜头。
    //      第一版挂在正前方 2.0m 高，第一人称下正好在脸前，整块挡住街景——
    //      “装修”变成一块遮眼板，比不装还差。现在尺寸减半、挪到侧边、斜角面向镜头。
    var lb = new T.Group();
    lb.position.set(-1.34, 1.86, 0.85);
    lb.rotation.y = 0.34;
    lb.rotation.y = 0.62;
    var lbBody = new T.Mesh(new T.BoxGeometry(0.06, 0.34, 1.28), new T.MeshBasicMaterial({ color: 0xfff0c8 }));
    lb.add(lbBody);
    var lbFrame = box(0.10, 0.42, 1.40, flat(0x6a3418, 0.8), 0.01, 0, 0, true);
    lbFrame.userData.keep = true;
    lb.add(lbFrame);
    var lbTex = signTex('铁锅炒饭', { bg: '#8a2210', fg: '#ffe6a6', size: 46 });
    /* 灯箱两面用 signBoard（和摊位大招牌同一套），两面都贴图：
       +x 面朝玩家 —— 横屏只有一个卖家侧机位，旧版单面朝街道，玩家永远只看得到灯箱背面。 */
    var face = signBoard(1.18, 0.30, '铁锅炒饭', { bg: '#8a2210', fg: '#ffe6a6', size: 46 });
    face.position.set(0.075, 0, 0);
    face.rotation.y = Math.PI / 2;
    lb.add(face);
    var face2 = signBoard(1.18, 0.30, '铁锅炒饭', { bg: '#8a2210', fg: '#ffe6a6', size: 46 });
    face2.position.set(-0.062, 0, 0);
    face2.rotation.y = -Math.PI / 2;
    lb.add(face2);
    var lbGlow = glow(0xffd08a, 1.5, 0.26);
    lbGlow.position.set(-0.2, 0, 0);
    lb.add(lbGlow);
    var lbLight = new T.PointLight(0xffcf90, 0.5, 4.5, 2);
    lbLight.position.set(-0.45, 0, 0);
    lb.add(lbLight);
    g.add(lb); parts.lightbox = lb;

    // ---- L3a 灯带：挂在台面**前方立面**（不是台面内部）。
    //      旧版贴在 y=H+0.03=0.89，直接被 0.94 高的台面吞掉，所以“灯带”从来没有出现过。
    //      另：棚布前沿已经有折叠摊 Lv2 的彩灯串（y=2.48），所以这里放到台沿 y=1.28，两级不撞。
    var strip = new T.Group();
    var wire = box(0.012, 0.012, W - 0.30, flat(0x2a1a12, 0.95), -D / 2 - 0.07, 1.335, 0);
    strip.add(wire);
    for (var i = 0; i < 11; i++) {
      var zz = -W / 2 + 0.20 + i * ((W - 0.40) / 10);
      var sag = Math.sin((i / 10) * Math.PI) * 0.045;
      var b = new T.Mesh(new T.SphereGeometry(0.048, 8, 6), new T.MeshBasicMaterial({ color: 0xffe0a0 }));
      b.position.set(-D / 2 - 0.07, 1.30 - sag, zz);
      strip.add(b);
      var gl = glow(0xffc86a, 0.5, 0.42);
      gl.position.copy(b.position);
      strip.add(gl);
    }
    g.add(strip); parts.strip = strip;

    // ---- L3b 桌椅：摆在台面遮挡带以外的街沿（x=-3.4 才看得见，见上方摆位规则）
    var furn = new T.Group();
    [-1.30, 1.30].forEach(function (z) {
      var tbl = new T.Group();
      tbl.position.set(-3.40, 0, z);
      tbl.rotation.y = z > 0 ? -0.35 : 0.35;
      tbl.add(box(0.72, 0.06, 0.72, flat(0xe8d9bd, 0.85), 0, 0.66, 0));
      tbl.add(cyl(0.038, 0.05, 0.66, 6, flat(0x5a5f66, 0.7), 0, 0.33, 0));
      tbl.add(cyl(0.23, 0.27, 0.035, 10, flat(0x5a5f66, 0.7), 0, 0.02, 0));
      // 桌上两只碗 + 一双筷子：空桌子读不出“有人吃”，这是最便宜的生意兴隆暗示
      tbl.add(cyl(0.075, 0.055, 0.055, 10, flat(0xf4efe2, 0.7), -0.12, 0.72, 0.10));
      tbl.add(cyl(0.075, 0.055, 0.055, 10, flat(0xf4efe2, 0.7), 0.14, 0.72, -0.13));
      tbl.add(box(0.16, 0.012, 0.016, flat(0x8a5a2a, 0.8), 0.02, 0.725, 0.22));
      [-0.46, 0.46].forEach(function (dz) {
        var st = new T.Group();
        st.position.set(dz > 0 ? 0.30 : -0.30, 0, dz > 0 ? 0.40 : -0.40);
        st.add(box(0.28, 0.04, 0.28, flat(0xc9542c, 0.8), 0, 0.44, 0));
        st.add(cyl(0.024, 0.03, 0.44, 5, flat(0x8a4425, 0.85), 0, 0.22, 0));
        st.rotation.y = dz > 0 ? -0.4 : 0.5;
        tbl.add(st);
      });
      furn.add(tbl);
    });
    g.add(furn); parts.furniture = furn;

    // ---- L4 不锈钢台面：盖住木台面，金属反光在夜间灯下很明显
    var steel = box(D + 0.03, 0.035, W + 0.03, mat({ color: 0xa9b3bb, roughness: 0.22, metalness: 0.9 }), 0, H + 0.10, 0);
    steel.userData.keep = true;
    g.add(steel); parts.steel = steel;

    // ---- L5 打卡位：霓虹爱心（棚下）+ 街边立牌 + 盆栽
    //      爱心缩小到 0.12、移进棚下，旧版 0.16 的环斜在街面上像漂浮的粉色气球
    var spot = new T.Group();
    var heart = new T.Group();
    heart.position.set(-D / 2 - 0.42, 1.90, 1.45);
    heart.rotation.y = 1.05;
    var hm = new T.MeshBasicMaterial({ color: 0xff5f9a });
    /* 爱心 = 两个上半圆（左/右瓣）+ 两条斜下的短电管（收成 V 尖）。
       旧版是一个半圆朝下的弧 + 两个半圆，看上去是一个粉色笑脸而不是爱心。 */
    [-1, 1].forEach(function (s) {
      var lobe = new T.Mesh(new T.TorusGeometry(0.085, 0.026, 8, 14, Math.PI), hm);
      lobe.position.set(s * 0.085, 0.042, 0);
      heart.add(lobe);
      var leg = cyl(0.026, 0.026, 0.24, 6, hm, s * 0.085, -0.058, 0);
      leg.rotation.z = s * Math.PI * 0.25 * -1;
      heart.add(leg);
    });
    var hg = glow(0xff5f9a, 1.2, 0.34);
    heart.add(hg);
    spot.add(heart);
    // 立牌摆到街沿（与桌椅同一层可见区），A 字牌形式：“打卡 · 拍一张”
    var boardTex = signTex('打卡 · 拍一张', { bg: '#2a1410', fg: '#ffd98f', size: 40 });
    var bd = new T.Mesh(new T.PlaneGeometry(0.62, 0.44), new T.MeshBasicMaterial({ map: boardTex, transparent: true }));
    bd.position.set(-3.35, 0.62, 0.02);
    bd.rotation.y = 1.30;
    spot.add(bd);
    var bdBack = new T.Mesh(new T.PlaneGeometry(0.66, 0.48), flat(0x3a1d12, 0.9));
    bdBack.position.set(-3.39, 0.62, 0.02);
    bdBack.rotation.y = 1.30;
    spot.add(bdBack);
    var bdLeg = cyl(0.028, 0.028, 0.44, 6, flat(0x5a3a24, 0.85), -3.42, 0.22, 0.02);
    spot.add(bdLeg);
    var pot = cyl(0.15, 0.12, 0.24, 8, flat(0xb4543a, 0.8), -2.55, 0.12, 2.05);
    spot.add(pot);
    for (var p = 0; p < 5; p++) {
      var leaf = cone(0.09, 0.34, flat(0x3f7a45, 0.85), -2.55 + (p - 2) * 0.05, 0.42, 2.05 + (p - 2) * 0.04);
      leaf.rotation.z = (p - 2) * 0.22;
      spot.add(leaf);
    }
    g.add(spot); parts.spot = spot;

    g.userData.decoParts = parts;
    return g;
  }

  function mergeStatic(root) {
    if (!root) return 0;
    root.updateMatrixWorld(true);
    var inv = new T.Matrix4().copy(root.matrixWorld).invert();
    var buckets = {}, order = [], removed = [];
    root.traverse(function (o) {
      if (!o.isMesh || o.isSkinnedMesh) return;
      if (o.userData && o.userData.vapor) return;
      if (o.userData && (o.userData.keep || o.userData.vapor)) return;
      var g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position) return;
      var mk = matKey(o.material);
      if (!buckets[mk]) { buckets[mk] = { mat: o.material, geos: [], cast: false, recv: false }; order.push(mk); }
      if (o.castShadow) buckets[mk].cast = true;
      if (o.receiveShadow) buckets[mk].recv = true;
      var cg = g.index ? g.toNonIndexed() : g.clone();
      var mtx = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      cg.applyMatrix4(mtx);
      // 只留 position / normal / uv，属性要对齐才能 merge
      var pos = cg.attributes.position.array;
      var nor = cg.attributes.normal ? cg.attributes.normal.array : null;
      var uv = cg.attributes.uv ? cg.attributes.uv.array : null;
      if (!nor) {
        nor = new Float32Array(pos.length);
        for (var i = 0; i < pos.length; i += 3) nor[i + 1] = 1;
      }
      if (!uv) uv = new Float32Array((pos.length / 3) * 2);
      buckets[mk].geos.push({ p: pos, n: nor, u: uv });
      removed.push(o);
    });
    removed.forEach(function (o) {
      if (o.parent) o.parent.remove(o);
      if (o.geometry && o.geometry.dispose) o.geometry.dispose();
    });

    var made = 0;
    order.forEach(function (mk) {
      var b = buckets[mk];
      var ix = 0, iy = 0;
      b.geos.forEach(function (gg) { ix += gg.p.length; iy += gg.u.length; });
      if (!ix) return;
      var P = new Float32Array(ix), N = new Float32Array(ix), U = new Float32Array(iy);
      var op = 0, on = 0, ou = 0;
      b.geos.forEach(function (gg) {
        P.set(gg.p, op); op += gg.p.length;
        N.set(gg.n, on); on += gg.n.length;
        U.set(gg.u, ou); ou += gg.u.length;
      });
      var G = new T.BufferGeometry();
      G.setAttribute('position', new T.BufferAttribute(P, 3));
      G.setAttribute('normal', new T.BufferAttribute(N, 3));
      G.setAttribute('uv', new T.BufferAttribute(U, 2));
      G.computeBoundingSphere();
      var mesh = new T.Mesh(G, b.mat);
      if (!b.mat.transparent) { mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; }
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = true;
      root.add(mesh);
      made++;
    });
    return made;
  }


  /* 灯泡光晕：给灯光加一个面向镜头的加色光雾，夜景氛围靠它。
     纯 Sprite + 径向渐变，没有贴图文件，几十个也不心疼。 */
  function glow(color, size, opacity) {
    var m = new T.SpriteMaterial({
      map: TX.blobSoft, color: color, transparent: true,
      opacity: opacity == null ? 0.5 : opacity,
      blending: T.AdditiveBlending, depthWrite: false, depthTest: true
    });
    var sp = new T.Sprite(m);
    sp.scale.set(size, size, 1);
    sp.userData.glow = true;
    return sp;
  }

  /* 顾客身份头顶标识：回头客金色小菱形、挑剔客红色小尖锥（自发光，夜里能认出来）
     一个几何体 + 一个材质，不增加贴图，也不进入 person() 的合并桶（要能开关）。 */
  function headMark(kind) {
    var g = new T.Group();
    var col = kind === 'regular' ? 0xffd24a : 0xff5a3c;
    var m = new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 });
    var mesh;
    if (kind === 'regular') {
      // 菱形（立方体转 45°）——像一颗小星星牌
      mesh = new T.Mesh(new T.BoxGeometry(0.085, 0.085, 0.022), m);
      mesh.rotation.z = Math.PI / 4;
    } else {
      // 尖锥——倒着立，像感叹号
      mesh = new T.Mesh(new T.ConeGeometry(0.052, 0.13, 4), m);
      mesh.rotation.x = Math.PI;
    }
    mesh.userData.vapor = true;
    g.add(mesh);
    g.userData.spin = mesh;
    g.userData.vapor = true;
    return g;
  }

  global.Art = {
    C: C, TX: TX, M: M,
    mat: mat, basic: basic, flat: flat, signTex: signTex, signBoard: signBoard,
    box: box, cyl: cyl, ico: ico, sph: sph, plane: plane, cone: cone,
    person: person, chaser: chaser, headMark: headMark, stall: stall, deco: deco, street: street, home: home,
    bikeRig: bikeRig, bikeFull: bikeFull, obstacle: obstacle, makeWok: makeWok, car: car,
    steamSystem: steamSystem, sparkSystem: sparkSystem, wallMats: wallMats,
    glow: glow, shopArt: shopArt, shopFront: shopFront,
    mergeStatic: mergeStatic, sparseTrim: sparseTrim, streetFar: streetFar
  };
})(window);
