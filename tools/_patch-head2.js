// 第三轮：把头改成有轮廓表的“真头型”，五官按解析曲面贴合
const fs = require('fs');
const P = 'tieguo/src/art.js';
let s = fs.readFileSync(P, 'utf8');

/* ---------- 1) headGeo 换成高度轮廓表 ---------- */
const oldHead = s.slice(s.indexOf('  function headGeo(R, XS, ZS) {'),
  s.indexOf('  function personFine(o) {'));
const newHead = `  /* 头型轮廓表：t = y/R（-1 下巴 → 1 头顶），返回该高度的半宽 / 半厚倍率。
     球体自己会收紧极点，所以这里给的是“最终轮廓”——下巴不再是尖点，
     頬骨略外扩、后脑更圆、面部略平。 */
  var HEAD_W = [[-1, 0.34], [-0.85, 0.55], [-0.62, 0.74], [-0.35, 0.92], [-0.05, 1.0],
                [0.35, 0.99], [0.70, 0.93], [0.90, 0.80], [1, 0.10]];
  var HEAD_D = [[-1, 0.36], [-0.85, 0.62], [-0.62, 0.82], [-0.35, 0.95], [-0.05, 1.0],
                [0.35, 0.99], [0.70, 0.95], [0.90, 0.85], [1, 0.12]];
  function headTab(tab, t) {
    t = Math.max(-1, Math.min(1, t));
    for (var i = 0; i < tab.length - 1; i++) {
      if (t <= tab[i + 1][0]) {
        var a = tab[i], b = tab[i + 1];
        var k = (t - a[0]) / (b[0] - a[0] || 1);
        return a[1] + (b[1] - a[1]) * k;
      }
    }
    return tab[tab.length - 1][1];
  }
  function headGeo(R, XS, ZS) {
    var geo = new T.SphereGeometry(R, 28, 22);
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var t = y / R;
      var r0 = Math.sqrt(Math.max(1e-4, 1 - t * t));       // 球体在该高度的半径（相对）
      var fw = R * XS * headTab(HEAD_W, t) / r0;
      var fd = R * ZS * headTab(HEAD_D, t) / r0;
      p.setXYZ(i, x * Math.min(fw, R * 2.4), y, z * Math.min(fd, R * 2.6) * (z > 0 ? 0.955 : 1.02));
    }
    geo.computeVertexNormals();
    return geo;
  }

`;
s = s.slice(0, s.indexOf('  function headGeo(R, XS, ZS) {')) + newHead + s.slice(s.indexOf('  function personFine(o) {'));

/* ---------- 2) 头 + 五官 + 头发整段重写 ---------- */
const startMark = '    var R = 0.1175 * s;';
const endMark = "    if (o.hat === 'cap') {";
const a = s.indexOf(startMark), b = s.indexOf(endMark, a);
if (a < 0 || b < 0) throw new Error('head block anchors');

