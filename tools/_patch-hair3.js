const fs = require('fs');
const P = 'tieguo/src/art.js';
let s = fs.readFileSync(P, 'utf8');

// 1) 原有的「发帽/后脑/发际线」三件套 → 一层贴合头型的发壳
const a = s.indexOf('    var HR = R * 1.02;');
const b = s.indexOf("    if (o.hat === 'cap') {", a);
if (a < 0 || b < 0) throw new Error('hair anchors');
const block = `    /* ---------------- 头发：一层贴合颅骨的“发壳” ----------------
       上一版用独立球体当发帽，头型改造后颅顶比球体宽，发帽被吞进头里只剩一条锯齿带。
       现在直接复制头型几何再外扩 3.5%，发际线处按方位角收进头皮（前面高、后面低），
       边界藏在头皮下，得到干净的发际线；后脑自然带住到后颈。 */
    var hStyle = o.hair || (!o.hat ? (Math.random() < 0.26 ? 'pony' : (Math.random() < 0.50 ? 'bun' : 'short')) : 'short');
    if (hStyle !== 'bald') {
      var shellGeo = headGeo(R, 0.72, 0.88);
      var sp = shellGeo.attributes.position;
      for (var si = 0; si < sp.count; si++) {
        var sx = sp.getX(si), sy = sp.getY(si), sz = sp.getZ(si);
        var st = sy / R;
        var sdep = RZ * headTab(HEAD_D, st);
        var saz = sdep > 1e-6 ? sz / sdep : 0;
        var scut = -0.42 + 0.76 * (0.5 + 0.5 * Math.max(-1, Math.min(1, saz)));
        var sd = scut - st;
        var sf = sd <= 0 ? 1.035 : Math.max(0.84, 1.035 - sd * 3.4);
        sp.setXYZ(si, sx * sf, sy, sz * sf);
      }
      shellGeo.computeVertexNormals();
      var hairShell = new T.Mesh(shellGeo, hairM);
      hairShell.castShadow = true;
      head.add(hairShell);
      [-1, 1].forEach(function (side) {
        var sideburn = box(0.012 * s, 0.030 * s, 0.020 * s, hairM, side * 0.070 * s, 0.014 * s, 0.004 * s);
        sideburn.rotation.z = side * 0.10;
        head.add(sideburn);
      });
      if (hStyle === 'pony') {
        var tail = new T.Mesh(loftGeo([
          { y: -0.20 * s, w: 0.017 * s },
          { y: -0.10 * s, w: 0.031 * s },
          { y: 0.02 * s, w: 0.039 * s }
        ], 10, 2.2), hairM);
        tail.position.set(0, -0.02 * s, -0.122 * s);
        tail.rotation.x = -0.36;
        head.add(tail);
      } else if (hStyle === 'bun') {
        var bun = new T.Mesh(new T.SphereGeometry(0.047 * s, 12, 10), hairM);
        bun.position.set(0, 0.096 * s, -0.086 * s);
        head.add(bun);
      }
    }

`;
s = s.slice(0, a) + block + s.slice(b);

// 2) 眼皮去掉（那团皮肤球把眼睛糊成鬼脸），睫毛线坐到眼球上沿
s = s.replace(`        var lid = new T.Mesh(new T.SphereGeometry(eR * 1.04, 12, 8), skin);
        lid.scale.set(1.06, 0.60, 0.80);
        lid.position.set(side * eyeX, eyeY2 + eR * 0.72, eyeZ + 0.0012 * s);
        head.add(lid);
        var lArc = Math.PI * 0.86;
        var lash = new T.Mesh(new T.TorusGeometry(eR * 0.94, 0.0019 * s, 4, 12, lArc), browM);
        lash.rotation.set(0.25, 0, Math.PI / 2 - lArc / 2);
        lash.position.set(side * eyeX, eyeY2 + eR * 0.10, eyeZ + eR * 0.42);`,
`        var lArc = Math.PI * 0.80;
        var lash = new T.Mesh(new T.TorusGeometry(eR * 0.98, 0.0022 * s, 4, 12, lArc), browM);
        lash.rotation.set(0.20, 0, Math.PI / 2 - lArc / 2);
        lash.position.set(side * eyeX, eyeY2 + eR * 0.26, eyeZ + eR * 0.44);`);
// 虹膜回到正中、再大一点
s = s.replace('        iris.position.set(side * eyeX, eyeY2 - 0.0008 * s, eyeZ + eR * 0.46);',
  '        iris.position.set(side * eyeX, eyeY2 - 0.0002 * s, eyeZ + eR * 0.44);');
s = s.replace('var iris = new T.Mesh(new T.SphereGeometry(eR * 0.58, 10, 8), irisM);',
  'var iris = new T.Mesh(new T.SphereGeometry(eR * 0.62, 10, 8), irisM);');
// 3) 鼻梁更贴面
s = s.replace(`      var noseBridge = new T.Mesh(new T.SphereGeometry(0.0095 * s, 8, 6), skin);
      noseBridge.scale.set(1.12, 1.62, 0.78);
      noseBridge.position.set(0, 0.002 * s, onFace(0, 0.002 * s) + 0.0006 * s);`,
`      var noseBridge = new T.Mesh(new T.SphereGeometry(0.0092 * s, 8, 6), skin);
      noseBridge.scale.set(1.15, 1.55, 0.60);
      noseBridge.position.set(0, 0.004 * s, onFace(0, 0.004 * s) - 0.0004 * s);`);

fs.writeFileSync(P, s);
console.log('hair shell ok');
