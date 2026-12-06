const fs = require('fs');
const P = 'tieguo/src/art.js';
let s = fs.readFileSync(P, 'utf8');
function rep(a, b) { if (!s.includes(a)) throw new Error('miss ' + a.slice(0, 50)); s = s.split(a).join(b); }

// 通用：贴着颅骨的“外壳”（头发 / 帽子共用）
rep('  function headGeo(R, XS, ZS) {',
`  /* 贴着颅骨的一层壳：整体外扩 grow，发际线以下按方位角收进头皮里，
     前高后低（cutF / cutB 是发际线所在的 t=y/R）。 */
  function shellGeo(R, XS, ZS, grow, cutF, cutB) {
    var geo = headGeo(R, XS, ZS);
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var t = y / R;
      var dep = R * ZS * headTab(HEAD_D, t);
      var az = dep > 1e-6 ? Math.max(-1, Math.min(1, z / dep)) : 0;
      var cut = cutB + (cutF - cutB) * (0.5 + 0.5 * az);
      var d = cut - t;
      var f = d <= 0 ? grow : Math.max(grow - 0.20, grow - d * 3.4);
      p.setXYZ(i, x * f, y, z * f);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function headGeo(R, XS, ZS) {`);

// 头发改用 shellGeo
rep(`      var shellGeo = headGeo(R, 0.72, 0.88);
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
      var hairShell = new T.Mesh(shellGeo, hairM);`,
`      var hairShell = new T.Mesh(shellGeo(R, 0.72, 0.88, 1.035, 0.34, -0.42), hairM);`);

// 帽子：也贴着头型，帽檐压到额头上方，别挡眼睛
rep(`      var dome = new T.Mesh(new T.SphereGeometry(R * 1.10, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), capM);
      dome.scale.set(0.74, 1.0, 0.90);
      dome.position.set(0, 0.010 * s, 0);
      head.add(dome);
      var visor = new T.Mesh(loftGeo([
        { y: -0.004 * s, w: 0.070 * s, d: 0.048 * s, cz: 0.084 * s },
        { y: 0.010 * s, w: 0.074 * s, d: 0.052 * s, cz: 0.086 * s }
      ], 10, 3.0), capM);
      visor.rotation.x = -0.12;
      head.add(visor);`,
`      var dome = new T.Mesh(shellGeo(R, 0.72, 0.88, 1.085, 0.46, 0.10), capM);
      dome.castShadow = true;
      head.add(dome);
      var visor = new T.Mesh(loftGeo([
        { y: -0.003 * s, w: 0.062 * s, d: 0.030 * s, cz: 0.098 * s },
        { y: 0.011 * s, w: 0.068 * s, d: 0.034 * s, cz: 0.100 * s }
      ], 12, 3.4), capM);
      visor.rotation.x = -0.10;
      visor.position.y = 0.036 * s;
      head.add(visor);`);

fs.writeFileSync(P, s);
console.log('cap + shell helper ok');