const block = `    var R = 0.1175 * s;
    var RX = 0.72 * R, RZ = 0.88 * R;
    var headY = 1.685 * s - R;
    var head = new T.Group();
    head.position.set(0, headY, 0);
    /* 解析出血肉曲面：给 (x,y) 返回面部表面的 z，五官全部“贴”在曲面上，不会浮空/陷进去 */
    function onFace(x, y) {
      var t = y / R, w = RX * headTab(HEAD_W, t), d = RZ * headTab(HEAD_D, t);
      var k = Math.min(1, Math.abs(x) / Math.max(1e-6, w));
      return d * 0.955 * Math.sqrt(Math.max(0, 1 - k * k));
    }
    var skull = new T.Mesh(headGeo(R, 0.72, 0.88), skin);
    skull.castShadow = true; skull.receiveShadow = true;
    head.add(skull);

    if (o.face !== false) {
      var eR = 0.0132 * s * (variant === 4 ? 1.08 : (variant === 7 ? 0.92 : 1));
      var eyeX = 0.030 * s, eyeY2 = 0.010 * s;
      var eyeZ = onFace(eyeX, eyeY2) - eR * 0.52;
      [-1, 1].forEach(function (side) {
        // 眼球：白球压成杏仁形，虹膜贴前方，眉压在上面
        var ball = new T.Mesh(new T.SphereGeometry(eR, 14, 10), eyeWhite);
        ball.scale.set(1, 0.76, 0.56);
        ball.position.set(side * eyeX, eyeY2, eyeZ);
        head.add(ball);
        var iris = new T.Mesh(new T.SphereGeometry(eR * 0.50, 10, 8), irisM);
        iris.scale.set(1, 1, 0.40);
        iris.position.set(side * eyeX, eyeY2 - 0.0006 * s, eyeZ + eR * 0.48);
        head.add(iris);
        // 眉：以顶部为中心的弧，稍向外斜
        var bArc = Math.PI * 0.66;
        var bx = side * 0.032 * s, by = 0.0355 * s + (variant === 5 ? 0.003 * s : 0);
        var brow = new T.Mesh(new T.TorusGeometry(0.0225 * s, (variant === 6 ? 0.0038 : 0.0029) * s, 4, 14, bArc), browM);
        brow.rotation.set(0.30, 0, Math.PI / 2 - bArc / 2 + side * 0.10);
        brow.position.set(bx, by, onFace(bx, by) - 0.0022 * s);
        head.add(brow);
        // 耳：贴着头的两侧，不在头里面
        var et = -0.04, ew = RX * headTab(HEAD_W, et);
        var ear = new T.Mesh(new T.SphereGeometry(0.025 * s, 10, 8), skin);
        ear.position.set(side * ew * 0.97, et * R, -0.010 * s);
        ear.scale.set(0.34, 1.0, 0.66);
        head.add(ear);
      });
      // 鼻：一个从鼻梁斜下来的楔子，鼻头前伸 1.2cm 左右
      var noseY = -0.016 * s;
      var noseTip = new T.Mesh(new T.SphereGeometry(0.0135 * s, 10, 8), skin);
      noseTip.scale.set(1.0, 0.92, 0.86);
      noseTip.position.set(0, noseY, onFace(0, noseY) + 0.0055 * s);
      head.add(noseTip);
      var noseBridge = new T.Mesh(new T.SphereGeometry(0.0088 * s, 8, 6), skin);
      noseBridge.scale.set(0.85, 2.0, 0.62);
      noseBridge.position.set(0, 0.010 * s, onFace(0, 0.010 * s) + 0.0012 * s);
      head.add(noseBridge);
      // 嘴：一段弧（嘴角上扬 = 微笑；v5 下垂 = 苦脸）
      var mArc = Math.PI * 0.60;
      var my = -0.055 * s;
      var mouth = new T.Mesh(new T.TorusGeometry(0.0195 * s, 0.0030 * s, 4, 14, mArc), lipM);
      mouth.rotation.set(0.30, 0, (variant === 5 ? Math.PI / 2 : -Math.PI / 2) - mArc / 2);
      mouth.position.set(0, my, onFace(0, my) - 0.0010 * s);
      head.add(mouth);
    }

    /* ---------------- 头发：发帽 + 后脑 + 发际线 + 鬓角 ----------------
       发帽只盖到发际线上方（极向 0.40π），额头另做一条窄带；
       后脑发量从 phi=π 开始，才是真正的后半圈（phi=π/2 是 +Z 正面）。 */
    var HR = R * 1.02;
    var hStyle = o.hair || (!o.hat ? (Math.random() < 0.26 ? 'pony' : (Math.random() < 0.50 ? 'bun' : 'short')) : 'short');
    if (hStyle !== 'bald') {
      var hairCap = new T.Mesh(new T.SphereGeometry(HR, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.40), hairM);
      hairCap.scale.set(0.726, 1.0, 0.895);
      hairCap.position.set(0, 0.008 * s, -0.002 * s);
      hairCap.rotation.x = -0.05;
      hairCap.castShadow = true;
      head.add(hairCap);
      var backHair = new T.Mesh(new T.SphereGeometry(HR * 1.006, 20, 12, Math.PI * 0.98, Math.PI * 1.04, Math.PI * 0.20, Math.PI * 0.58), hairM);
      backHair.scale.set(0.730, 1.0, 0.900);
      backHair.position.set(0, 0.006 * s, -0.006 * s);
      head.add(backHair);
      // 发际线：一圈窄带（极向 42°~66°），只盖额头最上一截
      var fringe = new T.Mesh(new T.SphereGeometry(HR * 1.008, 22, 5, Math.PI * 0.5 - 0.62, 1.24, Math.PI * 0.225, Math.PI * 0.115), hairM);
      fringe.scale.set(0.735, 1.0, 0.905);
      fringe.position.set(0, 0.006 * s, -0.002 * s);
      head.add(fringe);
      [-1, 1].forEach(function (side) {
        var sideburn = box(0.013 * s, 0.030 * s, 0.020 * s, hairM, side * 0.064 * s, 0.014 * s, 0.010 * s);
        sideburn.rotation.z = side * 0.10;
        head.add(sideburn);
      });
      if (hStyle === 'pony') {
        var tail = new T.Mesh(loftGeo([
          { y: -0.20 * s, w: 0.017 * s },
          { y: -0.10 * s, w: 0.031 * s },
          { y: 0.02 * s, w: 0.039 * s }
        ], 10, 2.2), hairM);
        tail.position.set(0, -0.02 * s, -0.118 * s);
        tail.rotation.x = -0.36;
        head.add(tail);
      } else if (hStyle === 'bun') {
        var bun = new T.Mesh(new T.SphereGeometry(0.047 * s, 12, 10), hairM);
        bun.position.set(0, 0.098 * s, -0.080 * s);
        head.add(bun);
      }
    }

`;
s = s.slice(0, a) + block + s.slice(b);

/* ---------- 3) 领口收小一点 ---------- */
s = s.replace('new T.TorusGeometry(0.070 * s, 0.014 * s, 6, 18)', 'new T.TorusGeometry(0.060 * s, 0.011 * s, 6, 18)');

fs.writeFileSync(P, s);
console.log('head block rewritten', s.length);
