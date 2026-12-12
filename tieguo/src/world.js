/* src/world.js */
/* world.js — 场景层：渲染器、场景装配、相机调度、路人/巡检、特效
- 约定：World 只管"看"，判定全在 Game。所有 3D 对象在这里建好，切场只 show/hide。
 */
(function (global) {
  'use strict';
  var T = global.THREE, A = global.Art;
  if (!T || !A) return;

  var M = A.M, C = A.C;

  var renderer, canvas, cam, scenes = {}, active = 'home';
  var W = { H: 0, aspect: 1, portrait: true };

  // 街道坐标（全局唯一真值）：顾客第一位正对铁锅中心（z = stallZ + 0.35）
  var ST = {
    stallX: 6.4, stallZ: -56,
    startZ: 4, arriveZ: -52,          // 骑行起点/终点（56m）
    chaseZ0: -52, chaseZ1: 34,
    queueX: 4.82, queueZ: -55.65,
    walkY: 0.16                        // 人行道面高
  };

  var homeScene, streetScene, homeBike = null;
  var streetGroup = null, skyObjs = [];
  /* 街段循环：同一套街景（长 128m）拷贝 N 段，玩家向后骑超过一段就把最远那段甩到前面，
     所以街道始终从相机脚下铺到雾里，看不到尽头。 */
  var STREET_SEG_LEN = 128, STREET_SEG_N = 2;
  var streetSegs = [];
  var rig = null, chaserObj = null;
var mirrorCam = null, mirrorEl = null, mirrorOn = false;
var mirrorTick = 0;
  var stallGroup = null, stallParts = {}, decoGroup = null;
  var customers = [], steamArr = [], sparkArr = [];

  /* ---- 顾客需求气泡 ----
     每个排队的人头顶一块「菜 + 耐心条」。做成独立的 Sprite 挂在场景上、每帧跟人走：
     回头客会整体换模型（buildCustomer 重建），挂在人身上的话气泡会跟着丢。 */
  var litterPiles = [];     // 地上下脚料的可见实体
  var orderBub = [];        // [slot] = Group(card + barBg + barFg)
  var orderTex = {};        // dish.id → CanvasTexture
  var orderState = [];      // [slot] = { dish, ratio }

  function roundRectPath(x, a, b, ww, hh, r) {
    x.beginPath();
    x.moveTo(a + r, b);
    x.lineTo(a + ww - r, b); x.quadraticCurveTo(a + ww, b, a + ww, b + r);
    x.lineTo(a + ww, b + hh - r); x.quadraticCurveTo(a + ww, b + hh, a + ww - r, b + hh);
    x.lineTo(a + r, b + hh); x.quadraticCurveTo(a, b + hh, a, b + hh - r);
    x.lineTo(a, b + r); x.quadraticCurveTo(a, b, a + r, b);
    x.closePath();
  }
  function orderTexFor(dish) {
    var key = (dish && dish.id) || 'x';
    if (orderTex[key]) return orderTex[key];
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 120;
    var x = cv.getContext('2d');
    x.clearRect(0, 0, 256, 120);
    x.fillStyle = 'rgba(255,250,240,.97)';
    roundRectPath(x, 5, 5, 246, 110, 24); x.fill();
    x.lineWidth = 7; x.strokeStyle = (dish && dish.color) || '#c9732e';
    roundRectPath(x, 5, 5, 246, 110, 24); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '58px "Segoe UI Emoji","Apple Color Emoji",sans-serif';
    x.fillText((dish && dish.emoji) || '🍽', 62, 62);
    x.fillStyle = '#2b1d14'; x.textAlign = 'left';
    x.font = 'bold 40px "Microsoft YaHei","PingFang SC",sans-serif';
    x.fillText((dish && dish.short) || (dish && dish.name) || '点单', 100, 62);
    var t = new T.CanvasTexture(cv);
    t.needsUpdate = true;
    orderTex[key] = t;
    return t;
  }
  var lampLights = [];
  var keyLights = [];   // 两个场景各一盏主平行光，画质降档时要关阴影
  var vapors = [], vaporT = 0;
  var wokState = { hasFood: false, doneness: 0, tossT: 0, fireOn: false, baseColor: 0xefdfb6, dishId: 'rice', dirty: 0, dropT: 0 };

  /* ---------------- 备菜砧板状态 ----------------
     只有 3D 真的能表现的动作才走这里（现在是「切」）。
     swing < 0 = 刀没动；fling >= 0 = 食材正在飞向锅。 */
  var prepState = { mat: '', act: 'cut', prog: 1, hop: 0, swing: -1, fling: -1, shell: -1, rip: 0, nudge: -1 };

  /* 当前台上那份食材的根节点（飞进锅、回位都用它）：
     以前只有 cut/egg/其余全当鱿鱼，结果扇贝和面碗点下去没反馈、下锅也不飞 */
  function prepHeadGroup() {
    var sp = stallParts;
    if (prepState.act === 'cut') return sp.prepPieces;
    if (prepState.act === 'egg') return sp.prepEgg;
    if (prepState.act === 'lim') {
      var lp = sp.prepLim && sp.prepLim[prepState.mat];
      return lp || sp.prepPieces;
    }
    if (prepState.act === 'rinse') {
      var r = sp.prepRinses && sp.prepRinses[prepState.mat];
      return r ? r.root : sp.prepSquid;
    }
    if (prepState.mat === 'scallop') return sp.prepScallop;
    return sp.prepSquid;
  }
  var _ndc = new T.Vector2(0, 0), _ray = new T.Raycaster();
  var prepBT_EGG_Y = 0.015;      // 碗/鱿鱼回位时的基准高度（板面上方一点）

  /* 备菜台上全部可能的道具（按菜切换，同一时刻只开一套） */
  function eachPrepProp(fn) {
    var sp = stallParts, k;
    fn(sp.prepPieces); fn(sp.prepEgg); fn(sp.prepSquid); fn(sp.prepScallop);
    if (sp.prepCuts) for (k in sp.prepCuts) fn(sp.prepCuts[k]);
    if (sp.prepRinses) for (k in sp.prepRinses) fn(sp.prepRinses[k].root);
    if (sp.prepLim) for (k in sp.prepLim) fn(sp.prepLim[k]);
  }

  /* 限定菜的“拆到哪一步”：四种菜各自一套显隐/位置
       crab   0 整只 · 1 卸左钳 · 2 卸右钳 · 3 掀背壳（见蟹黄）· 4 拆两半 + 肉
       corn   0..8 米粒一颗颗爆成米花（前两下卸包叶）
       oyster 0..3 每撬开一只，上盖翻到旁边、肉露出来
       brain  0..3 每刷开一道，就揭下一片膜 */
  function applyLimLook(prog) {
    var sp = stallParts, mat = prepState.mat;
    var prop = sp.prepLim && sp.prepLim[mat];
    if (!prop) return;
    var u = prop.userData || {};
    var P = Math.max(0, prog | 0);
    if (mat === 'crab') {
      u.whole.visible = P < 4;
      /* 卸下的钳子要“躺在板上”，不能竖着当管子：group 反向转回来抵消手臂的斜度，
         再往外挪一格，看起来就是被掰下来摆在旁边。 */
      var cL = P >= 1, cR = P >= 2;
      u.clawL.visible = !cL; u.clawR.visible = !cR;     // 装上→拆下
      u.clawL.position.set(0, 0, 0); u.clawL.rotation.set(0, 0, 0);
      u.clawR.position.set(0, 0, 0); u.clawR.rotation.set(0, 0, 0);
      u.offL.visible = cL; u.offR.visible = cR;         // 板上平放的那只钳
      u.cap.visible = P < 3;
      u.roe.visible = P >= 3 && P < 4;
      u.meat.visible = P >= 4;
    } else if (mat === 'corn') {
      /* 包叶不藏：玉米还是带皮的，爆开的是米粒。随进度往外翻一点，像被炭火烤得翘开。 */
      var peel = Math.min(1, P / 3) * 0.42;
      for (var hk2 = 0; hk2 < u.husks.length; hk2++) {
        var ho = u.husks[hk2];
        ho.visible = true;
        if (ho.userData.baseY !== undefined) ho.rotation.y = ho.userData.baseY + peel * (ho.userData.baseY < 0 ? -1 : 1);
      }
      var n = Math.min(u.kernels.length, P);
      for (var i = 0; i < u.kernels.length; i++) {
        u.kernels[i].visible = i >= n;
        var pp = u.pops[i];
        pp.visible = i < n;
        if (i < n) {
          /* 米花要离开玉米棒、摊在板面前的空白处：两排四点，比散圆好看 */
          var prow = i % 2, pcol = (i / 2) | 0;
          pp.position.set(-0.048 + pcol * 0.032, 0.011, 0.038 + prow * 0.030);
          pp.scale.setScalar(i === n - 1 ? Math.max(0.42, prepState.popT || 1) : 1);
        } else {
          pp.scale.setScalar(0.001);
        }
      }
    } else if (mat === 'oyster') {
      var list = u.list || [];
      for (var o = 0; o < list.length; o++) {
        list[o].flesh.visible = o < P;
        if (o < P) list[o].top.rotation.x = -2.05;
        else if (o === P) list[o].top.rotation.x = -1.52 * (prepState.charge || 0);
        else list[o].top.rotation.x = 0;
      }
    } else if (mat === 'brain') {
      u.skin.visible = P < 3;
      var sts = u.strips || [];
      for (var s = 0; s < sts.length; s++) {
        var sp2 = sts[s];
        sp2.position.copy(sp2.userData.home);
        if (s < P) {                       // 撕下来的膜贴在靠锅那边（屏幕上方）
          sp2.position.set(0.056 + s * 0.008, 0.006, -0.072 + s * 0.030);
          sp2.rotation.set(-1.30, (s - 1) * 0.55, 0.32);
        } else {
          sp2.rotation.set(0, s * 0.22, 0);
        }
      }
    }
  }

  /* 按进度刷备菜台的“长相”：
       cut   重摆段数（豆角重排、其它菜按 2/4/8 块切好）
       egg   整蛋 → 磕开 → 蛋液
       rinse 干料 → 泡开（盆里见水）→ 捞起沥水
       peel  鱿鱼掀膜 / 扇贝开壳 */
  function applyPrepLook(prog) {
    var P = Math.max(0, prog | 0);
    prepState.prog = P;
    var sp = stallParts, mat = prepState.mat;
    if (prepState.act === 'lim') { applyLimLook(P); return; }
    if (prepState.act === 'cut') {
      if (mat === 'bean' || !(sp.prepCuts && sp.prepCuts[mat])) {
        buildPods(P || 1);
        return;
      }
      var cs = sp.prepCuts[mat], sf = cs.userData;
      sf.whole.visible = P < 2;
      [2, 4, 8].forEach(function (n) {
        if (sf.states[n]) sf.states[n].visible = P === n || (n === 8 && P > 8);
      });
    } else if (prepState.act === 'egg') {
      sp.prepEggWhole.visible = P < 1;        // 0 两枚整蛋
      sp.prepEggCracked.visible = P === 1;    // 1 磕开：壳倒一边、黄完整
      sp.prepEggLiquid.visible = P >= 2;      // 2 打散：蛋液 + 筷子
    } else if (prepState.act === 'rinse') {
      var rin = sp.prepRinses && sp.prepRinses[mat];
      if (rin) {
        rin.dry.visible = P < 1;              // 0 没下过水的干料
        rin.wet.visible = P >= 1;             // 1 泡开
        rin.water.visible = P === 1;          // 1 盆里还见水
        rin.drops.visible = P >= 2;           // 2 捞起沥水（盆干、面上带水珠）
      }
    } else if (mat === 'scallop') {
      /* 扇贝：开壳 = 上壳弹开、翻到旁边躺着，肉和裙边露出来（0.42s 动画在帧循环里） */
      var open = P >= 1;
      if (sp.prepScallopTop) {
        if (open) {
          if (prepState.shell < 0) prepState.shell = 0;          // 从闭合态起播
        } else {
          prepState.shell = -1;
          sp.prepScallopTop.position.set(0, 0.062, 0);
          sp.prepScallopTop.rotation.set(0, 0, 0);
        }
      }
      sp.prepScallopMeat.visible = open;
      if (open && prepState.shell === 0) sp.prepScallopMeat.scale.set(0.82, 0.82, 0.82);
    } else {
      /* 鱿鱼：膜抺掉 = 全部身子换成白净皮 + 略微鼓一丝 */
      var su = sp.prepSquidSkin;
      if (su) {
        var want = P < 1 ? su.matA : su.matB;
        for (var si = 0; si < su.meshes.length; si++) {
          su.meshes[si].material = want;
          su.meshes[si].visible = true;      // 抹完要把“拨掉的段”全部放回来
        }
      }
      sp.prepSquidBody.scale.setScalar(P < 1 ? 1 : 1.04);
    }
  }
  var _prepTo = new T.Vector3(-0.66, 0.105, -0.57);   // 锅心在砧板组坐标系里的位置

  function podMesh(len) {
    var m = new T.Mesh(new T.CylinderGeometry(0.017, 0.018, len, 6, 1), stallParts.prepMat.bean);
    m.rotation.x = Math.PI / 2;                // 躺平，沿局部 z（= 板长方向）
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  /* 段数 n 段：不是均匀排开的——刀切完菜会随手落到一块，所以用随机游走排：
     段与段的间隔参差不齐，每段自己带一点偏角和偏位，8 段时还会有几段叠在别的段上。 */
  function buildPods(n) {
    var holder = stallParts.prepPieces;
    if (!holder) return;
    while (holder.children.length) holder.remove(holder.children[0]);
    var span = 0.36;
    var step = span / Math.max(1, n);
    var L = Math.max(0.020, step * 0.74);      // 留缝，但缝隙是随机的，不均分
    var z = -span / 2 + Math.random() * 0.02;
    var x = (Math.random() - 0.5) * 0.03;
    for (var i = 0; i < n; i++) {
      var m = podMesh(L);
      var py = 0.012;
      if (n >= 4 && Math.random() < 0.28) py = 0.026;     // 少量叠在别的段上
      m.position.set(x + (Math.random() - 0.5) * 0.026, py, z + L / 2);
      m.rotation.y = (Math.random() - 0.5) * 0.75;
      m.rotation.z = (Math.random() - 0.5) * 0.16;
      holder.add(m);
      /* 下一段接着排，但间隔随机（0.9~1.6 倍段长）、横向漂移一点 */
      z += L + step * (0.28 + Math.random() * 0.55);
      x += (Math.random() - 0.5) * 0.045;
      x = Math.max(-0.11, Math.min(0.11, x));
    }
  }
  var panGrit = null;
  var flyBundle = null, flyT = -1, flyFrom = null, flyTo = null, flyCtl = null;
  var sprinkleArr = [];
  var rideX = 1.62; // 平滑切道横坐标，避免瞬间跳变晃眼
// 追逃机位快照（给后视镜用：玩家自己那台相机朝前，后视镜相机要往后看）
var chaseZNow = 0, chaseLaneX = 1.62;
  var _tmpV = new T.Vector3(), _tmpQ = new T.Quaternion(), _tmpC = new T.Color(), _burnC = new T.Color(0x2a1a12), _cookC = new T.Color(0xd99a52);
  var canopyT = 0, packT = 0;
  var rideGroup = null, rideProps = [], tourGroup = null;
  var pState = { chaserZ: -66, chaserOn: false, chaserWalk: 0 };

  /* ------------------------------------------------------------------ 场景 */
  function buildHome() {
    var s = new T.Scene();
    s.background = new T.Color(0x2a1d16).convertSRGBToLinear();
    var hObj = A.home();
    homeBike = hObj.userData && hObj.userData.bike || null;
    /* 室内摆件一辈子不动（只有车的贴图和车斗会变颜色/可见性，不需要重算矩阵），
       整间房并成十几个 mesh：首页是玩家看得最久的一屏，draw call 从 441 降到百位数以下。
       桌上的碗筷若以后要动，给它标 userData.keep = true 就会自动被跳过。 */
    if (!/[?&]nomerge=1/.test(location.search)) A.mergeStatic(hObj);
    s.add(hObj);

    var hemi = new T.HemisphereLight(0x7fa6e0, 0xff9a5c, 0.15);
    s.add(hemi);
    s.add(new T.AmbientLight(0xffb87a, 0.055));
    // 主光当“窗外的城市光”用，压一点才有明暗；暖色重点交给吊灯
    var key = new T.DirectionalLight(0xbfd4ff, 0.34);
    key.position.set(3.6, 6.2, 4.2);
    key.castShadow = true;
    keyLights.push(key);
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 22;
    key.shadow.camera.left = -6; key.shadow.camera.right = 6;
    key.shadow.camera.top = 6; key.shadow.camera.bottom = -6;
    key.shadow.bias = -0.0009;
    s.add(key);
    var fill = new T.DirectionalLight(0x8fb6e8, 0.2);
    fill.position.set(-5, 3.4, -4);
    s.add(fill);
    // 吊灯 + 窗光
    var lampL = new T.PointLight(0xffb56a, 4.4, 8.2, 1.75);
    lampL.position.set(0.9, 2.7, -0.6);
    s.add(lampL);
    var winL = new T.PointLight(0xffb877, 1.0, 6, 1.8);
    winL.position.set(-1.4, 1.9, -2.6);
    s.add(winL);
    // 灯泡光晕（低多边形一格一格打光太硬，用加色光雾把光'看'出来）
    var g1 = A.glow(0xffc07a, 1.15, 0.5); g1.position.set(0.9, 2.62, -0.6); s.add(g1);
    var g2 = A.glow(0xffb877, 1.3, 0.14); g2.position.set(-1.4, 1.95, -2.6); s.add(g2);
    homeScene = s;
  }

  function buildStreet() {
    var s = new T.Scene();
    s.background = new T.Color(0x1d2c47).convertSRGBToLinear();
    s.fog = new T.Fog(new T.Color(0xc4825c).convertSRGBToLinear(), 46, 168);

    // 天空（渐变球）
    var skyMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        cTop: { value: new T.Color(0x22335c).convertSRGBToLinear() },
        cMid: { value: new T.Color(0x6a5a86).convertSRGBToLinear() },
        cBot: { value: new T.Color(0xf6b882).convertSRGBToLinear() }
      },
      vertexShader: 'varying float vH; void main(){ vH = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot; varying float vH;',
        'void main(){',
        ' float h = clamp(vH*0.5+0.5, 0.0, 1.0);',
        ' vec3 col = mix(cBot, cMid, smoothstep(0.22,0.42,h));',
        ' col = mix(col, cTop, smoothstep(0.42,0.86,h));',
        ' gl_FragColor = vec4(col,1.0);',
        '}'
      ].join('\n')
    });
    var skyMesh = new T.Mesh(new T.SphereGeometry(150, 24, 16), skyMat);
    s.add(skyMesh);

    // 月亮 + 星星
    var moon = new T.Mesh(new T.CircleGeometry(2.2, 18), new T.MeshBasicMaterial({ color: 0xfff2d0, fog: false }));
    moon.position.set(-30, 50, -124);
    moon.lookAt(0, 0, 0);
    s.add(moon);
    var starGeo = new T.BufferGeometry();
    var pos = [];
    for (var i = 0; i < 260; i++) {
      var a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 50, y = 22 + Math.random() * 80;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
    starGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    var stars = new T.Points(starGeo, new T.PointsMaterial({ color: 0xfff6dd, size: 1.05, sizeAttenuation: true, fog: false }));
    s.add(stars);
    skyObjs = [skyMesh, moon, stars];

    // 街道：同一套街景拷贝 SEG_N 段首尾相接，运行时循环回收 → 视觉上无限长
    streetGroup = new T.Group();
    s.add(streetGroup);
    var mergedN = 0;
    for (var si = 0; si < STREET_SEG_N; si++) {
      /* 第 0 段是完整街景；后面的段在雾里，用代理（LOD）建，draw call 降一个量级 */
      var seg = si === 0 ? A.street(0) : A.streetFar(-si * STREET_SEG_LEN);
      streetGroup.add(seg);
      mergedN += A.mergeStatic(seg);
      /* 合并后的静态街景不再参与每帧的矩阵链更新（街景有 800+ 个对象）。
         回收时手动 updateMatrixWorld(true) 一次性重算。 */
      seg.traverse(function (o) {
        if (o.isMesh && o.matrixAutoUpdate === false) o.matrixWorldAutoUpdate = false;
        if (o.isMesh) o.frustumCulled = true;
      });
      streetSegs.push(seg);
    }
    if (global.__DEBUG_MERGE) console.log("[merge] meshes ->", mergedN);
    s.traverse(function (o) { if (o.userData && o.userData.vapor) vapors.push(o); });

    // 摊位
    stallGroup = A.stall();
    stallGroup.position.set(ST.stallX, ST.walkY, ST.stallZ);
    s.add(stallGroup);
    stallParts = stallGroup.userData;
    if (stallParts.prepKnife) {
      stallParts.prepKnife.userData.baseY = stallParts.prepKnife.position.y;
      stallParts.prepKnife.userData.baseZ = stallParts.prepKnife.rotation.z;   // 立刀基准角度
      stallParts.prepKnife.userData.baseX = stallParts.prepKnife.position.x;
      stallParts.prepKnife.userData.basePZ = stallParts.prepKnife.position.z;
    }
    // 摊位装修的可见部分（deco Lv1-5）：默认全关，由 applyUpgrades 按等级打开
    decoGroup = A.deco();
    decoGroup.traverse(function (o) { if (o.isMesh) o.userData.keep = true; });
    stallGroup.add(decoGroup);

    // 锅底残渣（刷锅前一直在，视觉上告诉你「这锅脏了」）
    panGrit = new T.Group();
    panGrit.position.set(-0.14, 0.955, 0.35);
    var gritM = A.flat(0x4a2f1a, 0.95);
    var disc = new T.Mesh(new T.CylinderGeometry(0.215, 0.2, 0.012, 18), gritM);
    panGrit.add(disc);
    [[0.07, 0.05], [-0.09, -0.04], [0.02, -0.11], [-0.04, 0.1]].forEach(function (p) {
      var bit = A.box(0.05 + Math.random() * 0.03, 0.012, 0.04 + Math.random() * 0.03, A.flat(0x33200f, 0.98), p[0], 0.008, p[1]);
      bit.rotation.y = Math.random() * 3.14;
      panGrit.add(bit);
    });
    panGrit.visible = false;
    stallGroup.add(panGrit);

    // 抓菜：一小把菜从菜架飞进锅
    flyBundle = new T.Group();
    flyBundle.visible = false;
    stallGroup.add(flyBundle);

    // 灯
    var hemi = new T.HemisphereLight(0xa8c8f0, 0xffbe8a, 0.52);
    s.add(hemi);
    s.add(new T.AmbientLight(0xffd8b8, 0.15));

    var key = new T.DirectionalLight(0xffeecc, 0.6);
    key.position.set(9, 14, 8);
    key.castShadow = true;
    keyLights.push(key);
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 60;
    key.shadow.camera.left = -14; key.shadow.camera.right = 14;
    key.shadow.camera.top = 14; key.shadow.camera.bottom = -14;
    key.shadow.bias = -0.0012;
    s.add(key);
    s.add(new T.DirectionalLight(0x8fb6e8, 0.28).translateX(-20));

    // 摊位灯 + 灶火 + 招牌光（看得见东西，但不过曝）
    var sg1 = A.glow(0xffb877, 1.7, 0.42);
    sg1.position.set(ST.stallX, 2.42, ST.stallZ + 0.1);
    s.add(sg1);
    var stallLight = new T.PointLight(0xffc278, 1.0, 11, 1.5);
    stallLight.position.set(ST.stallX - 0.35, 2.25, ST.stallZ + 0.35);
    s.add(stallLight);
    /* 立绘贴片不吃场景光照，先把“亮区”登记给它：站到摊位灯下的顾客会被调暖、调亮 */
    if (A.addFigureLight) {
      A.addFigureLight(ST.stallX - 0.3, ST.stallZ - 1.2, 7.0);
      A.addFigureLight(ST.stallX + 1.6, ST.stallZ - 3.0, 5.5);
    }
    // 摊位前侧暖金补光：打亮食客面部立体感与熟铁锅沿反光
    var deskGlow = new T.PointLight(0xffad52, 0.7, 6.5, 1.7);
    deskGlow.position.set(ST.stallX - 0.45, 1.48, ST.stallZ - 0.35);
    s.add(deskGlow);
    var fireLight = new T.PointLight(0xff7a30, 0, 3.4, 1.8);
    fireLight.position.set(ST.stallX - 0.2, 0.78, ST.stallZ + 0.35);
    s.add(fireLight);
    var signLight = new T.PointLight(0xff6a34, 0.85, 7, 1.8);
    signLight.position.set(ST.stallX - 0.6, 2.7, ST.stallZ);
    s.add(signLight);
    lampLights.push(fireLight, signLight, stallLight);

    // 街道两侧钠灯的真实点光（只放 3 盏，靠发光材质假装其余）
    [[-52, 1], [-64, -1], [8, 1]].forEach(function (p) {
      var pl = new T.PointLight(0xffbe78, 0.75, 16, 1.7);
      pl.position.set(p[1] * 3.3 - p[1] * 1.35, 4.9, p[0]);
      s.add(pl);
      var gl = A.glow(0xffbe78, 2.3, 0.3);
      gl.position.copy(pl.position);
      s.add(gl);
      lampLights.push(pl);
      if (A.addFigureLight) A.addFigureLight(pl.position.x, pl.position.z, 9.5);
    });

    // 蒸汽 / 火花
    steamArr = A.steamSystem(12);
    steamArr.forEach(function (m) { s.add(m); });
    sparkArr = A.sparkSystem(20, 0xffb14a);
    sparkArr.forEach(function (sp) { s.add(sp); });

    // 顾客池
    for (var k = 0; k < 4; k++) {
      var p = buildCustomer({ h: 1.62 + Math.random() * 0.16, hat: Math.random() < 0.3 ? 'bucket' : null });
      p.visible = false;
      p.position.set(ST.queueX, ST.walkY, ST.queueZ - k * 0.95);
      p.rotation.y = Math.PI / 2;
      s.add(p);
      customers.push(p);

    }

    // 地上下脚料（扫不扫得掉，客流看得见）：一堆两三个小方块
    for (var li = 0; li < 6; li++) {
      var pile = new T.Group();
      var n2 = 2 + (li % 2);
      for (var pj = 0; pj < n2; pj++) {
        var bit = new T.Mesh(new T.BoxGeometry(0.10 + Math.random() * 0.07, 0.07 + Math.random() * 0.05, 0.10 + Math.random() * 0.07),
          new T.MeshLambertMaterial({ color: [0x8a6a3f, 0x6f7a45, 0x9a7a48][pj % 3], flatShading: true }));
        bit.position.set((Math.random() - 0.5) * 0.26, 0.03 + Math.random() * 0.03, (Math.random() - 0.5) * 0.22);
        bit.rotation.y = Math.random() * 3;
        bit.castShadow = true;
        pile.add(bit);
      }
      pile.position.set(ST.queueX - 0.75 + (li % 3) * 0.55, ST.walkY, ST.stallZ + 0.75 + Math.floor(li / 3) * 0.5);
      pile.visible = false;
      s.add(pile);
      litterPiles.push(pile);
    }

    // 路人（街上的气氛）
    for (var w2 = 0; w2 < 9; w2++) {
      var wh = 1.6 + Math.random() * 0.14;
      var walker = A.figure(A.FIG_CUSTOMERS[(Math.random() * A.FIG_CUSTOMERS.length) | 0], wh, {}) || A.person({ h: wh });
      walker.userData.walkSpeed = 1.1 + Math.random() * 0.8;
      walker.userData.mode = 'walk';
      walker.userData.dir = Math.random() < 0.5 ? 1 : -1;
      var onRoad = w2 < 2;
      // 路人一律走在路缘外（|x| ≥ 3.95）：旧值 onRoad 用 -3.2，是踩在车道上的，
      // 骑车会穿人——既不好看也不合理
      walker.position.set(-(onRoad ? 3.95 : 4.6 + Math.random() * 1.3), 0.16, 40 - Math.random() * 118);
      s.add(walker);
      walkers.push(walker);
    }

    // 开着的车（靠右行驶：对向车在左侧飞过来，同向车在右侧往远处跑）
    for (var c2 = 0; c2 < 4; c2++) {
      var kind2 = ['sedan', 'van', 'sedan', 'tri'][c2];
      var mv = A.car(kind2);
      var oncoming = c2 % 2 === 0;
      mv.position.set(oncoming ? -2.42 : laneX(1) + 0.85, 0, -70 + c2 * 30);
      mv.scale.set(0.88, 0.92, 0.96);
      mv.rotation.y = oncoming ? Math.PI : 0;     // car() 车头朝 -z
      mv.userData = {
        speed: oncoming ? 4.6 + Math.random() * 2.6 : 5.0 + Math.random() * 2.8,
        dir: oncoming ? 1 : -1, lane: oncoming ? -1 : 1, on: oncoming, cd: 0
      };
      s.add(mv);
      movers.push(mv);
    }

    // 巡检
    chaserObj = A.chaser();
    chaserObj.visible = false;
    chaserObj.position.set(4.4, 0, -66);
    chaserObj.rotation.y = Math.PI / 2;
    s.add(chaserObj);

    streetScene = s;

    // 预热：骑车那段之前把这些几何/贴图/着色器全部上传，
    // 否则第一次看到街道的那几帧会卡 200~400ms（合并后的大 buffer 更明显）
    if (renderer && cam) {
      try {
        renderer.compile(streetScene, cam);
        var warmRT = new T.WebGLRenderTarget(8, 8);
        renderer.setRenderTarget(warmRT);
        renderer.render(streetScene, cam);
        renderer.setRenderTarget(null);
        warmRT.dispose();
      } catch (e) {}
    }
  }
  var walkers = [], movers = [], trafficHit = 0;
  /* --------------------------------------------------------- 画质分档
     低端机（骁龙 6 系 / 红米 A 系列）掉帧的主因不是 draw call，而是填充率 + 阴影 pass。
     这里按滚动帧时间分三档，自动升降；也可以用 ?q=low|mid|high 强制指定（测试用）。
     升降都带迟滞：降档要连续 1 个窗口超标，升档要连续 4 个窗口都很快，避免来回跳。 */
  var baseDpr = 1, dprAdj = 0, perfAcc = 0, perfN = 0;
  var QUALITY = { tier: 3, name: 'high', dprCap: 2, steam: 12, shadow: true };
  var goodWindows = 0;
  var qLocked = false;   // ?q= 指定后锁死，自动档位不再覆盖（测试/降级排查用）
  var TIERS = [
    { name: 'low', dprCap: 1.5, steam: 5, shadow: false },
    { name: 'mid', dprCap: 1.75, steam: 8, shadow: true },
    { name: 'high', dprCap: 2.0, steam: 12, shadow: true }
  ];

  function applyDpr() {
    if (!renderer) return;
    var q = Math.min(baseDpr, QUALITY.dprCap, Math.max(0.7, baseDpr + dprAdj * 0.25));
    renderer.setPixelRatio(Math.max(0.7, q));
  }

  function setTier(t) {
    t = Math.max(1, Math.min(3, t));
    if (t === QUALITY.tier) return;
    var cfg = TIERS[t - 1];
    var needShadowChange = (cfg.shadow !== QUALITY.shadow);
    QUALITY.tier = t; QUALITY.name = cfg.name; QUALITY.dprCap = cfg.dprCap;
    QUALITY.steam = cfg.steam; QUALITY.shadow = cfg.shadow;
    applyDpr();
    if (needShadowChange && renderer) {
      renderer.shadowMap.enabled = cfg.shadow;
      keyLights.forEach(function (k) { k.castShadow = cfg.shadow; });
      renderer.shadowMap.needsUpdate = true;      // 开关后要重画一次，否则阴影贴图停在旧状态
      // 开关阴影会改变 shader defines，材质必须重编译
      [homeScene, streetScene].forEach(function (sc) {
        if (!sc) return;
        sc.traverse(function (o) {
          if (!o.material) return;
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (mm) { mm.needsUpdate = true; });
        });
      });
    }
    if (global.__DEBUG_QUALITY) console.log('[quality] →', cfg.name);
  }

  function forceQuality(name) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].name === name) { setTier(i + 1); return; }
  }

  function perfTick(dt) {
    if (qLocked) return;
    perfAcc += dt; perfN++;
    if (perfN < 80) return;
    var avg = perfAcc / perfN;
    perfAcc = 0; perfN = 0;
    // 先动分辨率（细粒度），分辨率到底了再降档
    if (avg > 0.021 && QUALITY.tier === 3) { setTier(2); }
    else if (avg > 0.026 && QUALITY.tier === 2) { setTier(1); }
    else if (avg > 0.021 && dprAdj > -3) { dprAdj--; applyDpr(); }
    else if (avg < 0.0132 && dprAdj < 0) { dprAdj++; applyDpr(); }

    if (avg < 0.0155) {
      goodWindows++;
      if (goodWindows >= 4 && QUALITY.tier < 3) { setTier(QUALITY.tier + 1); goodWindows = 0; }
    } else goodWindows = 0;
  }
  /* 靠右行驶：路面宽 7.4m（x -3.7~3.7），路缘在 ±3.78，人行道从 3.7 起。
     三条道必须完整落在柏油路上，否则玩家会骑上人行道，直接穿过卷帘门、电线杆和路边摊。
     旧值 1.62 + 1.24×2 = 4.10：最右道已经骑到人行道上（这就是“自动穿过这堵墙”的成因）。
     现在最右道 3.05，车宽 0.6 → 外沿 3.35，距路缘还有 0.43m。 */
  var LANE_X0 = 1.15, LANE_DX = 0.95;
  function laneX(l) { return LANE_X0 + (l || 0) * LANE_DX; }

  /* ------------------------------------------------------------------ 初始化 */
  function init(cv) {
    canvas = cv;
    // 高分屏上 MSAA 的填充成本随像素数平方增长：DPR>1.5 时关掉 MSAA，靠像素密度本身抗锯齿
    var aa = ((window.devicePixelRatio || 1) <= 1.5);
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: aa, alpha: true, powerPreference: 'high-performance' });

    /* GPU 上下文丢失：移动端切后台、内存紧张、驱动重启都会触发。
       不处理的话 canvas 会永久黑屏，玩家以为游戏崩了。 */
    canvas.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault();
      var ld = document.getElementById('loading');
      if (ld) {
        ld.classList.remove('gone');
        ld.style.display = '';
        var tip = ld.querySelector('.ld-tip');
        if (tip) tip.textContent = '显卡重新连接中…';
      }
      // 低多边形场景重建很快，重载是最稳的恢复方式
      setTimeout(function () { location.reload(); }, 900);
    }, false);
    baseDpr = Math.min(global.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(baseDpr);
    try {
      var mq = /[?&]q=(low|mid|high)/.exec(location.search);
      if (mq) { qLocked = true; forceQuality(mq[1]); }
    } catch (e) {}
    renderer.setSize(global.innerWidth, global.innerHeight, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    if ('SRGBColorSpace' in T) renderer.outputColorSpace = T.SRGBColorSpace;
    else if (T.sRGBEncoding) renderer.outputEncoding = T.sRGBEncoding;
    // 低多边形要“色干净”，但完全线性会把亮色洗白成一层奶黄。
    // 用 Reinhard 的肩部压高光、保住中调饱和度。
    if (T.ACESFilmicToneMapping) {
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
    } else renderer.toneMapping = T.NoToneMapping;
    renderer.setClearColor(0xffd9b0, 1);

    cam = new T.PerspectiveCamera(55, 1, 0.06, 320);
    // 追逃时的后视镜：单独一台相机往后看，只在 chase 阶段用剪刀框渲染到右上角
    mirrorCam = new T.PerspectiveCamera(46, 1.6, 0.06, 120);
    buildHome();
    buildStreet();

    // 骑行第一人称车头（挂在相机上）
    rig = A.bikeRig();
    rig.position.set(0, -0.62, -2.10);
    rig.scale.setScalar(1);
    cam.add(rig);
    // 车头补光：放在面向玩家仪表盘与手部的一侧（z = -0.95）
    var rigLight = new T.PointLight(0xffd9a8, 0.95, 4.5, 2);
    rigLight.position.set(0, -0.22, -0.95);
    cam.add(rigLight);
    streetScene.add(cam);

    resize();
    global.addEventListener('resize', resize);
    global.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    return renderer;
  }

  function resize() {
    var w = global.innerWidth, h = global.innerHeight;
    W.H = h; W.aspect = w / Math.max(1, h); W.portrait = W.aspect < 1;
    renderer.setSize(w, h, false);
    cam.aspect = W.aspect;
    updateFov();
    cam.updateProjectionMatrix();
  }

  function fovFor(kind, aspect) {
    // 竖屏/横屏统一拉阔一点视野，让整条夜市的招牌、灯串和人流完整入画
    var base = { home: [64, 48], ride: [68, 56], serve: [62, 62], setup: [62, 50], chase: [68, 56] }[kind] || [62, 50];
    var v = W.portrait ? base[0] : base[1];
    if (W.portrait && aspect > 0.62) v -= 4;
    if (!W.portrait && aspect > 2.1) v -= 4;
    return v;
  }

  // 家的机位：更开阔的室内 3/4 视角，把窗外夜市、三轮车、工作台和目标牌都框全
  function homePose() {
    return W.portrait
      ? [2.45, 1.92, 3.15, -0.55, 1.24, -2.45]
      : [2.75, 1.98, 3.45, 0.35, 1.12, -2.45];
  }

  var curFov = 60;
  function updateFov() {
    var kind = active === 'ride' || active === 'chase' ? 'ride' : (active === 'setup' ? 'setup' : active);
    var f = fovFor(kind, W.aspect);
    curFov = f;
    // 车把收在画面下沿，不遮挡前方夜市街景
    if (rig) {
      if (W.portrait) { rig.position.set(0, -0.68, -1.95); rig.scale.setScalar(0.92); }
      else { rig.position.set(0, -0.60, -1.38); rig.scale.setScalar(0.88); }
    }
    cam.fov = f;
    cam.updateProjectionMatrix();
  }

  /* ------------------------------------------------------------------ 相机 */
  var camPos = new T.Vector3(), camQuat = new T.Quaternion();
  var tPos = new T.Vector3(), tLook = new T.Vector3(), lookM = new T.Matrix4(), up = new T.Vector3(0, 1, 0);
  var pose = { pos: new T.Vector3(), look: new T.Vector3(), blend: 1 };

  function setPose(pos, look, blend) {
    pose.pos.copy(pos);
    pose.look.copy(look);
    pose.blend = blend == null ? 1 : blend;
  }

  /* 瞬态冲击：只作用在“这一帧的显示位姿”上，
     绝不把偏移积分回 camPos/camQuat 这两个基准值（否则会永久漂移）。
     amp 单位米（沿视线方向的推拉），dur 单位秒。 */
  var kick = { amp: 0, t: 0, dur: 0 };
  function camKick(amp, dur) {
    if (!(amp > 0)) return;
    // 叠加时不直接覆盖：取较大值，避免连击时冲击被吃掉
    kick.amp = Math.max(kick.amp, amp);
    kick.dur = Math.max(kick.dur, dur || 0.2);
    kick.t = 0;
  }
  function applyPose(dt) {
    var k = pose.blend >= 1 ? 1 : (1 - Math.exp(-dt * 7));
    camPos.lerp(pose.pos, k);
    lookM.lookAt(camPos, pose.look, up);
    _tmpQ.setFromRotationMatrix(lookM);
    camQuat.slerp(_tmpQ, k);
    cam.position.copy(camPos);
    cam.quaternion.copy(camQuat);

    if (kick.amp > 0) {
      kick.t += dt;
      var life = kick.dur * 3.2;
      if (kick.t >= life) { kick.amp = 0; return; }
      // 快起慢落：前 22% 冲到位，之后按指数退回 0（回弹用秒，与帧率无关）
      var e = Math.exp(-kick.t / (kick.dur * 0.55));
      var off = kick.amp * e;
      _tmpV.set(0, 0, 1).applyQuaternion(cam.quaternion);   // 视线方向（-z）
      cam.position.addScaledVector(_tmpV, -off);            // 往冲击方向顶一下
      cam.position.y += off * 0.22;
    }
  }

  /* 摆摊机位（写进 outP/outL，避免每帧 new 向量）
     横屏双机位：手上没活时拉远看整条街（夜市的热闹本身就是卖点），菜一下锅就推近俯视——
     炒菜得看得见锅里的菜，否则看不出自己在干什么。
     注意：不能在 setPhase('serve') 里只算一次。那道门只在支摊结束时开一次，
     之后菜下锅/出锅都不会重算，结果永远停在远景（真机表现：锅小、菜只在边缘）。
     所以 serve/alert 期每帧都调一次，推拉交给 applyPose 的插值做平滑。 */
  var _serveP = new T.Vector3(), _serveL = new T.Vector3();
  var _wokRim = new T.Vector3();
  var prepPoseOverride = null;   // 仅探针：临时覆盖备菜机位
  function serveCamPose(outP, outL) {
    var wz = ST.stallZ + 0.35;
    // 竖屏只有一路机位：平视带微仰，锅沿高度看图
    if (W.portrait) {
      outP.set(ST.stallX + 1.95, 2.02, wz + 3.05);
      outL.set(ST.stallX - 0.55, 1.00, wz + 0.25);
      return;
    }
    var dd = null;
    try { dd = global.Game && global.Game.__D && global.Game.__D(); } catch (e) {}
    if (dd && dd.prep) {
      /* 备菜砧板特写：读数全在 3D 食材上（拆蟹的钳/壳/黄得看得清），所以单独一道机位。
         板面世界坐标约 (stallX+0.52, 1.12, stallZ+0.92)，机位从玩家一侧斜上 0.5m 俯看，
         让整块板占满画面中上半部，下面留 1/4 给操作面板。 */
      if (prepPoseOverride) {
        outP.copy(prepPoseOverride[0]); outL.copy(prepPoseOverride[1]);
        return;
      }
      if (W.portrait) {
        outP.set(ST.stallX + 1.15, 1.96, wz + 1.06);
        outL.set(ST.stallX + 0.34, 1.02, wz + 0.44);
      } else {
        /* 2026-12-11 用户反馈「锅的视角改得太近」：原来 0.85m 特写把整块砧板铺满全屏，
           只剩一块空木头，看不出自己在摊上。退到 ~1.9m 斜俯（1024×470 扫了 8 个候选）：
           锅在上 1/3、板在中下、左下角空出放操作气泡，顾客和夜市还能露一点。 */
        outP.set(ST.stallX + 1.40, 2.05, wz + 1.20);
        outL.set(ST.stallX + 0.20, 0.92, wz + 0.30);
      }
      return;
    }
    if (dd && (dd.dish || (dd.burnT || 0) > 0)) {
      /* 炒菜近景（1024x470 横屏实测）：锅心落 50%/64%，锅口直径 ≈屏高 29%。
         机位仍在棚顶下沿之下（高于 2.1 会钻进棚布），用更俯的视线把锅里的菜露出来；
         注视点压得比锅沿低且更远，锅才落在画面中线偏上，底部按钮压不到锅沿。 */
      outP.set(ST.stallX + 1.88, 2.10, wz + 1.12);
      outL.set(ST.stallX - 3.21, 0.63, wz - 1.71);
      return;
    }
    // 空锅：退到中远景正视机位，完整露出顾客全头、上半身、台面和整条夜市
    outP.set(ST.stallX + 2.30, 2.30, wz + 1.35);
    outL.set(ST.stallX - 2.30, 1.20, wz - 0.30);
  }

  /* ------------------------------------------------------------------ 场景切换 */
  function setPhase(p) {
    active = p;
    updateFov();
    var inStreet = p !== 'home' && p !== 'pick';
    global.__activeScene = inStreet ? streetScene : homeScene;
    rig.visible = (p === 'ride' || p === 'chase');
    if (rideGroup) rideGroup.visible = (p === 'ride');
    // 距离由 HUD 实时播报，不再占用离屏后视镜渲染目标
    // 相机父级：骑行时相机在街道场景里
    if (inStreet && cam.parent !== streetScene) streetScene.add(cam);
    if (!inStreet && cam.parent !== homeScene) homeScene.add(cam);

    // 立绘位置初始化
    if (p === 'home') {
      var H = homePose();
      camPos.set(H[0], H[1], H[2]);
      lookM.lookAt(camPos, new T.Vector3(H[3], H[4], H[5]), up);
      camQuat.setFromRotationMatrix(lookM);
      setPose(new T.Vector3(H[0], H[1], H[2]), new T.Vector3(H[3], H[4], H[5]), 1);
    }
    if (p === 'setup') {
      // 支摊：街对面平视带微仰，能同时看到摊位招牌、灯笼和整条夜市纵深
      if (W.portrait) setPose(new T.Vector3(2.15, 2.15, ST.stallZ + 8.6), new T.Vector3(6.1, 1.65, ST.stallZ + 0.4), 0.03);
      else setPose(new T.Vector3(2.10, 2.02, ST.stallZ + 6.8), new T.Vector3(6.0, 1.55, ST.stallZ + 0.2), 0.03);
    }
    if (p === 'ride' || p === 'chase') {
      rideX = laneX(0);
    }
    if (streetScene) streetScene.background = new T.Color(0x182338).convertSRGBToLinear();
    if (renderer) renderer.setClearColor(0x182338, 1);
    if (streetGroup) streetGroup.visible = true;
    skyObjs.forEach(function (o) { o.visible = true; });
    walkers.forEach(function (w) { w.visible = true; });
    movers.forEach(function (m) { m.visible = true; });
    if (stallGroup) {
      stallGroup.children.forEach(function (ch) {
        if (ch !== stallParts.canopy && ch !== stallParts.sign) ch.visible = true;
      });
    }
    if (p === 'serve' || p === 'alert') {
      serveCamPose(_serveP, _serveL);
      setPose(_serveP, _serveL, 0.04);
    }
    if (p === 'result') {
      // 结算：退到街对面看亮灯的摊位与热闹街景
      setPose(new T.Vector3(2.2, 1.95, ST.stallZ + 5.2), new T.Vector3(6.1, 1.55, ST.stallZ - 0.2), 0.03);
    }
    // 摊位棚子：摆摊正视时隐藏全部 4 根立柱，确保铁锅与顾客视野 100% 无遮挡
    stallParts.canopy.visible = canopyT > 0.02;
    var hidePole = (p === 'serve' || p === 'alert');
    for (var cp = 0; cp < 4; cp++) {
      if (stallParts.canopy.children[cp]) stallParts.canopy.children[cp].visible = !hidePole;
    }
    // 棚布：摆摊机位就在棚下，条纹棚布会被压成横贯画面上沿的红带
    if (stallParts.roof) stallParts.roof.visible = !hidePole;
    stallParts.sign.visible = canopyT > 0.02;
  }

  /* ------------------------------------------------------------------ 每帧 */
  var clock = 0;

  /* 街段回收：相机往后走超过一段，就把最远那段搬到队伍最前面。
     效果是街道从脚下一直铺到雾里（fog 46~168），永远看不到尽头。 */
  function rollStreet(camZ) {
    if (!streetSegs.length) return;
    var total = STREET_SEG_LEN * STREET_SEG_N;
    for (var i = 0; i < streetSegs.length; i++) {
      var seg = streetSegs[i];
      var farZ = seg.position.z - 82;          // 本段远端（局部 Z1 = -82）
      if (farZ > camZ + 40) {
        seg.position.z -= total;
        seg.updateMatrixWorld(true);           // 子对象矩阵已冻结，需强刷
      }
      // 反向（追逃往 +Z 回家）也要能循环：之前只回收“被甩在身后的”，
      // 正在往前吞的那一段没人搬到前面，结果逃跑时整屏只剩天空。
      var nearZ = seg.position.z + 46;         // 本段近端（局部 Z0 = 46）
      if (nearZ < camZ - 50) {
        seg.position.z += total;
        seg.updateMatrixWorld(true);
      }
    }
  }

  function update(dt, gs) {
    clock += dt;
    var p = active;
    perfTick(dt);

    // ---------- 相机
    if (p === 'ride') {
      var z = ST.startZ - gs.rideDist;
      var targetX = laneX(gs.lane);
      var vx = (targetX - rideX);
      rideX += vx * Math.min(1, dt * 8.5);
      // 稳定云台相机：取消高频上下抖动和左右甩头，切道丝滑不晕眼
      camPos.set(rideX, 1.72, z);
      _tmpV.set(rideX * 0.85, 1.84, z - 15.0);
      lookM.lookAt(camPos, _tmpV, up);
      camQuat.setFromRotationMatrix(lookM);
      cam.position.copy(camPos);
      cam.quaternion.copy(camQuat);
      if (rig) rig.userData._lean = vx;
      chaseZNow = z; chaseLaneX = rideX;
    } else if (p === 'chase') {
      var z2 = ST.chaseZ0 + gs.carryDist;
      var targetX2 = laneX(gs.lane);
      var vx2 = (targetX2 - rideX);
      rideX += vx2 * Math.min(1, dt * 8.5);
      camPos.set(rideX, 1.68, z2);
      _tmpV.set(rideX * 0.85, 1.76, z2 + 15.0);
      lookM.lookAt(camPos, _tmpV, up);
      camQuat.setFromRotationMatrix(lookM);
      cam.position.copy(camPos);
      cam.quaternion.copy(camQuat);
      if (rig) rig.userData._lean = -vx2;
      chaseZNow = z2; chaseLaneX = rideX;
    } else {
      // 摆摊期每帧重算机位：菜下锅/出锅时要自己推拉，不能只在切阶段时算一次
      if (p === 'serve' || p === 'alert') {
        serveCamPose(_serveP, _serveL);
        setPose(_serveP, _serveL, 0.04);
      }
      applyPose(dt);
    }

    if (p === 'home' || p === 'pick') {
      var sway = Math.sin(clock * 0.55) * 0.045;
      var HP = homePose();
      pose.pos.set(HP[0] + sway, HP[1], HP[2]);
      pose.look.set(HP[3] + sway * 0.7, HP[4], HP[5]);
    }

    // ---------- 街段循环（无限街）
    rollStreet(cam.position.z);

    // ---------- 立绘淡出：贴片走到镜头跟前时不要糊满屏幕
    if (A.figureFade) A.figureFade(cam);

    // ---------- 车头前轮转 + 柔和压弯（仅车把微动，镜头稳如云台）
    if (rig.visible) {
      if (rig.userData.wheel) rig.userData.wheel.rotation.x -= dt * (3 + (gs.speed || 0) * 2.2);
      var lean = Math.max(-1, Math.min(1, (rig.userData._lean || 0) * 0.8));
      rig.rotation.z += (-lean * 0.09 - rig.rotation.z) * Math.min(1, dt * 10);
      rig.rotation.y += (-lean * 0.12 - rig.rotation.y) * Math.min(1, dt * 10);
    }

    // ---------- 摊位动画
    var dT = dt;
    if (canopyT < 1 && (p === 'setup' || p === 'serve' || p === 'alert')) {
      canopyT = Math.min(1, canopyT + dT / 2.0);
      var e = canopyT < 1 ? 1 - Math.pow(1 - canopyT, 3) : 1;
      stallParts.canopy.visible = true;
      stallParts.sign.visible = true;
      // 只缩放整组（之前子物体也缩，条纹被叠成一块块）；从 0.35 → 1 升起
      stallParts.canopy.scale.y = 0.35 + e * 0.65;
      stallParts.canopy.position.y = -(1 - e) * 0.42;
      stallParts.sign.position.y = (1 - e) * -0.7;
    }
    // 收摊：整体缩小 + 飞走
    if (packT > 0) {
      var pk = Math.min(1, packT);
      stallParts.canopy.scale.set(1, Math.max(0.001, 1 - pk), 1);
      stallParts.canopy.position.y = -pk * 1.2;
      stallParts.sign.position.y = -pk * 1.6;
      stallParts.sign.scale.setScalar(Math.max(0.001, 1 - pk));
    }

    // ---------- 锅 / 火 / 蒸汽
    var y = stallParts.steamAt;
    stallParts.food.visible = wokState.hasFood;
    if (wokState.hasFood) {
      var d01 = Math.min(1, wokState.doneness / 96);
      stallParts.food.scale.setScalar(0.7 + d01 * 0.42);
      stallParts.food.position.y = 0.052 + d01 * 0.02 + Math.sin(clock * 5) * 0.006;
      stallParts.food.rotation.y += dt * 0.6 * (0.2 + d01);
      // 生 → 熟 → 糊 的颜色（复用临时 Color 零 GC）
      var foodMat = stallParts.foodMat;
      var cooked = d01;
      var baseHex = wokState.baseColor == null ? 0xefdfb6 : wokState.baseColor;
      _tmpC.setHex(baseHex);
      if (wokState.doneness > 96) {
        var burn = Math.min(1, (wokState.doneness - 96) / 24);
        foodMat.color.copy(_tmpC).lerp(_burnC, burn);
      } else {
        foodMat.color.copy(_tmpC).lerp(_cookC, cooked * 0.45);
      }
    }
    // 抓菜飞行（二次贝塞尔）
    if (flyT >= 0 && flyBundle) {
      flyT += dt / 0.5;
      var ft = Math.min(1, flyT), u = 1 - ft;
      flyBundle.position.set(
        u * u * flyFrom.x + 2 * u * ft * flyCtl.x + ft * ft * flyTo.x,
        u * u * flyFrom.y + 2 * u * ft * flyCtl.y + ft * ft * flyTo.y,
        u * u * flyFrom.z + 2 * u * ft * flyCtl.z + ft * ft * flyTo.z
      );
      flyBundle.rotation.z += dt * 6;
      if (ft >= 1) { flyT = -1; flyBundle.visible = false; wokState.dropT = 0.34; }
    }

    /* ---------- 备菜台：刀落下 / 处理后弹一下 / 下锅时整堆食材飞进锅 ---------- */
    if (stallParts.prep && stallParts.prep.visible) {
      var kf = stallParts.prepKnife;
      if (kf && kf.visible) {
        if (prepState.swing >= 0) {
          prepState.swing += dt / 0.52;
          var sw = Math.min(1, prepState.swing);
          var bk = kf.userData;
          var bx = bk.baseX == null ? kf.position.x : bk.baseX;
          var by = bk.baseY == null ? kf.position.y : bk.baseY;
          var bz = bk.basePZ == null ? kf.position.z : bk.basePZ;
          var bzz = bk.baseZ == null ? kf.rotation.z : bk.baseZ;
          /* 刀要落在食材正中（用户：“河粉是横着的，你的刀就要在河粉上切，而不是在旁边切”）：
             整段一个循环：抬起 → 滑到食材上方 → 落刀到板面 → 抬回左边。 */
          var tx = 0.0, tz = 0.0;                      // 落点 = 砧板中心，食材就摊在这
          var sm = function (t) { return t * t * (3 - 2 * t); };
          var kx, ky, kz2, tilt;
          if (sw < 0.30) {                                  // 抬起 + 滑到食材上方
            var t1 = sm(sw / 0.30);
            kx = bx + (tx - bx) * t1; kz2 = bz + (tz - bz) * t1; ky = by + 0.075 * t1; tilt = 0;
          } else if (sw < 0.44) {                           // 下刀
            var t2 = sm((sw - 0.30) / 0.14);
            kx = tx; kz2 = tz; ky = by + 0.075 * (1 - t2) - 0.016 * t2; tilt = 0.16 * t2;
          } else if (sw < 0.56) {                           // 在食材上压一下：停留，看得见“切到了”
            kx = tx; kz2 = tz; ky = by - 0.016; tilt = 0.16;
          } else if (sw < 0.80) {                           // 抬刀 + 退回左边
            var t3 = sm((sw - 0.56) / 0.24);
            kx = tx + (bx - tx) * t3; kz2 = tz + (bz - tz) * t3;
            ky = by - 0.016 + 0.091 * t3; tilt = 0.16 * (1 - t3);
          } else {
            var t4 = sm((sw - 0.80) / 0.20);
            kx = bx; kz2 = bz; ky = by + 0.075 * (1 - t4); tilt = 0;
          }
          kf.position.set(kx, ky, kz2);
          kf.rotation.z = bzz + tilt;
          if (sw >= 1) { prepState.swing = -1; kf.position.set(bx, by, bz); kf.rotation.z = bzz; }
        }
      }
      if (prepState.nudge >= 0) {                     // 该切还没切：砧板左右抖一下
        prepState.nudge -= dt;
        var nd = Math.max(0, prepState.nudge);
        var shake = Math.sin(nd * 62) * 0.018 * Math.min(1, nd * 5);
        if (stallParts.prepBoard) stallParts.prepBoard.rotation.z = shake;
        if (prepState.nudge < 0) { if (stallParts.prepBoard) stallParts.prepBoard.rotation.z = 0; }
      }
      if (prepState.hop > 0) {
        prepState.hop = Math.max(0, prepState.hop - dt);
        var hp = Math.sin((prepState.hop / 0.16) * Math.PI);
        if (prepState.act === 'cut') {
          var pil = stallParts.prepPieces.children;
          for (var pi2 = 0; pi2 < pil.length; pi2++) pil[pi2].position.y = 0.0125 + hp * 0.018;
        } else if (prepState.act === 'egg') {
          /* 搅一下：筷子转半圈 + 整碗轻颤 */
          stallParts.prepEggCracked.rotation.y = hp * 0.22;
          stallParts.prepEggLiquid.rotation.y = hp * 0.55;
          stallParts.prepEgg.position.y = 0.015 + hp * 0.006;
        } else if (prepState.act === 'rinse') {
          /* 过水：整束料往水里沉一下 */
          var rn3 = stallParts.prepRinses && stallParts.prepRinses[prepState.mat];
          if (rn3) {
            if (rn3.dry) rn3.dry.position.y = (rn3.dry.userData.baseY || 0) - hp * 0.010;
            if (rn3.wet) rn3.wet.position.y = (rn3.wet.userData.baseY || 0) - hp * 0.005;
          }
        } else if (prepState.act === 'lim') {
          var lpm = stallParts.prepLim && stallParts.prepLim[prepState.mat];
          if (lpm) lpm.position.y = (lpm.userData.baseY || lpm.position.y) + hp * 0.026;
        } else if (prepState.mat === 'scallop') {
          /* 扇贝：整只壳跳一下 */
          if (stallParts.prepScallop) stallParts.prepScallop.position.y = (stallParts.prepScallop.userData.baseY || 0) + hp * 0.030;
        } else {
          /* 鱿鱼：拎起来抖一下 */
          stallParts.prepSquid.position.y = 0.015 + hp * 0.028;
          stallParts.prepSquid.rotation.z = hp * 0.18;
        }
      }
      /* 蓄力与弹出动效：生蚝/扇贝蓄力掀盖 + 玉米米花弹开 */
      if (prepState.holdOn && prepState.mat === 'oyster' && prepState.act === 'lim') {
        var lp2 = stallParts.prepLim && stallParts.prepLim.oyster;
        var cur2 = lp2 && (lp2.userData.list || [])[prepState.prog | 0];
        var ch = Math.min(1, (Date.now() - prepState.holdOn) / 700);
        prepState.charge = ch;
        if (cur2) cur2.top.rotation.x = -1.52 * ch;
      } else if (prepState.holdOn && prepState.mat === 'scallop' && stallParts.prepScallopTop) {
        var ch2 = Math.min(1, (Date.now() - prepState.holdOn) / 520);
        prepState.charge = ch2;
        stallParts.prepScallopTop.rotation.z = 0.58 * ch2;
        stallParts.prepScallopTop.position.y = 0.062 + 0.014 * ch2;
      }
      if (prepState.act === 'lim' && prepState.popT < 1) {
        prepState.popT = Math.min(1, prepState.popT + dt / 0.22);
      }
      /* 过水：水面在晃、气泡往上跑（泡开时才动；捞起沥水后只剩水珠） */
      if (prepState.act === 'rinse') {
        var rin2 = stallParts.prepRinses && stallParts.prepRinses[prepState.mat];
        if (rin2) {
          var wetNow = prepState.prog === 1;
          prepState.rip += dt;
          if (rin2.water) {
            rin2.water.visible = wetNow;
            if (wetNow) {
              var sw2 = 1 + Math.sin(prepState.rip * 3.1) * 0.022 + Math.sin(prepState.rip * 7.7) * 0.008;
              rin2.water.scale.set(sw2, 1, sw2);
              rin2.water.position.y = 0.027 + Math.sin(prepState.rip * 4.3) * 0.0012;
            } else {
              rin2.water.scale.set(1, 1, 1);
            }
          }
          if (rin2.bubbles) {
            rin2.bubbles.visible = wetNow;
            if (wetNow) {
              var bl = rin2.bubbles.children;
              for (var bz = 0; bz < bl.length; bz++) {
                var bb = bl[bz];
                bb.userData.ph = (bb.userData.ph + dt * 0.55) % 1;
                var ph = bb.userData.ph;
                bb.position.y = 0.011 + ph * 0.015;
                var bs2 = 0.55 + (1 - ph) * 0.95;
                bb.scale.set(bs2, bs2, bs2);
                bb.visible = ph < 0.9;
              }
            }
          }
          if (rin2.wet && wetNow) rin2.wet.position.y = (rin2.wet.userData.baseY || 0) + Math.sin(prepState.rip * 2.4) * 0.0016;
        }
      }
      /* 扇贝掀壳：0.42s 弹开（带过冲），肉跟着胀回原大小 */
      if (prepState.shell >= 0 && prepState.shell < 1 && stallParts.prepScallopTop) {
        prepState.shell = Math.min(1, prepState.shell + dt / 0.42);
        var st = prepState.shell, e3 = 1 - Math.pow(1 - st, 3);
        var tp = stallParts.prepScallopTop;
        tp.position.set(0.140 * e3, 0.062 + (0.018 - 0.062) * e3 + Math.sin(st * Math.PI) * 0.058, -0.070 * e3);
        tp.rotation.set(0.16 * e3, 0.5 * e3, 2.72 * e3 + Math.sin(st * Math.PI) * 0.26);
        var mt2 = stallParts.prepScallopMeat;
        if (mt2) { var ms2 = 0.82 + 0.18 * Math.min(1, st * 1.7); mt2.scale.set(ms2, ms2, ms2); }
      }
      if (prepState.fling >= 0) {
        prepState.fling += dt / 0.36;
        var fp = Math.min(1, prepState.fling), fu = 1 - fp;
        var hd = prepHeadGroup();
        hd.position.x = 2 * fu * fp * (-0.30) + fp * fp * _prepTo.x;
        hd.position.z = 2 * fu * fp * (-0.20) + fp * fp * _prepTo.z;
        hd.position.y = Math.sin(fp * Math.PI) * 0.34 + fp * fp * _prepTo.y;
        hd.rotation.x = fp * 1.1;
        if (fp >= 1) {
          prepState.fling = -1;
          stallParts.prep.visible = false;
          /* 飞进锅里的那一堆也要收起来：原来只隐藏了备菜台，而切好的“段”
             不全部挂在 prep 组下，下锅后砧板上会留几条白色小条（商店截图里很明显）。 */
          eachPrepProp(function (o) { if (o) o.visible = false; });
          if (stallParts.prepKnife) stallParts.prepKnife.visible = false;
          if (hd) hd.visible = false;
          if (prepState.act === 'cut') { hd.position.set(0, 0.012, 0); hd.rotation.set(0, 0, 0); }
          else if (prepState.act === 'egg') { hd.position.set(0, prepBT_EGG_Y, -0.02); hd.rotation.set(0, 0, 0); }
          else if (prepState.act === 'rinse') { hd.position.set(0, hd.userData.baseY || 0, 0); hd.rotation.set(0, 0, 0); }
          else { hd.position.set(0, prepState.mat === 'scallop' ? (hd.userData.baseY || 0) : prepBT_EGG_Y, 0); hd.rotation.set(0, 0, 0); }
          wokState.dropT = 0.34;
        }
      }
    }
    // 台面钞票：落下弹一下，收钱时一把扬走
    cashFrames++; cashLastDt = dt;
    for (var cn = cashArr.length - 1; cn >= 0; cn--) {
      var cm = cashArr[cn], cu = cm.userData;
      if (cu.state === 'drop') {
        cu.t += dt / 0.3;
        var ck = Math.min(1, cu.t);
        cm.position.y = cu.y0 + (1 - ck * ck) * 0.26;
        cm.rotation.z = cu.rz + Math.sin(ck * Math.PI) * 0.25;
        if (ck >= 1) { cu.state = 'idle'; cm.position.y = cu.y0; }
      } else if (cu.state === 'fly') {
        if (cu.delay > 0) { cu.delay -= dt; continue; }
        cu.t += dt / 0.4;
        var cf = Math.min(1, cu.t), ce = cf * cf;
        cm.position.lerpVectors(cu.p0, cu.p1, ce);
        cm.scale.setScalar(Math.max(0.12, 1 - cf * 0.88));
        cm.rotation.z += dt * 9;
        if (cf >= 1) {
          if (cm.parent) cm.parent.remove(cm);
          if (cm.geometry) cm.geometry.dispose();
          cashArr.splice(cn, 1);
        }
      }
    }
    // 撒料掉落
    for (var si = sprinkleArr.length - 1; si >= 0; si--) {
      var sp2 = sprinkleArr[si], su = sp2.userData;
      su.life -= dt;
      sp2.position.y += su.v * dt;
      if (su.life <= 0) {
        stallGroup.remove(sp2);
        sprinkleArr.splice(si, 1);
      }
    }

    // 下锅动画：菜从上方落进锅，由小变大
    if (wokState.dropT > 0) {
      wokState.dropT = Math.max(0, wokState.dropT - dt);
      var dp = 1 - wokState.dropT / 0.34;
      var fg = stallParts.foodGroups && stallParts.foodGroups[wokState.dishId || 'rice'];
      if (fg) {
        if (fg.userData.baseY == null) fg.userData.baseY = fg.position.y;
        fg.position.y = fg.userData.baseY + (1 - dp) * 0.34;
        var ds = 0.55 + 0.45 * dp;
        fg.scale.set(ds, ds, ds);
      }
    }

    // 翻锅动画：铁锅上抬 + 前倾抛甩 + 锅铲挥动 + 食材独立抛起翻转
    var pieces = stallParts.foodPieces && stallParts.foodPieces[wokState.dishId || 'rice'];
    if (wokState.tossT > 0) {
      wokState.tossT = Math.max(0, wokState.tossT - dt);
      var tt = 1 - wokState.tossT / 0.42;
      var arc = Math.sin(tt * Math.PI);
      stallParts.wok.position.y = 0.96 + arc * 0.13;
      stallParts.wok.rotation.z = arc * 0.28;
      stallParts.wok.rotation.x = Math.sin(tt * Math.PI * 2) * 0.08;
      if (stallParts.spatula) {
        stallParts.spatula.rotation.z = 0.55 - arc * 0.65;
        stallParts.spatula.position.y = 0.18 + arc * 0.09;
      }
      if (pieces) {
        for (var pi = 0; pi < pieces.length; pi++) {
          var pc = pieces[pi], pu = pc.userData;
          pc.position.y = pu.by + arc * (0.14 + 0.14 * pu.amp);
          pc.rotation.x += dt * 7 * pu.amp;
          pc.rotation.z += dt * 5;
        }
      }
    } else {
      stallParts.wok.position.y = 0.96;
      stallParts.wok.rotation.z *= 0.8;
      stallParts.wok.rotation.x *= 0.8;
      if (stallParts.spatula) {
        stallParts.spatula.rotation.z += (0.55 - stallParts.spatula.rotation.z) * 0.25;
        stallParts.spatula.position.y += (0.18 - stallParts.spatula.position.y) * 0.25;
      }
      if (pieces) {
        for (var pi2 = 0; pi2 < pieces.length; pi2++) {
          var pc2 = pieces[pi2], pu2 = pc2.userData;
          pc2.position.y += (pu2.by - pc2.position.y) * 0.28;
        }
      }
    }
    // 锅气火花粒子更新
    for (var si = 0; si < sparkArr.length; si++) {
      var spk = sparkArr[si], su = spk.userData;
      if (su.life <= 0) continue;
      su.life -= dt;
      if (su.life <= 0) { spk.visible = false; continue; }
      su.v.y -= 3.6 * dt;
      spk.position.addScaledVector(su.v, dt);
      var a01 = su.life / su.max;
      spk.material.opacity = a01 * 0.9;
      spk.scale.setScalar(0.06 + a01 * 0.08);
    }
    // 火
    if (stallParts.fire) {
      stallParts.fire.visible = wokState.fireOn;
      stallParts.fire.children.forEach(function (fl, i) {
        var s = 0.7 + Math.sin(clock * 11 + i * 2.1) * 0.28 + Math.random() * 0.1;
        fl.scale.set(1, s, 1);
      });
    }
    lampLights[0].intensity = wokState.fireOn ? (1.4 + Math.sin(clock * 13) * 0.35) : 0;

    // 蒸汽
    if (steamArr.length) {
      var rate = wokState.hasFood ? 1 : 0.35;
      steamArr.forEach(function (m, i) {
        m.visible = i < QUALITY.steam;   // 低端机减少透明粒子 = 直接省填充率，对帧率最有效
        var u = m.userData;
        u.p += dt / u.life * rate;
        if (u.p > 1) { u.p = 0; u.dx = (Math.random() - .5) * 0.5; u.dz = (Math.random() - .5) * 0.4; }
        var life = Math.sin(u.p * Math.PI);
        m.material.opacity = life * 0.27 * rate;
        var sz = u.sz * (0.5 + u.p * 1.9);
        m.scale.set(sz, sz, 1);
        m.position.set(y.x + u.dx * u.p * 2.2, y.y + u.p * 1.5, y.z + u.dz * u.p * 2.2);
        if (m.parent === streetScene) { /* 世界坐标：摊位局部偏移 */ }
        m.position.x += ST.stallX;
        m.position.z += ST.stallZ;
        // 面片朝相机（billboard）
        m.quaternion.copy(cam.quaternion);
      });
    }

    // ---------- 路人 / 顾客 / 巡检
    customers.forEach(function (c, i) {
      if (!c.visible) return;
      // 身份标识缓慢自转，夜里一眼能认
      c.traverse(function (o) { if (o.userData && o.userData.kindMark && o.visible) o.rotation.y += dt * 1.8; });
      updatePerson(c, dt);
    });
    movers.forEach(function (mv) {
      mv.position.z += mv.userData.dir * mv.userData.speed * dt;
      if (mv.position.z > 46) mv.position.z = -80;
      if (mv.position.z < -80) mv.position.z = 46;
      if (mv.userData.cd > 0) mv.userData.cd -= dt;
      // 同向车：贴近玩家时让到右侧，别横在镜头正中
      if (!mv.userData.on && p === 'ride' && gs) {
        var pzz = ST.startZ - gs.rideDist;
        var dxz = Math.abs(mv.position.z - pzz);
        var want = dxz < 16 ? laneX(1) + 1.15 : laneX(1) + 0.85;
        mv.position.x += (want - mv.position.x) * Math.min(1, dt * 2.2);
      }
    });

    // 撞车判定：玩家和对向车走在同一条道上就撞（逆行最容易中）
    if ((p === 'ride' || p === 'chase') && gs && gs.lane != null && !trafficHit) {
      var px = laneX(gs.lane);
      var pz = p === 'ride' ? ST.startZ - gs.rideDist : ST.chaseZ0 + (gs.carryDist || 0);
      for (var mi = 0; mi < movers.length; mi++) {
        var c3 = movers[mi];
        if (c3.userData.cd > 0) continue;
        if (Math.abs(c3.position.x - px) > 1.24) continue;
        if (Math.abs(c3.position.z - pz) > 2.4) continue;
        c3.userData.cd = 1.6;
        trafficHit = c3.userData.on ? 1 : 2;
        break;
      }
    }
    walkers.forEach(function (w) {
      if (!w.visible) return;
      var sp = w.userData.walkSpeed;
      w.position.z += w.userData.dir * sp * dt;
      w.rotation.y = w.userData.dir > 0 ? 0 : Math.PI;
      // 纸片人朝相机，转身靠水平翻转（比只转 rotation.y 有方向感）
      if (w.userData.figure) w.userData.figure.scale.x = (w.userData.dir > 0 ? 1 : -1) * w.userData.figW;
      if (w.position.z > ST.startZ) w.position.z = -78;
      if (w.position.z < -78) w.position.z = ST.startZ;
      w.userData.walk += dt * 6.5;
      animateLegs(w, 1);
      // 走路的人不会一直盯着正前方：慢慢左右看
      if (w.userData.head) {
        if (w.userData.seed === undefined) w.userData.seed = Math.random() * 6.28;
        w.userData.head.rotation.y = Math.sin(w.userData.walk * 0.16 + w.userData.seed) * 0.26;
      }
    });
    if (chaserObj && chaserObj.visible) {
      chaserObj.userData.walk += dt * 9;
      if (chaserObj.userData.isBillboard) {
        /* 立牌没有人腿：用上下颠 + 左右歪模拟跑动，比一张完全静止的图好很多 */
        var run = !!chaserObj.userData.run;
        var ph = chaserObj.userData.walk;
        chaserObj.position.y = Math.abs(Math.sin(ph * (run ? 1.0 : 0.6))) * (run ? 0.085 : 0.035);
        chaserObj.rotation.z = Math.sin(ph * 0.6) * (run ? 0.05 : 0.018);
      } else {
        animateLegs(chaserObj, chaserObj.userData.run ? 1.5 : 0.9);
      }
    }

    // ---------- 背景摊位的油烟（慢速飘，让街面看着在开火）
    vaporT += dt;
    for (var vi = 0; vi < vapors.length; vi++) {
      var vp = vapors[vi];
      vp.material.opacity = 0.06 + 0.055 * (0.5 + 0.5 * Math.sin(vaporT * 1.5 + vi * 1.7));
      vp.scale.x = 0.85 + 0.22 * Math.sin(vaporT * 1.1 + vi * 0.9);
      vp.position.y = 1.28 + 0.14 * Math.sin(vaporT * 0.8 + vi * 0.6);
    }

    // 后视镜已移除以节省离屏渲染开销

    render(gs);
  }

  /* 阴影贴图不必每帧重画：街景/建筑/摊位摆件全是静止的，真正会动、还投影的只有顾客和巡检员。
     隔帧更新肉眼看不出差别，但弱机上等于省掉一整趟场景渲染。
     实测（摆摊，CPU 4× 降速模拟低端机）：fps 5 → 15。 */
  var shadowTick = 0;

  function render() {
    if (!renderer || !cam) return;
    // 首页/菜单页使用全屏手绘插画，无需重复渲染 3D 室内场景
    if (active === 'home' || active === 'pick' || active === 'up' || active === 'board') return;
    if (renderer.shadowMap.enabled) {
      renderer.shadowMap.autoUpdate = false;
      shadowTick++;
      if (shadowTick % (QUALITY.tier >= 3 ? 2 : 3) === 0) renderer.shadowMap.needsUpdate = true;
    }
    // 压一档曝光：暖光叠起来会把条纹棚布冲成一片白
    var wantExp = (active === 'home' || active === 'pick') ? 0.86 : ((active === 'serve' || active === 'alert') ? 0.94 : 1.08);
    renderer.toneMappingExposure += (wantExp - renderer.toneMappingExposure) * 0.25;
    renderer.render(global.__activeScene || homeScene, cam);
    drawMirror();
  }

  /* 追逃后视镜：把同一台场景用后视相机再画一次，用剪刀框限制在右上角那个小窗里。
     巡检员一直在身后，不照镜子看不到他；代价是多一次 draw call，所以隔帧画。 */
  function drawMirror() {
    if (!renderer || !mirrorCam) return;
    var on = (active === 'chase');
    if (on !== mirrorOn) {
      mirrorOn = on;
      if (on) mirrorEl = ensureMirrorEl();
      if (mirrorEl) mirrorEl.className = on ? 'on' : '';
    }
    if (!on || !mirrorEl) return;
    /* 隔帧画：注释一直写着「隔帧」，但代码是每帧重画整条街——追逃阶段等于双倍 draw call。
       小窗只有一百多像素高，半帧率完全看不出来。 */
    mirrorTick++;
    if (mirrorTick % 2) return;
    var cv = renderer.domElement;
    var cr = cv.getBoundingClientRect();
    var mr = mirrorEl.getBoundingClientRect();
    if (mr.width < 4 || mr.height < 4) return;
    var vx = mr.left - cr.left;
    var vy = cr.bottom - mr.bottom;
    mirrorCam.aspect = mr.width / mr.height;
    // 镜子里看的不是“身后那条街”（追逃起点就在街尾，往后看是黑的），
    // 而是直接架一台跟拍机对着巡检员本人：玩家要的就是“他离我多近”。
    var cx = chaserObj ? chaserObj.position.x : 4.35;
    var cz = chaserObj ? chaserObj.position.z : chaseZNow - 8;
    // 巡检员沿人行道跑（x≈4.35），镜头必须留在马路上，否则会钻进街面建筑里
    var mx = Math.max(0.7, Math.min(1.9, cx - 1.9));
    mirrorCam.position.set(mx, 1.5, cz + 2.3);
    mirrorCam.lookAt(cx, 1.05, cz);
    mirrorCam.updateProjectionMatrix();
    var ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    renderer.setViewport(vx, vy, mr.width, mr.height);
    renderer.setScissor(vx, vy, mr.width, mr.height);
    renderer.clear(true, true, false);
    // 主相机上挂的车头模型不跟着进后视镜，否则小窗里会多一截车把
    if (rig) rig.visible = false;
    renderer.render(global.__activeScene || streetScene, mirrorCam);
    if (rig) rig.visible = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, cv.clientWidth, cv.clientHeight);
    renderer.autoClear = ac;
  }

  function ensureMirrorEl() {
    if (mirrorEl && mirrorEl.parentNode) return mirrorEl;
    var d = document.createElement('div');
    d.id = 'mirror';
    d.innerHTML = '<i>后视镜</i>';
    document.body.appendChild(d);
    return d;
  }

  function updatePerson(p, dt) {
    var u = p.userData;
    if (u.target) {
      var dz = u.target.z - p.position.z;
      var dx = u.target.x - p.position.x;
      var d = Math.hypot(dx, dz);
      if (d > 0.02) {
        var sp = 1.9;
        p.position.x += (dx / d) * Math.min(sp * dt, d);
        p.position.z += (dz / d) * Math.min(sp * dt, d);
        p.rotation.y = Math.atan2(dx, dz);
        u.walk += dt * 7;
        animateLegs(p, 1);
      } else {
        // 停稳后平滑转向摊位（+x 方向 = Math.PI / 2）
        var diff = Math.PI / 2 - p.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.rotation.y += diff * Math.min(1, dt * 8);
        u.walk += dt * 2;
        animateLegs(p, 0.06);
      }
    } else {
      u.walk += dt * 2;
      animateLegs(p, 0.06);
    }
    // 立绘不能靠骨骼动，就靠极小幅的面片起伏让人看着在呼吸（walk 可能是 NaN，先兜底）
    if (u.figure) {
      var wk = isFinite(u.walk) ? u.walk : 0;
      u.figure.position.y = (u.h || 1.66) * 0.5 + Math.sin(wk * 1.5) * 0.009;
    }
  }

  /* 顾客模型 + 两个身份标识（默认都藏着，setCustomerKind 翻牌）
     * 主表现走立绘纸片人（A.figure），拿不到立绘时退回方块人 */
  function figIdFor(look) {
    var pool = A.FIG_CUSTOMERS;
    if (!look) return pool[(Math.random() * pool.length) | 0];
    // 旧存档只有颜色/脸号，没有立绘 id：用长相字段做种子，重建时永远是同一个人
    var seed = ((look.shirt || 0) * 31 + (look.pants || 0) * 7 + ((look.face || 0) * 13) + Math.round((look.h || 1.6) * 100)) | 0;
    return pool[Math.abs(seed) % pool.length];
  }
  /* 排队的人不要撞脸：优先挑当下没人在用的立绘 */
  function pickFreeFig() {
    var used = {};
    customers.forEach(function (c) {
      if (c && c.visible && c.userData && c.userData.fig) used[c.userData.fig] = 1;
    });
    var free = A.FIG_CUSTOMERS.filter(function (f) { return !used[f]; });
    var pool = free.length ? free : A.FIG_CUSTOMERS;
    return pool[(Math.random() * pool.length) | 0];
  }
  function buildCustomer(look) {
    var h = (look && look.h) || 1.66;
    var figId = (look && look.fig) || figIdFor(look);
    var p = A.figure(figId, h, {}) || A.person(look || { h: h });
    // 立绘的头顶就是面片顶（画框上方只有留白），标识贴紧一点；方块人多留空隙
    var gap = (p.userData && p.userData.figure) ? 0.02 : 0.10;
    var y = (p.userData && p.userData.topY ? p.userData.topY : h + 0.02) + gap;
    ['regular', 'picky'].forEach(function (kd) {
      var m = A.headMark(kd);
      m.position.y = y;
      m.visible = false;
      m.userData.kindMark = kd;
      p.add(m);
    });
    return p;
  }
  function setCustomerKind(slot, kind) {
    var c = customers[slot];
    if (!c) return;
    c.userData.kind = kind;
    c.traverse(function (o) {
      if (o.userData && o.userData.kindMark) o.visible = (o.userData.kindMark === kind);
    });
  }

  function animateLegs(p, amt) {
    var u = p.userData;
    if (!u.legs || u.sitting) return;
    var s = Math.sin(u.walk);
    u.legs[0].rotation.x = s * 0.5 * amt;
    u.legs[1].rotation.x = -s * 0.5 * amt;
    if (u.knees) {
      u.knees[0].rotation.x = Math.max(0, -s) * 0.55 * amt;
      u.knees[1].rotation.x = Math.max(0, s) * 0.55 * amt;
    }
    if (u.arms) {
      u.arms[0].rotation.x = -s * 0.42 * amt;
      u.arms[1].rotation.x = s * 0.42 * amt;
    }
    if (u.elbows) {
      u.elbows[0].rotation.x = 0.14 - Math.max(0, s) * 0.35 * amt;
      u.elbows[1].rotation.x = 0.14 - Math.max(0, -s) * 0.35 * amt;
    }
    if (u.head) u.head.position.y = (u.headY || 1.62 * u.s) + Math.sin(u.walk * 2) * 0.009 * amt;
  }

  /* ------------------------------------------------------------------ 台面现金
     出餐的钱先“落在桌上”，玩家点一下才收进兜里（爽点在这两下之间）。
     旧版只有右下角一个“≡ 收 ¥xx”的胶囊，桌上什么都没有——看着像记账，
     不像赚钱。这里真的把钞票摆到桌面上：一张张落下、叠起来、甩手收走。 */
  var cashGroup = null, cashArr = [], cashTex = null;
  var cashFrames = 0, cashLastDt = 0;
  var CASH_Y = 0.952, CASH_MAX = 12;
  var _cashP0 = new T.Vector3(), _cashP1 = new T.Vector3();

  function cashTexture() {
    if (cashTex) return cashTex;
    var c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    var g = c.getContext('2d');
    // 红票子：底色要饱和，否则在暖木色台面上几乎看不出来
    g.fillStyle = '#8f2f28'; g.fillRect(0, 0, 256, 128);
    var grd = g.createLinearGradient(0, 0, 256, 128);
    grd.addColorStop(0, '#e8624f'); grd.addColorStop(.5, '#d04a3e'); grd.addColorStop(1, '#b83b34');
    g.fillStyle = grd; g.fillRect(8, 8, 240, 112);
    g.strokeStyle = '#ffd9a8'; g.lineWidth = 4; g.strokeRect(14, 14, 228, 100);
    g.fillStyle = '#f4e2c0';
    g.beginPath(); g.ellipse(74, 64, 30, 40, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9a4136';
    g.beginPath(); g.ellipse(74, 58, 19, 25, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff6e2'; g.font = 'bold 54px Arial';
    g.fillText('100', 120, 74);
    g.font = 'bold 30px Arial';
    g.fillText('¥', 126, 106);
    g.fillStyle = 'rgba(255,240,220,.85)'; g.fillRect(196, 26, 36, 20);
    var t = new T.CanvasTexture(c);
    if ('SRGBColorSpace' in T) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    cashTex = t;
    return t;
  }

  function cashEnsure() {
    if (!cashGroup) {
      cashGroup = new T.Group();
      stallGroup.add(cashGroup);
    }
    return cashGroup;
  }

  /* 落一张钞票。金额只决定一次落几张（叠得高高看着才爽） */
  function cashNote(amount) {
    if (!renderer || !stallGroup) return;
    cashEnsure();
    var n = amount >= 420 ? 3 : amount >= 200 ? 2 : 1;
    for (var i = 0; i < n; i++) {
      var geo = new T.PlaneGeometry(0.235, 0.112);
      var mat = new T.MeshStandardMaterial({
        map: cashTexture(), emissiveMap: cashTexture(), emissive: 0xffffff, emissiveIntensity: .45,
        roughness: .7, metalness: 0, side: T.DoubleSide
      });
      var m = new T.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = (Math.random() - 0.5) * 1.1;
      // 锅右侧的台面空位：+x 略偏卖家，-z 往屏幕右边（盘子摞在 z=-1.2，锅在 z=0.35）
      var bx = -0.10 + Math.random() * 0.30;
      var bz = -0.34 - Math.random() * 0.72;
      var y0 = CASH_Y + cashArr.length * 0.006 + Math.random() * 0.002;
      m.position.set(bx, y0 + 0.26, bz);
      m.userData = { state: 'drop', t: 0, y0: y0, rz: m.rotation.z, p0: new T.Vector3(), p1: new T.Vector3() };
      cashGroup.add(m);
      cashArr.push(m);
    }
    while (cashArr.length > CASH_MAX) {
      var old = cashArr.shift();
      if (old.parent) old.parent.remove(old);
      if (old.geometry) old.geometry.dispose();
      if (old.material && old.material.map !== cashTex) old.material.dispose();
    }
  }

  /* 收钱 / 被没收：两种飞走方向 */
  function cashFly(toA, toB, spread) {
    if (!cashArr.length) return;
    cashArr.forEach(function (m, i) {
      var u = m.userData;
      u.state = 'fly'; u.t = 0;
      u.p0.copy(m.position);
      u.p1.set(
        toA.x + (Math.random() - 0.5) * (spread || 0.3),
        toA.y + Math.random() * (toB || 0.3),
        toA.z + (Math.random() - 0.5) * (spread || 0.3)
      );
      u.delay = i * 0.018;
    });
  }
  function cashSweep() { cashFly({ x: 0.55, y: 1.55, z: 1.95 }, 0.5, 0.34); }
  function cashSeize() { cashFly({ x: -1.5, y: 1.15, z: -1.5 }, 0.25, 0.4); }
  function cashClear() {
    cashArr.forEach(function (m) { if (m.parent) m.parent.remove(m); });
    cashArr.length = 0;
  }

  /* ------------------------------------------------------------------ 对外 */
  function takeTrafficHit() { var v = trafficHit; trafficHit = 0; return v; }

  function diagInfo() {
    var r = (renderer && renderer.info) ? renderer.info.render : null;
    var sc = global.__activeScene || homeScene;
    return {
      active: active, scene: sc === streetScene ? 'street' : 'home', calls: r ? r.calls : -1,
      tris: r ? r.triangles : -1, kids: sc ? sc.children.length : -1,
      cam: cam ? [ +cam.position.x.toFixed(2), +cam.position.y.toFixed(2), +cam.position.z.toFixed(2) ] : null,
      quality: QUALITY.name
    };
  }
  global.World = {
    init: init,
    __diag: diagInfo,
    __renderer: function () { return renderer; },   // 性能 A/B 用：拿 renderer 改 shadowMap.autoUpdate 等
    cashNote: cashNote,
    cashSweep: cashSweep,
    cashSeize: cashSeize,
    cashClear: cashClear,
    cashCount: function () { return cashArr.length; },
    __cash: function () { return cashArr.map(function (m) { return [m.userData.state, +(m.userData.t || 0).toFixed(2), +(m.userData.delay || 0).toFixed(2), +m.position.y.toFixed(3)]; }); },
    __cashDbg: function () { return { n: cashArr.length, frames: cashFrames, lastDt: +cashLastDt.toFixed(4) }; },
    takeTrafficHit: takeTrafficHit,
    forceQuality: forceQuality,
    quality: function () { return { tier: QUALITY.tier, name: QUALITY.name, dprCap: QUALITY.dprCap, steam: QUALITY.steam, shadow: QUALITY.shadow, dpr: renderer ? renderer.getPixelRatio() : 0 }; },
    dprInfo: function () { return { base: baseDpr, adj: dprAdj, dpr: renderer ? renderer.getPixelRatio() : 0 }; },
    setPhase: setPhase,
    update: update,
    ST: ST,
    __prepPose: function (p, l) { prepPoseOverride = (p && l) ? [new T.Vector3(p[0], p[1], p[2]), new T.Vector3(l[0], l[1], l[2])] : null; },
    // 调试机位：把当前目标位姿瞬间拍上去（探针用；生产不调用）
    snapCam: function () {
      camPos.copy(pose.pos);
      lookM.lookAt(camPos, pose.look, up);
      camQuat.setFromRotationMatrix(lookM);
      cam.position.copy(camPos);
      cam.quaternion.copy(camQuat);
      return [cam.position.x, cam.position.y, cam.position.z];
    },
    // 调试机位：自由看场景（生产代码不调用）
    debugView: function (p, l) {
      active = 'dbg';
      rig.visible = false;
      global.__activeScene = streetScene;
      if (cam.parent !== streetScene) streetScene.add(cam);
      cam.fov = 55; cam.updateProjectionMatrix();
      setPose(new T.Vector3(p[0], p[1], p[2]), new T.Vector3(l[0], l[1], l[2]), 1);
    },
    // QA：装修部件的可见性快照（验证“花了钱看得见”）
    // 返回每件的 visible + 投影到屏幕的坐标（x/y 在 0..1 之外就是出画了）
    __deco: function () {
      var out = {};
      if (decoGroup && decoGroup.userData.decoParts) {
        var dp = decoGroup.userData.decoParts;
        var v = new T.Vector3();
        Object.keys(dp).forEach(function (k) {
          var o = dp[k];
          o.getWorldPosition(v);
          var p = v.clone().project(cam);
          out[k] = {
            on: !!o.visible,
            sx: +(p.x * 0.5 + 0.5).toFixed(2),
            sy: +(0.5 - p.y * 0.5).toFixed(2),
            dz: +p.z.toFixed(3)
          };
        });
      }
      return out;
    },
    stats: function () {
      return {
        calls: renderer.info.render.calls,
        tris: renderer.info.render.triangles,
        progs: renderer.info.programs.length,
        tex: renderer.info.memory.textures,
        geo: renderer.info.memory.geometries
      };
    },
    cam: function () { return cam; },
    scene: function () { return streetScene; },
    /* 仅调试：把摆摊部件表吐出来，方便脚本查“多出来的物件” */
    stallPartsForDebug: function () { return stallParts; },

    // ---- 摊位 / 锅
    setCanopy: function (up) { canopyT = up ? canopyT : 0; },
    resetStall: function () {
      canopyT = 0; packT = 0;
      stallParts.canopy.visible = false; stallParts.sign.visible = false;
      stallParts.canopy.scale.set(1, 1, 1); stallParts.canopy.position.y = 0;
      stallParts.sign.position.y = 0; stallParts.sign.scale.setScalar(1);
      wokState.hasFood = false; wokState.doneness = 0; wokState.fireOn = false; wokState.tossT = 0;
    },
    setPack: function (t) { packT = t; },
    // ---- 街边的店（进城逛逛时才有）
    camKick: camKick,
    setTourShops: function (list) {
      this.clearTourShops();
      if (!list || !list.length) return;
      var g = new T.Group();
      list.forEach(function (it) {
        var s2 = A.shopFront({ name: it.name, kind: it.kind, side: it.side, spot: it.spot });
        s2.position.set(it.side * 4.35, 0, 46 - it.dist);
        s2.rotation.y = it.side > 0 ? -Math.PI / 2 + 0.62 : Math.PI / 2 - 0.62;
        g.add(s2);
      });
      streetScene.add(g);
      tourGroup = g;
    },
    clearTourShops: function () {
      if (tourGroup) { streetScene.remove(tourGroup); tourGroup = null; }
    },
    // ---- 路上的障碍（泡沫箱）/ 加速带（黄箭）
    setRideProps: function (list) {
      if (!rideGroup) {
        rideGroup = new T.Group();
        streetScene.add(rideGroup);
      }
      while (rideGroup.children.length) {
        var c = rideGroup.children.pop();
        c.traverse(function (n) {
          if (n.geometry && n.geometry.dispose) n.geometry.dispose();
          if (n.material && n.material.dispose) n.material.dispose();
        });
        rideGroup.remove(c);
      }
      rideProps = list || [];
      rideProps.forEach(function (it) {
        var z = ST.startZ - it.d;
        var x = laneX(it.lane);
        var g = new T.Group();
        if (it.kind === 'pad') {
          // 路面加速带：人字箭头（两个斜杠拼一个 V，朝前）
          for (var k = 0; k < 3; k++) {
            var padZ = -k * 0.46;
            [-1, 1].forEach(function (sd) {
              var bar = A.box(0.52, 0.012, 0.11, A.flat(0xffd24a, 0.45, { emissive: 0x6a5200 }), sd * 0.17, 0.016, padZ, true);
              bar.rotation.y = sd * 0.72;
              g.add(bar);
            });
          }
          var glow = A.box(0.78, 0.008, 1.05, A.flat(0xffd24a, 0.5), 0, 0.008, -0.34, true);
          g.add(glow);
          it.obj = g;
        }
        g.position.set(x, 0, z);
        rideGroup.add(g);
      });
    },
    clearRideProps: function () {
      if (!rideGroup) return;
      while (rideGroup.children.length) { rideGroup.remove(rideGroup.children[0]); }
      rideProps = [];
    },
    wok: function () { return wokState; },
    cameraDebug: function () {
      var wp = new T.Vector3(); (stallParts.wokMesh || stallParts.wok).getWorldPosition(wp);
      return { fov: cam.fov, pos: [ +cam.position.x.toFixed(2), +cam.position.y.toFixed(2), +cam.position.z.toFixed(2) ], wokWorld: [ +wp.x.toFixed(2), +wp.y.toFixed(2), +wp.z.toFixed(2) ], rot: [ +cam.rotation.x.toFixed(3), +cam.rotation.y.toFixed(3) ] };
    },
    // 调试：锅在屏幕上的归一化位置（x/y 0~1，y 从顶往下），用于判断是否被底部 UI 压住
    anchor: function () { return { x: ST.stallX, z: ST.stallZ }; },
    debugPose: function (x, y, z, lx, ly, lz) {
      setPose(new T.Vector3(x, y, z), new T.Vector3(lx, ly, lz), 0.001);
      return { cam: [x, y, z], look: [lx, ly, lz] };
    },
    // 顾客头顶的屏幕归一化坐标（DOM 气泡用）
    custHead: function (i) {
      var c = customers[i];
      if (!c || !c.visible || !cam) return null;
      var v = new T.Vector3();
      c.getWorldPosition(v);
      v.y += (c.userData.h || 1.7) + 0.30;
      var p = v.clone().project(cam);
      if (p.z > 1) return null;
      return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
    },
    wokScreen: function () {
      if (!cam || !stallParts.wok) return null;
      var v = new T.Vector3();
      (stallParts.wokMesh || stallParts.wok).getWorldPosition(v);
      var p = v.clone().project(cam);
      // 顺带把锅口半径的屏幕投影一起算出来：HTML 环要贴着锅沿，不能写死像素
      // 偏移量必须沿「相机右方」量。原来固定沿世界 +X / +Z 偏移，而摆摊机位几乎是沿 -X 看的，
      // 那个偏移方向正好和视线平行，投影下来只剩几 px，环就被画到了锅里面。
      var r = 0;
      try {
        _wokRim.set(1, 0, 0).applyQuaternion(cam.quaternion);
        var rim = v.clone().addScaledVector(_wokRim, typeof WOK_R !== 'undefined' ? WOK_R : 0.40).project(cam);
        var vw = window.innerWidth || 780;
        r = Math.abs(rim.x - p.x) * 0.5 * vw;
        if (!(r > 1)) r = 0;          // 退化机位（正俯视）交回调用方的默认值
      } catch (e) {}
      return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, r: r };
    },
    setFood: function (on, doneness, colorHex, dishId) {
      if (on && !wokState.hasFood) wokState.dropT = 0.34;   // 菜落进锅的那一下
      wokState.hasFood = on;
      if (doneness != null) wokState.doneness = doneness;
      if (colorHex != null) wokState.baseColor = colorHex;
      if (dishId && stallParts.foodGroups) {
        wokState.dishId = dishId;
        Object.keys(stallParts.foodGroups).forEach(function (k) {
          stallParts.foodGroups[k].visible = (k === dishId);
        });
      }
    },
    setFire: function (on) { wokState.fireOn = on; },

    /* ---------------- 备菜台：低多边形 + 贴图的食材 ----------------
       act 决定台上摆什么、一台动一下是什么：
         cut  — 豆角类：切一刀＝2→4→8 段
         egg  — 打蛋（烤冷面）：点一下磕蛋、再点打散，两下到位
         peel — 鱿鱼/扇贝：点一下就拎起来、撕膜，本来就是“不用处理”的菜
       没有任何「时机/绿区」判定，只是进度与规格。 */
    prepShow: function (mat, act, prog) {
      if (!stallParts.prep) return;
      prepState.mat = mat || '';
      prepState.act = act || 'cut';
      prepState.fling = -1; prepState.swing = -1; prepState.hop = 0; prepState.shell = -1; prepState.rip = 0;
      prepState.charge = 0; prepState.holdOn = 0; prepState.popT = 1;
      stallParts.prepPieces.position.set(0, 0.012, 0);
      stallParts.prepPieces.rotation.set(0, 0, 0);
      eachPrepProp(function (o) { if (o) o.visible = false; });
      stallParts.prepKnife.visible = (prepState.act === 'cut');    // 只切菜的菜才摆刀
      if (prepState.act === 'cut') {
        var cs = stallParts.prepCuts && stallParts.prepCuts[mat];
        if (cs) cs.visible = true;
        else stallParts.prepPieces.visible = true;               // 豆角还是随机游走排段
      } else if (prepState.act === 'egg') {
        stallParts.prepEgg.visible = true;
      } else if (prepState.act === 'rinse') {
        var rin = stallParts.prepRinses && stallParts.prepRinses[mat];
        if (rin) rin.root.visible = true;
      } else if (prepState.act === 'lim') {
        var lp = stallParts.prepLim && stallParts.prepLim[mat];
        if (lp) {
          lp.userData.baseY = lp.userData.baseY || lp.position.y;
          lp.visible = true;
        } else {
          stallParts.prepPieces.visible = true;
        }
      } else if (mat === 'scallop' && stallParts.prepScallop) {
        stallParts.prepScallop.visible = true;
      } else {
        stallParts.prepSquid.visible = true;
      }
      stallParts.prep.visible = true;
      applyPrepLook(prog);
    },
    prepSetCount: function (prog, swing) {
      if (!stallParts.prep) return;
      if (prepState.act === 'lim') {
        if (prepState.mat === 'corn') prepState.popT = 0.40;      // 米花从 0.4 弹到 1
        if (prepState.mat === 'oyster') { prepState.charge = 0; prepState.holdOn = 0; }
      }
      applyPrepLook(prog);
      if (swing) prepState.swing = 0;
      prepState.hop = 0.16;
    },
    /* 生蚝“按住撕壳”的蓄力进度：on=true 开始按、false 松开。
       盖子的角度完全由按住时长决定，UI 只负责报时间 → 3D 不用猜。 */
    prepHold: function (on) {
      if (prepState.mat !== 'oyster' && prepState.mat !== 'scallop') return;
      prepState.holdOn = on ? Date.now() : 0;
      if (!on) {
        if (prepState.mat === 'oyster' && prepState.act === 'lim') {
          var lp = stallParts.prepLim && stallParts.prepLim.oyster;
          var cur = lp && (lp.userData.list || [])[prepState.prog | 0];
          if (cur) cur.top.rotation.x = -1.52 * (prepState.charge || 0);
        } else if (prepState.mat === 'scallop' && stallParts.prepScallopTop && prepState.prog < 1) {
          stallParts.prepScallopTop.rotation.z = 0;
          stallParts.prepScallopTop.position.y = 0.062;
        }
      }
    },
    prepFling: function () { prepState.fling = 0; },
    /* 没处理就点下锅：砧板抖一下（配合 UI.float 的文字提示，让玩家知道该动哪里） */
    prepNudge: function () { prepState.nudge = 0.34; },
    /* 砧板在屏幕上的归一化位置（气泡 UI 跟着板子走） */
    /* 砧板在屏幕上的位置（气泡 UI 跟着板子走）：取板子四角投影里最低的那个点，
       气泡就贴在板子近边，不压住刚切好的段 */
    prepScreen: function () {
      if (!stallParts.prepBoard || !stallParts.prep.visible || !cam) return null;
      var v = new T.Vector3(), best = null;
      for (var i = 0; i < 4; i++) {
        v.set(i % 2 ? 0.112 : -0.112, 0.024, i < 2 ? 0.18 : -0.18);
        stallParts.prep.localToWorld(v);
        v.project(cam);
        if (v.z > 1) continue;
        var px = (v.x + 1) / 2, py = (1 - v.y) / 2;
        if (!best || py > best.y) best = { x: px, y: py };
      }
      return best;
    },
    /* 点砧板 = 处理一下。判定区比板子本身大得多：
       板子连同板上的料/刀/切好的段一起算包围盒，再外撑一圈（手机上板子只有 ~120×90px，
       只认板子等于要求玩家“点准”，手感很差）。 */
    prepHit: function (cx, cy) {
      if (!stallParts.prepBoard || !stallParts.prep.visible || !cam || !canvas) return false;
      var r = canvas.getBoundingClientRect();
      _ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      _ray.setFromCamera(_ndc, cam);
      if (_ray.intersectObject(stallParts.prepBoard, false).length > 0) return true;
      /* 包围盒：备菜台上所有可见网格的屏幕投影（板 + 料 + 刀 + 切好的段） */
      var v = new T.Vector3(), minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, any = false;
      stallParts.prep.traverse(function (o) {
        if (!o.isMesh || !o.visible || !o.geometry) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        var bb = o.geometry.boundingBox;
        for (var i = 0; i < 8; i++) {
          v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
          o.localToWorld(v); v.project(cam);
          if (v.z > 1) continue;
          var sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height;
          if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
          if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
          any = true;
        }
      });
      if (!any) return false;
      /* 容差随屏幕高度缩放：左右多给，上方（料和刀）多给，下方少给（别吃到菜品栏） */
      var padX = Math.max(40, r.height * 0.13), padUp = Math.max(56, r.height * 0.20), padDn = Math.max(30, r.height * 0.09);
      return cx >= minX - padX && cx <= maxX + padX && cy >= minY - padUp && cy <= maxY + padDn;
    },
    prepHide: function () {
      if (!stallParts.prep) return;
      stallParts.prep.visible = false;
      /* 下锅后刀/料/段子要一起收：原来只隐藏 prep 组，切好的“段”会留在台面上
         变成一排孤零零的小圆片（商店截图里看得很明显）。 */
      eachPrepProp(function (o) { if (o) o.visible = false; });
      if (stallParts.prepKnife) stallParts.prepKnife.visible = false;
      prepState.fling = -1; prepState.swing = -1;
    },
    takeFood: function (colorHex) {
      if (!flyBundle) return;
      if (flyBundle.children.length) {
        for (var i = flyBundle.children.length - 1; i >= 0; i--) flyBundle.remove(flyBundle.children[i]);
      }
      var m = A.flat(colorHex || 0xefdfb6, 0.85);
      for (var k = 0; k < 5; k++) {
        var bit = A.ico(0.038 + Math.random() * 0.022, m, 0);
        bit.scale.set(1.2, 0.55, 1.1);
        bit.position.set((Math.random() - 0.5) * 0.13, (Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.13);
        bit.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        flyBundle.add(bit);
      }
      flyFrom = new T.Vector3(-0.9, 0.62, 1.15);     // 菜架（摊位前方下侧）
      flyCtl = new T.Vector3(-0.35, 1.95, 0.85);
      flyTo = new T.Vector3(-0.14, 1.02, 0.35);      // 锅心
      flyBundle.position.copy(flyFrom);
      flyBundle.visible = true;
      flyT = 0;
    },

    /* 撒料：葱(绿) / 辣(红) / 蛋(黄) */
    sprinkle: function (kind) {
      var col = kind === 'chili' ? 0xd23b2a : kind === 'egg' ? 0xf2c94c : 0x4faa4a;
      var m = A.flat(col, 0.8);
      for (var i = 0; i < 10; i++) {
        var bit = A.box(0.028, 0.02, 0.028, m, 0, 0, 0);
        bit.position.set(-0.14 + (Math.random() - 0.5) * 0.24, 1.42 + Math.random() * 0.1, 0.35 + (Math.random() - 0.5) * 0.24);
        bit.userData = { v: (0.9 + Math.random() * 0.5) * -1, life: 0.5 };
        stallGroup.add(bit);
        sprinkleArr.push(bit);
      }
    },

    setPanDirty: function (d) {
      wokState.dirty = d ? 1 : 0;
      if (panGrit) panGrit.visible = !!d;
    },
    toss: function () {
      wokState.tossT = 0.42;
      // 迸发锅气火花
      var ox = ST.stallX - 0.14, oy = ST.walkY + 1.08, oz = ST.stallZ + 0.35;
      var emitted = 0;
      for (var i = 0; i < sparkArr.length && emitted < 10; i++) {
        var sp = sparkArr[i], u = sp.userData;
        if (u.life > 0) continue;
        u.max = 0.32 + Math.random() * 0.25;
        u.life = u.max;
        u.v.set((Math.random() - 0.5) * 1.4, 1.4 + Math.random() * 1.3, (Math.random() - 0.5) * 1.4);
        sp.position.set(ox + (Math.random() - 0.5) * 0.22, oy, oz + (Math.random() - 0.5) * 0.22);
        sp.visible = true;
        emitted++;
      }
    },
    applyUpgrades: function (st) {
      if (!st) return;
      // 1) 三轮车涂装 & 高级配件（家里的车 + 第一人称车头同步更新）
      var bikeColors = [0x2f6b8f, 0x4f7a44, 0xd49a2a, 0xc43a2b, 0x3b4450];
      var bc = bikeColors[Math.min(bikeColors.length - 1, Math.max(0, (st.bike || 1) - 1))];
      if (rig && rig.userData.fairingMat) {
        rig.userData.fairingMat.color.setHex(bc);
        if (rig.userData.shield) rig.userData.shield.visible = (st.bike || 1) >= 4;
      }
      if (homeBike && homeBike.userData.frameMat) {
        homeBike.userData.frameMat.color.setHex(bc);
        if (homeBike.userData.cargoTop) homeBike.userData.cargoTop.visible = (st.bike || 1) >= 4;
      }
      // 2) 铁锅大小与熟铁光泽
      if (stallParts.wokMesh) {
        var wLv = st.wok || 1;
        var wScale = 1 + (wLv - 1) * 0.06;
        stallParts.wokMesh.scale.setScalar(wScale);
        var wColors = [0x262a30, 0x20242a, 0x1a1e24, 0x15181d];
        if (stallParts.wokMesh.userData.mat) {
          stallParts.wokMesh.userData.mat.color.setHex(wColors[Math.min(3, Math.max(0, wLv - 1))]);
          stallParts.wokMesh.userData.mat.metalness = 0.42 + (wLv - 1) * 0.1;
        }
        if (stallParts.wokMesh.userData.rim) stallParts.wokMesh.userData.rim.visible = wLv >= 3;
      }
      // 3) 折叠摊彩灯串 & 盘店金边招牌
      if (stallParts.fairy) stallParts.fairy.visible = (st.stall || 1) >= 2 || !!st.shop;
      if (stallParts.signTrim) stallParts.signTrim.visible = (st.stall || 1) >= 3 || !!st.shop;
      /* 4) 摊位装修（deco）——appUpgrades 是本项目唯一“外观跟数值同步”的入口，
         装修四个等级都在这里开关：看不到装修的钱等于白花。 */
      if (decoGroup && decoGroup.userData.decoParts) {
        var dp = decoGroup.userData.decoParts, dlv = Math.max(1, Math.min(5, st.deco || 1));
        if (dp.lightbox) dp.lightbox.visible = dlv >= 2;
        if (dp.strip) dp.strip.visible = dlv >= 3;
        if (dp.furniture) dp.furniture.visible = dlv >= 3;
        if (dp.steel) dp.steel.visible = dlv >= 4;
        if (dp.spot) dp.spot.visible = dlv >= 5;
      }
      if (stallParts.signFaces) {
        var label = st.shop ? '铁锅老店' : '铁锅炒饭';
        var stx = A.signTex(label, { bg: st.shop ? '#4a120a' : '#7a1d10', fg: '#ffd98f', size: 56 });
        stallParts.signFaces.forEach(function (f) { f.material.map = stx; f.material.needsUpdate = true; });
      }
    },

    // ---- 顾客需求气泡 / 地上下脚料
    setOrder: function (slot, dish) {
      var b = orderBub[slot], st = orderState[slot];
      if (!b) return;
      if (!st || st.dish !== dish) {
        orderState[slot] = { dish: dish, ratio: 1 };
        b.userData.card.material.map = orderTexFor(dish);
        b.userData.card.material.needsUpdate = true;
      }
      b.visible = true;
      b.userData.fg.scale.x = 0.52;
      b.userData.fg.material.color.setHex(0x5ad46f);
    },
    // ratio 0..1：耐心剩余，条子跟着缩、颜色由绿转红
    orderRatio: function (slot, ratio) {
      var b = orderBub[slot];
      if (!b || !b.visible) return;
      var r = Math.max(0, Math.min(1, ratio));
      b.userData.fg.scale.x = 0.52 * Math.max(0.04, r);
      b.userData.fg.material.color.setHex(r > 0.5 ? 0x5ad46f : (r > 0.25 ? 0xe8b73c : 0xe2503c));
    },
    clearOrder: function (slot) {
      var b = orderBub[slot];
      if (b) b.visible = false;
      orderState[slot] = null;
    },
    setLitter: function (n) {
      for (var i = 0; i < litterPiles.length; i++) litterPiles[i].visible = i < (n || 0);
    },

    // ---- 顾客（0 号正对铁锅，1/2 号在侧后方整齐排队）
    spawnCustomer: function (slot, fromZ, kind, look) {
      var c = customers[slot];
      if (!c) return;
      // 回头客有固定长相：按 look 重建同一个人（普通客/挑剔客复用池里的模型，只翻牌标识）
      if (look) {
        var n = buildCustomer(look);
        n.visible = true;
        n.position.set(c.position.x, c.position.y, fromZ);
        n.rotation.y = -Math.PI / 2;
        c.parent.add(n);
        if (c.parent) c.parent.remove(c);
        customers[slot] = c = n;
      } else {
        c.position.z = fromZ;
        // 新客换一张立绘：同一块立牌换图，不重建节点（优先挑没人在用的）
        if (c.userData && c.userData.figure) A.setFigure(c, pickFreeFig());
      }
      c.visible = true;
      c.position.set(ST.queueX - 0.3, ST.walkY, fromZ);
      c.userData.target = { x: 4.74 - slot * 0.14, z: ST.queueZ - 0.5 - slot * 0.98 };
      c.rotation.y = -Math.PI / 2;   // 面向摊主一侧（否则看到后脑勺）
      setCustomerKind(slot, kind || 'normal');
    },
    despawnCustomer: function (slot) {
      var c = customers[slot];
      if (c) c.visible = false;
      var b = orderBub[slot];
      if (b) b.visible = false;
    },
    customerSlot: function (i) { return customers[i]; },
    // 顾客用的立绘 id（决定用哪套真人音色）
    figOf: function (slot) {
      var c = customers[slot];
      return (c && c.userData) ? (c.userData.fig || null) : null;
    },
    // slots：队列顺序下每个人的物理槽位，例如 [2,0] 表示第 2 号槽的人排在第 1 位
    moveQueue: function (slots) {
      if (!slots) return;
      if (typeof slots === 'number') { var n = slots, arr = []; for (var k = 0; k < n; k++) arr.push(k); slots = arr; }
      for (var i = 0; i < slots.length; i++) {
        var c = customers[slots[i]];
        if (c && c.visible) c.userData.target = { x: 4.74 - i * 0.14, z: ST.queueZ - 0.5 - i * 0.98 };
      }
    },
    hideCustomers: function () { customers.forEach(function (c) { c.visible = false; c.userData.target = null; }); orderBub.forEach(function (b) { if (b) b.visible = false; }); },

    // ---- 巡检（沿 +Z 走过来或追逐时朝向 +Z = rotation.y: 0，彻底修复横着走）
    chaserOn: function (on) { chaserObj.visible = !!on; },
    // 调试：后视镜到底画在哪儿、相机摆在哪
    mirrorDbg: function () {
      if (!mirrorCam || !mirrorEl) return { on: mirrorOn, el: !!mirrorEl };
      var mr = mirrorEl.getBoundingClientRect();
      return {
        on: mirrorOn, z: +chaseZNow.toFixed(2), laneX: +chaseLaneX.toFixed(2),
        pos: [+mirrorCam.position.x.toFixed(2), +mirrorCam.position.y.toFixed(2), +mirrorCam.position.z.toFixed(2)],
        rect: [+mr.left.toFixed(0), +mr.top.toFixed(0), +mr.width.toFixed(0), +mr.height.toFixed(0)],
        ch: chaserObj ? { vis: chaserObj.visible, pos: [+chaserObj.position.x.toFixed(2), +chaserObj.position.y.toFixed(2), +chaserObj.position.z.toFixed(2)], ry: +chaserObj.rotation.y.toFixed(2), kids: chaserObj.children.length } : null,
      };
    },
    chaserPlace: function (z, run, lookRot) {
      if (!chaserObj) return;
      chaserObj.position.set(4.35, 0, z);
      chaserObj.rotation.y = lookRot != null ? lookRot : 0;
      chaserObj.userData.run = !!run;
    }
  };
})(window);
