// 一次性改写：把 v2 的「脸 + 头发」段替换成第二轮修订版
const fs = require('fs');
const P = 'tieguo/src/art.js';
let s = fs.readFileSync(P, 'utf8');
const i = s.indexOf('var eR = 0.0118');
const start = s.lastIndexOf('    if (o.face !== false) {', i);
const end = s.indexOf("if (o.hat === 'cap') {", i);
if (start < 0 || end < 0) throw new Error('anchor not found');

const block = `    if (o.face !== false) {
      var eR = 0.0120 * s * (variant === 4 ? 1.10 : (variant === 7 ? 0.90 : 1));
      var eyeX = 0.0305 * s, eyeY2 = 0.0045 * s, eyeZ = 0.0885 * s;
      [-1, 1].forEach(function (side) {
        // 眼球：白球压成杏仁形，虹膜贴在前方，上眼睑一道线
        var ball = new T.Mesh(new T.SphereGeometry(eR, 14, 10), eyeWhite);
        ball.scale.set(1, 0.74, 0.60);
        ball.position.set(side * eyeX, eyeY2, eyeZ);
        head.add(ball);
        var iris = new T.Mesh(new T.SphereGeometry(eR * 0.54, 10, 8), irisM);
        iris.scale.set(1, 1, 0.42);
        iris.position.set(side * eyeX, eyeY2 - 0.0004 * s, eyeZ + eR * 0.50);
        head.add(iris);
        var lashArc = Math.PI * 0.92;
        var lash = new T.Mesh(new T.TorusGeometry(eR * 1.02, 0.0022 * s, 4, 10, lashArc), browM);
        lash.rotation.set(0, 0, Math.PI / 2 - lashArc / 2);
        lash.position.set(side * eyeX, eyeY2, eyeZ + eR * 0.30);
        head.add(lash);
        // 眉：以顶部为中心的弧，再向外斜一点
        var bArc = Math.PI * 0.60;
        var brow = new T.Mesh(new T.TorusGeometry(0.020 * s, (variant === 6 ? 0.0042 : 0.0032) * s, 4, 12, bArc), browM);
        brow.rotation.set(0.42, 0, Math.PI / 2 - bArc / 2 + side * 0.16);
        brow.position.set(side * 0.032 * s, 0.0305 * s + (variant === 5 ? 0.003 * s : 0), 0.0862 * s);
        head.add(brow);
        var ear = new T.Mesh(new T.SphereGeometry(0.024 * s, 10, 8), skin);
        ear.position.set(side * 0.072 * s, -0.004 * s, -0.006 * s);
        ear.scale.set(0.40, 1.0, 0.70);
        head.add(ear);
      });
      // 鼻：鼻头椭球 + 鼻梁，比裸方块自然
      var noseTip = new T.Mesh(new T.SphereGeometry(0.0165 * s, 10, 8), skin);
      noseTip.scale.set(0.92, 1.05, 0.78);
      noseTip.position.set(0, -0.017 * s, 0.0885 * s);
      head.add(noseTip);
      var noseBridge = new T.Mesh(new T.SphereGeometry(0.010 * s, 8, 6), skin);
      noseBridge.scale.set(0.62, 1.55, 0.62);
      noseBridge.position.set(0, 0.008 * s, 0.0862 * s);
      head.add(noseBridge);
      // 嘴：一段弧（嘴角上扬 = 微笑；v5 下垂 = 苦脸）
      var mArc = Math.PI * 0.62;
      var mouth = new T.Mesh(new T.TorusGeometry(0.0165 * s, 0.0032 * s, 4, 12, mArc), lipM);
      mouth.rotation.set(0.34, 0, (variant === 5 ? Math.PI / 2 : -Math.PI / 2) - mArc / 2);
      mouth.position.set(0, -0.045 * s, 0.0855 * s);
      head.add(mouth);
    }

    /* ---------------- 头发：发帽 + 后脑 + 发际线 + 鬓角 ----------------
       上一版发帽 theta 开到 0.52π（过了赤道），再加三片大刘海把脸整个包住了。
       现在发帽只盖到发际线上方（0.40π），额头另做一条窄带。 */
    var HR = R * 1.03;
    var hairCap = new T.Mesh(new T.SphereGeometry(HR, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.40), hairM);
    hairCap.scale.set(0.735, 1.0, 0.895);
    hairCap.position.set(0, 0.010 * s, -0.002 * s);
    hairCap.rotation.x = -0.05;
    hairCap.castShadow = true;
    head.add(hairCap);
    // 后脑发量：只盖后半圈（phi 半圈），不会糊到脸上
    var backHair = new T.Mesh(new T.SphereGeometry(HR * 1.004, 20, 12, Math.PI * 0.52, Math.PI * 0.96, Math.PI * 0.24, Math.PI * 0.54), hairM);
    backHair.scale.set(0.735, 1.0, 0.895);
    backHair.position.set(0, 0.008 * s, -0.006 * s);
    head.add(backHair);
    var hStyle = o.hair || (!o.hat ? (Math.random() < 0.26 ? 'pony' : (Math.random() < 0.50 ? 'bun' : 'short')) : 'short');
    // 发际线：一圈窄带（极向 42°~66°），只盖额头最上一截
    if (hStyle !== 'bald') {
      var fringe = new T.Mesh(new T.SphereGeometry(HR * 1.008, 22, 5, Math.PI * 0.5 - 0.55, 1.10, Math.PI * 0.235, Math.PI * 0.13), hairM);
      fringe.scale.set(0.745, 1.0, 0.905);
      fringe.position.set(0, 0.008 * s, -0.002 * s);
      head.add(fringe);
    }
    [-1, 1].forEach(function (side) {
      var sideburn = box(0.014 * s, 0.034 * s, 0.022 * s, hairM, side * 0.066 * s, 0.010 * s, 0.012 * s);
      sideburn.rotation.z = side * 0.10;
      head.add(sideburn);
    });
    if (hStyle === 'pony') {
      var tail = new T.Mesh(loftGeo([
        { y: -0.20 * s, w: 0.018 * s },
        { y: -0.10 * s, w: 0.032 * s },
        { y: 0.02 * s, w: 0.040 * s }
      ], 10, 2.2), hairM);
      tail.position.set(0, -0.02 * s, -0.120 * s);
      tail.rotation.x = -0.36;
      head.add(tail);
    } else if (hStyle === 'bun') {
      var bun = new T.Mesh(new T.SphereGeometry(0.048 * s, 12, 10), hairM);
      bun.position.set(0, 0.100 * s, -0.082 * s);
      head.add(bun);
    }

    `;

s = s.slice(0, start) + block + s.slice(end);
fs.writeFileSync(P, s);
console.log('replaced', end - start, '->', block.length);
