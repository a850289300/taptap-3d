/* src/game.js */
/* game.js — 玩法内核：日循环状态机 + 经济 + 升级 + 炒菜 + 巡查 + 收摊 + 追逐 + 存档
- 状态权威在 S（跨天）与 D（当天）。表现层（World/UI）只订阅。
 */
(function (global) {
  'use strict';

  var SAVE_KEY = 'yanshi_baofu_v2';
  var CLOUD = { cloud: true };      // save(CLOUD) = 关键节点，顺带推云
  /* 存档健康度（只存在内存，不写档）：给设置页展示，也方便玩家截图反馈 */
  var SAVE_HEALTH = { lastOk: 0, bytes: 0, err: '', bak: 0 };
  var D_CITY_NOTE = null;   // 本晚生效的逛街增益

  /* ---------------------------------------------------------------- 配置 */
  var CFG = {
    rideLen: 42,            // 骑行距离（m）：按住加速 ≈4.6s、松手巡航 ≈10s，快慢差别一眼能看出来
    rideBase: 5.6,          // 基础速度 m/s
    cruiseMul: 0.70,        // 自动平稳巡航（不按也在走，但明显比按住慢：14 vs 27 km/h）
    holdMul: 1.35,          // 按住加速倍率：与巡航拉开近 2 倍，骑车段的「按 / 不按」一眼分得出来
    readyMin: 74, readyMax: 94, perfect: 84,   // readyMax = 起糊线：绿弧顶就是“再过就糊”的边界
    perfectLo: 80, perfectHi: 94, burnAt: 100, stirNeed: 8,   // 翻炒能推进到绿区顶为止，再往上靠火候
    beatCycle: 1.28,          // 鼓点更慢，手更跟得上
    judgeCenter: 0.72, judgeHalf: 0.15,   // 命中窗口放大：手慢也能中
    // 顾客耐心：单客模式下**没有倒计时**（2026-12-09 定案，不做排队）。
    // 摊前这位可以一直等你，压力全部由巡查条承担；原来的 patience/patienceMul、
    // 催单语音、「看广告再等等」都因为队首不计时而永不触发，已一并删除。
    // 夜市营业时长（秒）：到点收市，强制结算。没有这个上限，一晚能无上限刷单
    // （实测机器人一晚 4.5 分钟出了 41 单、第 1 天进账 6 万，直接搞死成长曲线）
    nightLen: 200, nightWarn: 20,
    comboCap: 9,
    // 单价封顶：倍率因子全乘起来最高 ~39.5×（分数/连击/升级/客流/口碑/抢客/挑剔客/加料/口味/爆款），
    // 第 5 天满状态一碟铁板牛柳能卖 3 万，跟“摆摊”体量脱节。封到 12× base：
    // 牛柳最高 9,600、炒饭最高 1,800，爽感还在，但百万目标要 18–22 天而不是 11 天。
    priceCap: 12,
    rushDur: 40,          // 爆单持续 40s
    patrolBase: 0.85,       // 巡查 %/s（旧值 1.6 → 第 1 天 43 秒就吹哨，太赶；0.62 → 老街涨满要 195 秒，而一晚只有 200 秒，等于永远不被赶走。现在 0.85：老街 ≈145s / 主街 ≈100s / 商场 ≈83s）
    packRate: 0.52,         // 收摊进度/s（× 折叠摊系数）约 1.9s
    alertSecs: 8,
    fineRate: 0.40,         // 被抓没收比例（起步）
    stayStep: 10,           // 每待满 10s，赌注升一档
    stayTraffic: 0.09,      // 每档客流 +9%
    stayFine: 0.015,        // 每档没收比例 +1.5%
    fineMax: 0.62,          // 待太久没收上限
    laneW: 1.15,
    padBoost: 1.9,          // 加速带
    hitSlow: 0.45,          // 撞到减速
    chaseGap0: 6, chaseEscape: 18,
    chaseAlleyAt: 2.8,      // 第几秒出现巷口选择
    chaseAlleyWin: 1.6,     // 判断窗口（秒）：要在 1.6 秒内切到正确的道
    chaseAlleyGood: 5,      // 钻对：拉开 7m
    chaseAlleyBad: 7,     // 钻错：被拉近 6.5m
    sprintCost: 14,         // 追逐冲刺体力/s
    target: 1000000
  };

  var HEAT = {
    low: { key: 'low', name: '小火', rate: 5.5, burnMul: 0 },
    mid: { key: 'mid', name: '中火', rate: 9.5, burnMul: 0.35 },
    high: { key: 'high', name: '猛火', rate: 15.5, burnMul: 1 }
  };

  /* 菜品表
     win：绿区宽度系数（越大越好压）；heat：熟成速度
     unlock：第几天起可点；spicy：顾客可要求的辣度上限（0 不吃辣 / 1 微辣 / 2 多辣）
     pref：这类菜常配的料；desc：图鉴文案 */
  var DISHES = [
    { id: 'rice', name: '铁锅炒饭', short: '炒饭', emoji: '🍚', base: 150, spec: 1, color: '#f0b429', win: 1.30, heat: 1.14, unlock: 0, spicy: 1, pref: 'egg',
      tip: '绿区最宽 · 新手首选', desc: '隔夜米下锅，火大一点才粒粒分明。' },
    { id: 'coldnoodle', name: '烤冷面', emoji: '🥞', base: 185, spec: 2, color: '#e8b862', win: 1.18, heat: 1.06, unlock: 1, spicy: 1, pref: 'egg',
      verb: 'flip',
      tip: '铁板翻面 · 出餐快', desc: '一张面皮摊鸡蛋刷酱，两面焦香才够味。' },
    { id: 'noodle', name: '爆炒河粉', short: '河粉', emoji: '🍜', base: 260, spec: 4, color: '#e07a3f', win: 1.00, heat: 1.00, unlock: 0, spicy: 1, pref: 'scallion',
      tip: '中庸 · 单价翻倍', desc: '河粉易断，翻锅的手要稳。' },
    { id: 'chowmein', name: '豉油炒面', emoji: '🍝', base: 300, spec: 1, color: '#d9a24e', win: 1.06, heat: 1.08, unlock: 2, spicy: 1, pref: 'scallion',
      tip: '火要旺 · 熟得快', desc: '面要炒到边儿微焦才香。' },
    { id: 'stinky', name: '臭豆腐', emoji: '🟫', base: 330, spec: 4, color: '#8c6b3f', win: 0.92, heat: 0.94, unlock: 2, spicy: 2, pref: 'chili',
      verb: 'fry',
      tip: '闻着冲 · 卖得贵', desc: '炸到外壳酥，浇一勺辣酱。' },
    { id: 'bean', name: '干煮豆角', emoji: '🫛', base: 360, spec: 4, color: '#5f8c3a', win: 0.96, heat: 0.90, unlock: 3, spicy: 1, pref: 'chili',
      tip: '怕夹生 · 要熟透', desc: '豆角不熟有毒，宁可多炒两下。' },
    { id: 'hotsour', name: '酸辣粉', emoji: '🍲', base: 390, spec: 4, color: '#c94f3a', win: 0.90, heat: 1.00, unlock: 3, spicy: 2, pref: 'chili',
      tip: '酸辣要够 · 不加料挨骂', desc: '粉一过火就烂，汤头自己配。' },
    { id: 'squid', name: '铁板鱿鱼', short: '鱿鱼', emoji: '🦑', base: 400, spec: 1, color: '#d94f5c', win: 0.74, heat: 0.88, unlock: 0, spicy: 2, pref: 'chili',
      verb: 'flip',
      tip: '绿区最窄 · 一单顶两单', desc: '铁板比锅难伺候，压准了才够脆。' },
    { id: 'tofu', name: '麻婆豆腐', emoji: '🌶️', base: 450, spec: 8, color: '#c0392b', win: 0.88, heat: 0.92, unlock: 4, spicy: 2, pref: 'chili',
      tip: '客户多为吃辣行家', desc: '一麻二辣三烫，码子不能省。' },
    { id: 'chicken', name: '辣子鸡', emoji: '🍗', base: 540, spec: 8, color: '#a8201a', win: 0.82, heat: 0.86, unlock: 5, spicy: 2, pref: 'chili',
      tip: '辣椒要足 · 越辣越值', desc: '在辣椒堆里找鸡丁，急火才酥。' },
    { id: 'scallop', name: '蒜蓉扇贝', emoji: '🦪', base: 660, spec: 1, color: '#e6ddc8', win: 0.78, heat: 0.80, unlock: 6, spicy: 0, pref: 'scallion',
      verb: 'fry',
      tip: '不能糊 · 一糊全废', desc: '扇贝一老就柴，火得盯紧。' },
    { id: 'beef', name: '铁板牛柳', emoji: '🥩', base: 800, spec: 8, color: '#8c3d2e', win: 0.72, heat: 0.78, unlock: 8, spicy: 1, pref: 'egg',
      verb: 'flip',
      tip: '最贵 · 绿区最窄', desc: '牛柳只炒三成熟，多一秒都显老。' },

    /* ---- 限定菜（limited: 1）
       不进天数解锁序列，也不常驻菜架：初始是锁着的，**看广告解锁一次就永久**入菜架。
       设计意图：给广告一个“内容型”奖励（不是发钱/加时间那种纯数值），玩家为了一个新菜式
       愿意看；永久解锁让“看了广告却没吃到”这种失落感不会出现。 */
    { id: 'crab', name: '香辣蟹', emoji: '🦀', base: 880, spec: 8, color: '#c8402a', win: 0.70, heat: 0.82, unlock: 99, spicy: 2, pref: 'chili',
      limited: 1, limEmoji: '🦀',
      tip: '限定 · 一单顶五单', desc: '壳要炒红，钳子里的肉不能老。' },
    { id: 'corn', name: '炭烤玉米', emoji: '🌽', base: 210, spec: 1, color: '#e0b93f', win: 1.18, heat: 1.10, unlock: 99, spicy: 1, pref: 'chili',
      limited: 1, limEmoji: '🌽',
      tip: '限定 · 便宜好压', desc: '刷一层酱烤到焦边，回头的学生最爱。' },
    { id: 'oyster', name: '蒜蓉生蚝', emoji: '🦪', base: 720, spec: 8, color: '#e6ddc8', win: 0.74, heat: 0.80, unlock: 99, spicy: 0, pref: 'scallion',
      verb: 'fry', limited: 1, limEmoji: '🦪',
      tip: '限定 · 不能糊', desc: '一只一只撬，一老就柴。' },
    { id: 'brain', name: '麻辣脑花', emoji: '🧠', base: 520, spec: 8, color: '#d98a8a', win: 0.84, heat: 0.90, unlock: 99, spicy: 2, pref: 'chili',
      limited: 1, limEmoji: '🧠',
      tip: '限定 · 老客才敢点', desc: '敢吃的人不多，但吃过的都回头。' }
  ];

  /* 可点菜品：常驻菜按天数解锁；限定菜**解锁一次就永久**进菜架 */
  function dishPool() {
    var day = S.day || 1;
    var pool = DISHES.filter(function (d) { return !d.limited && day >= (d.unlock || 0); });
    DISHES.forEach(function (d) { if (d.limited && limitedUnlocked(d.id)) pool.push(d); });
    return pool;
  }

  /* ---------------------------------------------------------------- 限定菜
     4 道看不看广告都能拿到的“特殊菜”：不进天数解锁序列，**看广告解锁一次就永久**
     （用户 2026-12-09 拍板：不要每日轮换，解锁就是永久拥有）。
     广告不可用时降级成现钱解锁（价格 = 单价 ×3），保证 H5 预览/无 SDK 环境也能测。 */
  var LIM_IDS = ['crab', 'corn', 'oyster', 'brain'];
  function limitedList() {
    return DISHES.filter(function (d) { return d.limited; });
  }
  function limitedDish(id) {
    return DISHES.filter(function (d) { return d.id === id; })[0] || null;
  }
  function limitedUnlocked(id) {
    return !!(S.limUnl && S.limUnl[id]);
  }
  /* 已解锁几道 / 还剩几道（菜架入口与限定面板用） */
  function limitedGot() {
    var n = 0;
    limitedList().forEach(function (d) { if (limitedUnlocked(d.id)) n++; });
    return n;
  }
  function limitedLeft() {
    return limitedList().length - limitedGot();
  }
  /* 现钱解锁价：3 倍单价（取整到 10）。够贵，才不抺淡“看广告免费吃”的价值；
     广告不可用时它也是唯一入口，太便宜会把这个限定菜变成纯数值奖励。 */
  function limitedPrice(d) {
    d = d || null;
    return d ? Math.round((d.base * 3) / 10) * 10 : 0;
  }
  /* 图鉴条目统一成 { n, best }：老存档里 dex[id] 是个数字（早期只记“吃过没”），
     新代码直接 .n++ 会在老存档上直接抛 Cannot create property 'n' on number。 */
  function dexOf(id, create) {
    S.dex = S.dex || {};
    var x = S.dex[id];
    if (typeof x === 'number') { x = { n: x, best: 0 }; S.dex[id] = x; }
    if (!x || typeof x !== 'object') {
      if (!create) return null;
      x = S.dex[id] = { n: 0, best: 0 };
    }
    if (typeof x.n !== 'number') x.n = 0;
    if (typeof x.best !== 'number') x.best = 0;
    return x;
  }
  /* 广告发奖后调这里；花钱解锁也走这里（byCash 只影响提示文案） */
  function unlockLimited(id, byCash) {
    var d = limitedDish(id);
    if (!d) return { ok: false, why: 'no_dish' };
    if (limitedUnlocked(id)) return { ok: false, why: 'already' };
    var price = limitedPrice(d);
    if (byCash) {
      if ((S.money || 0) < price) return { ok: false, why: 'poor' };
      S.money -= price;
    }
    S.limUnl = S.limUnl || {};
    S.limUnl[id] = 1;
    var de = dexOf(id, true);
    if (de.n < 1) de.n = 1;            // 图鉴里记一笔：吃过就算见过这个世面
    save();
    if (D) D.limDirty = 1;             // 让 UI 重画菜架
    try { UI.float(byCash ? ('¥' + price + ' · ' + d.name + '永久入菜架') : (d.name + ' 已解锁 · 永久入菜架'),
      '#8ce08a', 0.5, 0.42); } catch (e) {}
    try { SFX.sfx('bell'); } catch (e) {}
    return { ok: true, dish: d, price: price };
  }
  /* 顾客点菜：便宜的常见、贵的稀罕。主题周可以改权重（素菜周：便宜菜 ×3） */
  function rollDish() {
    var pool = dishPool();
    var th = themeFor(), bias = (th && th.t.dishBias) || {};
    var tot = 0, ws = [];
    for (var i = 0; i < pool.length; i++) {
      var w = 1200 / (pool[i].base + 240);
      if (bias.cheap && pool[i].base < 350) w *= bias.cheap;
      if (pool[i].limited) w *= 1.6;          // 限定菜是高价稀罕货，但不是每单都点
      ws.push(w); tot += w;
    }
    var r = Math.random() * tot, acc = 0;
    for (var j = 0; j < pool.length; j++) { acc += ws[j]; if (r <= acc) return pool[j]; }
    return pool[0];
  }
  /* 顾客的具体要求：辣度 + 要不要加料 */
  function rollWant(dish) {
    var maxLv = dish.spicy || 0;
    var chili = 0;
    if (maxLv > 0) {
      var p = Math.random();
      chili = p < 0.42 ? 0 : (p < 0.85 ? 1 : Math.min(2, maxLv));
    }
    var extra = null;
    if (Math.random() < 0.35) extra = dish.pref || 'scallion';
    return { chili: chili, extra: extra };
  }
  /* 需求文案：单子、气泡、语音都用它 */
  function wantText(want) {
    var s = '';
    if (!want) return '';
    if (want.chili === 0) s += '不辣';
    else if (want.chili === 1) s += '微辣';
    else s += '多辣';
    if (want.extra === 'egg') s += ' · 加蛋';
    else if (want.extra === 'scallion') s += ' · 多葱';
    else if (want.extra === 'chili') s += ' · 辣子多';
    return s;
  }

  var PLACES = [
    { id: 'alley', name: '老街巷口', icon: '🏮', svgi: 'lantern', traffic: 1.0, patrol: 0.8, cost: 10, rent: 0, tag: 'tag-easy', tagText: '巡检宽松' },
    { id: 'main', name: '主街口', icon: '🏪', svgi: 'shop', traffic: 1.55, patrol: 1.15, cost: 14, rent: 200, tag: 'tag-mid', tagText: '巡检一般' },
    { id: 'mall', name: '商场门口', icon: '🛍️', svgi: 'mall', traffic: 2.05, patrol: 1.40, cost: 18, rent: 900, tag: 'tag-hard', tagText: '巡检很凶' }
  ];
  var STORE = { id: 'store', name: '自家小店', icon: '🏠', svgi: 'bag', traffic: 1.3, patrol: 0, cost: 4, rent: 2000,
    limit: 180, tag: 'tag-easy', tagText: '没有巡检' };


  // ---------------- 城市游玩：骑车去逛街，花钱换明天的增益
  // 骑游路线：这六家店按距离摆在同一条街上，骑过去自己挑
  var TOUR_LEN = 78;   // 必须 <= 86m 街道长度，否则骑进街尾墙里
  var CITY = [
    { id: 'arcade', name: '电玩城', svgi: 'mall', cost: 80, stam: 10, meters: 30,
      tx: '炒菜绿区 +12%', why: '练手，明天的绿区更宽', buff: { zone: 0.12 },
      dist: 12, side: 1, spot: '抓娃娃' },
    { id: 'supper', name: '夜宵大排档', svgi: 'wok', cost: 100, stam: 0, meters: 44,
      tx: '体力上限 +25', why: '吃口热的，明天跑得更远', buff: { stamMax: 25 },
      dist: 26, side: -1, spot: '24小时' },
    { id: 'bikeshop', name: '电动车行', svgi: 'bike', cost: 120, stam: 8, meters: 58,
      tx: '车速 +8%', why: '保养一下，路上省时间', buff: { speed: 0.08 },
      dist: 40, side: 1, spot: '修车' },
    { id: 'market', name: '批发市场', svgi: 'bag', cost: 150, stam: 12, meters: 70,
      tx: '食材便宜 15%（每单 +8%）', why: '进便宜货，明天每单多赚', buff: { price: 0.08 },
      dist: 54, side: -1, spot: '批发' },
    { id: 'bath', name: '澡堂', svgi: 'tub', cost: 200, stam: 0, meters: 74,
      tx: '体力消耗 -25%', why: '泡一泡，明天骑得动', buff: { stamCost: 0.25 },
      dist: 66, side: 1, spot: '泡澡' },
    { id: 'ktv', name: '露天 KTV', svgi: 'mic', cost: 180, stam: 15, meters: 76,
      tx: '口碑 +8 · 客流 +4%', why: '唱两首，明天客人多', buff: { rep: 8, traffic: 0.04 },
      dist: 76, side: -1, spot: '选秀' }
  ];
  /* 小游戏：六家店六种手活（付钱之后还能玩一把，玩得好明天效果更强） */
  var MINI = {
    arcade: { mode: 'claw', name: '抓娃娃', tries: 3, cash: 30, boost: 0.10, unit: '个',
      tip: '拖动对准，放爪；越贵的玩偶抓力越差' },
    supper: { mode: 'relay', name: '颠勺', tries: 3, cash: 30, boost: 0.12, unit: '下',
      tip: '菜落回锅口那一刻点画面接住' },
    bikeshop: { mode: 'wrench', name: '拧螺栓', tries: 3, cash: 35, boost: 0.10, unit: '个',
      tip: '指针扫进黄区时按一下，越拧越窄' },
    market: { mode: 'haggle', name: '砍价', tries: 3, cash: 25, boost: 0.10, unit: '次',
      tip: '挑砍价幅度，砍太狠老板翻脸' },
    bath: { mode: 'temp', name: '控水温', tries: 3, cash: 25, boost: 0.10, unit: '把',
      tip: '按住加火、松手降温，把水温稳在绿区' },
    ktv: { mode: 'rhythm', name: '卡拍子', tries: 4, cash: 20, boost: 0.10, unit: '拍',
      tip: '拍子落到判定线时点对应轨道' }
  };
  function miniOf(id) { return MINI[id] || null; }

  /* 小游戏结束：现金 + 明天效果按表现分档加成
     0 分就拿基础效果；满档 ×1.55，另给一笔奖金 */
  function miniDone(score) {
    var c = currentShop();
    if (!c) { finishBuy(0, 0); return; }
    var m = MINI[c.id];
    var maxTry = m ? m.tries : 0;
    score = Math.max(0, Math.min(maxTry, score | 0));
    var ratio = maxTry ? score / maxTry : 0;
    var grade = ratio >= 0.99 ? '完美' : ratio >= 0.6 ? '优秀' : score > 0 ? '还行' : '没加成';
    var k = 1 + 0.55 * ratio;
    var cash = 0;
    if (m && score > 0) {
      cash = score * m.cash;
      UI.float('+' + cash + ' · ' + m.name + ' ' + score + m.unit, '#ffd47e');
    }
    // 满档：额外奖金，让“刷满分”有实际回报
    if (m && maxTry && score >= maxTry) {
      cash += m.cash * 2;
      UI.float('完美 · 额外 +' + (m.cash * 2), '#ffd166');
    }
    finishBuy(score, cash);
    if (m) {
      var b = {};
      Object.keys(c.buff).forEach(function (key) { b[key] = c.buff[key] * k; });
      S.cityBuff = {
        id: c.id, name: c.name, grade: grade, mul: k,
        tx: c.tx + '（' + m.name + ' ' + grade + ' ×' + k.toFixed(2) + '）',
        buff: b
      };
      S.cityBoughtDay = S.day;
      save();
    }
  }

  /* 夜市擂台：同街三个摊主跟你抢客。他们不打劫你，只是把客流分走 */
  var RIVALS = ['老周烧烤', '爆炒张姐', '鱿鱼阿彪'];
  function makeRivals(place, day) {
    return RIVALS.map(function (n, i) {
      var base = (9 + i * 3.2) * (place.traffic || 1) * (1 + (day - 1) * 0.055);
      return { name: n, earn: 0, rate: base * (0.85 + Math.random() * 0.3) };
    });
  }
  function rivalRank() {
    if (!D || !D.rivals) return null;
    var all = D.rivals.concat([{ name: '你', earn: D.takings, me: true }]);
    all.sort(function (a, b) { return b.earn - a.earn; });
    for (var i = 0; i < all.length; i++) if (all[i].me) return { rank: i + 1, of: all.length, list: all };
    return null;
  }

  var UP = {
    bike: {
      key: 'bike', name: '三轮车', icon: '🛺', max: 7,
      // 每一级一个名字：“换车”要看得见，不能只是数字变大
      tier: ['人力三轮', '加长三轮', '电动三轮', '三轮摩托', '小货车', '冷链车', '夜市旺位'],
      // Lv6/Lv7 是 2026-11-30 补的中长期铉：原来第 5 天就升满，之后钱没地方花
      price: [0, 1500, 8000, 22000, 45000, 120000, 300000],
      speed: [1.0, 1.15, 1.30, 1.45, 1.60, 1.75, 1.90],
      priceMul: [1.0, 1.08, 1.18, 1.26, 1.35, 1.45, 1.55],
      stamina: [100, 115, 130, 145, 160, 185, 210],
      traffic: [1.0, 1.04, 1.08, 1.12, 1.16, 1.22, 1.28],
      eff: '速度 ×1.0→1.9 · 单价 ×1.0→1.55 · 客流 ×1.0→1.28 · 体力 100→210'
    },
    wok: {
      key: 'wok', name: '铁锅', icon: '🍳', max: 4,
      tier: ['铁锅', '开锅铁锅', '厚底铁锅', '熟铁大锅'],
      price: [0, 2000, 9000, 26000],
      green: [1.0, 1.15, 1.30, 1.45],
      heatRate: [1.0, 1.09, 1.18, 1.27],
      priceMul: [1.0, 1.05, 1.10, 1.15],
      eff: '熟得快 ×1.0→1.27 · 绿区 ×1.0→1.45 · 单价 ×1.0→1.15'
    },
    stall: {
      key: 'stall', name: '折叠摊', icon: '⛱️', max: 3,
      tier: ['折叠摊', '大折叠摊', '三折大摊'],
      price: [0, 4500, 16000],
      pack: [1.0, 1.35, 1.70],
      patrolMul: [1.0, 0.90, 0.80],
      eff: '收摊 ×1.0→1.7 · 被查强度 ×1.0→0.8'
    },
    /* 摊位装修：2026-11-30 新增的中长期去处，四个档位共 126 万，
       让“升级全买满”从第 5 天推到 20 天以后 */
    deco: {
      key: 'deco', name: '摊位装修', icon: '💡', max: 5,
      tier: ['素摊', '灯箱招牌', '灯带 + 桌椅', '不锈钢台面', '网红打卡位'],
      price: [0, 60000, 150000, 350000, 700000],
      traffic: [1.00, 1.06, 1.13, 1.20, 1.28],
      priceMul: [1.00, 1.03, 1.06, 1.10, 1.14],
      patrolMul: [1.00, 0.97, 0.94, 0.90, 0.86],
      eff: '客流 ×1.0→1.28 · 单价 ×1.0→1.14 · 被查强度 ×1.0→0.86'
    }
  };
  var SHOP_PRICE = 150000;   // 原定 30 万：全升级 13.4 万 + 30 万 = 43.4 万，按日进账 6.5k 要 67 天，太长。
                              // 15 万 + 13.4 万 ≈ 28.4 万，约 25~30 天开上自己的店，节奏落在休闲 H5 的合理区间

  /* ---------------------------------------------------------------- 状态 */
  var S = {
    money: 0, day: 1, rep: 60, bike: 1, wok: 1, stall: 1, deco: 1, shop: 0,
    best: 0, lastCarry: 0, board: [], phase: 'boot', firstRun: true, goal: 0, won: 0,
    ach: {}, dex: {}, dgoalDone: 0, boostNext: 0, regulars: [],
    streak: 0, todayKey: '', adTrafficDay: 0,
    bestNet: 0, playSec: 0, pendingNight: null,
    limUnl: {},               // 限定菜：解锁过的 id → 1（永久）
    bub: 1,       // 画面提示气泡：0 = 干净模式（备菜只剩食材和刀，不显示文字/点/说明）
    seenTip: {}   // 一次性小提示：键=提示 id，值=1。跟存档走，见过就不再弹
  };

  var D = null;   // 当天

  var mods = {
    speed: 1, priceMul: 1, stamina: 100,
    green: 1, pack: 1, patrolMul: 1,
    traffic: 1, rent: 0, place: null, stamCost: 1, cook: 1
  };

  /* 每晚随机事件（openspec/changes/content-depth/specs/night-events）
     mods 只写事件真正影响的字段，不碰升级价、房租、存档其他字段 */
  var EVENTS = [
    { id: 'scallion', name: '隔壁摊送葱', icon: '🌿', desc: '绿区 +8%', mods: { green: 0.08 } },
    { id: 'blackout', name: '线路检修停电', icon: '🔌', desc: '锅面有 5 秒看不清（手照旧能操作）', mods: { blackout: 1 } },
    { id: 'viral', name: '网红打卡', icon: '📸', desc: '客流 ×2 · 巡查 +40%', mods: { traffic: 2, patrol: 1.4 } },
    { id: 'dayoff', name: '巡检调休', icon: '😴', desc: '巡查 −30% · 客流 −25%', mods: { patrol: 0.7, traffic: 0.75 } },
    { id: 'costly', name: '供货涨价', icon: '📈', desc: '单价 +20% · 熟成 −10%', mods: { price: 0.2, cook: 0.9 } },
    { id: 'snitch', name: '有人举报', icon: '📞', desc: '巡查起步 +30% · 被追上不没收', mods: { patrolStart: 0.3, noFine: 1 } }
  ];
  /* 抽今晚的事件：排除上一次抽到的，避免连着两天同一个。
     有主题周时段只从「本周事件池」里抽，避免两个强修正叠在一起。 */
  var pendingEvent = null;
  function rollEvent() {
    var th = themeFor();
    var ok = function (e) { return e.id !== S.lastEvent && (!th || th.t.events.indexOf(e.id) >= 0); };
    var pool = EVENTS.filter(ok);
    if (!pool.length) pool = EVENTS.filter(function (e) { return e.id !== S.lastEvent; });
    if (!pool.length) pool = EVENTS.slice();
    var e = pool[Math.floor(Math.random() * pool.length)];
    S.lastEvent = e.id;
    return e;
  }

  /* ---------------------------------------------------------------- 主题周
     每 5 天一块，第 1 天（教程夜）不套主题；6 个主题循环，30 天一轮。
     只动四个已验证能生效的旋钮：green 绿区宽窄 / price 单价加算 /
     patrol 巡查倍率 / traffic 客流倍率，外加 dishBias（抽菜权重，只影响概率、
     不禁菜——禁菜会让顾客点你做不到的菜，这个坑菜架那版已经踩过）。
     events 是本周的限定事件池。
     第 2 轮（第 32 天起）每个主题的修正幅度 +10%，给长线一点新鲜感。 */
  var THEMES = [
    { id: 'veg', name: '素菜周', icon: '🌿', short: '便宜菜好卖 · 客流 ×1.3',
      desc: '便宜菜出现率高 · 客流 ×1.3', tip: '单多单价低，靠连续出餐',
      mods: { traffic: 1.3 }, dishBias: { cheap: 3 },
      events: ['scallion', 'viral', 'blackout'] },
    { id: 'wind', name: '大风周', icon: '🌪️', short: '绿区 −20% · 单价 +25%',
      desc: '绿区收窄 20% · 单价 +25%', tip: '压不准就废，压准了赚更多',
      mods: { green: 0.8, price: 0.25 },
      events: ['dayoff', 'scallion', 'costly'] },
    { id: 'check', name: '联查周', icon: '🚨', short: '巡查 +40% · 没收 −40%',
      desc: '巡查更凶 · 被抓没收减半', tip: '别贪最后一单，早点收摊',
      mods: { patrol: 1.4, fine: 0.6 },
      events: ['snitch', 'viral', 'dayoff'] },
    { id: 'fair', name: '庙会周', icon: '🎪', short: '客流 ×1.5 · 单价 −10%',
      desc: '人流翻半 · 单价略低', tip: '取舍：丢单还是糊锅',
      mods: { traffic: 1.5, price: -0.10 },
      events: ['viral', 'blackout', 'scallion'] },
    { id: 'net', name: '网红周', icon: '📸', short: '客流 ×1.8 · 巡查 +40%',
      desc: '抖音爆火 · 巡检也跟着来', tip: '忙得过来才是钱',
      mods: { traffic: 1.8, patrol: 1.4 },
      events: ['costly', 'blackout', 'scallion'] },
    { id: 'costly', name: '涨价周', icon: '📈', short: '单价 +15% · 熟成 +11%',
      desc: '供货涨价 · 锅更急', tip: '火候判断要更快',
      mods: { price: 0.15, cook: 0.9 },
      events: ['costly', 'blackout', 'snitch'] }
  ];
  var THEME_LEN = 5;
  var THEME_CYCLE = THEME_LEN * THEMES.length;      // 30 天
  /* 当前是哪个主题：返回 { t, left(本周还剩几晚), round(从 0 起) }；教程夜返回 null */
  function themeFor(day) {
    var d = day || (S && S.day) || 1;
    if (d < 2) return null;
    var n = d - 2;
    return { t: THEMES[Math.floor(n / THEME_LEN) % THEMES.length], left: THEME_LEN - (n % THEME_LEN), round: Math.floor(n / THEME_CYCLE) };
  }
  /* 把主题修正算成实际数字：第 2 轮起幅度 ×1.1 */
  function themeMods(t, round) {
    var k = round ? 1.1 : 1, o = {}, m = t.mods || {};
    if (m.green) o.green = 1 + (m.green - 1) * k;          // 0.8 → 0.78
    if (m.traffic) o.traffic = 1 + (m.traffic - 1) * k;    // 1.3 → 1.33
    if (m.price) o.price = m.price * k;                    // 加算
    if (m.patrol) o.patrol = 1 + (m.patrol - 1) * k;       // 1.4 → 1.44
    if (m.cook) o.cook = 1 + (m.cook - 1) * k;             // 0.9 → 0.89
    if (m.fine) o.fine = 1 + (m.fine - 1) * k;             // 0.6 → 0.56
    return o;
  }
  /* 选地点页先抽好并展示；startDay 消费它，所以来回进出不会重抽 */
  function previewEvent() {
    if (!pendingEvent) pendingEvent = rollEvent();
    return pendingEvent;
  }

  /* 目标阶梯：达成一段就有一次结局 + 二周目（巡检更凶） */
  var GOALS = [
    { t: 1000000, title: '百万富翁', sub: '一口铁锅，一百万。' },
    { t: 5000000, title: '夜市传奇', sub: '整条街都知道你的名号。' },
    { t: 20000000, title: '夜市之王', sub: '没人挡得住你的锅气。' }
  ];
  /* 每日目标：开局抽一个，做到就有现金奖励（给「今晚干多久」一个理由） */
  // 每日目标：need 是「第 8 天以后」的量，早期按天数缩小（见 scaleGoal）。
  // 原来一律用满级量（出餐 22 单 / 神级 8 次），新手前两天每天必然失败 ——
  // 而现在第 1 晚是教程夜，收完第一单就吹哨收摊，玩的量很小。
  var DG = [
    { id: 'serve', need: 22, pay: 1200, pick: function (D) { return D.served; },
      txtf: function (n) { return '出餐 ' + n + ' 单'; } },
    { id: 'perfect', need: 8, pay: 1600, pick: function (D) { return D.perfect; },
      txtf: function (n) { return '神级 ' + n + ' 次'; } },
    { id: 'combo', need: 6, pay: 1800, pick: function (D) { return D.bestCombo; },
      txtf: function (n) { return '连击打到 ×' + n; } },
    { id: 'clean', need: 1, thr: 3000, pay: 2500,
      pick: function (D) { return (D.caught ? 0 : 1) && D.takings >= (D.dgoal ? D.dgoal.thr : 3000) ? 1 : 0; },
      txtf: function (n, thr) { return '一晚不被抓（带回 ≥ ' + Math.round(thr) + '）'; } },
    { id: 'cash', need: 8000, pay: 2200, pick: function (D) { return Math.round(D.takings); },
      txtf: function (n) { return '流水冲到 ¥' + n; } }
  ];
  // 目标缩水：第 1 晚（含教程）只要求 half，第 8 天回到满额
  function scaleGoal(g, day) {
    var f = Math.max(0.42, Math.min(1, 0.42 + 0.083 * (day - 1)));
    var need = g.need;
    var thr = g.thr;
    if (g.id !== 'clean') need = Math.max(2, Math.round(g.need * f));
    if (thr != null) thr = Math.max(1200, Math.round(thr * Math.max(0.5, f)));
    return { id: g.id, need: need, thr: thr, pay: g.pay, pick: g.pick, txt: g.txtf(need, thr) };
  }
  function rollGoal(place) {
    // 晚市越凶越给「练手感」的目标，宽松场给「冲量」的目标
    var pool = DG.slice();
    if (place && place.patrol <= 0) pool = pool.filter(function (g) { return g.id !== 'clean'; });
    return scaleGoal(pool[Math.floor(Math.random() * pool.length)], S.day);
  }
  var daily = null;
  function rollDaily() { daily = rollGoal(null); S.daily = daily; return daily; }

  /* 成就：跨天的长线目标，达成弹提示 + 发钱 */
  var ACH = [
    { id: 'first', name: '开张大吉', desc: '第一次收摊回家', pay: 500, ok: function () { return (S.board || []).length >= 1 || S.day >= 2; } },
    { id: 'combo10', name: '连击狂人', desc: '单日最高连击 ×10', pay: 3000, ok: function (D) { return D && D.bestCombo >= 10; } },
    { id: 'master', name: '锅气大师', desc: '单日神级出餐 25 次', pay: 5000, ok: function (D) { return D && D.perfect >= 25; } },
    { id: 'clean5', name: '零事故', desc: '连续 5 天没被巡检抓到', pay: 6000, ok: function () { return (S.cleanDays || 0) >= 5; } },
    { id: 'rich', name: '小富即安', desc: '家底过 10 万', pay: 0, ok: function () { return S.money >= 100000; } },
    { id: 'shop', name: '有店面了', desc: '盘下一间自己的店', pay: 0, ok: function () { return !!S.shop; } },
    { id: 'squid', name: '鱿鱼杀手', desc: '铁板鱿鱼出餐 100 份', pay: 4000, ok: function () { var x = dexOf('squid', false); return !!x && x.n >= 100; } },
    // 图鉴全神级：12 道常驻菜都做过 100 分 → 一次性大额（也是中长期钱的去处前的“回血”）
    // 限定菜不参与：它得看广告解锁，拿它当成就条件等于把成就变成广告任务
    { id: 'dexall', name: '百味封神', desc: '12 道菜全部做到神级', pay: 80000, ok: function () {
      for (var i = 0; i < DISHES.length; i++) {
        if (DISHES[i].limited) continue;
        var x = dexOf(DISHES[i].id, false);
        if (!x || x.best < CFG.perfect) return false;
      }
      return true;
    } }
  ];
  function checkAch() {
    var got = [];
    ACH.forEach(function (a) {
      if (S.ach[a.id]) return;
      var ok = false;
      try { ok = !!a.ok(D); } catch (e) { ok = false; }
      if (!ok) return;
      S.ach[a.id] = 1;
      if (a.pay) { S.money += a.pay; }
      got.push(a);
    });
    return got;
  }
  function goalInfo() { return GOALS[Math.min(S.goal, GOALS.length - 1)]; }
  function goalTarget() { return GOALS[Math.min(S.goal, GOALS.length - 1)].t; }

  /* ---------------------------------------------------------------- 存档 */
  // 只负责「把一份存档对象套到 S 上」——本地读档和云端拉档共用同一条路径
  function applySave(o) {
    try {
      if (!o || typeof o !== 'object') return;
      S.money = +o.money || 0;
      S.cityDay = +o.cityDay || 0; S.cityBoughtDay = +o.cityBoughtDay || 0;
      S.fx = o.fx || defaultFx();
      S.bub = o.bub === 0 ? 0 : 1;
      S.day = +o.day || 1;
      S.rep = o.rep == null || !isFinite(+o.rep) ? 60 : Math.max(0, Math.min(100, +o.rep));
      S.bike = Math.min(7, Math.max(1, +o.bike || 1));
      S.wok = Math.min(4, Math.max(1, +o.wok || 1));
      S.stall = Math.min(3, Math.max(1, +o.stall || 1));
      S.deco = Math.min(5, Math.max(1, +o.deco || 1));
      S.shop = o.shop ? 1 : 0;
      S.best = +o.best || 0;
      S.bestNet = +o.bestNet || 0;
      S.playSec = Math.max(0, +o.playtime || +o.playSec || 0);
      S.adTrafficDay = +o.adTrafficDay || 0;
      /* 未收摊就直接退出（刷新 / WebView 被回收）：先记下这一晚，boot 里补结算 */
      S.pendingNight = (o.night && typeof o.night === 'object' && (o.night.takings > 0 || o.night.served > 0)) ? o.night : null;
      S.lastCarry = +o.lastCarry || 0;
      S.board = Array.isArray(o.board) ? o.board.slice(0, 10) : [];
      S.goal = Math.min(GOALS.length, Math.max(0, +o.goal || 0));
      S.won = +o.won || 0;
      S.ach = (o.ach && typeof o.ach === 'object') ? o.ach : {};
      S.dex = (o.dex && typeof o.dex === 'object') ? o.dex : {};
      for (var dk in S.dex) {          // 老存档迁移：数字条目 → { n, best }
        if (typeof S.dex[dk] === 'number') S.dex[dk] = { n: S.dex[dk] || 0, best: 0 };
      }
      S.cleanDays = +o.cleanDays || 0;
      S.codes = (o.codes && typeof o.codes === 'object') ? o.codes : {};
      S.dgoalDone = +o.dgoalDone || 0;
      S.boostNext = 0;
      S.cityBuff = (o.cityBuff && o.cityBuff.buff) ? o.cityBuff : null;
      S.regulars = Array.isArray(o.regulars) ? o.regulars.slice(0, 3) : [];
      S.lastEvent = o.lastEvent || '';
      S.streak = Math.max(0, +o.streak || 0);
      S.todayKey = typeof o.todayKey === 'string' ? o.todayKey : '';
      S.tutDone = !!o.tutDone;
      S.seenTip = (o.seenTip && typeof o.seenTip === 'object') ? o.seenTip : {};
      /* 限定菜：现在是「解锁过就永久」。旧存档里只有一晚的 limOpen/limDay，
         干脆也升成永久（那时候是每晚轮换，升级后白送一道，不伤体验） */
      S.limUnl = (o.limUnl && typeof o.limUnl === 'object') ? o.limUnl : {};
      if (typeof o.limOpen === 'string' && o.limOpen) S.limUnl[o.limOpen] = 1;
      S.firstRun = false;
    } catch (e) { /* 坏档就当新档 */ }
  }

  function load() {
    /* 主键坏（写到一半断电 / 存储被部分清理）也要能退回备份键：
       旧版只要主键“存在但解析失败”就直接当新档，备份等于白写。 */
    var ls = global.localStorage;
    var tryOne = function (key, isBak) {
      var raw = null;
      try { raw = ls && ls.getItem(key); } catch (e) { return false; }
      if (!raw) return false;
      try {
        var o = JSON.parse(raw);
        if (!isBak && !o.t) return false;      // 没时间戳 = 不是我们写的档，继续试备份
        applySave(o);
        SAVE_HEALTH.bytes = raw.length;
        SAVE_HEALTH.lastOk = +o.t || Date.now();   // “上次存档”要显示档里的时间
        if (isBak) { SAVE_HEALTH.bak = 1; SAVE_HEALTH.err = 'recovered-from-bak'; }
        return true;
      } catch (e) { return false; }
    };
    if (tryOne(SAVE_KEY, false)) return;
    tryOne(SAVE_KEY + '_bak', true);
  }

  /* 连签：按真实日期算，断了从 1 重开。奖励不改核心节奏，只是给「明天再来」一个理由 */
  function dateKey(off) {
    var d = new Date();
    if (off) d.setDate(d.getDate() + off);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  /* 本周一 0 点作为周起点，本地周榜按这个分组 */
  function weekKey() {
    var d = new Date();
    var one = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    one.setDate(one.getDate() - ((one.getDay() + 6) % 7));
    return one.getFullYear() + '-' + (one.getMonth() + 1) + '-' + one.getDate();
  }

  function checkDaily() {
    var tk = dateKey(0);
    if (S.todayKey === tk) return null;
    var firstEver = !S.todayKey && !(S.money > 0) && (S.day || 1) === 1;
    S.streak = (S.todayKey === dateKey(-1)) ? Math.min(7, (S.streak || 0) + 1) : 1;
    S.todayKey = tk;
    if (firstEver) { save(); return null; }
    var PAY = [0, 150, 220, 300, 400, 520, 660, 900];
    var pay = PAY[Math.min(7, S.streak)] || 150;
    S.money += pay;
    save(CLOUD);
    return { day: S.streak, pay: pay };
  }

  /* 云存档：本地先起，云端只覆盖「更新的那份」；任何失败都不阻塞开局 */
  var _cloudTried = false;
  /* done(merged, why)：why = 'merged' | 'stale'（本地更新）| 'empty'（云端无档）| 'fail'（拉取失败/无云）
     调用方只有在 why !== 'fail' 时才能补推：拉取失败时本地可能是重装后的空档，
     此时推送会拿空档覆盖云端进度，宁可不推。 */
  function cloudBoot(done) {
    if (_cloudTried) { if (done) done(false, 'fail'); return; }
    _cloudTried = true;
    if (!global.Cloud || !Cloud.available || !Cloud.available()) { if (done) done(false, 'fail'); return; }
    Cloud.pull().then(function (remote) {
      if (remote && remote.__fail) { if (done) done(false, 'fail'); return; }   // 拉取失败：不当作“云端无档”
      if (!remote || !isFinite(+remote.t)) { if (done) done(false, 'empty'); return; }
      var localT = 0;
      try {
        var raw = global.localStorage && localStorage.getItem(SAVE_KEY);
        if (raw) localT = +JSON.parse(raw).t || 0;
      } catch (e) {}
      if (+remote.t <= localT) { if (done) done(false, 'stale'); return; }
      applySave(remote);
      save();                                   // 回写本地，下次启动就是同一份
      try { if (UI && UI.afterCloudMerge) UI.afterCloudMerge(); } catch (e) {}
      if (done) done(true, 'merged');
    })['catch'](function () { if (done) done(false, 'fail'); });
  }

  /* 动效三档：full 全开 / lite 轻（只留必要的） / off 关（零可选动效） */
  function defaultFx() {
    try {
      if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'lite';
    } catch (e) {}
    return 'full';
  }

  /* 震动：能力检测 + 用户设置 + 异常兜底。
     不支持就静默省略——音效/飘字/震动三选一不能同时缺，剩下的要靠画面读得懂。 */
  function haptic(ms) {
    if (!ms || S.fx === 'off') return false;
    try {
      if (!global.navigator || typeof navigator.vibrate !== 'function') return false;
      return navigator.vibrate(ms) !== false;
    } catch (e) { return false; }
  }

  /* 存盘时拍一张「这一晚」的快照：手机 WebView 被回收 / 误刷新时，
     之前是整晚白干（进的钱、出的餐全没了），还能靠刷新躲掉巡查罚款。 */
  function nightSnap() {
    try {
      if (!D || !D.place) return null;
      var ph = S.phase;
      if (ph !== 'serve' && ph !== 'setup' && ph !== 'alert' && ph !== 'chase') return null;
      return {
        phase: ph, day: S.day, place: D.place.name || '夜市',
        takings: Math.round(D.takings || 0), rent: Math.round(D.rent || 0),
        served: D.served || 0, perfect: D.perfect || 0, bestCombo: D.bestCombo || 0,
        fineRate: D.fineRate || CFG.fineRate, noFine: !!D.noFine
      };
    } catch (e) { return null; }
  }

  /* save(CLOUD) 才推云；不带参数 = 只落本地。
     云推送的 60s 节流是平台硬限制（超了 400001），所以只给关键节点用，
     战术动作（换动效、记提示、看广告…）一律只写本地，不占云端配额。 */
  function save(opts) {
    var obj = null;
    var json = null;
    try {
      obj = {
        money: Math.round(S.money), day: S.day, rep: Math.round(S.rep),
        bike: S.bike, wok: S.wok, stall: S.stall, deco: S.deco || 1, shop: S.shop,
        best: Math.round(S.best), lastCarry: Math.round(S.lastCarry || 0), board: S.board, goal: S.goal, won: S.won,
        bestNet: Math.round(S.bestNet || 0), adTrafficDay: S.adTrafficDay || 0, night: nightSnap(),
        codes: S.codes || {},
        ach: S.ach, dex: S.dex, cleanDays: S.cleanDays || 0, dgoalDone: S.dgoalDone || 0, cityBuff: S.cityBuff || null,
        cityDay: S.cityDay || 0, cityBoughtDay: S.cityBoughtDay || 0, fx: S.fx || 'full', bub: S.bub === 0 ? 0 : 1, tutDone: !!S.tutDone,
        regulars: S.regulars || [], lastEvent: S.lastEvent || '',
        streak: S.streak || 0, todayKey: S.todayKey || '',
        seenTip: S.seenTip || {},
        limUnl: S.limUnl || {},
        t: Date.now(), playtime: Math.round((S.playSec || 0))
      };
      json = JSON.stringify(obj);
      /* 体积：存档是固定字段对象，正常 0.6KB 左右；兑换记录按实际发过的码数量增长（几十个码也就几 KB），不做裁剪。
         只保留一个极端的保险：真超过 32KB（几乎不可能）才丢弃已看过的提示记录，绝不动兑换记录。 */
      if (json.length > 32768) {
        try { obj.seenTip = {}; json = JSON.stringify(obj); } catch (e6) {}
      }
      localStorage.setItem(SAVE_KEY, json);
      SAVE_HEALTH.lastOk = Date.now(); SAVE_HEALTH.bytes = json.length; SAVE_HEALTH.err = '';
      /* 备份键双写：任何一坑坏了另一半还能救 */
      try { localStorage.setItem(SAVE_KEY + '_bak', json); } catch (e2) {}
      /* 历史峰值（独立键）：用来发现“进度回退”——存档被清/被旧档盖回去时不会默默变新开局 */
      try {
        var h = JSON.parse(localStorage.getItem('yanshi_hist') || '{}') || {};
        h.maxDay = Math.max(+h.maxDay || 0, S.day || 1);
        h.maxMoney = Math.max(+h.maxMoney || 0, Math.round(S.money || 0));
        h.n = (+h.n || 0) + 1;
        localStorage.setItem('yanshi_hist', JSON.stringify(h));
      } catch (e3) {}
    } catch (e) {
      /* 写不进去（无痕/配额满/容器禁存储）必须留痕，否则玩家“存档没了”我们无感 */
      SAVE_HEALTH.err = (e && (e.name || 'Error')) + ':' + (e && e.message ? String(e.message).slice(0, 60) : 'write');
    }
    if (obj && opts && opts.cloud && global.Cloud && Cloud.push) {
      try { Cloud.push(obj, !!opts.force); } catch (e) {}
    }
    return obj;
  }

  /** 手动同步：绕过节流，直接把当前进度推到云端（设置页按钮用） */
  function cloudSyncNow() {
    if (!global.Cloud || !Cloud.available || !Cloud.available()) {
      return Promise.resolve({ ok: false, why: 'unavailable' });
    }
    var obj = null;
    try { obj = save({ cloud: true, force: true }); } catch (e) {}
    if (obj && global.Cloud.stat) { /* 推送结果在面板上看 */ }
    return Promise.resolve({ ok: true });
  }

  /* 兑换码：真伪判定在 ui.js（它算哈希），这里只负责「落账 + 防重用」。
     hash 是归一化码的 sha256（或老 webview 的 fnv 兜底）；
     已用记录进存档 → 跟着云存档走，换机也拉得回来。 */
  function redeem(hash) {
    if (!hash) return { ok: false, why: 'empty' };
    S.codes = S.codes || {};
    if (S.codes[hash]) return { ok: false, why: 'used' };
    var gift = Math.max(0, +((global.CODES && global.CODES.gift) || 50000));
    S.codes[hash] = Date.now();
    S.money += gift;
    save(CLOUD);
    return { ok: true, gift: gift };
  }

  function reset() {
    /* 主动清档：历史峰值也要清，否则下次开局会误报“进度回退” */
    try { global.localStorage && localStorage.removeItem('yanshi_hist'); } catch (e0) {}
    S.money = 0; S.day = 1; S.rep = 60; S.bike = 1; S.wok = 1; S.stall = 1; S.deco = 1;
    S.shop = 0; S.best = 0; S.board = []; S.firstRun = true; S.goal = 0; S.won = 0;
    S.ach = {}; S.dex = {}; S.cleanDays = 0; S.dgoalDone = 0; S.boostNext = 0;
    S.limUnl = {};
    S.regulars = []; S.lastEvent = '';
    S.seenTip = {};
    S.cityBuff = null;
    // 清档必须把教学保护、上局战绩、逛街名额一起清，否则新档没有新手保护
    S.tutDone = false; S.lastCarry = 0; S.cityDay = 0; S.cityBoughtDay = 0;
    S.firstRun = true; S.lastResult = null; D = null; lastResult = null;
    save(CLOUD);
    if (World.applyUpgrades) World.applyUpgrades(S);
  }

  /* ---------------------------------------------------------------- 系数 */
  function applyMods(place, tour) {
    var b = UP.bike, w = UP.wok, st = UP.stall, dec = UP.deco;
    var dl = Math.max(1, Math.min(dec.max, S.deco || 1));
    var bl = Math.max(1, Math.min(b.max, S.bike || 1));
    mods.cook = 1; mods.stamCost = 1;   // 事件/店铺增益每天重算，不能跨天连乘
    mods.speed = b.speed[bl - 1];
    mods.stamina = b.stamina[bl - 1];
    mods.priceMul = b.priceMul[bl - 1] * w.priceMul[S.wok - 1] * dec.priceMul[dl - 1] * (S.shop ? 1.1 : 1);
    mods.green = w.green[S.wok - 1];
    mods.heat = w.heatRate[S.wok - 1];
    mods.pack = st.pack[S.stall - 1];
    mods.patrolMul = st.patrolMul[S.stall - 1] * dec.patrolMul[dl - 1];
    mods.place = place || STORE;
    mods.traffic = mods.place.traffic * (b.traffic ? b.traffic[bl - 1] : 1) * dec.traffic[dl - 1];
    mods.rent = mods.place.rent;
  }

  function repMul() { return 0.85 + Math.min(100, Math.max(0, S.rep)) / 100 * 0.35; }

  /* 连击倍率：8 连 ×1.3、16 连 ×1.6，叠在基础线性收益上（纯函数，方便测） */
  function comboMult(c) {
    var n = Math.max(0, c | 0);
    var base = 1 + Math.min(n, CFG.comboCap) * 0.08;
    var tier = n >= 16 ? 1.6 : (n >= 8 ? 1.3 : 1.0);
    return Math.round(base * tier * 100) / 100;
  }

  function money(n) { return Math.round(n); }

  /* ---------------------------------------------------------------- 当天开始 */
  function startDay(placeId, tour) {
    if (global.World && World.setPanDirty) World.setPanDirty(0);
    var place = S.shop ? STORE : (PLACES.filter(function (p) { return p.id === placeId; })[0] || PLACES[0]);
    applyMods(place, tour);
    if (S.shop) mods.traffic = STORE.traffic;

    var wind = 0.88 + Math.random() * 0.32;
    // 每晚随机事件：收益与代价在选地点页就摆明，不做隐藏惩罚
    var ev = pendingEvent || rollEvent();
    pendingEvent = null;
    var em = ev.mods || {};
    if (em.green) mods.green *= (1 + em.green);
    if (em.traffic) mods.traffic *= em.traffic;
    if (em.price) mods.priceMul *= (1 + em.price);
    if (em.patrol) mods.patrolMul *= em.patrol;
    if (em.cook) mods.cook = (mods.cook || 1) * em.cook;
    /* 主题周：叠加在事件之上。事件池已经限定在本周范围内，所以不会出现
       「联查周 + 网红打卡」这种双雷叠在一起的场面。 */
    var th = themeFor();
    var tm = th ? themeMods(th.t, th.round) : {};
    if (tm.green) mods.green *= tm.green;
    if (tm.traffic) mods.traffic *= tm.traffic;
    if (tm.price) mods.priceMul *= (1 + tm.price);
    if (tm.patrol) mods.patrolMul *= tm.patrol;
    if (tm.cook) mods.cook = (mods.cook || 1) * tm.cook;
    S.lastEvent = ev.id || S.lastEvent || '';
    // 昨晚进城逛街买的增益，今晚开工生效
    D_CITY_NOTE = null;
    if (!tour && S.cityBuff && S.cityBuff.buff) {
      var cb = S.cityBuff.buff;
      if (cb.zone) mods.green *= (1 + cb.zone);
      if (cb.speed) mods.speed *= (1 + cb.speed);
      if (cb.price) mods.priceMul *= (1 + cb.price);
      if (cb.traffic) mods.traffic *= (1 + cb.traffic);
      if (cb.stamCost) mods.stamCost = (mods.stamCost || 1) * (1 - cb.stamCost);
      if (cb.rep) S.rep = Math.min(100, (S.rep || 60) + cb.rep);
      D_CITY_NOTE = { name: S.cityBuff.name, tx: S.cityBuff.tx, buff: cb };
      S.cityBuff = null;
      save();
    }
    D = {
      place: place,
      event: ev,
      theme: th ? th.t : null, themeLeft: th ? th.left : 0,
      wind: wind,
      windText: ev.name + ' · ' + (wind < 0.96 ? '宽松' : wind > 1.1 ? '很凶' : '一般'),
      stamina: mods.stamina, staminaMax: mods.stamina,
      patrol: 0,
      takings: 0, served: 0, perfect: 0, combo: 0, bestCombo: 0, burned: 0, lost: 0,
      rushAt: 26 + Math.random() * 34, rushT: 0, rushDone: 0,
      queue: [],
      panDirty: 0, litter: 0, season: null, seasonCd: 0, dish: null, doneness: 0, burned01: 0, heat: HEAT.mid,
      tossHits: 0, tossTotal: 0, readySince: 0,
      beat: 0,
      spawnT: 2.2,
      rideDist: 0, speed: 0, lane: 0, steer: 0, holdRide: false,
      stayT: 0, betStep: 0, fineRate: CFG.fineRate * (tm.fine || 1),
      road: [], hitT: 0, pads: 0, boosts: 0, dodge: 0,
      dgoal: null, dgoalHit: false, dgoalPay: 0, achGot: [],
      packProg: 0, packHeld: false, alertT: CFG.alertSecs,
      chaserGap: CFG.chaseGap0, chasing: false, sprint: false, carryDist: 0,
      chaseT: 0, alley: null,
      caught: false, escaped: false, fine: 0, rent: mods.rent,
      adDoubled: false, lastPlate: null,
      limit: place.limit || 0, shopT: place.limit || 0,
      rivals: makeRivals(place, S.day), rankBonus: 0, rivalRank: 0
    };
    if (D_CITY_NOTE && D_CITY_NOTE.buff.stamMax) {
      D.staminaMax += D_CITY_NOTE.buff.stamMax;
      D.stamina += D_CITY_NOTE.buff.stamMax;
    }
    D.cityNote = D_CITY_NOTE;
    // 事件：巡查起步更高 / 停电时刻排进当晚
    if (em.patrolStart) D.patrol = Math.min(99, 100 * em.patrolStart);
    if (em.blackout) { D.blackoutAt = 14 + Math.random() * 30; D.nightT = 0; D.blackoutEnd = 0; }
    D.noFine = !!em.noFine;
    D.stamina -= place.cost * (mods.stamCost || 1);   // 澡堂泡过就省力
    // 今日目标：沿用当天开始时定的那个；没巡检的地方不排「不被抓」
    // 第 1 晚是教程夜：教程在收完第一单的钱后就吹哨把你赶去学收摊（不再先磨满 8 单），
    // 所以目标定成“出餐 1 单”，让新手在被追的那一刻正好听到“今日目标达成”，
    // 而不是每天都开一个注定失败的坑
    var dg;
    var tutNight = !S.tutDone && (S.day || 1) <= 1;   // 和 tutSafe()/maybeTutorial() 同一个门槛
    if (tutNight) dg = scaleGoal(DG[0], 1);
    else dg = daily || rollDaily();
    if (tutNight) dg.need = 1, dg.txt = DG[0].txtf(1);
    if (place.patrol <= 0 && dg.id === 'clean') dg = rollDaily();
    D.dgoal = dg;
    // 路上的障碍 / 加速带：从 12m 开始铺，留给玩家反应距离
    var n = 0, z = 12;
    while (z < CFG.rideLen - 4) {
      var kind = 'pad';   // 只是去摆摊，路上不摆障碍物
      D.road.push({ d: z, lane: Math.floor(Math.random() * 3) - 1, kind: kind, ok: false });
      z += 4.4 + Math.random() * 3.2;
      n++;
    }
    World.setRideProps(D.road);
    if (S.boostNext) { S.boostNext = 0; D.boostMul = 1.15; } else D.boostMul = 1;
    try { SFX.sfx('bell'); SFX.setPhase('ride'); } catch (e) {}
    return D;
  }

  /* ---------------------------------------------------------------- 炒菜 */
  function frontCustomer() { return D && D.queue[0] || null; }

  /* ---------------------------------------------------------------- 备菜（选料 → 切菜）
     原来的循环是「点一下菜卡片 = 下锅」，一道菜三秒就做完了，一天卖八单也不换手。
     现在下锅前多两步：
       ① 选料：从六格里挑出这单的主料（选错只浪费时间，不扣钱）
       ② 切菜：砧板指针来回走，切三刀，踩进绿区算一刀利落
     刀工只影响下锅的起点熟度与绿区宽度，不会让这单做不成——
     新手不至于在还没见过锅之前就被刀工卡死。
     教程夜（第 1 天、教程未走完）跳过这两步：那晚要教的链路是
     「看单 → 下锅 → 撒辣 → 颠锅 → 出锅」，中间插一步会把高亮指乱。 */

  /* 主料表：键 = 菜 id，值 = 这个名字在玩家脑子里的原料叫法 */
  var MATS = {
    rice: { name: '隔夜米', c1: '#e8dfc8', c2: '#c9bda0' },
    coldnoodle: { name: '冷面皮', c1: '#e8c887', c2: '#c9a166', tap: ['磕蛋摊面', '刷酱卷起'] },
    noodle: { name: '河粉', c1: '#f0e6d2', c2: '#cdbfa2', tap: ['切段'] },
    chowmein: { name: '炒面坯', c1: '#e0bd7c', c2: '#bd955c', tap: ['过水', '沥水'] },
    stinky: { name: '臭豆腐坯', c1: '#9c8459', c2: '#77603c', tap: ['切块'] },
    bean: { name: '豆角', c1: '#7ba85a', c2: '#568338', tap: ['切段'] },
    hotsour: { name: '红薯粉', c1: '#d9c6a8', c2: '#b39c7c', tap: ['过水', '沥水'] },
    squid: { name: '鱿鱼', c1: '#e3a0a8', c2: '#bd7079', tap: ['抹膜'] },
    tofu: { name: '嫩豆腐', c1: '#f2ead6', c2: '#d3c8ab', tap: ['切块'] },
    chicken: { name: '鸡腿肉', c1: '#e0a068', c2: '#b97742', tap: ['切丁'] },
    scallop: { name: '扇贝', c1: '#f2e6cf', c2: '#d0bda0', tap: ['开壳'] },
    beef: { name: '牛柳', c1: '#b4553f', c2: '#8a3527', tap: ['切条'] },
    /* 限定菜的主料（必须在这里列上，否则 prepStart 会直接回 false ——
       解锁了却点不动，是“看得出坏了”的那种 bug） */
    crab: { name: '大闸蟹', c1: '#c8402a', c2: '#8f2a18', tap: ['拆件'] },
    corn: { name: '带穗玉米', c1: '#e6c15a', c2: '#b8932a', tap: ['爆米'] },
    oyster: { name: '生蚝', c1: '#cfc3a6', c2: '#8f8371', tap: ['撬壳'] },
    brain: { name: '猪脑花', c1: '#f2d7cf', c2: '#c9a59c', tap: ['撕膜'] }
  };
  var PREP_SLOTS = 6;          /* 食材盘格子数 */
  /* 备菜 v2：切菜不考时机，刀落下去就切开——一刀两半、再一刀四段、再一刀八段，八段封顶。
     段数不是对错题，只是「规格」：合规格评价高，差一档少拿一点，但永远能出餐。 */
  var PREP_MAX_PIECES = 8;
  /* 每道菜的真实做法 → 备菜动作。除了隔夜米（洗洗就下锅）全部走备菜台：
       cut   切开（生料切段/切块/切丁/切条）：一下翻倍 1→2→4→8，规格看段数
       egg   打蛋（烤冷面）：磕蛋 → 打散，两下到位
       rinse 过水（炒面、红薯粉）：干料进盆吸水泡开 → 捞起沥水，两下到位
       peel  收拾（鱿鱼抹膜、扇贝开壳）：一下就到位 */
  var PREP_3D = {
    coldnoodle: 'egg',
    noodle: 'cut', bean: 'cut', stinky: 'cut', tofu: 'cut', chicken: 'cut', beef: 'cut',
    chowmein: 'rinse', hotsour: 'rinse',
    squid: 'peel', scallop: 'peel'
  };
  /* 动作 → 规格与进度上限 */
  var PREP_ACT = {
    cut: { max: 8, label: '段' },
    egg: { max: 2, label: '下' },
    rinse: { max: 2, label: '下' },
    peel: { max: 1, label: '下' },
    lim: { max: 4, label: '步' }
  };

  /* ---- 限定菜的专属备菜：四道菜四种手感，不再只是“切几段”换个皮（用户：不然很无趣）
       order  拆蟹：按顺序掰钳 → 掀壳 → 挑黄，点错部位算“掰坏”
       rapid  爆玉米：连点，手一停火就断（肉眼看粒一颗颗爆开）
       hold   撬生蚝：按住蓄力，松早了壳没开
       swipe  撕脑花膜：左右划开，一下一道口子 */
  var LIM_PREP = {
    crab: {
      g: 'order', max: 4, sfx: 'chop', ttl: '拆蟹', pad: '🦀',
      steps: ['掰左钳', '掰右钳', '掀背壳', '挑蟹黄'],
      ok: '拆得干净 · 肉整块', ng: '掰坏了 · 壳碎进肉里'
    },
    corn: {
      g: 'rapid', max: 8, sfx: 'crack', ttl: '爆玉米', pad: '🌽', gap: 520,
      steps: [], ok: '全爆开 · 一颗没糊', ng: '火断了 · 夹生的多'
    },
    oyster: {
      g: 'hold', max: 3, sfx: 'wipe', ttl: '撬生蚝', pad: '🦪', ms: 700,
      steps: [], ok: '三只壳都开了', ng: '壳撬碎了 · 带壳渣'
    },
    brain: {
      g: 'swipe', max: 3, sfx: 'wipe', ttl: '撕脑花膜', pad: '🧠', px: 46,
      steps: [], ok: '膜去净了 · 一点不腥', ng: '膜撕破了 · 腥'
    },
    /* 常驻菜专属手势：复用 order/rapid/hold/swipe 四套触控，3D 模型仍走各自 PREP_3D */
    noodle: {
      g: 'swipe', max: 2, sfx: 'wipe', ttl: '划散河粉', pad: '🍜', px: 40,
      stepMsg: '划散一层', ok: '根根分明 · 不粘锅', ng: '还有点坨 · 容易粘'
    },
    chowmein: {
      g: 'rapid', max: 4, sfx: 'soak', ttl: '抖散炒面', pad: '🍝', gap: 680,
      steps: [], ok: '面坯松散 · 好入味', ng: '抖慢了 · 面有点坨'
    },
    stinky: {
      g: 'rapid', max: 4, sfx: 'chop', ttl: '戳孔切块', pad: '🟫', gap: 680,
      steps: [], ok: '孔戳透了 · 一炸就酥', ng: '孔没戳匀 · 汁吸不够'
    },
    squid: {
      g: 'swipe', max: 2, sfx: 'wipe', ttl: '撕膜打花', pad: '🦑', px: 42,
      stepMsg: '撕净打花', ok: '黑膜去净 · 花刀脆嫩', ng: '膜没撕净 · 口感偏韧'
    },
    chicken: {
      g: 'order', max: 2, sfx: 'chop', ttl: '拍松切丁', pad: '🍗',
      steps: ['拍松鸡肉', '斩成鸡丁'],
      ok: '拍松斩匀 · 炸得透', ng: '没按顺序 · 肉块不匀'
    },
    scallop: {
      g: 'hold', max: 1, sfx: 'wipe', ttl: '撬开贝壳', pad: '🦪', ms: 520,
      steps: [], ok: '贝壳撬开 · 肉质饱满', ng: '壳没撬稳 · 留了碎渣'
    }
  };
  function limPrep(dish) { return dish ? (LIM_PREP[dish.id] || null) : null; }
  function prepAct(dish) { return dish ? (dish.limited ? 'lim' : (PREP_3D[dish.id] || null)) : null; }
  function actSpec(act, dish) {
    var lp = limPrep(dish);
    if (lp) return lp.max;
    if (act === 'cut') return dishSpec(dish);
    return PREP_ACT[act] ? PREP_ACT[act].max : 1;
  }
  var PIECE_KNOB = {
    1: { doneness: 0, win: 1.00 },
    2: { doneness: 2, win: 1.00 },
    4: { doneness: 4, win: 0.96 },
    8: { doneness: 6, win: 0.92 }
  };
  function dishSpec(dish) { return (dish && dish.spec) || 4; }

  function prepOn() { return !tutSafe(); }
  function prepReady(dish) { return !!prepAct(dish); }

  /* 本题给当前下单顾客挑的菜；没有顾客就用玩家点的那道 */
  function prepTargetIdx(idx) { return idx; }

  function prepStart(idx) {
    if (!D || S.phase !== 'serve') return false;
    var dish = DISHES[idx];
    if (!dish || !MATS[dish.id]) return false;
    if (D.dish) {
      UI.float(D.burned01 >= 0.85 ? '糊透了 · 先刷锅倒掉' : '锅里还有菜 · 先出锅', '#ffc07a', 0.5, 0.72);
      return false;
    }
    var others = [];
    for (var k in MATS) if (k !== dish.id) others.push(k);
    for (var i = others.length - 1; i > 0; i--) {          // 洗牌
      var j = (Math.random() * (i + 1)) | 0;
      var tmp = others[i]; others[i] = others[j]; others[j] = tmp;
    }
    var pool = [dish.id].concat(others.slice(0, PREP_SLOTS - 1));
    for (var a = pool.length - 1; a > 0; a--) {
      var b = (Math.random() * (a + 1)) | 0;
      var t2 = pool[a]; pool[a] = pool[b]; pool[b] = t2;
    }
    D.prep = {
      idx: idx, dish: dish, mat: dish.id, pool: pool, act: prepAct(dish),
      step: 'pick', miss: 0, prog: 0, cuts: 0, lastJudge: '', faults: 0, lastAt: 0
    };
    var lp0 = limPrep(dish);
    if (lp0) { D.prep.g = lp0.g; D.prep.max = lp0.max; }
    try { SFX.sfx('click'); } catch (e) {}
    return true;
  }

  /* 点食材：挑对了就直接摆到砧板上（3D 低多边形 + 贴图） */
  function prepPick(k) {
    var P = D && D.prep;
    if (!P || P.step !== 'pick') return false;
    if (k !== P.mat) {
      P.miss++;
      return false;
    }
    P.step = 'work';
    P.cuts = 0; P.prog = 0;
    try { if (global.World) World.prepShow(P.mat, P.act, P.prog); } catch (e) {}
    var MAT = MATS[P.mat];
    UI.float(MAT.name + ' 摆上砧板', '#ffe6bd', 0.5, 0.62);
    try { SFX.sfx('click'); } catch (e) {}
    return true;
  }

  function prepTick(dt) {
    var P = D && D.prep;
    if (!P) return;
    if (!D || S.phase !== 'serve') {
      D.prep = null;
      try { if (global.World) World.prepHide(); } catch (e) {}
    }
  }

  /* 在备菜台上动一下：动作不同，进度的走法不同
       cut: 段数翻倍（1→2→4→8），返回 'spec' / 'near' / 'off' / 'max'
       egg: 0 整蛋 → 1 磕开 → 2 打散（2 = 规格）
       peel: 0 带膜 → 1 处理完（1 = 规格） */
  function prepCut() {
    var P = D && D.prep;
    if (!P || P.step !== 'work') return null;
    var act = P.act || 'cut';
    if (act === 'lim' || limPrep(P.dish)) return 'need'; // 专属手势菜走 prepLimit，不是“点一下切一刀”
    var sp = actSpec(act, P.dish);
    /* 切类：**不受规格限制**，1→2→4→8 一路切到头为止（规格只是评分档，不是闸门）
       ——玩家想切碎就该能切碎，切太碎由 prepFinish 判“切得太碎”扣档 */
    if (act === 'cut') {
      if (P.prog >= PREP_MAX_PIECES) return 'max';
    } else if (P.prog >= sp) {
      return 'max';
    }
    if (act === 'cut') P.prog = Math.min(PREP_MAX_PIECES, Math.max(1, P.prog) * 2);   // 1→2→4→8
    else P.prog += 1;
    P.cuts++;
    var j;
    if (act === 'cut') {
      var d = Math.abs(Math.log2(P.prog / sp));
      j = P.prog === sp ? 'spec' : (d <= 1 ? 'near' : 'off');
      if (P.prog >= PREP_MAX_PIECES) j = P.prog === sp ? 'spec' : 'max';   // 8 段到头
    } else {
      j = P.prog >= sp ? 'spec' : 'near';
    }
    P.lastJudge = j;
    try { if (global.World) World.prepSetCount(P.prog, true); } catch (e) {}
    /* 每个动作自己的声音：切=刀落板、打蛋=磕+撇、过水=泡+沥、抹膜/开壳=唰
       （以前除了切全是通用 click，玩家听不出自己在干嘛） */
    var sn = act === 'cut' ? 'chop'
      : act === 'egg' ? (P.prog <= 1 ? 'crack' : 'whisk')
        : act === 'rinse' ? (P.prog <= 1 ? 'soak' : 'drain')
          : 'wipe';
    try { SFX.sfx(sn); } catch (e) {}
    haptic(8);
    return j;
  }

  /* 限定菜的备菜动作：每一下由 UI 传“做得对不对”进来
       ok=true  → 进度 +1，满格记 'spec'
       ok=false → 记一次失误（顺序错 / 壳没开 / 膜撕破 / 火断了），不扣进度但扣评价 */
  function prepLimit(ok) {
    var P = D && D.prep;
    if (!P || P.step !== 'work') return null;
    var cfg = limPrep(P.dish);
    if (!cfg) return null;
    if (!ok) {
      P.faults = (P.faults || 0) + 1;
      P.lastJudge = 'off';
      try { SFX.sfx('tossMiss'); } catch (e) {}
      try { haptic(10); } catch (e) {}
      try { if (global.World && World.prepNudge) World.prepNudge(); } catch (e) {}
      return 'off';
    }
    if (P.prog >= cfg.max) return 'max';
    if (cfg.g === 'rapid') {
      /* 连点类：间隔太长 = 火断了，照样进一格但记一次失误 */
      var t = Date.now();
      if (P.lastAt && (t - P.lastAt) > cfg.gap) {
        P.faults = (P.faults || 0) + 1;
        try { UI.float('火断了 · 玉米凉了', '#ffc07a', 0.45, 0.44); } catch (e) {}
      }
      P.lastAt = t;
    }
    P.prog++; P.cuts++;
    P.lastJudge = P.prog >= cfg.max ? 'spec' : 'near';
    var visProg = P.prog;
    if (P.act === 'cut') {
      var sp3 = dishSpec(P.dish);
      visProg = P.prog >= cfg.max ? sp3 : Math.min(PREP_MAX_PIECES, Math.max(2, Math.pow(2, P.prog)));
    } else if (P.act === 'rinse') {
      visProg = P.prog >= cfg.max ? 2 : 1;
    } else if (P.act === 'peel') {
      visProg = P.prog >= 1 ? 1 : 0;
    }
    try { if (global.World && World.prepSetCount) World.prepSetCount(visProg, P.act === 'cut'); } catch (e) {}
    try { SFX.sfx(cfg.sfx || 'chop'); } catch (e) {}
    try { haptic(8); } catch (e) {}
    return P.lastJudge;
  }

  /* 下锅：进度换算成起点熟度 + 火候窗口宽窄（规格对上再加一档） */
  function prepFinish() {
    var P = D && D.prep;
    if (!P || P.step !== 'work') return false;
    var act = P.act || 'cut';
    var sp = actSpec(act, P.dish);
    /* 没处理完不许下锅（用户：「如果上一个菜需要切，没切就点下锅，要提示一下」）
       切类至少切一刀（2 段），其它动作至少做一次；规格不够只是扣分档，不是闸门 */
    var lpN = limPrep(P.dish);
    var need = (!lpN && act === 'cut') ? 2 : 1;
    if (Math.max(0, P.prog) < need) {
      try {
        UI.float(lpN ? (lpN.g === 'hold' ? '还没撬开 —— 按住下面的板子'
          : lpN.g === 'swipe' ? '还没处理 —— 在下面左右划'
            : lpN.g === 'rapid' ? '还没到位 —— 连点下面的板子'
              : '还没处理 —— 按顺序点下面的步骤') : act === 'cut' ? '这道菜还没切 —— 点一下砧板'
          : act === 'egg' ? '冷面还没摊蛋 —— 点一下砧板'
            : act === 'rinse' ? '这个得先过水 —— 点一下砧板'
              : '先把膜/壳处理了 —— 点一下砧板', '#ffd479', 0.5, 0.42);
      } catch (e) {}
      try { SFX.sfx('bump'); } catch (e) {}
      try { if (global.World && World.prepNudge) World.prepNudge(); } catch (e) {}
      haptic(14);
      return false;
    }
    var prog = Math.max(0, P.prog), hit = prog >= sp;
    var specMul, txt;
    if (act === 'lim' || lpN) {
      var lpc = limPrep(P.dish) || { max: 4, ok: '收拾好了', ng: '毛糙' };
      var flt = P.faults || 0;
      var full = prog >= lpc.max;
      specMul = full ? (flt === 0 ? 1.10 : 1.02) : 0.94;
      txt = full ? (flt === 0 ? lpc.ok : lpc.ok + ' · 手忙脚乱') : lpc.ng;
      var bonusL = { doneness: full ? (flt === 0 ? 14 : 8) : 3, win: specMul, txt: txt };
      var idxL = P.idx;
      D.prep = null;
      D.prepBonus = bonusL;
      try { if (global.World) World.prepFling(); } catch (e) {}
      return startDish(idxL);
    }
    if (act === 'cut') {
      var kn = PIECE_KNOB[prog] || PIECE_KNOB[1];
      var d = Math.abs(Math.log2(prog / sp));
      specMul = hit ? 1.08 : (d <= 1 ? 0.94 : 0.88);
      txt = hit ? '规格正合 · ' + prog + ' 段'
        : (prog > sp ? '切得太碎 · ' + prog + ' 段' : '切得太大块 · ' + prog + ' 段');
      var bonus = { doneness: kn.doneness, win: specMul * (hit ? 1 : kn.win), txt: txt };
      var idx0 = P.idx;
      D.prep = null;
      D.prepBonus = bonus;
      try { if (global.World) World.prepFling(); } catch (e) {}
      return startDish(idx0);
    }
    /* egg / rinse / peel：进度不够就少拿一档，但永远能下锅 */
    specMul = hit ? 1.08 : (prog === 0 ? 0.90 : 0.96);
    var names = act === 'egg'
      ? ['没摊蛋 · 干面皮', '蛋摊上了 · 还没刷酱', '冷面卷好了 · 焦香']
      : (act === 'rinse'
        ? ['没泡开 · 硬的', '泡开了没沥水 · 水塌塌', '过好水 · 顺滑']
        : ['还没收拾 · 带壳带膜', '收拾干净 · 脆']);
    txt = names[Math.min(names.length - 1, prog)];
    var bonus2 = { doneness: prog * 2, win: specMul, txt: txt };
    var idx = P.idx;
    D.prep = null;
    D.prepBonus = bonus2;
    try { if (global.World) World.prepFling(); } catch (e) {}
    return startDish(idx);
  }

  function prepCancel() {
    var P = D && D.prep;
    if (!P) return false;
    D.prep = null;
    try { if (global.World) World.prepHide(); } catch (e) {}
    return true;
  }

  /* UI 每帧问一次：现在哪步、动作是什么、进度到哪。没有备菜就返回 null */
  function prepState() {
    var P = D && D.prep;
    if (!P) return null;
    var act = P.act || 'cut';
    var lp = limPrep(P.dish);
    return {
      dish: { id: P.dish.id, name: P.dish.name }, mat: P.mat, matName: MATS[P.mat].name,
      pool: P.pool, step: P.step, miss: P.miss, act: act,
      prog: P.prog, spec: actSpec(act, P.dish), max: lp ? lp.max : (PREP_ACT[act] || PREP_ACT.cut).max,
      unit: (PREP_ACT[act] || PREP_ACT.cut).label, cuts: P.cuts,
      tap: MATS[P.mat].tap || '切',
      lastJudge: P.lastJudge,
      limKey: lp ? P.dish.id : '', limG: lp ? lp.g : '', limSteps: lp ? (lp.steps || []) : [],
      limCfg: lp || null, faults: P.faults || 0
    };
  }

  /* 点菜卡片：3D 备菜已就绪的菜先备菜，其余（和教程夜）直接下锅 */
  function tapDish(idx) {
    if (!D) return false;
    if (!prepOn() || !prepReady(DISHES[idx])) return startDish(idx);
    /* 备菜台开着时再点别的菜 = 换这单要做的菜（不重建面板、不报错） */
    if (D.prep) {
      if (D.prep.idx === idx) return true;
      D.prep = null;
      try { if (global.World) World.prepHide(); } catch (e) {}
    }
    return prepStart(idx);
  }

  function startDish(idx) {
    if (!D) return false;
    if (D.dish) {
      // 锅只有一口：拒绝时要说一句，否则玩家只觉得“菜架按钮坏了”
      UI.float(D.burned01 >= 0.85 ? '糊透了 · 先刷锅倒掉' : '锅里还有菜 · 先出锅', '#ffc07a', 0.5, 0.72);
      return false;
    }
    var dish = DISHES[idx];
    if (!dish) return false;
    D.dish = dish;
    /* 摊主配音全关（用户：把店主的声音都给它去掉）：应单不再说话，只留锅气与 UI 反馈 */
    D.doneness = 0; D.burned01 = 0; D.tossHits = 0; D.tossTotal = 0; D.readySince = 0;
    D.rescuePending = 0; D.rescueLeft = 0; D.burnRescued = 0; D.adWaitUsed = 0;
    D.stirCount = 0; D.stirCd = 0;
    // 三类动词：stir 连续颠锅 / flip 定时翻面 / fry 下锅等起锅
    D.verb = dish.verb || 'stir';
    // 铁板/油炸不需要颠锅：把“翻炒到位”直接置满，熟度才会按火候正常涨
    if (D.verb !== 'stir') D.stirCount = CFG.stirNeed;
    D.flipN = 0; D.flipNeed = dish.verb === 'flip' ? (dish.id === 'beef' ? 3 : 2) : 0;
    if (D.verb === 'flip') {
      D.flipOpenAt = nowMs() + 1150; D.flipCloseAt = D.flipOpenAt + 560;
      D.flipCue = 0;                       // 窗口提示交给 servingTick，跟玩法时钟一起走
    }
    if (D.verb === 'fry') {
      D.fryOpenAt = nowMs() + 2400; D.fryCloseAt = D.fryOpenAt + 1150; D.fryDone = 0;
      D.fryCue = 0;
    }
    D.heat = D.heat || HEAT.mid;
    /* 刀工加成：切得准 → 一下锅就已经在熟一点的位置，绿区也更宽 */
    if (D.prepBonus) {
      D.doneness = Math.max(D.doneness, D.prepBonus.doneness || 0);
      D.prepWin = D.prepBonus.win || 1;
      D.prepTxt = D.prepBonus.txt || null;      // 带着这一锅的刀工/备菜评价，出锅时记一笔
      if (D.prepBonus.txt) UI.float(D.prepBonus.txt, D.prepBonus.win > 1.1 ? '#8cf59a' : '#ffe6bd', 0.5, 0.56);
      D.prepBonus = null;
    } else { D.prepWin = 1; D.prepTxt = null; }
    D.season = { scallion: 0, chili: 0, egg: 0 };
    D.seasonLog = [];   // 撒料顺序：点错了能「撤一勺」
    D.seasonCd = 0;
    var col = parseInt(dish.color.slice(1), 16);
    if (World.takeFood) World.takeFood(col);          // 抓菜飞进锅
    // 菜与顾客点的不一致：下锅那一刻就先提醒，别等出锅才发现白做
    var fc = frontCustomer();
    if (fc && fc.dish && fc.dish.id !== dish.id) {
      UI.float('他要的是「' + fc.dish.name + '」', '#ffc07a', 0.5, UI.LANE.order);
      try { UI.shake(0.08); } catch (e) {}
    }
    setTimeout(function () {
      if (!D || !D.dish || D.dish.id !== dish.id) return;
      World.setFood(true, D.doneness, col, dish.id);
    }, 480);
    if (D.panDirty) {
      D.doneness = 6;
      UI.float('锅没刷 · 容易糊', '#ffb066', 0.5, 0.72);
    }
    World.setFire(true);
    UI.heatChanged(D.heat.key);
    UI.float('抓一把 ' + dish.name.replace(/^(铁锅|爆炒|铁板)/, '') + '，下锅', '#ffe6bd', 0.5, 0.7);
    try { SFX.sfx('ignite'); } catch (e) {}
    return true;
  }

  function setHeat(k) {
    if (!D || !HF.HEAT_KEYS[k]) return;
    D.heat = HEAT[k];
    UI.heatChanged(k);
    try { SFX.sfx('click'); } catch (e) {}
  }

  var HF = { HEAT_KEYS: { low: 1, mid: 1, high: 1 } };

  /* 绿区（可切窗口）：三道菜和锅的绿区升级现在真的改宽度了
     — 铁锅炒饭 win 1.30 → 71~97，铁板鱿鱼 win 0.74 → 77~91
     — 挑剔客再乘 0.7；大火可以烧过头，小火到绿区顶就停住 */
  function band() {
    var w = (D && D.dish && D.dish.win ? D.dish.win : 1) * (mods.green || 1) *
            (D && D.prepWin ? D.prepWin : 1) *
            (D && D.queue && D.queue[0] ? (D.queue[0].zoneMul || 1) : 1);
    var half = 10 * w;
    return [Math.max(58, 84 - half), Math.min(99, 84 + half)];
  }

  function judgeWin() {
    // 挑剔客的绿区窄 30%（排在最前面的那位决定这一锅的容错）
    var zc = D && D.queue && D.queue[0] ? (D.queue[0].zoneMul || 1) : 1;
    var half = CFG.judgeHalf * (D ? mods.green : 1) * (D && D.dish ? (D.dish.win || 1) : 1) * zc;
    return [CFG.judgeCenter - half, CFG.judgeCenter + half];
  }

  /* 赌注：在一个摊位上待得越久，客流越高、被查没收越狠 */
  function betStep() { return D ? Math.floor((D.stayT || 0) / CFG.stayStep) : 0; }
  /* 连击的第二种好处：手顺就值钱，就“多叫几个人来”——但**不能是客流**。
     实测过一版“8 连 +15% 客流”：排队上限才 4 人，多来的人直接变成走掉的客人（扣口碑），
     结果 5 天存沟 116K → 50K，越打越穷。连击的奖励必须落在“已经做成的那一单”上。
     改为：小费加成 ×1.00 → ×1.30（8 连起生效，与 comboMult 叠乘）。 */
  function comboTraffic() {
    return 1;
  }
  function comboTip() {
    var c = D ? (D.combo || 0) : 0;
    if (c < 8) return 1;
    return Math.min(1.30, 1 + (c - 7) * 0.03);
  }
  function betTraffic() {
    var bet = 1 + betStep() * CFG.stayTraffic;
    return bet * comboTraffic();
  }
  function currentFine() {
    if (!D) return CFG.fineRate;
    return Math.min(CFG.fineMax, CFG.fineRate + betStep() * CFG.stayFine);
  }

  /* 翻炒：不再判定时机。玩家反复翻炒（或连续快速点击/滑动），
     每一下都把菜翻起来、镬气+1，翻够次数就是「翻匀了」。
     熟度仍由火候决定快慢，翻炒只补偿熟度并给品质分。 */
  function stir(power) {
    if (!D || !D.dish || D.burned01 > 0) return false;
    var now = nowMs();
    if (D.stirCd && now < D.stirCd) return false;
    D.stirCd = now + 95;                       // 防连点刷屏
    power = power || 1;

    /* flip：铁板类。不靠连点，靠“看到一面焦了就翻”。窗口会自己开，
       踩准就翻成功，窗口外点 = 翻早了/翻晚了，熟度反而涨得更快。 */
    if (D.verb === 'flip') {
      if (now >= D.flipOpenAt && now <= D.flipCloseAt) {
        D.flipN = (D.flipN || 0) + 1; D.tossHits++; D.tossTotal++;
        D.doneness = Math.min(D.doneness + 3.4 * (mods.cook || 1), band()[1]);
        World.toss();
        if (D.flipN >= D.flipNeed) {
          D.flipOpenAt = 1e15; D.flipCloseAt = 1e15;
          UI.float('两面都到火候！', '#ffd86b', 0.5, 0.6);
        } else {
          D.flipOpenAt = now + 820; D.flipCloseAt = D.flipOpenAt + 600;
          UI.float('翻面 ' + D.flipN + '/' + D.flipNeed, '#ffe6bd', 0.5, 0.64);
        }
        haptic(12); try { SFX.sfx('toss'); } catch (e) {}
      } else {
        D.tossTotal++;
        D.doneness = Math.min(D.doneness + 1.6, 99);
        UI.float(now < D.flipOpenAt ? '翻早了 · 这面还没焦' : '翻晚了 · 有点过', '#ff9a7a', 0.5, 0.66);
        /* 窗口错过就再开一个：以前错过一次就再也不开，flipN 永远 0/2，
           玩家看到「翻面 0/2」但怎么点都没反应——那就是“没有翻面操作”的感觉。 */
        if ((D.flipN || 0) < (D.flipNeed || 2)) {
          D.flipOpenAt = now + 900;
          D.flipCloseAt = D.flipOpenAt + 640;
          D.flipCue = 0;
        }
        haptic(4); try { SFX.sfx('click'); } catch (e) {}
      }
      return true;
    }

    /* fry：油炸类。下锅后什么都不用做，等锅边冒泡到位再捞。
       好处是这 2 秒能腾手去收钱/刷锅，代价是错过窗口就发苦。 */
    if (D.verb === 'fry') {
      if (now >= D.fryOpenAt && now <= D.fryCloseAt) {
        D.fryDone = 1; D.tossHits++; D.tossTotal++;
        D.doneness = Math.min(D.doneness + 4.0, band()[1]);
        World.toss();
        UI.float('起锅刚好 · 外壳酥了', '#ffd86b', 0.5, 0.6);
        haptic(14); try { SFX.sfx('toss'); } catch (e) {}
      } else if (now < D.fryOpenAt) {
        D.tossTotal++; D.doneness = Math.min(D.doneness + 0.8, 99);
        UI.float('还夹生 · 再炸一会儿', '#ffb066', 0.5, 0.66);
        haptic(3);
      } else {
        D.tossTotal++; D.doneness = Math.min(D.doneness + 3.0, 99);
        UI.float('炸过了 · 有点苦', '#ff9a7a', 0.5, 0.66);
        haptic(5);
      }
      return true;
    }

    D.stirCount = (D.stirCount || 0) + 1;
    D.tossTotal++; D.tossHits++;
    // 翻满 stirNeed 之后收益减半：给玩家一个“够了，去看火”的明确终点，而不是无限连点
    var overStir = ((D.stirCount || 0) > CFG.stirNeed) ? 0.45 : 1;
    var gain = 0.85 * overStir * power * (D.heat.key === 'high' ? 1.15 : D.heat.key === 'low' ? 0.85 : 1) * (mods.cook || 1);
    // 翻炒不会把菜炒糊：最多推到绿区顶（窗口宽度看菜和锅的升级）
    D.doneness = Math.min(D.doneness + gain, band()[1]);
    World.toss();
    // 浮字只报到「翻匀」为止：以前超过 stirNeed 还在弹「翻炒 36/38」，屏幕上永远挂着大字，
    // 玩家会以为还要继续点下去。
    if (D.stirCount === CFG.stirNeed) {
      UI.float('翻匀了！看火', '#8cf59a', 0.5, 0.62);
      try { if (global.World && World.camKick) World.camKick(0.04, 0.10); } catch (e) {}
    } else if (D.stirCount < CFG.stirNeed && D.stirCount % 2 === 0) UI.float('翻炒 ' + D.stirCount, '#ffe6bd', 0.5, 0.66);
    haptic(D.stirCount === CFG.stirNeed ? 18 : 7);
    try { SFX.sfx('toss', D.stirCount); } catch (e) {}
    return true;
  }

  function toss() { return stir(1); }

  /* 加料：葱 / 辣 / 蛋，各 +8% / +10% / +12% 单价，代价是一次 0.35 秒的手忙 */
  var SEASON = {
    scallion: { name: '葱', mul: 0.08, color: 0x4faa4a },
    chili: { name: '辣', mul: 0.10, color: 0xd23b2a },
    egg: { name: '蛋', mul: 0.12, color: 0xf2c94c }
  };
  function addSeason(k) {
    // 每次拒绝都要说一句，否则玩家只会觉得“按钮坏了”
    if (!D) return false;
    if (!D.dish) { UI.float('锅里还没东西，先下料', '#ffd9a0', 0.5, 0.72); return false; }
    if (D.burned01 > 0) { UI.float('已经糊了，撒料救不回来', '#ffb0a0', 0.5, 0.72); return false; }
    var s = SEASON[k];
    if (!s) return false;
    if (D.seasonCd > 0) { UI.float('撒料冷却中…', '#cfd6e0', 0.5, 0.72); return false; }
    D.season = D.season || { scallion: 0, chili: 0, egg: 0 };
    if ((D.season.scallion + D.season.chili + D.season.egg) >= 3) { UI.float('今晚撒料用完了（3/3）', '#cfd6e0', 0.5, 0.72); return false; }
    D.season[k]++;
    D.seasonLog = D.seasonLog || [];
    D.seasonLog.push(k);
    D.seasonCd = 0.35;
    if (World.sprinkle) World.sprinkle(k);
    UI.float('撒' + s.name + ' +' + Math.round(s.mul * 100) + '%', '#ffe6bd', 0.62, 0.62);
    try { SFX.sfx('click'); } catch (e) {}
    return true;
  }
  /* 撤掉一勺：撒料 3 次封顶，而「多辣 + 加料」正好用满 3 次，
     一次误触（比如多辣·加蛋时按了葱）就直接锁死成 ×0.59，救不回来。
     传 k 撤指定罐子最后一勺，不传就撤最近那一勺。 */
  function undoSeason(k) {
    if (!D || !D.dish) { UI.float('锅里没菜，不用撤', '#cfd6e0', 0.5, 0.72); return false; }
    var log = D.seasonLog || [];
    var idx = -1, i;
    if (k) { for (i = log.length - 1; i >= 0; i--) { if (log[i] === k) { idx = i; break; } } }
    else if (log.length) { idx = log.length - 1; }
    if (idx < 0) { UI.float('这个罐子还没撒过', '#cfd6e0', 0.5, 0.72); return false; }
    var key = log[idx];
    log.splice(idx, 1);
    D.season = D.season || { scallion: 0, chili: 0, egg: 0 };
    D.season[key] = Math.max(0, (D.season[key] || 0) - 1);
    var s = SEASON[key];
    UI.float('撤掉一勺' + (s ? s.name : '料'), '#cfd6e0', 0.56, 0.62);
    try { SFX.sfx('click'); } catch (e) {}
    return true;
  }

  function seasonMul() {
    if (!D || !D.season) return 1;
    return 1 + (D.season.scallion || 0) * 0.08 + (D.season.chili || 0) * 0.10 + (D.season.egg || 0) * 0.12;
  }

  /* 刷锅：出锅后锅底留残渣，刷干净下一锅才不出问题 */
  function washPan() {
    if (!D) return false;
    // 糊透的菜可以倒掉（否则小火下 burnMul=0、糊味停住不动，会永久卡死：
    // 出锅要 <=0.85、颠锅/加料要 burned01=0、刷锅要 !dish，四扇门同时关)
    var scrapped = !!(D.dish && D.burned01 >= 0.85);
    if (D.dish && !scrapped) return false;
    if (!scrapped && !D.panDirty) return false;
    if (scrapped) {
      D.burned++; D.combo = 0;
      D.dish = null; D.doneness = 0; D.burned01 = 0; D.readySince = 0;
      World.setFood(false); World.setFire(false);
      UI.float('糊透了，倒掉重炒', '#ff8a6a', 0.5, 0.6);
    }
    D.panDirty = 0;
    World.setPanDirty(0);
    UI.float('刷干净了', '#8cf59a', 0.5, 0.66);
    try { SFX.sfx('whoosh'); } catch (e) {}
    return true;
  }

  /* 扫地上的残渣：锅边炒完堆下的下脚料。不清就越积越多，客流跟着掉 */
  function clearLitter() {
    if (!D || !D.litter) { try { UI.float('地上没有残渣', '#ffd24a', 0.5, 0.66); } catch (e) {} return false; }
    var n = D.litter;
    D.litter = 0;
    D.litterCleared = (D.litterCleared || 0) + 1;   // 教程第 8 步看这个，不再拿“出餐数”当完成条件
    if (World.setLitter) World.setLitter(0);
    UI.float('扫干净了（清了 ' + n + ' 堆）', '#8cf59a', 0.5, 0.66);
    try { SFX.sfx('whoosh'); } catch (e) {}
    return true;
  }

  function canPlate() {
    return !!(D && D.dish && D.burned01 <= 0.85 && D.doneness >= band()[0]);
  }

  function plate() {
    if (!canPlate()) return false;
    var now = nowMs();
    var dur = D.readySince ? (now - D.readySince) / 1000 : 0;
    var mid = (CFG.readyMin + CFG.readyMax) / 2;
    // 满分改成平台期：86~92 都给 50，边界外才扣（以前只有 ±0.8 满分，手上不可能卡准）
    var doneScore = (D.doneness >= band()[0] && D.doneness <= band()[1])
      ? Math.max(36, 50 - Math.abs(D.doneness - CFG.perfect) / Math.max(4, band()[1] - CFG.perfect) * 14)
      : Math.max(0, 50 - (D.doneness < band()[0] ? (band()[0] - D.doneness) * 4 : (D.doneness - band()[1]) * 6));   // 过火扣得比欠火狠
    // 糊味：从 0 到 1，最多扣 46 分（原本糊涂一点就完全不能出锅，玩家会卡死在糊锅区）
    if (D.burned01 > 0) doneScore = Math.max(0, doneScore - D.burned01 * 46);
    var stirScore = Math.min(30, (D.stirCount || 0) / CFG.stirNeed * 30);
    /* 铁板类：这一项改成“翻面到位”，否则铁板鲏鱼/牛柳不翻面也能满分，
       翻面就成了纯装饰动作——那玩家当然觉得“没有翻面这回事”。 */
    var flipMissed = 0;
    if (D.verb === 'flip') {
      var fn = D.flipN || 0, fneed = D.flipNeed || 2;
      stirScore = Math.min(30, fn / fneed * 30);
      flipMissed = Math.max(0, fneed - fn);
      if (flipMissed) doneScore = Math.max(0, doneScore - flipMissed * 12);   // 一面没熟，硬扣
    } else if (D.verb === 'fry') {
      stirScore = D.fryDone ? 30 : 12;         // 没撑到起锅窗口 = 只拿到半份
    }
    var speedScore = Math.max(0, 20 - Math.max(0, dur - 0.4) * 12);
    var score = Math.round(Math.min(100, doneScore + stirScore + speedScore));

    var front = frontCustomer();
    // 没人在排队时出锅 = 白干：不给钱、不计单，否则可以空摊无限刷日目标与流水
    var want = front ? front.dish : null;
    var match = front ? (want.id === D.dish.id) : false;

    var mul = 0.45 + score / 100;
    var comboMul = comboMult(D.combo);
    var price = D.dish.base * mul * comboMul * mods.priceMul * mods.traffic * repMul() * (D.rushT > 0 ? 1.2 : 1) * comboTip();
    if (!match) price *= 0.7;
    if (front && front.payMul) price *= front.payMul;   // 回头客 ×1.3 / 挑剔客 ×1.6
    price *= seasonMul();       // 加了料就值钱
    /* 口味对账：顾客要的辣度 / 加料，对上了给小费，弄错了扣钱 */
    var demand = front ? front.want : null;
    var demandMul = 1, demandNote = '', demandLv = 0, demandOk = true;
    if (demand && match) {
      var LVN = ['不辣', '微辣', '多辣'];
      var lvName = function (v) { return LVN[Math.max(0, Math.min(2, v | 0))]; };
      var gotC = (D.season && D.season.chili) || 0;
      var wantC = demand.chili || 0;
      var diff = Math.abs(gotC - wantC);
      if (diff === 0) { demandMul = 1.18; demandNote = '口味刚好 · 小费到手'; demandLv = 1; }
      else if (diff === 1) { demandMul = 0.92; demandOk = false; demandNote = '他要' + lvName(wantC) + '·你放' + lvName(gotC); }
      else { demandMul = 0.70; demandOk = false; demandNote = (gotC > wantC ? '太辣了' : '忘了放辣') + '·他要' + lvName(wantC); }
      if (demand.extra) {
        var gotE = (D.season && D.season[demand.extra]) || 0;
        var exName = demand.extra === 'egg' ? '蛋' : demand.extra === 'scallion' ? '葱' : '辣子';
        if (gotE > 0) { demandMul *= 1.10; demandNote += ' · 加料到位'; }
        else { demandMul *= 0.84; demandOk = false; demandNote += ' · 忘了加' + exName; }
      }
    }
    price *= demandMul;
    // 今日爆款：按天数确定性抽一道菜，单价 +35%（不用存档状态，跨天自动换）
    var hotDish = DISHES[(((D.day || 1) * 7 + 3) % DISHES.length)];
    if (D.dish && hotDish && D.dish.id === hotDish.id) { price *= 1.35; demandNote = (demandNote ? demandNote + ' · ' : '') + '今日爆款 +35%'; }
    if (D.panDirty) price *= 0.92;   // 脏锅串味
    if (flipMissed) demandNote = (demandNote ? demandNote + ' · ' : '') + '只翻了一面 ' + (D.flipN || 0) + '/' + (D.flipNeed || 2);
    if (D.burned01 > 0) price *= (1 - D.burned01 * 0.5);   // 糊了还能卖，但价钱腰斩
    // 封顶（见 CFG.priceCap）：只限利润率，不限制“出餐数量 × 菜价”，卖得贵仍然靠好菜+高连击
    var capPrice = D.dish.base * CFG.priceCap;
    if (price > capPrice) price = capPrice;
    if (!front) price = 0;                                  // 摊前没人 → 白干

    if (score >= CFG.perfect && match) D.combo++; else if (!match) D.combo = Math.floor(D.combo / 2); else D.combo = 0;
    if (D.combo > D.bestCombo) D.bestCombo = D.combo;
    if (score >= CFG.perfect) D.perfect++;
    // 连击阶梓 / 神级顿帧：世界先卡一下，再弹字——顺序很重要，
    // 先卡后弹才像“打中”，先弹后卡就像卡顿
    var comboTier = D.combo >= 3 && (D.combo === 3 || D.combo === 6 || D.combo === 10 || D.combo === 15 || D.combo % 5 === 0 && D.combo > 15);
    if (score >= 92) D.hitStop = Math.max(D.hitStop || 0, comboTier ? 0.11 : 0.07);
    else if (comboTier) D.hitStop = 0.06;
    if (front) D.served++;
    /* 刀工记账：结算页要能把“今晚切得怎么样”说清楚（切准 / 切得太碎 / 蛋液没打散） */
    if (front && D.prepTxt) {
      var tl = (D.prepTally = D.prepTally || {});
      tl[D.prepTxt] = (tl[D.prepTxt] || 0) + 1;
      D.prepTxt = null;
    }
    // 菜谱图鉴：每道菜记次数 + 最好分数
    var dk = D.dish.id;
    (function () {
      var de = dexOf(dk, true);
      de.n++;
      if (score > de.best) de.best = score;
    })();
    D.takings += price;

    D.lastPlate = { dish: D.dish, score: score, price: price, stars: score >= 86 ? 5 : score >= 74 ? 4 : score >= 60 ? 3 : score >= 44 ? 2 : 1,
      demandNote: demandNote, demandLv: demandLv, match: match, want: demand };

    // 出锅那一下必须有回应：大字评级 + 星芒 + 连击 + 对应屏震。
    // 之前只有一行 +¥，玩家感受不到“这一锅到底好不好”。
    (function () {
      var bTxt, bCol, bSub;
      if (score >= 90) { bTxt = '神级！'; bCol = '#ffd86b'; }
      else if (score >= 80) { bTxt = '很棒'; bCol = '#ffcf5a'; }
      else if (score >= 66) { bTxt = '不错'; bCol = '#b8e986'; }
      else if (score >= 50) { bTxt = '一般'; bCol = '#d8d4c8'; }
      else { bTxt = '糊了'; bCol = '#ff6b5c'; }
      bSub = '火候 ' + score;
      if (D.combo >= 2) bSub += ' · 连击 ×' + D.combo;
      if (demandNote) bSub += ' · ' + demandNote;
      try { UI.burst(bTxt, bCol, D.lastPlate.stars, bSub); } catch (e) {}
      try { UI.shake(score >= 80 ? 0.10 : score >= 50 ? 0.07 : 0.16); } catch (e) {}
      if (comboTier) { try { UI.comboBoom(D.combo); } catch (e) {} }
      if (score >= 92) { var fl = document.getElementById('flash'); if (fl) { fl.classList.add('on'); setTimeout(function () { fl.classList.remove('on'); }, 90); } }
    })();

    // 熟客回礼：同一位熟客第 3 次起，交替送免罚卡与爆款情报
    (function () {
      var lead = D.queue[0];
      if (!lead || !lead.reg) return;
      var cnt = (S.regCount = S.regCount || {});
      cnt[lead.reg] = (cnt[lead.reg] || 0) + 1;
      if (cnt[lead.reg] < 3 || cnt[lead.reg] % 3 !== 0) return;
      if (cnt[lead.reg] / 3 % 2 === 1) {
        D.noFine = 1;
        try { UI.burst('免罚卡', '#8ff09a', 3, (lead.regName || '熟客') + '塞给你的'); } catch (e) {}
      } else {
        S.hotHint = 1;
        try { UI.burst('爆款情报', '#ffd86b', 3, (lead.regName || '熟客') + '：今天就靠这道'); } catch (e) {}
      }
    })();

    // 客人付钱走人
    if (front) {
      World.despawnCustomer(leadSlot());
      World.clearOrder(leadSlot());
      
      D.queue.shift();
      World.moveQueue(D.queue.map(function (q) { return q.slot; }));
      reorderBubbles();
      D.spawnT = Math.min(D.spawnT, 1.4);   // 下一位尽快到位，不让人干等
    }

    D.dish = null; D.doneness = 0; D.burned01 = 0; D.readySince = 0;
    D.panDirty = 1;
    World.setPanDirty(1);
    World.setFood(false);
    World.setFire(false);

    // 这锅的残渣留在地上，不清理会扰客流
    D.litter = 0;   // 垃圾机制已停用（不是爽点，反而打断节奏）
    if (World.setLitter) World.setLitter(0);
    UI.float((match ? '' : '不是他要的 ') + '+' + fmtMoney(price) + (demandNote ? '\n' + demandNote : ''),
      (!match || (demand && !demandOk)) ? '#ff6b5c' : '#8ff09a', 0.5, 0.5);
    // 做错了要有身体反应：轻微一顿，让玩家立刻知道这单出问题
    if (!match || (demand && !demandOk)) { try { UI.shake(0.14); } catch (e) {} }
    try { UI.cashPile(price); } catch (e) {}
    UI.coins(0);
    try { SFX.sfx('plate'); SFX.sfx('coin', score >= 92 ? 4 : score >= 80 ? 3 : 2); } catch (e) {}
    // 顾客反应：口味对了夸、给错菜抱怨
    if (front) {
      try {
        Voice.use(front.fig);
        if (!match) Voice.say('wrong');
        else if (demandLv && score >= 80) Voice.say('praise');
        else Voice.say('thanks');
      } catch (e) {}
    }
    return true;
  }

  function burnFail() {
    if (!D || D.rescuePending) return;
    // 先给一次“看广告救锅”的窗口（每晚一次），没接 SDK 时直接走烧糊
    if (!D.burnRescued && global.Ads && Ads.ready && Ads.ready()) {
      D.rescuePending = 1;
      D.rescueLeft = 4.2;
      try { UI.burnRescue(true); } catch (e) {}
      try { SFX.sfx('alert'); } catch (e) {}
      return;
    }
    burnDoom();
  }
  function burnDoom() {
    if (!D) return;
    D.rescuePending = 0;
    try { UI.burnRescue(false); } catch (e) {}
    D.burned++;
    D.combo = 0;
    D.dish = null; D.doneness = 0; D.burned01 = 0; D.readySince = 0;
    D.panDirty = 1;                       // 糊了必留残渣：要刷锅才能出锅
    World.setPanDirty(1);
    World.setFood(false); World.setFire(false);
    UI.float('糊锅了！', '#ff7a5a', 0.5, 0.5);
    try { SFX.sfx('burn'); } catch (e) {}
    try { Voice.say('burn'); } catch (e) {}
  }
  /* 广告救场：把已经糊到边缘的锅拉回来（当晚一次） */
  function adBurnRescue() {
    if (!D || !D.rescuePending) return false;
    D.rescuePending = 0;
    D.burnRescued = 1;
    var bd = band();
    D.burned01 = 0.22;
    D.doneness = Math.max(bd[0] + 4, Math.min(100, bd[1] - 10));
    D.panDirty = 0;
    World.setPanDirty(0);
    try { UI.burnRescue(false); } catch (e) {}
    UI.float('救回来了 · 下次盯紧火', '#8ff09a', 0.5, 0.46);
    try { SFX.sfx('bell'); } catch (e) {}
    return true;
  }

  /* ---------------------------------------------------------------- 客人 */
  /* 顾客身份（openspec/changes/content-depth/specs/regular-customers）
     回头客：第 3 天起，付 ×1.3、耐心 ×1.6、不催单
     挑剔客：绿区 ×0.7、付 ×1.6 */
  var KINDS = {
    normal: { id: 'normal', name: '普通客', payMul: 1, zoneMul: 1 },
    regular: { id: 'regular', name: '回头客', payMul: 1.3, zoneMul: 1 },
    picky: { id: 'picky', name: '挑剔客', payMul: 1.6, zoneMul: 0.7 }
  };
  function rollCustomerKind(place) {
    var day = S.day || 1, rep = S.rep || 60;
    var p = Math.random();
    if (day >= 3) {
      var regP = 0.15 + 0.10 * Math.min(1, Math.max(0, (rep - 40) / 60));   // 15%~25%，口碑越高越多
      if (p < regP) return KINDS.regular;
      p -= regP;
    }
    var pat = place && place.patrol ? place.patrol : 1;
    var pickyP = 0.10 + 0.08 * Math.min(1, Math.max(0, (pat - 0.8) / 0.6));  // 10%~18%，越凶越多
    if (p < pickyP) return KINDS.picky;
    return KINDS.normal;
  }
  /* 熟客固定长相：同一存档里最多 3 张熟脸，反复出现就是“同一个人又来了” */
  var REG_SHIRTS = [0xc8543f, 0x3f6d8c, 0x6f7f4a, 0x8c5a86, 0xb07a38, 0x4a6f63];
  var REG_PANTS = [0x2f3a52, 0x3d3a34, 0x4a4038, 0x2c3a44];
  var REG_SKIN = [0xf0c9a4, 0xe2b48c, 0xcf9c74];
  var REG_STYLE = ['jacket', 'hoodie', 'stripe', 'plain'];
  // 熟客的立绘（存进 look 一起保存，重建时永远同一张脸）
  var REG_FIGS = ['customer_b_middle_man', 'customer_a_young_woman', 'customer_e_elderly_woman',
    'customer_d_worker', 'customer_c_student'];
  function regularLook() {
    if (!S.regulars) S.regulars = [];
    var pool = S.regulars;
    if (!pool.length || (pool.length < 3 && Math.random() < 0.45)) {
      // 新熟脸
      var i = pool.length;
      pool.push({
        h: 1.6 + ((i * 7) % 5) * 0.02,
        shirt: REG_SHIRTS[i % REG_SHIRTS.length],
        pants: REG_PANTS[i % REG_PANTS.length],
        skinHex: REG_SKIN[i % REG_SKIN.length],
        style: REG_STYLE[i % REG_STYLE.length],
        face: (i * 3 + 1) % 8,
        hat: null,
        fig: REG_FIGS[i % REG_FIGS.length]
      });
      save();
    }
    return pool[(Math.random() * pool.length) | 0];
  }

  /* 找一个空的 3D 顾客槽位（0~3）。注意：队列位置会随着 served 前移，槽位不会，
     两者绝不能混用——混用会把还站在那儿的人直接顶掉，气泡也会张冠李戴 */
  function freeCustSlot() {
    var used = {}, i;
    for (i = 0; i < D.queue.length; i++) if (D.queue[i] && D.queue[i].slot !== undefined) used[D.queue[i].slot] = 1;
    for (i = 0; i < 4; i++) if (!used[i]) return i;
    return -1;
  }

  // 三位固定熟客：头几次只认脸，混熟后开口，第三次给实在好处（免罚卡 / 爆款情报）
  var REGULARS = [
    { id: 'laoli', name: '老李', lines: ['又是你啊，老样子。', '你这锅气比上个月稳了。', '夜里风大，我给你看着点儿。'] },
    { id: 'xiaoman', name: '小满', lines: ['叔，我加班到现在。', '上回那碗，我同事都说香。', '这条街的巡检今晚换班，你留意。'] },
    { id: 'qiu', name: '老邱', lines: ['钱我放台子上了。', '你别急着收，慢慢炒。', '我给你拉了两个人来。'] }
  ];
  var __reg = -1;
  function spawnCustomer() {
    // 一次只来一位：摊前这位没做完之前，下一位不来。
    // 爆单（rushT）也不开到两位——用户明确要求「上个没结束下一个不要来」，
    // 爆单只保留价格×1.2 / 来客间隔变短，不变成双排。
    var qcap = 1;
    if (!D || D.queue.length >= qcap) return;
    var slot = freeCustSlot();
    if (slot < 0) return;
    var qIdx = D.queue.length;
    var dish = rollDish();
    var want = rollWant(dish);
    /* 教程夜的第一位客人：固定「铁锅炒饭 · 微辣」、不要加料。
       教程要按顺序教「看单 → 下锅 → 点辣罐 → 颠锅 → 出锅」，随机单子会撞出
       “客人写不辣、教程却指着辣椒”的死结（真机截图：他写的字是“微辣/不辣”和高亮不一致，
       照着高亮做就直接扣钱）。炒饭是唯一绿区最宽、且是 stiring 类的菜，颠锅 8 下就能熟。
       辣度故意给「微辣」= 一下：这一步教的是“照着单子撒一次就过”。旧版给多辣（两下），
       玩家点完一下看到辣椒还在高亮，会以为教程坏了（真机反馈就是这个）。 */
    if (tutSafe() && !D.tutGuest) {
      D.tutGuest = 1;
      dish = DISHES[0];
      want = { chili: 1, extra: null };
    }
    var kind = rollCustomerKind(D.place);
    var look = kind.id === 'regular' ? regularLook() : null;
    var reg2 = null;
    if (__reg >= 0) { kind = { id: 'regular', payMul: kind.payMul, zoneMul: kind.zoneMul }; look = regularLook(); }
    if (kind.id === 'regular') {
      reg2 = REGULARS[(__reg >= 0 ? __reg : ((D.day || 1) + D.served)) % REGULARS.length];
      var seen = (S.regSeen = S.regSeen || {});
      var nn = seen[reg2.id] || 0;
      var line = reg2.lines[Math.min(nn, reg2.lines.length - 1)];
      seen[reg2.id] = nn + 1;
      try { UI.float(reg2.name + '：' + line, '#ffd9a8', 0.5, UI.LANE.event); } catch (e) {}
    }
    // left/max 固定 1：头顶那根「等餐条」永远满格，就是「他没在计时」的正确答案
    D.queue.push({ dish: dish, want: want, left: 1, max: 1, who: (Math.random() * 3) | 0, kind: kind.id, payMul: kind.payMul, zoneMul: kind.zoneMul, slot: slot, reg: reg2 ? reg2.id : null, regName: reg2 ? reg2.name : null });
    World.spawnCustomer(slot, World.ST.queueZ - (qIdx === 0 ? 1.6 : 2.8 + qIdx * 0.4), kind.id, look);
    World.setOrder(slot, dish);            // 头顶气泡：这一位要什么菜
    var q0 = D.queue[D.queue.length - 1];
    if (q0) q0.fig = (World.figOf && World.figOf(slot)) || null;   // 立绘决定音色
    /* 一出现就开始解码这套真人片段（走到摊前要 0.6~1.2s，够解码第几条了），
       点单时不再回退到合成音，才不会“男客女声”。 */
    try { if (global.Voice && q0 && q0.fig) Voice.preload(q0.fig); } catch (e) {}
    // 每个新客人都要喊话（原来只有排到第一位的会喊，等于语音只出现一次）
    setTimeout(function () { sayOrder(dish, want, q0 && q0.who, q0 && q0.fig); }, 120);
  }
  /* 顾客点单：气泡文字 + 语音台词，队列推进时也靠它喊下一句。fig = 立绘（决定音色） */
  function sayOrder(dish, want, who, fig) {
    var txt = dish.name.replace(/^(铁锅|爆炒|铁板|豉油)/, '') + '，' + wantText(want);
    UI.float('“老板，来份' + txt + '”', '#ffe6bd', 0.5, UI.LANE.order);
    try { if (global.Voice) Voice.order(dish, want, who, fig); } catch (e) {}
  }

  /* 队首那一位占用的物理槽位 */
  function leadSlot() {
    return (D && D.queue[0] && D.queue[0].slot !== undefined) ? D.queue[0].slot : 0;
  }

  /* 气泡按「物理槽位」挂，不按队列下标：人没换，只是位置前移了 */
  function reorderBubbles() {
    if (!World.setOrder) return;
    var used = {}, i;
    for (i = 0; i < D.queue.length; i++) {
      var q = D.queue[i];
      if (!q || q.slot === undefined) continue;
      used[q.slot] = 1;
      World.setOrder(q.slot, q.dish);
    }
    for (i = 0; i < 4; i++) if (!used[i] && World.clearOrder) World.clearOrder(i);
  }

  function customerTick(dt) {
    if (!D.queue.length) return;
    /* 单客模式：摊前这位**没有倒计时**，菜没做完他不会走。
       2026-12-09 定案：不做排队。原来这里给 i>0 的客人扣耐心、队首过半喊
       「快点啊老板」、快走时弹「看广告再等等」——在 qcap=1 下一条都不会触发，
       全部删掉（UI.adWait 留着，将来真要开排队能直接接回来）。
       压力由巡查条承担：见 patrolTick 的 rate。 */
    for (var i = 0; i < D.queue.length; i++) {
      if (World.orderRatio) World.orderRatio(i, 1);
    }
  }

  /* ---------------------------------------------------------------- 收摊 / 被抓 / 逃脱 */
  function packTick(dt) {
    if (!D.packHeld) { D._packSnd = 0; return false; }
    if (!D._packSnd) { D._packSnd = 1; try { SFX.sfx('pack'); } catch (e) {} }
    D.packProg = Math.min(1, D.packProg + dt * CFG.packRate * mods.pack);
    World.setPack(D.packProg);
    if (D.packProg >= 1) {
      // 收完了
      if (D.phase === 'alert' || S.phase === 'alert') {
        beginChase();
      } else {
        settle('pack');
      }
      return true;
    }
    return false;
  }

  function beginChase() {
    D.phase = 'chase';
    D.chasing = true;
    D.chaserGap = CFG.chaseGap0;
    D.carryDist = 0;
    World.chaserOn(true);
    World.chaserPlace(World.ST.chaseZ0 - 4, true);
    setPhase('chase');
  }

  function caughtByChaser() {
    D.caught = true;
    D.escaped = false;
    D.fine = D.noFine ? 0 : D.takings * (D.fineRate || CFG.fineRate);
    S.rep = Math.max(0, S.rep - 15);
    try { SFX.sfx('lose'); } catch (e) {}
    settle('caught');
  }

  function escapedChase() {
    D.caught = false;
    D.escaped = true;
    D.fine = 0;
    S.rep = Math.min(100, S.rep + 12);
    try { SFX.sfx('win'); } catch (e) {}
    settle('escape');
  }

  function startAlert() {
    D.phase = 'alert';
    D.alertT = CFG.alertSecs * (tutSafe() ? 1.6 : 1);
    D.packProg = 0;
    World.chaserOn(true);
    setPhase('alert');
    try { SFX.sfx('alarm'); } catch (e) {}
  }

  function caughtAtStall() {
    D.caught = true;
    D.fine = D.noFine ? 0 : D.takings * (D.fineRate || CFG.fineRate);
    S.rep = Math.max(0, S.rep - 18);
    try { SFX.sfx('lose'); } catch (e) {}
    settle('caught');
  }

  /* ---------------------------------------------------------------- 结算 */
  var lastResult = null;

  function settle(reason) {
    // 擂台：赢了同街摊主，街坊给你多塞点（第一名 +6%，第二名 +3%）
    var rk = rivalRank();
    D.rivalRank = rk ? rk.rank : 0;
    D.rivalList = rk ? rk.list.map(function (x) { return { name: x.name, earn: Math.round(x.earn), me: !!x.me }; }) : null;
    if (rk && rk.rank === 1) D.takings = Math.round(D.takings * 1.06);
    else if (rk && rk.rank === 2) D.takings = Math.round(D.takings * 1.03);
    var carry = Math.max(0, D.takings - D.fine);
    var net = carry - D.rent;
    // 被查当场表演：桌上的钱被抱走（视觉先于面板，玩家知道“是我没跑掉”）
    if (D.caught && D.fine > 0 && UI.seize) { try { UI.seize(D.fine); } catch (e) {} }
    else if (UI.clearCash) { try { UI.clearCash(); } catch (e) {} }   // 收摊：桌上零钱归堆
    if (tutSafe() && net < 300) { D.tutFloor = 300 - net; net = 300; }   // 教程保底：新手第一晚不亏
    // 每日目标：做到了当场发钱
    var dg = D.dgoal;
    var dgVal = dg ? dg.pick(D) : 0;
    var dgHit = !!dg && dgVal >= dg.need;
    if (dgHit) { D.dgoalHit = true; D.dgoalPay = dg.pay; net += dg.pay; }
    // 连续没被抓的天数（成就用）
    if (D.caught) S.cleanDays = 0; else S.cleanDays = (S.cleanDays || 0) + 1;
    var prevCarry = S.lastCarry || 0;
    /* 新纪录标记：这是“上头的钩子”里最便宜、最有效的一个——
       人不是为了 100 万继续玩，是为了“今晚比昨晚更好”。 */
    var prevBestNet = S.bestNet || 0;
    var isRecord = net > prevBestNet && S.day > 1;
    if (net > prevBestNet) S.bestNet = net;
    S.money = Math.max(0, Math.round(S.money + net));
    if (carry > S.best) S.best = carry;
    S.lastCarry = Math.max(0, net);
    // 目标达成？
    var gi = S.goal || 0;
    var justWon = null;
    if (gi < GOALS.length && S.money >= GOALS[gi].t) {
      S.goal = gi + 1;
      S.won = (S.won || 0) + 1;
      justWon = GOALS[gi];
      try { SFX.sfx('fanfare'); } catch (e) {}
    }
    S.board.push({ day: S.day, carry: Math.round(carry), place: D.place.name, reason: reason, w: weekKey() });
    S.board.sort(function (a, b) { return b.carry - a.carry; });
    S.board = S.board.slice(0, 10);
    lastResult = {
      reason: reason, takings: D.takings, fine: D.fine, rent: D.rent, carry: carry, net: net,
      place: D.place.name, served: D.served, perfect: D.perfect, bestCombo: D.bestCombo,
      prep: D.prepTally || null,
      rep: S.rep, caught: D.caught, escaped: D.escaped, adDoubled: D.adDoubled,
      dgoal: dg ? dg.txt : null, dgoalHit: dgHit, dgoalPay: dgHit ? dg.pay : 0,
      fineRate: D.fineRate, betStep: D.betStep, pads: D.pads, dodge: D.dodge,
      prevCarry: Math.round(prevCarry), bestCarry: Math.round(S.best),
      record: isRecord, prevBestNet: prevBestNet,
      cityNote: D.cityNote || null,
      rivalRank: D.rivalRank, rivals: D.rivalList,
      ach: []
    };
    D.phase = 'result';
    setPhase('result');
    // 成就检查在本天数据定档之后
    try {
      var got = checkAch();
      if (got && got.length) {
        lastResult.ach = got.map(function (a) { return { name: a.name, pay: a.pay }; });
        UI.float('🏆 ' + got[0].name, '#ffd24a', 0.5, 0.24);
        SFX.sfx('fanfare');
      }
    } catch (e) {}
    try { SFX.sizzle(0); SFX.sfx('cash'); } catch (e) {}
    save(CLOUD);            // 夜晚结算：最关键的一次，必推云
    submitScore(carry);
    if (justWon) {
      setTimeout(function () {
        try { UI.showWin(justWon, { day: S.day, money: S.money, best: S.best, won: S.won }); } catch (e) {}
      }, 420);
    }
    UI.showResult(lastResult);
  }

  /* 中途退出（刷新 / 被系统回收）的补结算：钱不会白干，但也不会变成“刷新免罚”。
     正在被追（alert/chase）时刷新，按「被巡检查到」算，罚款、降口碑照旧。 */
  function settleAbandoned(n) {
    var takings = Math.max(0, Math.round(n.takings || 0));
    var chased = n.phase === 'alert' || n.phase === 'chase';
    var fine = (chased && !n.noFine) ? Math.round(takings * (n.fineRate || CFG.fineRate)) : 0;
    var rent = Math.max(0, Math.round(n.rent || 0));
    var carry = Math.max(0, takings - fine);
    var net = Math.max(0, carry - rent);
    S.money = Math.max(0, Math.round(S.money + net));
    if (net > (S.bestNet || 0)) S.bestNet = net;
    if (carry > S.best) S.best = carry;
    S.lastCarry = net;
    if (chased) { S.rep = Math.max(0, S.rep - 15); S.cleanDays = 0; }
    else { S.cleanDays = (S.cleanDays || 0) + 1; }
    S.board.push({ day: S.day, carry: carry, place: (n.place || '夜市'), reason: 'offline', w: weekKey() });
    S.board.sort(function (a, b) { return b.carry - a.carry; });
    S.board = S.board.slice(0, 10);
    lastResult = {
      reason: 'offline', offline: true, takings: takings, fine: fine, rent: rent, carry: carry, net: net,
      place: (n.place || '夜市'), served: n.served || 0, perfect: n.perfect || 0, bestCombo: n.bestCombo || 0,
      rep: S.rep, caught: chased, escaped: !chased, adDoubled: false,
      dgoal: null, dgoalHit: false, dgoalPay: 0, fineRate: n.fineRate || CFG.fineRate,
      prevCarry: 0, bestCarry: Math.round(S.best), record: false, prevBestNet: 0,
      rivalRank: 0, rivals: null, ach: []
    };
    S.pendingNight = null;
    setPhase('result');
    save(CLOUD);
    submitScore(carry);
    try { UI.showResult(lastResult); } catch (e) {}
  }

  function submitScore(carry) {
    if (!global.Leaderboard || !Leaderboard.submit) return;
    if (Leaderboard.ready && !Leaderboard.ready()) return;
    try { Leaderboard.submit(Math.round(carry)); } catch (e) { }
  }

  function adDouble() {
    if (!lastResult || lastResult.adDoubled || lastResult.carry <= 0) return;
    lastResult.adDoubled = true;
    var add = Math.round(lastResult.carry);
    S.money += add;
    lastResult.carry += add;
    lastResult.net += add;
    if (lastResult.carry > S.best) S.best = lastResult.carry;
    save(CLOUD);
    UI.showResult(lastResult);
  }

  /* 广告位：明天客流 +15%（一次买一晚） */
  function adBoost() {
    if (!lastResult || lastResult.adBoost) return;
    lastResult.adBoost = true;
    S.boostNext = 1;
    save(CLOUD);
    UI.float('明晚客流 +15%', '#7fd07f', 0.5, 0.3);
    UI.showResult(lastResult);
  }

  /* 广告位：首页开摊前 —— 今晚客流 +15%（当天一次，和结算页的“明晚”不互斥） */
  function canAdTrafficNow() {
    if (!S || S.adTrafficDay === S.day) return false;
    return !S.boostNext;
  }
  function adTrafficNow() {
    if (!canAdTrafficNow()) return false;
    S.boostNext = 1;            // buildDay 会消费成 boostMul = 1.15
    S.adTrafficDay = S.day;
    save(CLOUD);
    UI.float('今晚客流 +15%', '#7fd07f', 0.5, 0.3);
    try { SFX.sfx('bell'); } catch (e) {}
    return true;
  }

  /* 广告位：顾客再等一会儿（每晚一次，把队首耐心拉回 90%） */
  function adPatience() {
    if (!D || D.adWaitUsed) return false;
    var q = D.queue[0];
    if (!q) return false;
    D.adWaitUsed = 1;
    q.left = q.max * 0.9;
    UI.float('“行吧，再等等”', '#ffe6bd', 0.5, 0.4);
    try { UI.adWait(false); } catch (e) {}
    return true;
  }

  /* 广告位 3：被抓后赎一半没收（只对「被没收」那笔生效） */
  function adFineBack() {
    if (!lastResult || lastResult.adFineBack || lastResult.fine <= 0) return;
    lastResult.adFineBack = true;
    var back = Math.round(lastResult.fine * 0.5);
    S.money += back;
    lastResult.carry += back;
    lastResult.fine -= back;
    lastResult.net += back;
    save(CLOUD);
    UI.float('赎回 ' + fmtMoney(back), '#7fd07f', 0.5, 0.3);
    UI.showResult(lastResult);
  }

  function nextDay() {
    S.day++;
    // 注意：不能在这里清 boostNext——结算页看广告拿的 +15% 就是靠它，
    // 清在 startDay 消费（见 applyMods 前的 if (S.boostNext)）
    rollDaily();
    save(CLOUD);
    setPhase('home');
    UI.refreshHome();
  }

  /* ---------------------------------------------------------------- 升级 */
  /* 买升级的“变了”演出：把表里的数字当场对比出来。
     之前 buy() 只扣钱、只变数值，玩家点了之后什么都没发生——花 30 万换一辆车，
     除了画面颜色深一点没有任何确认感。这里每项升级都给 2–3 行前后对比。 */
  function upDelta(key, lv) {
    var u = UP[key]; if (!u) return [];
    var a = lv - 1, b = lv, L = [];
    function fx(arr, label, fixed) {
      if (!arr) return;
      var v1 = arr[a], v2 = arr[b];
      if (v1 == null || v2 == null || v1 === v2) return;
      L.push({ label: label, from: (fixed == null ? 2 : fixed) === 2 ? v1.toFixed(2) : v1.toFixed(fixed), to: (fixed == null ? 2 : fixed) === 2 ? v2.toFixed(2) : v2.toFixed(fixed), up: v2 > v1 });
    }
    if (key === 'bike') { fx(u.priceMul, '单价', 2); fx(u.speed, '车速', 2); fx(u.stamina, '体力', 0); }
    else if (key === 'wok') { fx(u.green, '绿区', 2); fx(u.heatRate, '熟得快', 2); fx(u.priceMul, '单价', 2); }
    else if (key === 'stall') { fx(u.pack, '收摊速度', 2); fx(u.patrolMul, '被查强度', 2); }
    else if (key === 'deco') { fx(u.traffic, '客流', 2); fx(u.priceMul, '单价', 2); fx(u.patrolMul, '被查强度', 2); }
    return L;
  }

  function buy(key) {
    if (key === 'shop') {
      if (S.shop || S.money < SHOP_PRICE) return false;
      S.money -= SHOP_PRICE; S.shop = 1; save();
      if (World.applyUpgrades) World.applyUpgrades(S);
      try { SFX.sfx('upgrade'); } catch (e) {}
      try { UI.upFx({ icon: '🏪', name: '自己的店', tier: '从今晚开始，不用再躲巡查', lv: 0, lines: [] }); } catch (e) {}
      return true;
    }
    var u = UP[key];
    if (!u) return false;
    var lv = S[key];
    if (lv >= u.max) return false;
    var cost = u.price[lv];
    if (S.money < cost) return false;
    S.money -= cost;
    S[key] = lv + 1;
    save(CLOUD);
    if (World.applyUpgrades) World.applyUpgrades(S);
    try { SFX.sfx('upgrade'); } catch (e) {}
    try {
      UI.upFx({
        icon: u.icon, name: u.name, lv: S[key], max: u.max,
        tier: (u.tier && u.tier[S[key]]) || '',
        lines: upDelta(key, S[key]),
        money: S.money
      });
    } catch (e) {}
    return true;
  }

  /* ---------------------------------------------------------------- 阶段 */
  function setPhase(p) {
    S.phase = p;
    if (D) D.phase = p;
    World.setPhase(p === 'pick' ? 'home' : p);
    if (S.phase === 'home' || S.phase === 'pick') World.resetStall();
    UI.showPhase(p);
    if (p === 'home') UI.refreshHome();
    try {
      SFX.setPhase(p === 'pick' ? 'home' : p === 'result' ? 'home' : p);
      if (p !== 'serve' && p !== 'alert') SFX.sizzle(0);
    } catch (e) {}
    /* 开张不再喊（用户：`摊主的吆嗝声给去掉了，摊主不要有吆嗝声了`），直接静音开档 */
    if (p === 'serve') {
      try { if (D) D._saidOpen = 1; } catch (e) {}
    }
  }

  function goPick() {
    if (S.shop) { depart('store'); return; }
    setPhase('pick');
    UI.showPick();
  }

  function backHome() {
    setPhase('home');
    UI.refreshHome();
  }

  function depart(placeId) {
    startDay(placeId);
    World.resetStall();
    World.hideCustomers();
    World.chaserOn(false);
    setPhase('ride');
    UI.showPhase('ride');
    UI.refreshHud();
  }

  /* ------------------------------------------------------- 采购（出门前自选） */
  /* 以前是「进城骑一趟，路过哪家停哪家」，玩起来太麻烦：现在改成出发前在面板上
     自己挑，买完回面板，摆摊流程一点没动。 */
  var pendingShop = null;

  function shopOf(id) {
    for (var i = 0; i < CITY.length; i++) if (CITY[i].id === id) return CITY[i];
    return null;
  }

  function goCity() {
    setPhase('city');
  }

  /* 面板上点一家 → 进店详情（有 minigame 的店，付钱后直接开玩） */
  function enterShop(id) {
    var c = shopOf(id);
    if (!c) return false;
    if (S.cityBoughtDay === S.day) {
      UI.float('今晚已经买过一家了 · 明天再来', '#ffb066');
      return false;
    }
    if (S.money < c.cost) {
      UI.float('钱不够 · 还差 ¥' + (c.cost - S.money), '#ff7a5a');
      return false;
    }
    pendingShop = c;
    if (D) { D.cityId = c.id; D.cityInfo = c; }
    setPhase('cityShop');
    return true;
  }

  function currentShop() { return pendingShop || (D && D.cityInfo) || null; }

  function buyCity() {
    var c = currentShop();
    if (!c) return false;
    if (S.cityBoughtDay === S.day) {
      UI.float('今晚已经买过一家了 · 明天再来', '#ffb066');
      return false;
    }
    if (S.money < c.cost) {
      UI.float('钱不够 · 还差 ¥' + (c.cost - S.money), '#ff7a5a');
      return false;
    }
    S.money -= c.cost;
    save(CLOUD);
    // 有 minigame 的店：付完钱先玩一把，玩得好明天效果更强
    if (MINI[c.id] && UI.showMini) { UI.showMini(c.id); return true; }
    return finishBuy(0, 0);
  }

  /* 采购收尾：写明天的增益 → 回采购面板（面板上显示「已入手」+ 出发按钮） */
  function finishBuy(score, bonus) {
    var c = currentShop();
    if (!c) return false;
    var extra = +bonus || 0;
    if (extra > 0) { S.money += extra; UI.float('+' + extra, '#ffd47e'); }
    S.cityBuff = { id: c.id, name: c.name, mul: 1, tx: c.tx, buff: c.buff };
    S.cityBoughtDay = S.day;
    save(CLOUD);
    pendingShop = null;
    if (D) { D.cityId = null; D.cityInfo = null; }
    setPhase('city');
    UI.float('明天：' + c.tx, '#7fd07f');
    return true;
  }

  /* 回程：从店门口骑回家，路上照样能踩加速带 */
  function departHome() {
    if (!D) { backHome(); return; }
    D.cityId = null;
    D.cityInfo = null;
    D.cityReturn = true;
    D.rideLen = 30;
    D.rideDist = 0; D.speed = 0; D.lane = 0;
    D.road = []; D.pads = 0;
    setPhase('ride');
    UI.showPhase('ride');
    UI.refreshHud();
  }

  function leaveCity() {
    if (D) { D.cityId = null; D.cityInfo = null; }
    backHome();
  }

  /* ---------------------------------------------------------------- 主循环 */
  var lastT = 0, raf = 0;

  /* 玩法时钟：flip/fry 的翻面窗口、出锅速度分、readySince 全部走这个表，
     和 advanceTime() 的模拟时间同源。以前这些用 performance.now()，
     无头测试快进时窗口永远对不上，翻面一定判“翻早了”。 */
  var simMs = 0;
  function nowMs() { return simMs; }

  var hidden = false;
  function bindLifecycle() {
    if (global.document && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        hidden = !!(document.hidden || document.visibilityState === 'hidden');
        lastT = 0;                 // 回来时不让 dt 爆掉
        /* 切后台 = 随时可能被系统回收：先落盘（只写本地，不占云配额） */
        if (hidden) { try { save(); } catch (e) {} }
      });
      /* pagehide/beforeunload：关页面、切 App、被容器销毁都要最后存一次 */
      /* 关页面/切 App：本地必存，云端顺手强推一次（被限频也无所谓，本地已是真值） */
      document.addEventListener('pagehide', function () { try { save({ cloud: true, force: true }); } catch (e) {} });
    }
    if (global.addEventListener) {
      global.addEventListener('blur', function () { hidden = true; lastT = 0; });
      global.addEventListener('focus', function () { hidden = false; lastT = 0; });
      global.addEventListener('pagehide', function () { try { save(); } catch (e) {} });
    }
    /* 低频自动存档：防 WebView 被系统无声回收（内存不足时很常见） */
    if (global.setInterval) {
      setInterval(function () { if (!hidden) { try { save(); } catch (e) {} } }, 20000);
    }
  }

  function frame(dt) {
    /* 顿帧（hit-stop）：神级出锅/连击阶梓时把世界冻 60–110ms。
       这不是装饰：连续画面里突然“卡一下”会让那一下显得更重，
       是动作游戏最便宜的打击感。冻结期间仍然渲染（World.update 照跑、只停玩法）。 */
    if (D && D.hitStop > 0) {
      D.hitStop -= dt;
      World.update(0, D);
      if (UI.tutTick) UI.tutTick(S, D);
      return;
    }
    simMs += (dt || 0) * 1000;   // 玩法时钟：先走表再跑逻辑，本帧内的窗口判定都用同一个时刻
    if (!D) { World.update(dt, {}); if (UI.tutTick) UI.tutTick(S, null); return; }   // 家里没有 D，但教程要能在菜单页推进

    var p = S.phase;

    if (p === 'ride') {
      var boosting = (D.boostT || 0) > 0;
      if (boosting) D.boostT -= dt;
      var target = (D.holdRide ? CFG.holdMul : CFG.cruiseMul) * CFG.rideBase * mods.speed * (boosting ? CFG.padBoost : 1);
      D.speed += (target - D.speed) * Math.min(1, dt * 2.6);
      D.rideDist += D.speed * dt;
      roadCheck();
      trafficCheck();
      if (D.rideDist >= (D.rideLen || CFG.rideLen)) {
        D.rideDist = D.rideLen || CFG.rideLen;
        D.speed = 0;
        if (D.cityReturn) {
          D.cityReturn = false;
          backHome();
          UI.float('到家了 · 明天见', '#7fd07f');
          return;
        }
        // 路上吃的加速带给点补偿：到摊上补体力
        if (D.pads > 0) D.stamina = Math.min(D.staminaMax, D.stamina + D.pads * 5);
        setPhase('setup');
        D.setupT = 0;
      }
      D.steer += ((D.lane || 0) * 0.6 - D.steer) * Math.min(1, dt * 3);
      UI.rideTick(D);

    } else if (p === 'setup') {
      D.setupT = (D.setupT || 0) + dt;
      UI.setupTick(D.setupT / 2.0);
      if (D.setupT >= 2.0) {
        setPhase('serve');
        D.spawnT = 1.4;
        // 开场提示复用选地点页那条事件文案，不另写一份
        if (D.event && UI && UI.float) UI.float(D.event.icon + ' ' + D.event.name + '：' + D.event.desc, '#ffd24a', 0.5, 0.26);
      }

    } else if (p === 'serve') {
      prepTick(dt);
      servingTick(dt);
      if (D.rivals) {
        for (var ri = 0; ri < D.rivals.length; ri++) D.rivals[ri].earn += D.rivals[ri].rate * dt * 0.9;
      }

    } else if (p === 'alert') {
      prepTick(dt);
      servingTick(dt);               // 客人/锅/收摊（收满即切 chase）
      if (S.phase === 'alert') {
        D.alertT -= dt;
        var k = 1 - Math.max(0, D.alertT) / CFG.alertSecs;
        World.chaserPlace(-66 + k * 9.2, k > 0.55);
        UI.alertTick(D);
        if (D.alertT <= 0) { caughtAtStall(); }
      }

    } else if (p === 'chase') {
      chaseTick(dt);

    } else if (p === 'result') {
      D.speed *= 0.9;
    }

    if (UI.tutTick) UI.tutTick(S, D);
    World.update(dt, D);
    if (global.__pp) {
      if (global.__ppCb) global.__ppCb.push(Math.round(performance.now() - (global.__ppT0 || 0)));
      global.__ppCb = global.__ppCb || [];
      if (global.__ppCb.length > 400) global.__ppCb.shift();
    }
  }

  /* 一帧玩法逻辑都在 frame(dt) 里，loop 只负责节奏与暂停。
     这样 advanceTime(ms) 能确定性快进（自动化试玩要用）。

     关于 dt：旧代码是 `Math.min(0.05, …)`，也就是 20fps 以下整个世界降速走——
     实测 9fps 的机器上骑车 20km/h 只跑出 3.3m/s，卡得越厉害游戏越慢，这在手机上
     不是“保帧”而是“坏掉”（手机跑 15fps 时玩家一直在按照 45% 速度做菜）。
     现在：单帧最多接 0.1s（10fps），超过 0.05s 的部分拆成两个子步逐次推——
     既不降速，又不会因为一大步 dt 让车瞬移穿模/窗口判定跳跃。 */
  var SUB = 0.034;                     // 子步上限：~29fps 以上的精度
  var frameErrOnce = false;
  /* 手机上没控制台：主循环里任何一帧抛异常，以前就是「3D 全空、HUD 还在动」这种隐形黑屏，
     玩家只能报「什么都看不到」。这里把第一份堆栈直接打到屏幕上的红色条里，便于截图定位。 */
  /* ---- 真机诊断面板（?fps=1）----
     测试期要的不是“在我这台电脑上多少帧”，而是玩家手机上多少帧。
     带这个参数打开就左上角挂一行小字：帧率 / 最差帧 / 画质档 / 渲染分辨率 / draw call。
     默认不显示，不加参数时完全不存在，不影响任何逻辑。 */
  var diagEl = null, diagOn = false, diagAcc = 0, diagFrames = 0, diagWorst = 0;
  function diagTick(dt) {
    if (!diagOn) return;
    diagAcc += dt; diagFrames++;
    if (dt * 1000 > diagWorst) diagWorst = dt * 1000;
    if (diagAcc < 0.5) return;
    var fps = Math.round(diagFrames / diagAcc);
    var q = global.World && World.quality ? World.quality() : {};
    var st = global.World && World.stats ? World.stats() : {};
    diagEl.textContent = fps + 'fps · 最差 ' + Math.round(diagWorst) + 'ms · '
      + (q.name || '?') + ' · dpr ' + (q.dpr || 0).toFixed(2)
      + ' · ' + (st.calls || 0) + ' call / ' + Math.round((st.tris || 0) / 1000) + 'k 面';
    diagAcc = 0; diagFrames = 0; diagWorst = 0;
  }
  function diagInit() {
    try {
      if (!/[?&](fps|diag)=1/.test(location.search)) return;
    } catch (e) { return; }
    diagOn = true;
    diagEl = document.createElement('div');
    diagEl.id = 'diagHud';
    diagEl.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9999;pointer-events:none;'
      + 'font:600 12px/1.4 system-ui,sans-serif;color:#ffe9c9;background:rgba(20,12,6,.72);'
      + 'padding:4px 8px;border-radius:8px;text-shadow:0 1px 2px #000';
    diagEl.textContent = 'measuring…';
    document.body.appendChild(diagEl);
  }

  function frameSafe(dt) {
    try { frame(dt); } catch (e) {
      if (!frameErrOnce) {
        frameErrOnce = true;
        if (global.__fatal) global.__fatal('frame: ' + ((e && (e.stack || e.message)) || e));
      }
    }
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (hidden) { lastT = ts; World.update(0, {}); return; }
    if (!lastT) lastT = ts;
    var raw = (ts - lastT) / 1000;
    lastT = ts;
    if (!(raw > 0)) return;
    var dt = Math.min(0.1, raw);       // 切后台/卡顿后的巨型 dt 仍然是上限，不追
    diagTick(dt);
    if (dt <= SUB) { frameSafe(dt); return; }
    S.playSec = (S.playSec || 0) + dt;   // 云存档的游玩时长以前恒为 0（只写出没累加）
    var n = Math.min(3, Math.ceil(dt / SUB));
    var step = dt / n;
    for (var i = 0; i < n; i++) frameSafe(step);
  }

  /* ---- 自动化试玩钩子（develop-web-game 规范）----
     advanceTime(ms)：按 16.67ms 步长推进，不看真实时间；
     render_game_to_text()：返回当前状态 + 可点目标 + 可用动作的纯文本。 */
  var STEP = 1 / 60;
  global.advanceTime = function (ms) {
    var n = Math.max(1, Math.round((ms || 0) / (STEP * 1000)));
    for (var i = 0; i < n; i++) frameSafe(STEP);
    if (World.update) World.update(0, {});
    return n;
  };
  global.render_game_to_text = function () {
    var o = {
      phase: S.phase, day: S.day, money: Math.round(S.money), rep: Math.round(S.rep),
      up: { bike: S.bike, wok: S.wok, stall: S.stall, shop: S.shop },
      mods: (function () { var m = mods || {}; function f(k) { var v = m[k]; return typeof v === "number" && isFinite(v) ? +v.toFixed(2) : 0; }
        return { speed: f("speed"), unit: f("unit"), green: f("green"), pack: f("pack"), traffic: f("traffic"), priceMul: f("priceMul"), stamina: f("stamina") }; })(),
      fx: S.fx || 'full', bub: S.bub === 0 ? 0 : 1, cityBuff: S.cityBuff || null, cityDay: S.cityDay || 0
    };
    if (D) {
      o.stamina = Math.round(D.stamina); o.staminaMax = Math.round(D.staminaMax || (mods && mods.stamina) || 100);
      o.ride = { dist: Math.round(D.rideDist || 0), len: Math.round(D.rideLen || CFG.rideLen || 0),
        speed: +(D.speed || 0).toFixed(1), tour: !!D.tour, nearShop: D.nearShop ? D.nearShop.name : null,
        lane: D.lane };
      o.serve = { queue: D.queue ? D.queue.length : 0, dish: D.dish ? (D.dish.name || D.dish.id) : null,
        doneness: +(D.doneness || 0).toFixed(0), zone: D.zone ? D.zone.label || D.zone : null,
        band: (function () { var b = band(); return [Math.round(b[0]), Math.round(b[1])]; })(),
        burned01: +(D.burned01 || 0).toFixed(2), dirty: !!D.panDirty, carry: Math.round(D.carry || 0),
        stir: D.stirCount || 0, stirNeed: CFG.stirNeed, patrol: +(D.patrol || 0).toFixed(0),
        money: Math.round(D.carry || 0), stayT: +(D.stayT || 0).toFixed(1),
        rivals: (D.rivals || []).map(function (r) { return r.name + ':' + Math.round(r.money || 0); }) };
      o.flags = { caught: !!D.caught, escaped: !!D.escaped, alley: D.alley ? { side: D.alley.side, done: D.alley.done } : null };
      o.event = D.event ? { id: D.event.id, name: D.event.name, icon: D.event.icon, desc: D.event.desc } : null;
      o.blackout = !!(D.blackoutEnd && D.blackoutEnd > (D.nightT || 0));
      o.result = D.result ? { carry: Math.round(D.result.carry || 0), lost: Math.round(D.result.lost || 0) } : null;
      o.city = { shop: D.cityShop ? D.cityShop.name : null, bought: !!D.cityBought };
    }
    o.actions = [];
    [['btnGo', '出发'], ['btnCity', '进城逛逛'], ['btnUp', '升级装备'], ['btnBoard', '纪录'],
     ['btnGoRide', '骑车出发'], ['tourBtn', '进店'], ['packBtn', '收摊'], ['outBtn', '出锅'],
     ['btnAgain', '再来一天'], ['btnHome', '回屋'], ['resGo', '回家']].forEach(function (a) {
      var el = global.document && document.getElementById(a[0]);
      if (el && el.offsetParent !== null && !el.classList.contains('hide')) o.actions.push(a[0] + ':' + a[1]);
    });
    if (S.phase === 'serve' && D) {
      if (!D.dish) {
        o.actions.push('startDish');
        if (D.panDirty) o.actions.push('wash');
      } else {
        o.actions.push('stir');
        if (canPlate()) o.actions.push('out');
      }
    }
    if (D && D.nearShop && S.phase === 'ride') o.actions.push('enterShop:' + D.nearShop.name);
    return JSON.stringify(o);
  };



  /* 路上：切道躲泡沫箱 / 吃黄箭加速带 */
  function roadCheck() {
    var road = D.road || [];
    for (var i = 0; i < road.length; i++) {
      var it = road[i];
      if (it.ok || D.rideDist < it.d) continue;
      it.ok = true;
      if (Math.abs((D.lane || 0) - it.lane) > 0.5) continue;
      if (it.kind === 'pad') {
        D.boostT = 0.85; D.pads++;
        UI.float('加速带！', '#7fd07f', 0.5, 0.7);
        try { SFX.sfx('whoosh'); } catch (e) {}
      }
    }
  }

  function trafficCheck() {
    if (!World.takeTrafficHit) return;
    var hit = World.takeTrafficHit();
    if (hit) {
      D.speed *= 0.12;
      D.steer = 0.5;
      D.lane = hit === 1 ? 0 : (D.lane >= 1 ? 0 : 1);    // 被同向车刮到 → 弹回合法车道 [-1,0,1]
      D.stamina = Math.max(6, D.stamina - 8);
      D.combo = 0;
      D.hitT = 0.7;
      UI.float(hit === 1 ? '逆行！被车撞了 -8 体力' : '刮到车了 -8 体力', '#ff7a5a', 0.5, 0.66);
      World.camKick(0.20, 0.20);      // 身体感：镜头被顶一下
      haptic(35);
      UI.shake(0.6);
      try { SFX.sfx('bump'); } catch (e) {}
    }
    // 三条可切道都在中线右侧（靠右行驶），所以不存在逆行；对向车只当街景
  }

  function setLane(dir) {
    if (!D) return;
    D.lane = Math.max(-1, Math.min(1, (D.lane || 0) + dir));
    try { SFX.sfx('click'); } catch (e) {}
  }

  function servingTick(dt) {
    // 赌注：待得越久客流越高（下面的 spawn 间隔用它）
    D.stayT += dt;
    // 营业时长：收市前 20 秒提醒，到点自动收市结算
    if (!D.warned && D.stayT >= CFG.nightLen - CFG.nightWarn) {
      D.warned = 1;
      try { UI.float('还有 20 秒收市', '#ffd24a', 0.5, 0.24); SFX.sfx('alert'); } catch (e) {}
    }
    if (D.stayT >= CFG.nightLen) { settle('close'); return; }
    D.betStep = betStep();
    D.fineRate = currentFine();
    // 爆单：夜市的高峰时刻——客流翻倍 + 单价加成，抓得住才是钱
    if (!D.rushDone && D.stayT >= D.rushAt) {
      D.rushDone = 1; D.rushT = CFG.rushDur;
      UI.float('爆单！客流 ×2 · 单价 ×1.2', '#ffd24a', 0.5, 0.2);
      World.camKick(0.10, 0.26);
      UI.shake(0.35);
      try { SFX.sfx('fanfare'); } catch (e) {}
    }
    if (D.rushT > 0) D.rushT = Math.max(0, D.rushT - dt);
    // （揽客吆喝已按用户要求去掉：夜市环境声里已经有人声，再叠老板吆喝就吵了）
    // 鼓点
    D.beat = (D.beat + dt / CFG.beatCycle) % 1;
    // 客人：地上堆的残渣越多，路过的人越少
    D.spawnT -= dt;
    if (D.spawnT <= 0) {
      spawnCustomer();
      var litterMul = Math.max(0.55, 1 - (D.litter || 0) * 0.09);
      D.spawnT = Math.max(1.8, 3.6 / (mods.traffic * litterMul * (S.shop ? 1.25 : 1) * D.boostMul * betTraffic() * (D.rushT > 0 ? 2 : 1)));
      if ((D.litter || 0) >= 3 && !D._litterWarn) {
        D._litterWarn = 1;
        UI.float('地上堆满垃圾 · 客流下降', '#ffb066', 0.5, 0.28);
      }
    }
    customerTick(dt);

    if (!D.dish) { if (D._sz) { D._sz = 0; try { SFX.sizzle(0); } catch (e) {} } }
    else {
      var sz = D.burned01 > 0 ? 0 : Math.min(1, 0.3 + D.doneness / 100 * 0.7);
      if (Math.abs(sz - (D._sz || 0)) > 0.12) { D._sz = sz; try { SFX.sizzle(sz); } catch (e) {} }
    }

    // 锅
    if (D.dish) {
      // 只有小火是“到平台就停住”的安全档；中火/猛火都能烧过绿区顶，进入糊锅区
      // 教程期统一封在 perfectHi，不让新手第一天就糊锅
      // 只有小火是“到绿区顶就停住”的安全档；中火/猛火都能烧过绿区顶，进入糊锅区
      // 教程期统一封在绿区顶，不让新手第一天就糊锅
      var bd = band();
      var cap = tutSafe() ? bd[1] : (D.heat.key === 'low' ? bd[1] : CFG.burnAt);
      var dirtyMul = D.panDirty ? 1.25 : 1;   // 脏锅升温快、也更容易糊
      if (D.doneness < cap) D.doneness = Math.min(cap, D.doneness + D.heat.rate * dt * (mods.heat || 1) * ((D.dish && D.dish.heat) || 1) * dirtyMul);
      if (D.doneness >= bd[1] && D.heat.burnMul > 0 && !tutSafe()) {
        D.burned01 += 0.055 * D.heat.burnMul * dt * (D.doneness - bd[1] + 1) * (D.panDirty ? 1.5 : 1);
      }
      if (D.seasonCd > 0) D.seasonCd = Math.max(0, D.seasonCd - dt);
      // 翻面/油炸的窗口提示用玩法时钟（以前靠 setTimeout 挂真实时间，快进/卡帧时会错位）
      var tnow = nowMs();
      if (D.verb === 'flip' && D.flipOpenAt && D.flipCue !== D.flipOpenAt && tnow >= D.flipOpenAt && tnow <= D.flipCloseAt) {
        D.flipCue = D.flipOpenAt;
        UI.float('这一面焦了 · 点右侧「翻面」', '#ffd86b', 0.5, 0.6); haptic(8);
      }
      if (D.verb === 'fry' && D.fryOpenAt && D.fryCue !== D.fryOpenAt && tnow >= D.fryOpenAt && tnow <= D.fryCloseAt) {
        D.fryCue = D.fryOpenAt;
        UI.float('油开了 · 冒泡就捞！', '#ffd86b', 0.5, 0.6); haptic(8);
      }
      if (D.rescuePending) { D.rescueLeft -= dt; if (D.rescueLeft <= 0) burnDoom(); }
      else if (D.burned01 >= 1) burnFail();
      else if (D.doneness >= bd[0] && !D.readySince) D.readySince = nowMs();
      World.setFood(true, D.doneness);
    }

    // 店铺限时营业（没巡检，但有营业时长上限）
    if (D.limit > 0) {
      D.shopT = Math.max(0, D.shopT - dt);
      if (D.shopT <= 0) { D.packHeld = false; settle('close'); return; }
    }

    // 巡查（有店铺不涨）
    if (mods.place && mods.place.patrol > 0) {
      // 事件「线路检修停电」：当晚随机时刻遮住锅面 5 秒，只管视觉，操作不受影响
      if (D.blackoutAt) {
        D.nightT = (D.nightT || 0) + dt;
        if (!D.blackoutDone && D.nightT >= D.blackoutAt) { D.blackoutDone = true; D.blackoutEnd = D.nightT + 5; }
      }
      var dayMul = 1 + Math.min(0.9, 0.035 * ((S.day || 1) - 1));   // 缓一点：涨太狠会把天数压短，收入增长反而被吃掉   // 天数越高查得越紧，第 1 天最宽松
      var rate = CFG.patrolBase * dayMul * mods.place.patrol * mods.patrolMul * (D.wind || 1) * (1 + 0.15 * (S.won || 0));
      if (tutSafe()) rate *= 0.55;   // 教程期巡查减半，留出学操作的时间
      // 兜底：任何叠乘都不能让一晚短于 55 秒（商场 × 大风抖动 × 联查周会到 50 秒以下）
      rate = Math.min(rate, 100 / 55);
      D.patrol = Math.min(100, D.patrol + rate * dt);
      if (D.patrol >= 100 && S.phase === 'serve') {
        startAlert();
      }
    }
    // 收摊（随时可走）
    if (D.packHeld) packTick(dt);
    else if (D.packProg > 0 && D.packProg < 1) D.packProg = Math.max(0, D.packProg - dt * 0.22);

    UI.serveTick(D);
    if (UI.tutTick) UI.tutTick(S, D);
  }

  /* 追逐三段：
     ① 起步（0~3.6s）冲刺拉开距离——教玩家「按住」
     ② 岔路（3.6~5.2s）随机左右巷口，1.6 秒内切到正确一侧：对 +7m，错 -6.5m
     ③ 收尾（5.2s 之后）继续冲刺，差距到 chaseEscape 就逃掉
     这样做的好：失败不再是「手慢」，而是「看错方向」，玩家会怪自己而不是怪游戏。 */
  function chaseTick(dt) {
    if (!D.__chaseInit) { D.__chaseInit = 1; D.stamina = Math.max(D.stamina || 0, 22); }
    var safe = tutSafe();
    var holding = D.sprint && (D.stamina > 0 || safe);
    var sp = CFG.rideBase * mods.speed * (holding ? 1.62 : 1.0);
    D.speed += (sp - D.speed) * Math.min(1, dt * 2.4);
    D.carryDist += D.speed * dt;
    if (holding && !safe) D.stamina = Math.max(0, D.stamina - CFG.sprintCost * dt * (mods.stamCost || 1));

    D.chaseT = (D.chaseT || 0) + dt;
    var delta = holding ? 2.5 * mods.speed : -1.7;
    // 体力见底不再等于必被抓：慢速流失，看错巷子才是主要死因（原来 0 体力 2.3 秒必没收）
    if (D.stamina <= 0 && !safe) delta = -0.75;
    if (safe) delta = holding ? 2.4 : -0.9;   // 教程期：按住就一定甩得掉，松手也不会被一口吃掉

    // ② 岔路：只在窗口内判定一次
    if (!D.alley && D.chaseT >= CFG.chaseAlleyAt) {
      D.alley = { side: Math.random() < 0.5 ? -1 : 1, t: 0, done: false };
      UI.float(D.alley.side < 0 ? '◀ 左巷！' : '右巷！▶', '#bfe6ff', 0.5, 0.24);
      try { SFX.sfx('whoosh'); } catch (e) {}
    }
    if (D.alley && !D.alley.done) {
      D.alley.t += dt;
      if ((D.lane || 0) === D.alley.side) {
        D.alley.done = true;
        D.chaserGap += CFG.chaseAlleyGood;
        UI.float('钻进去了！+' + CFG.chaseAlleyGood + 'm', '#8cf59a', 0.5, 0.4);
        World.camKick(0.12, 0.24);
        haptic(20);
        try { SFX.sfx('fanfare'); } catch (e) {}
      } else if (D.alley.t >= CFG.chaseAlleyWin * (safe ? 1.8 : 1)) {
        D.alley.done = true;
        D.chaserGap -= CFG.chaseAlleyBad;
        UI.float('走错了…-' + CFG.chaseAlleyBad + 'm', '#ff8a6a', 0.5, 0.4);
        UI.shake(0.5);
        World.camKick(0.18, 0.2);
        haptic(40);
        try { SFX.sfx('bump'); } catch (e) {}
      }
    }

    D.chaserGap += delta * dt;
    if (D.chaserGap > CFG.chaseEscape) { escapedChase(); return; }
    if (D.chaserGap <= 0.8) { caughtByChaser(); return; }
    World.chaserPlace(World.ST.chaseZ0 + D.carryDist - D.chaserGap - 3.0, true);
    UI.chaseTick(D);
  }

  /* ---------------------------------------------------------------- 工具 */
  function fmtMoney(n) {
    n = Math.round(n);
    if (n >= 10000) return (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + '万';
    return String(n);
  }

  /* ---------------------------------------------------------------- 输入 */
  function holdRide(on) { if (D) D.holdRide = !!on; }
  function holdPack(on) {
    if (!D) return;
    D.packHeld = !!on;
    if (on && D.phase === 'serve') { /* 随时能收 */ }
  }
  function sprint(on) { if (D) D.sprint = !!on; }
  function chaseHint() {
    if (!D || S.phase !== 'chase' || !D.alley || D.alley.done) return null;
    return { side: D.alley.side, left: Math.max(0, CFG.chaseAlleyWin - D.alley.t) };
  }

  function maybeTutorial() {
    // 只在「真正第一次玩」的时候出现：没看过教程、还是第一天、没有历史最好成绩
    if (S.tutDone || (S.day || 1) > 1 || (S.best || 0) > 0) return;
    if (UI.tutStart) UI.tutStart();
  }

  /* 教程期 = 第一天且还没走完教程。
     这几天里所有「会输」的机制都留情：不糊锅、巡查慢、追不上、结算兜底。
     目的：新手第一晚必须是赢的，输赢要等他懂了规则之后再谈。 */
  function tutSafe() { return !S.tutDone && (S.day || 1) <= 1; }

  function tutDone() { S.tutDone = true; save(CLOUD); }

  /** 存档健康度：给设置页显示（本地写没写进去、云端通不通） */
  function saveHealth() {
    var c = { available: false, lastOkAt: 0, lastCode: '', queued: false };
    try {
      if (global.Cloud && Cloud.probe) c.available = !!Cloud.probe().available;
      if (global.Cloud && Cloud.stat) {
        var s = Cloud.stat();
        c.lastOkAt = s.lastOkAt || 0; c.lastCode = s.lastCode || ''; c.queued = !!s.queued; c.tries = s.tries || 0;
      }
    } catch (e) {}
    return { at: SAVE_HEALTH.lastOk, bytes: SAVE_HEALTH.bytes, err: SAVE_HEALTH.err, bak: SAVE_HEALTH.bak, cloud: c };
  }

  /** 手动从云端拉回（本地被清后的救命口）：只在云端更新时覆盖 */
  function cloudRestore() {
    if (!global.Cloud || !Cloud.available || !Cloud.available()) {
      return Promise.resolve({ ok: false, why: 'unavailable' });
    }
    return Cloud.pull().then(function (remote) {
      if (remote && remote.__fail) return { ok: false, why: 'error' };
      if (!remote || !isFinite(+remote.t)) return { ok: false, why: 'empty' };
      var localT = 0;
      try {
        var raw = global.localStorage && localStorage.getItem(SAVE_KEY);
        if (raw) localT = +JSON.parse(raw).t || 0;
      } catch (e) {}
      if (+remote.t <= localT) return { ok: false, why: 'older', localT: localT, remoteT: +remote.t };
      applySave(remote);
      save();                     // 只落本地：这次刚从云端下来，不用回声
      try { if (UI && UI.afterCloudMerge) UI.afterCloudMerge(); } catch (e) {}
      return { ok: true, day: +remote.day || 1, money: Math.round(+remote.money || 0) };
    })['catch'](function () { return { ok: false, why: 'error' }; });
  }

  function boot() {
    load();
    /* 存栏丢失探测：曾经玩过（yanshi_ever）但本机读不到档 →
       多半是本机存储被清 / 换了容器 / 无痕模式。绝不能假装新手，否则玩家只看到“又回第一天”。 */
    var lostSave = false;
    var rolledBack = 0;              // 历史最高天数（进度回退检测）
    try {
      var ls = global.localStorage;
      if (ls) {
        if (!ls.getItem(SAVE_KEY) && ls.getItem('yanshi_ever')) lostSave = true;
        if (!ls.getItem('yanshi_ever')) { try { ls.setItem('yanshi_ever', '1'); } catch (e3) {} }
        try {
          var hist = JSON.parse(ls.getItem('yanshi_hist') || '{}') || {};
          var maxD = +hist.maxDay || 0;
          if (maxD > (S.day || 1) + 1) rolledBack = maxD;
          /* 启动计数：存储真能留住的话，这个数会随每次启动 +1；
             总是 1 → 容器的存储根本没持久化（跟“换域”效果一样，但原因不同） */
          hist.boots = (+hist.boots || 0) + 1;
          try { ls.setItem('yanshi_hist', JSON.stringify(hist)); } catch (e5) {}
        } catch (e4) {}
      }
    } catch (e2) {}
    /* 开屏补推：只在拉取“成功”之后才推（why !== 'fail'）。
       拉取失败/无网络时绝不推——那可能是重装后的空档，推上去就把云端进度盖掉了。
       覆盖的场景：结算完直接关游戏，pagehide 那次推送被 WebView 挖断 → 下次打开自动补推。 */
    cloudBoot(function (merged, why) {
      if (why === 'fail') return;
      try { save(CLOUD); } catch (e) {}
    });
    bindLifecycle();
    rollDaily();
    World.init(document.getElementById('gl'));
    if (World.applyUpgrades) World.applyUpgrades(S);
    World.setPhase('home');
    setPhase('home');
    UI.boot();
    // 上次没摆完就退出了（刷新 / 被系统回收）：当场补结算，不让一晚白干
    if (S.pendingNight) { try { settleAbandoned(S.pendingNight); } catch (e) { S.pendingNight = null; save(CLOUD); } }
    // 连签：UI 就绪后再飘字，不然被开屏盖住
    var dk = checkDaily();
    if (dk) {
      setTimeout(function () {
        if (UI.float) UI.float('连签 ' + dk.day + ' 天 · +' + fmtMoney(dk.pay), '#ffd47e', 0.5, 0.42);
        try { SFX.sfx('coin', 3); } catch (e) {}
        if (UI.refreshHome) UI.refreshHome();
      }, 700);
    }
    // 音频必须在用户手势里初始化（自动播放策略）
    try {
      var kick = function () {
        SFX.unlock();
        window.removeEventListener('pointerdown', kick, true);
        window.removeEventListener('touchstart', kick, true);
        window.removeEventListener('keydown', kick, true);
      };
      window.addEventListener('pointerdown', kick, true);
      window.addEventListener('touchstart', kick, true);
      window.addEventListener('keydown', kick, true);
      var sb = document.getElementById('sndBtn');
      if (sb) {
        sb.textContent = SFX.isMuted() ? '🔇' : '🔊';
        sb.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var m = SFX.toggleMute();
          sb.textContent = m ? '🔇' : '🔊';
          if (!m) { SFX.sfx('click'); }
        });
      }
    } catch (e) {}
    // 正常启动：回到首页 + 首次玩家跑教程
    if (lostSave) {
      /* 先试云端：能拉回来就当什么都没发生；拉不回来就给玩家一个明确解释 */
      cloudRestore().then(function (r) {
        try {
          if (r && r.ok) { UI.notice('已从云端恢复：第 ' + r.day + ' 天', '#9ce39a', 5000); return; }
          UI.notice('本机存档被清掉了（清缓存/无痕/换容器），云端没有备份 → 新开局', '#ff9b8a', 8000);
        } catch (e) {}
      });
    }
    if (S.phase !== 'result') maybeTutorial();
    if (rolledBack) {
      /* 档里只有第 S.day 天，但历史最高已经到过第 rolledBack 天 → 这不是新开局，是档回退了 */
      try { UI.notice('进度回退：现在是第 ' + (S.day || 1) + ' 天，你最高到过第 ' + rolledBack + ' 天（本机存储被清理过）', '#ffb37e', 9000); } catch (e) {}
    }
    lastT = 0;
    diagInit();
    raf = requestAnimationFrame(loop);
    var ld = document.getElementById('loading');
    if (ld) { ld.classList.add('gone'); setTimeout(function () { ld.style.display = 'none'; }, 500); }
  }

  global.Game = {
    boot: boot, S: S, CFG: CFG, DISHES: DISHES, PLACES: PLACES, UP: UP, STORE: STORE,
    clearLitter: clearLitter, wantText: wantText, dishPool: dishPool, rollWant: rollWant, sayOrder: sayOrder,
    /* 限定菜：UI 画菜架 / 限定面板 / 广告发奖用 */
    limitedList: limitedList, limitedUnlocked: limitedUnlocked, limitedGot: limitedGot, limitedLeft: limitedLeft,
    limitedPrice: limitedPrice, unlockLimited: unlockLimited, limitedDish: limitedDish,
    SHOP_PRICE: SHOP_PRICE, GOALS: GOALS,
    target: goalTarget, goalInfo: goalInfo,
    goPick: goPick, depart: depart, backHome: backHome,
    __forceReg: function (i) { __reg = (i == null ? 0 : i); },
    hotDishOf: function (d) { return DISHES[(((d || (S.day||1)) * 7 + 3) % DISHES.length)]; },
    CITY: CITY, goCity: goCity, buyCity: buyCity, leaveCity: leaveCity, departHome: departHome,
    enterShop: enterShop, shopOf: shopOf, currentShop: currentShop, finishBuy: finishBuy, miniDone: miniDone,
    MINI: MINI, miniOf: miniOf, miniDone: miniDone, rivalRank: rivalRank,
    startDish: startDish, prepOn: prepOn, prepReady: prepReady, prepState: prepState, prepPick: prepPick,
    prepCut: prepCut, prepLimit: prepLimit, prepFinish: prepFinish, prepCancel: prepCancel, tapDish: tapDish, MATS: MATS,
    PREP_MAX: PREP_MAX_PIECES,
    setHeat: setHeat, toss: toss, stir: stir, plate: plate,
    canPlate: canPlate, judgeWin: judgeWin, washPan: washPan, addSeason: addSeason, undoSeason: undoSeason, seasonMul: seasonMul,
    holdRide: holdRide, holdPack: holdPack, sprint: sprint, lane: setLane, chaseHint: chaseHint,
    fx: function () { return S.fx || "full"; },
    setFx: function (v) { S.fx = v; save(); if (UI && UI.applyFx) UI.applyFx(v); },
    bub: function () { return S.bub === 0 ? 0 : 1; },
    setBub: function (v) { S.bub = v ? 1 : 0; save(); if (UI && (UI.applyBub || UI.applyFx)) (UI.applyBub || UI.applyFx)(); },
    buy: buy, reset: reset, nextDay: nextDay, adDouble: adDouble, adBoost: adBoost, adFineBack: adFineBack,
    adTrafficNow: adTrafficNow, canAdTrafficNow: canAdTrafficNow, adBurnRescue: adBurnRescue, adPatience: adPatience,
    ACH: ACH, DG: DG, betTraffic: betTraffic, currentFine: currentFine,
    maxStep: function () { return Math.floor((CFG.fineMax - CFG.fineRate) / CFG.stayFine); },
    __alert: startAlert,   // QA：立刻触发巡检预警
    __settle: settle,      // QA：直接结束一天（reason 任意：'escape'/'caught'/'close'）
    __frame: frame,        // QA：用固定步长推进一帧（不依赖 RAF，可离线跑多日回归）
    __D: function () { return D; },   // QA：只读当日状态
    /* 一次性提示：见过就永久记住（跟存档走）。UI.tipOnce 用它做去重 */
    tipSeen: function (k) { return !!(S.seenTip && S.seenTip[k]); },
    tipMark: function (k) { if (!S.seenTip) S.seenTip = {}; S.seenTip[k] = 1; save(); },
    enterCookSandbox: function () {
      S.tutDone = true;
      startDay('alley');
      if (World.resetStall) World.resetStall();
      if (World.setCanopy) World.setCanopy(true);
      setPhase('serve');
      D.spawnT = 0.25;
      spawnCustomer();
      if (UI && UI.refreshHud) UI.refreshHud();
      return D;
    },
    triggerTestAlert: function () {
      if (!D || (S.phase !== 'serve' && S.phase !== 'alert')) return;
      if (S.phase === 'alert') {
        D.patrol = 20;
        D.packHeld = false;
        D.packProg = 0;
        setPhase('serve');
        if (UI && UI.float) UI.float('已取消测试警报', '#8cf59a', 0.5, 0.35);
        return;
      }
      D.patrol = 100;
      D.alertT = CFG.alertSecs;
      setPhase('alert');
      if (UI && UI.float) UI.float('巡检来了！长按右下「收摊」', '#ff7a5a', 0.5, 0.32);
    },
    mods: mods, judgeWin: judgeWin, band: band, fmt: fmtMoney, repMul: repMul, comboMult: comboMult, comboTip: comboTip,
    clearLitter: clearLitter, sweep: clearLitter,
    save: save, load: load, redeem: redeem, cloudBoot: cloudBoot, cloudRestore: cloudRestore, cloudSyncNow: cloudSyncNow, saveHealth: saveHealth, haptic: haptic, bindLifecycle: bindLifecycle, tutDone: tutDone, refreshHome: function () { UI.refreshHome(); },
    tutSafe: tutSafe,
    day: function () { return D; },
    now: nowMs,                 // 玩法时钟（ms）：flip/fry 窗口、出锅速度分都用它，advanceTime 快进时同源
    simMs: function () { return simMs; },
    result: function () { return lastResult; },
    phase: function () { return S.phase; },
    daily: function () { return daily; },
    previewEvent: previewEvent,
    /* 主题周：UI 要用「现在是哪个主题 / 还剩几晚 / 本轮第几轮」 */
    themeNow: function () { return themeFor(); },
    THEMES: THEMES,
    __spawn: function (place) { var _p = D ? D.place : null; if (D) D.place = place || _p; try { spawnCustomer(); } finally { if (D) D.place = _p; } },
    __regLook: regularLook,
    pendingEvent: function () { return pendingEvent; }
  };
})(window);
