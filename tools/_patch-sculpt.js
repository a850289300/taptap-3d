// 第五轮：头不再是「球 + 贴上去的五官」，而是把眉弓/眼窝/鼻梁/鼻头/嘴唇/下巴
// 直接“雕”进同一张皮里（沿法线做各向异性高斯位移），五官因此连成一张脸。
const fs = require('fs');
const P = 'tieguo/src/art.js';
let s = fs.readFileSync(P, 'utf8');

/* ---- 1) 模块级：面部特征位移场 ---- */
if (!s.includes('var FACE_FEAT')) {
  s = s.replace('  /* 贴着颅骨的一层壳',
`  /* 面部特征场：[u, v, su, sv, amp]，u=x/R, v=y/R，amp 以 R 为单位。
     正数鼓起来（眉弓/鼻梁/鼻头/嘴唇/颧骨/下巴），负数凹进去（眼窝/鼻翼沟/人中/腮凹/太阳穴）。 */
  var FACE_FEAT = [
    [-0.250, 0.250, 0.190, 0.070, 0.050], [0.250, 0.250, 0.190, 0.070, 0.050],
    [-0.250, 0.085, 0.150, 0.105, -0.080], [0.250, 0.085, 0.150, 0.105, -0.080],
    [0.000, 0.060, 0.060, 0.210, 0.070],
    [0.000, -0.175, 0.075, 0.085, 0.115],
    [-0.088, -0.205, 0.048, 0.042, 0.060], [0.088, -0.205, 0.048, 0.042, 0.060],
    [-0.125, -0.215, 0.030, 0.030, -0.030], [0.125, -0.215, 0.030, 0.030, -0.030],
    [0.000, -0.330, 0.045, 0.055, 0.025],
    [0.000, -0.380, 0.150, 0.048, 0.050],
    [0.000, -0.412, 0.140, 0.022, -0.035],
    [0.000, -0.448, 0.135, 0.048, 0.048],
    [0.000, -0.590, 0.150, 0.110, 0.050],
    [-0.400, -0.060, 0.180, 0.150, 0.042], [0.400, -0.060, 0.180, 0.150, 0.042],
    [-0.330, -0.400, 0.130, 0.130, -0.032], [0.330, -0.400, 0.130, 0.130, -0.032],
    [-0.500, 0.300, 0.150, 0.180, -0.030], [0.500, 0.300, 0.150, 0.180, -0.030],
    [-0.150, -0.400, 0.060, 0.030, 0.016], [0.150, -0.400, 0.060, 0.030, 0.016]
  ];
  function faceDisp(u, v) {
    var acc = 0;
    for (var i = 0; i < FACE_FEAT.length; i++) {
      var f = FACE_FEAT[i], du = (u - f[0]) / f[2], dv = (v - f[1]) / f[3];
      acc += f[4] * Math.exp(-(du * du + dv * dv));
    }
    return acc;
  }

  /* 贴着颅骨的一层壳`);
}

/* ---- 2) headGeo：位移场叠上去 ---- */
const hg = s.slice(s.indexOf('  function headGeo(R, XS, ZS) {'), s.indexOf('  /* 贴着颅骨的一层壳'));
s = s.slice(0, s.indexOf('  function headGeo(R, XS, ZS) {')) + `  function headGeo(R, XS, ZS) {
    var geo = new T.SphereGeometry(R, 44, 34);
    var p = geo.attributes.position;
    var v3 = new T.Vector3();
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var t = y / R;
      var r0 = R * Math.sqrt(Math.max(1e-6, 1 - t * t));
      var ux = x / r0, uz = z / r0;
      var bx = R * XS * headTab(HEAD_W, t) * ux;
      var bz = R * ZS * headTab(HEAD_D, t) * uz * (z > 0 ? 0.955 : 1.02);
      /* 面部特征只作用在正面：越靠近 z 轴正前方权重越大 */
      var dep = R * ZS * headTab(HEAD_D, t);
      var fw = Math.max(0, Math.min(1, (bz / (dep * 1.02) - 0.08) / 0.62));
      fw = fw * fw * (3 - 2 * fw);
      if (fw > 0) {
        var d = faceDisp(ux * XS, t) * fw * R;
        v3.set(bx, y, bz);
        var len = v3.length() || 1;
        bx += v3.x / len * d; bz += v3.z / len * d;
      }
      p.setXYZ(i, bx, y, bz);
    }
    geo.computeVertexNormals();
    return geo;
  }

` + s.slice(s.indexOf('  /* 贴着颅骨的一层壳'));

/* ---- 3) 脸上的“贴片”全部撤掉，只留眼睛 ---- */
const a = s.indexOf('    if (o.face !== false) {');
const b = s.indexOf("    /* ---------------- 头发：一层贴合颅骨", a);
const face = `    if (o.face !== false) {
      /* 皮肤表面（含雕刻位移）在某点的 z —— 五官按它贴上去，不会浮空也不会陷进去 */
      function faceZ(x, y) {
        var t = y / R, dep = RZ * headTab(HEAD_D, t);
        var bz = dep * 0.955 * Math.sqrt(Math.max(0, 1 - Math.pow(x / (RX * headTab(HEAD_W, t)), 2)));
        var fw = Math.max(0, Math.min(1, (bz / (dep * 0.955) - 0.08) / 0.62));
        fw = fw * fw * (3 - 2 * fw);
        return bz + faceDisp(x / R / 0.72, t) * fw * R;
      }
      var eR = 0.0126 * s * (variant === 4 ? 1.06 : (variant === 7 ? 0.94 : 1));
      var eyeX = 0.0295 * s, eyeY2 = 0.010 * s;
      var eyeZ = faceZ(eyeX, eyeY2) - eR * 0.28;   // 眼窝已经凹进去，眼球只要微微鼓起
      [-1, 1].forEach(function (side) {
        // 眼白：只在中间露出一点，上下被眼窝的皮压住
        var ball = new T.Mesh(new T.SphereGeometry(eR, 16, 12), eyeWhite);
        ball.scale.set(1.0, 0.80, 0.62);
        ball.position.set(side * eyeX, eyeY2, eyeZ);
        head.add(ball);
        // 虹膜 + 瞳孔 + 高光（一块高光就能让眼睛“活”）
        var ir = eR * 0.56;
        var iris = new T.Mesh(new T.SphereGeometry(ir, 12, 10), irisM);
        iris.scale.set(1, 1, 0.34);
        iris.position.set(side * eyeX, eyeY2 - 0.0004 * s, eyeZ + eR * 0.30);
        head.add(iris);
        var pupil = new T.Mesh(new T.SphereGeometry(ir * 0.52, 10, 8), eyeWhite);
        pupil.scale.set(1, 1, 0.30);
        pupil.position.set(side * eyeX, eyeY2 - 0.0004 * s, eyeZ + eR * 0.33);
        head.add(pupil);
        var glint = new T.Mesh(new T.SphereGeometry(ir * 0.22, 6, 6), eyeWhite);
        glint.position.set(side * eyeX - eR * 0.16, eyeY2 + eR * 0.16, eyeZ + eR * 0.34);
        head.add(glint);
        // 上眼睑：一条跟着眼窝的皮褶，把眼球上半盖住
        var mArc = Math.PI * 0.78;
        var lash = new T.Mesh(new T.TorusGeometry(eR * 0.96, 0.0021 * s, 4, 14, mArc), browM);
        lash.rotation.set(0.34, 0, Math.PI / 2 - mArc / 2);
        lash.position.set(side * eyeX, eyeY2 + eR * 0.14, eyeZ + eR * 0.38);
        head.add(lash);
        // 眉毛：细一点，落在眉弓上
        var bArc = Math.PI * 0.46;
        var bx = side * 0.030 * s, by = 0.0335 * s + (variant === 5 ? 0.0026 * s : 0);
        var brow = new T.Mesh(new T.TorusGeometry(0.0205 * s, (variant === 6 ? 0.0034 : 0.0025) * s, 4, 14, bArc), browM);
        brow.rotation.set(0.22, 0, Math.PI / 2 - bArc / 2 + side * 0.04);
        brow.position.set(bx, by, faceZ(bx, by) + 0.0016 * s);
        head.add(brow);
        // 耳朵：外耳轮廓 + 一点耳屏，不再是两个椭圆片
        var et = -0.035, ew = RX * headTab(HEAD_W, et);
        var ear = new T.Mesh(new T.SphereGeometry(0.024 * s, 12, 10), skin);
        ear.position.set(side * ew * 0.96, et * R, -0.008 * s);
        ear.scale.set(0.30, 1.0, 0.62);
        head.add(ear);
        var helix = new T.Mesh(new T.TorusGeometry(0.017 * s, 0.0052 * s, 5, 12, Math.PI * 1.55), skin);
        helix.rotation.set(0, side * Math.PI / 2, side * -0.35);
        helix.position.set(side * ew * 0.99, et * R + 0.002 * s, -0.008 * s);
        head.add(helix);
      });
    }

`;
s = s.slice(0, a) + face + s.slice(b);

fs.writeFileSync(P, s);
console.log('sculpted head ok');
