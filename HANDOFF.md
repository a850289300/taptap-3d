# 交接：摆摊模拟器 · 当前状态（2026-11-30）

工程：`D:\taptap\yanshi-kaizhang\tieguo\`（源码 `src/{game,art,ui,world}.js` + `index.html`）
构建：`node tools/build.js` → `.run/local/index.html`（当前 2461.8KB）
平台：app 1098682，包 631474 已上传未绑主包位，版本草稿未提审。**严禁自行提审/上线**（见 `AGENTS.md` + `tools/safe-cli.js`）。

## 已完成（2026-11-28 → 11-30）

- 出锅评级演出、一起收钱（钞票）、今日爆款 +35%、熟客系统（3 人 + 免罚卡/爆款情报）。
- **flip/fry 熟度**：`verb3.mjs` 验证鱿鱼/牛柳/臭豆腐都能进绿区、出锅 100 分（5 单全 perfect，ERR 0）。
- **教程死锁修复**：第 8 步「扫地」依赖 `D.litter`，而 `game.js:946` 早已 `D.litter = 0`（垃圾机制停用）→ 新手卡死。删掉该步，教程 12 步 → 11 步。
- **彻底删除垃圾机制**：`index.html` 去掉 `#btnLitter` 与相关 CSS，`ui.js` 去掉灰态维护。
- **巡检时机**：原来一进教程第 8 步就吹哨（第 1 单刚下锅就被追，整晚只赚 900）。改成「出够 8 单 或 巡检自己走满」才推进；「全屏闪红」与「按住收摊」合并为一步提示。
- **每日目标缩放**：`scaleGoal` 按天从 42% 起，第 8 天回满，第 1 晚固定「出餐 8 单」。
- **竖屏 UI 修复**：点单气泡压 HUD（`top:8px` → 竖屏 `top:246px`）；菜架第一个菜被切屏（居中溢出 x=-71 → 按钮改上下两行、dock 占满屏宽，5 个菜全可见）。
- **教程气泡避让**：骑手/追逐两步气泡挪到顶部（`place:'top'`），不再挡车头与前路。

## 2026-12-09 · 限定菜（看广告解锁）

设计意图：给广告一个**内容型**回报（不是发钱/加时间那种纯数值），也让每晚有“今天有什么新鲜货”的变化。

| 项 | 实现 |
|---|---|
| 菜品 | `game.js` DISHES 尾部 4 道 `limited: 1`：`crab` 香辣蟹 ¥880 / `corn` 炭烤玉米 ¥210 / `oyster` 蒜蓉生蚝 ¥720 / `brain` 麻辣脑花 ¥520。`unlock: 99` 不进天数序列、不常驻菜架 |
| 轮换 | `limitedToday()` = `(day + streak) % 4`，同一晚重进不变，跨天自动换 |
| 解锁 | `unlockLimited(byCash)`：记 `S.limOpen` + `S.limDay`（哪一天解锁的），跨天自动失效；顺带写 `S.dex[id]=1` |
| 广告 | 菜架上那张“上锁但可点”的卡（`.dish.lim-lock`）→ `adUnlockDish()` → `Ads.showRewarded`，只在 `onReward` 发奖 |
| 降级 | `Ads.ready()` 为假（H5 预览 / 未配广告位）→ 现钱解锁，价格 `base×3`（蟹 2640 / 玉米 630 / 蚝 2160 / 脑花 1560），按钮上直接写价格 |
| 入池 | `dishPool()` 只在今晚已解锁时 push 限定菜；点单权重 ×2.2（当晚是主打） |
| 成就不绑广告 | 「百味封神」`skips limited`，仍是 12 道常驻菜全神级 |
| 首次引导 | `S.seenTip.limIntro` 第一次出现卡片时飘一行「限定菜 · 点这张卡看广告解锁今晚」 |

验证：`.run/probe-lim.mjs`（轮换 / 现钱解锁 / 入池 / 跨天失效 / 存档）、`.run/probe-adpath.mjs`（伪 `Ads.showRewarded` → 钱不变、`calls=1`、解锁成功、卡片消失；图鉴显示「限定 · 看广告解锁」）。`node tools/regress.mjs` 0 错误 144fps。

## 验证工具

- `.run/sim5.mjs <反应ms> <天数> <步长ms>`：0 存档 → 教程 → 连续 N 天全流程机器人。例：`node .run/sim5.mjs 50 12 34`（完美）、`node .run/sim5.mjs 700 5 50`（人速）。
- `.run/simdbg.mjs`：逐帧诊断（phase / 锅 / 队列 / 教程步）。
- `.run/verb3.mjs`：flip/fry 回归。
- `.run/shots.mjs`、`.run/shots-land.mjs`、`.run/shot-portrait-serve.mjs`：截图（竖屏 390×844 / 横屏 844×390）。
- 最近一次全流程：教程 11 步全走完、`tutDone true`、ERR 0、caught 0；12 天在第 11 天破 100 万。
- DISHES 索引：0 rice / 1 coldnoodle / 2 noodle / 3 chowmein / **4 stinky(fry)** / 5 bean / 6 hotsour / **7 squid(flip)** / 8 tofu / 9 chicken / 10 scallop / **11 beef(flip)** / 12 crab / 13 corn / 14 oyster / 15 brain（后 4 道 `limited`，只在广告解锁后当晚入池）。
  注意菜架只摆「已解锁的菜」+1 个灰色 teaser，**按钮顺序 ≠ DISHES 下标**，脚本里请按 `#shelf button.dish[data-dish="<id>"]` 找。

## 数值改动（2026-11-30 晚已落地，用户拍板）

| 改动 | 内容 |
|---|---|
| 单价封顶 | `CFG.priceCap = 12`（`base×12`）→ 牛柳最高 ¥9,600、扇贝 ¥7,920、炒饭 ¥1,800 |
| 中长期去处 | 三轮车 Lv6 冷链车 ¥12 万 / Lv7 夜市旺位 ¥30 万；新增「摊位装修」5 级共 ¥126 万（6/15/35/70 万） |
| 成就 | 新增「百味封神」：12 道菜全神级，一次性 ¥80,000 |
| 巡检速率 | `CFG.patrolBase` 0.62 → **0.85**（老街 ≈145s / 主街 ≈100s / 商场 ≈83s） |

实测（`node .run/sim5.mjs 50 14 34`，ERR 0）：

```
d1  8单 ¥11,547 → 存 13,247
d4 29单 ¥63,751 → 存 90,911
d5 25单 ¥88,046 → 存116,157（bike5 wok4 stall3：原“买满点”，现在才刚起步）
d8 15单 ¥83,252 → 存225,248（bike6）
d11 30单 ¥126,165 → 存393,608（deco2）
d14 23单 ¥91,492 → 存301,601（deco3）
```

→ **100 万约在第 21 天**（目标 18–22 天）。人速 5 天：7,788 / 20,886 / 40,992 / 69,884 / 103,556，巡检每晚 70–190s 必触发，不再是“玩家自己收摊”。

同步修的 UI bug：升级面板竖屏固定 346px 且 `#upList{overflow:visible}`，加了两行后「折叠摊/摊位装修/盘店」看不见也点不到 → 竖屏改 `height:auto` + `max-height` + 面板内可滚（`.run/up-p.png` 验证 5 行全可见）。

## 爽感层（2026-11-30 晚第二批，已完成并验证）

针对「20fps 太卡」+「要爽、要上头」两件事：

**帧率（已不再是慢动作）**
- `game.js` 主循环已改为固定子步：`SUB = 0.034`，单帧最多接 `0.1s`，超出部分拆最多 3 个子步逐次推 → **10fps 以上都不降速**，只有切后台/巨卡才丢帧。旧文档里“<20fps 慢放”的描述已过期。
- `world.js` 有自动画质三档（`docs: 1.5/1.75/2.0`，`steam` 5/8/12，阴影开关）+ 迟滞（降档 1 个窗口，升档要连续 4 个窗口），可用 `?q=low|mid|high` 强制。

**打击感**
- 顿帧 `hit-stop`：`game.js` `frame()` 开头 `if (D.hitStop > 0) { D.hitStop -= dt; World.update(0, D); return; }`；神级出锅 0.07s、连击阶梓那一下 0.11s。
- 神级出锅同时触发 `#flash` 白闪 90ms。

**连击阶梓（3 / 6 / 10 / 15）**
- `ui.js` `comboBoom(n)`：`#comboPill` 弹跳（`boom/boom2/boom3` 三档配色）+ 全屏黄边 `.combo-glow` 0.62s + 浮字「连击 ×6 · 手速开了！」+ `SFX.sfx('combo', lv)` 上行三和弦（lv3 加噪声炸）。
- `audio.js` 新增 `combo(lv)` 与 `tick()`。

**巡查临界预警**
- 82% 起：`#danger.warn` 红色内框呼吸（`dangerEdge` 0.62s）+ 边缘染色 + `SFX.sfx('tick')` 心跳，间隔随危险度 26→12 帧收紧。之前只有 100% 才吹哨，玩家感觉“莫名被抓”。
- `sfx('tick')` 的红色内框在 `showResult()` 开头清除（否则会红着进结算页）。

**结算页「差一点」钩子**（`ui.js` showResult）
- 新纪录横幅：`🎉 新纪录 · 比之前最好的一晚多 ¥8,100`（`S.bestNet`，`settle()` 写入 `lastResult.record/prevBestNet`）+ `recPop` 弹入 + 数钱音。
- 下一目标行：`🛠 再赚 ¥1万 就能换灯箱招牌 · 🔥 明天铁板鱿鱼是爆款 · 卖它多拿 35%`。

**同时修掉的三个真 bug**
1. **竖屏结算页重叠**：`@media (orientation:portrait)` 里只写了 `#scResult .res-box{display:flex}`，8 个块挤成一行互相叠字（`direction` 仍是 row）。重写为单列 + `order` 重排 + 面板内滚动 + `btnNext` sticky；`.res-stats` 因 `align-self:start` 缩成半宽，用 `.res-box>*{align-self:stretch}` 修。
2. **教程气泡跟着换屏不消失**：`tutScreen()` 从 `scHome` 开始找，而结算/升级是盖在首页上的遮罩 → 首页先被命中，结算页被当成首页，气泡留在结算页。改为**逆序（最上层优先）**查找，并在 `tutTick` 里按 60ms 节流同步 `hide`。
3. **新纪录用了 `burst()`**：那是炒菜页 48px 描边大字，放结算页整页被盖住 → 换成 `recPop` + `coins(3)`。

验证脚本：`.run/juice.mjs`（连击→巡查→结算三连，输出 `boom/warn/hook` 三项断言 + `j-combo.png`/`j-warn.png`/`j-result.png`）、`.run/rec.mjs`（新纪录横幅，`j-rec.png`）、`.run/dbg2.mjs`（屏幕判定/气泡显隐/明细卡片 rect）。`node .run/sim5.mjs 50 3 34` → `tutDone true`、ERR 0。

**装修看得见（deco Lv1-5）**
- `art.js` 新增 `deco()`，按等级四个外观件：L2 灯箱招牌（自发光箱体 + 点光）、L3 台沿灯带 + 两张小桌椅、L4 不锈钢台面（会反光的镜面，夜晚最明显）、L5 霓虹爱心打卡位 + 立牌 + 盆栽。
- `world.js`：`decoGroup = A.deco()` 挂到 `stallGroup`，`applyUpgrades()` 里按 `st.deco` 开关（`dp.lightbox/strip/furniture/steel/spot`）。
- 教训：灯箱第一版挂在台面正前方 2.0m 高、宽 2.8m，第一人称下正好在脸前，整块挡住街景（“装修”变遮眼板）→ 缩到 1.28×0.26、挤到左侧立柱旁、斜 0.62 弧度朝街。
- 验证：`.run/deco.mjs` → `deco-L1..L5.png`（L5 可见镜面台面）；`.run/isolate.mjs` → `iso-no-*.png`（逐个隐藏定位是哪件模型）。

## 横屏专属（用户 2026-12-01 指令：只考虑横屏，不再向竖屏投入）

- **竖屏已彻底移除**：`index.html` 里 8 段 `@media (orientation:portrait)` 全部删除；新增 `#rotMask`（竖屏时铺满画面的「请把手机横过来」），`ui.js boot()` 里在第一次 `pointerdown` 时尝试 `screen.orientation.lock('landscape')`（失败忽略，iOS 不支持）。
- 结算页 `#scResult .res-box` 现在是唯一真源（横屏三列，`grid-template-rows:auto auto minmax(0,1fr) auto auto`，宽 `min(768px,96vw)`、高 `calc(100vh - 10px)`）；文件下方那份旧 `@media(landscape) .res-box` 覆盖已删除，避免两处 grid 互相打架。实浏 844×390：`scrollH == clientH == 364`。
- 阅读页不再露 HUD：`body.page-read` / `body[data-phase="result"]` / `body:has(#scResult:not(.hide))` 三路选择器隐藏 `.serve-top/.serve-left/#hud/.flame-valve/.btn-pack/.wok-*-btn`（旧版结算页左边缘还露着半截巡查/擂台/排队/连击）。
- 摆摊相机拆双机位（`world.js` serve 分支）：手空着时远景 `pos(stallX+2.30,2.30,wz+1.35) → look(stallX-2.30,1.20,wz-0.30)`（整条夜市入画）；下锅后（`__D().dish` 或 `burnT>0`）回俯视近景 `pos(stallX+1.15,2.42,wz+0.02) → look(stallX-1.05,0.97,wz)`。
- **浮字分区**（`ui.js` `LANE`）：`event 0.185 / combo 0.315 / order 0.435 / wok 0.62`，排队方向从向上（会爬到教程条）改为向下；`float()` 加深底 + 阴影；`@keyframes fl` 7% 就到满透明度（旧版 0→20% 空跑 190ms）；连击浮字走 `LANE.combo`，点单/催促/客人走了走 `LANE.order`，夜间事件走 `LANE.event`。
- **买升级有演出了**：`game.js` 新增 `upDelta(key,lv)`（bike 单价/车速/体力，wok 绿区/熟得快/单价，stall 收摊/被查，deco 客流/单价/被查）+ `buy()` 调 `UI.upFx({icon,name,tier,lv,max,lines})`；`ui.js` `upFx()` 弹卡 1.7s 自走，CSS `.up-fx/.uf-card` 从屏幕中下方弹起，不拦操作。
- 验证：`.run/p0.mjs`（买铁锅→弹卡断言 + 竖屏遮罩断言，图 `.run/p0-upfx.png` / `.run/p0-rot.png`）、`.run/pr.mjs`（settle 后 HUD 计算样式全为 none）、`.run/juice-land.mjs`（横屏三连截图）。构建 2469.2KB，`sim5.mjs 50 2 34` → `tutDone true`、ERR 0。

## 第三批（2026-12-01 下午，5 项已全部落地并验证）

| 项 | 改了什么 | 验证 |
|---|---|---|
| 装修看得见 | `art.js deco()` 重摆：L2 灯箱挤到左侧立柱（1.28×0.30，`signBoard` 双面朝 +x，卖家侧可见）；L3 灯带挂台沿 `y=1.28`、桌椅挪到 `x=-3.40`（台面遮挡带以外）；L4 不锈钢台面；L5 霓虹爱心（`(-2.52,1.90,1.45)`）+ A 字立牌 + 盆栽 | `.run/deco.mjs` → `j-deco1.png` / `j-deco5.png`，L1/L5 棚布色与桌椅数量可见差异 |
| 连击给小费（不是客流） | `game.js` `comboTip()`：`combo>=8` 起 `1+(c-7)*0.03` 封顶 ×1.30，乘进 `plate()` 的 price；`#comboPill` 显示「连击 ×1.48 · 小费+12%」 | 实测 d5=100,564 / 72,613 / 110,033（3 seed）；旧“客流”版同为 8 单却穷一半 |
| 夜市环境音 | `audio.js` 新增 `amb(mode)`（`night` 油锅/人流底噪，`low` 压低），`showPhase`/`game.boot` 跟随阶段开关；`SFX.debug()` 仍可用 | `verify2.mjs` → `{ok:true,state:'running'}` |
| 没收实物演出 | `ui.js seize(amount)`：清空钞票堆 + 屏震 0.26s + 9 张 💵 往左下被抱飞出画 + 浮字「🚨 被查 没收 ¥X」+ `sfx('lose')`；`game.js settle()` 在 `D.caught && D.fine>0` 时调用 | `verify2.mjs` → `{bills:9, float:true, cashPile:false}`，图 `.run/j-seize.png` |
| 教程 11 → 7 步 | 删「选夜市」步（pick 卡片本身写人流/巡检）；「翻炒」+「出锅」合并；「辣度」+「多撑几单」合并；「收摊」+「逃跑」合并 | `TUT` 步数断言 7；`sim5.mjs 50 4 34` → `tutDone true`、day1 8 单、ERR 0 |

**教程第 5 步的陷阱（改的时候踩过）**：合并后如果「辣度」步在 3 单就放行，下一步的 `enter` 会立刻吹哨，新手第一晚只卖 3 单、`carry 346`（实测）。所以它的 `done` 必须是「辣度已试过 **且** 出够 8 单」，或已 alert/chase/result。

**连击奖励的第二个陷阱**：第一版把连击加成做成“8 连 +15% 客流”。排队上限才 4 人，多来的人直接变成走掉客人（扣口碑），结果 5 天存款 116K → 50K——奖励反而成了惩罚。已改成 
`comboTip()` 小费加成（8 连起，封顶 ×1.30），乘到已经做成的那一单上；
`comboTraffic()` 保留但恒返 1（接口不动，方便以后再让连击影响别的系统）。

构建：`node tools/build.js` → 2477.2KB。

## 铁板鲏鱼无法出锅（2026-12-04 凌晨，已修，发包 694897）

用户原话：`铁板鲏鱼无法出锅`。

**根因（纯 UI 死局，逻辑本身是好的）**：`tieguo/src/ui.js` 每帧刷新三个动作键，两个条件叠在一起就成了“永远没有出锅键”：
- `#btnPlate` 被无条件 `classList.add('hide')`（旧版遗留，出锅入口早就不使用它了）；
- `#btnToss`（熟了会变「出锅」）的条件是 `...(&& !(D.dish && (D.verb === 'flip' || D.verb === 'fry')))` —— **flip/fry 类整类被排除**；
- `#btnFlip`（翻面/捞）在这一类里无条件显示，且它永远只调 `G.stir(1)`。

结果：鲏鱼、牛柳、油炋豆腐这类，熟度到 100 也没有任何一个能点的出锅键。实测脚本 `tools/_squid.mjs` 里 `Game.canPlate()` 在 t=9s 就已经 true，但三个键分别是 hidden/hidden/shown。

**修法**（`ui.js` 两处）：
- `#btnFlip` 的 `fbShow` 加 `&& !canServe` —— 熟了就把位置让出来；
- `#btnToss` 的 `tsShow` 改成 `(!D.dish || !(flip/fry) || canServe)` —— 熟了就算 flip/fry 也显示。

现在只存在“一个动作键”：未熟 flip/fry →「翻面 N/N」/「炸到冒泡」；熟了 →「✅ 出锅」。
验证输出：`t=9 {..."can":true,"flip":"hidden","toss":"shown","tossLbl":"✅ 出锅"}`，随后 `#btnToss.click()` → `afterDish:null, served:1`。

**发新包**：build 3886.8KB → zip 2024.5KB → **package_id 694897**（未绑版本、未提审），自测码 `.run/qr694897.png`。
新增工具：`tools/_squid.mjs`（鲏鱼出锅探测）、`tools/_lastpkg.mjs`（取最新包 id 并写入 `.run/qrdata.json`，避开 PowerShell 重定向写 UTF-16 的坑）。

## 教程第 11 步死锁（2026-12-03 晚，已修，并发包 692140）

用户截图反馈原话：`到这一步拉住无法继续了` —— 升级面板里 11/11，提示“钱还不够”，整屏卡住出不去。

**两个叠加的根因**：
1. `ui.js` 第 11 步 `done()` 只认“买了升级”或“已经出门”（`S.phase` 变成 ride/serve/...）。
   可教程第一晚结束时手上只有 ¥1252，最便宜的锅差 ¥748，三轮车差 ¥248 —— 手滑的话一样都买不起，`done` 永远不成立。
2. **唯一退路`#upBack`（回屋）被平台浮层盖住**：三处 CSS 都把它钉在面板右上角（`index.html:406`、`2052`、`2336`），
   而 TapTap 运行时会在右上角注入“当前版本仅用于内部开发测试”的提示框，`elementFromPoint` 实测命中的是平台浮层，不是按钮 → 点不动。

**修法**：
- `index.html`：`#upBack` 改成面板**底部整行按钮**（样式表最末尾用 `!important` 覆盖前三处定位），文案改「回屋 · 出去攒钱」。
- `ui.js` 第 11 步：新增 `tutUpSeen`。`scUp` 时置 true，之后回到 `scHome` 超过 600ms 就算过 ——
  “打开看过升级面板 + 回屋”即视为完成，买不买得起不再卡人。`selFn` 在“一样都买不起”时改指 `#upBack`（不再指一个点不动的行），
  `textFn` 改说「这些还都买不起 —— 点下面『回屋 · 出去攒钱』」。
- 验证工具 `tools/_tutprobe.mjs`：`UI.__tutGo(10)` + 钱 1252 造出真实处境，断言三件事：
  `hitIsBack: true`（按钮真能点，不被遮）、点一下后 `scr=scHome / active=false / i=11 / tutDone=true`（教程正常结束）。
- 回归：`build` 3886.5KB、`regress.mjs` 全流程 0 错误 FPS 143。注意：**`regress.mjs` 需先 `node tools/serve.js`（8788）**，否则 `ERR_CONNECTION_REFUSED`。
- 发新包：`.run/tieguo.zip` 2024.4KB → **package_id 692140**（仍只上传、未绑版本、未提审），自测码 `.run/qr692140.png`。

## 上传与验证（2026-12-03 晚，只上传、未提审）

- 用户当次指令：`你先打包上传，但是不要提审` → 只执行 build → package → upload-h5-package。
- **修了一个必现的打包坑**：`tools/package.js` 自己的 `FILES` 列表漏了新增的 `src/textures.js`（画风 A 拆分出来的程序化贴图模块），构建断言直接 `未内联的 script，上传后必然 404` exit 1。已补在第 12 项（`figures.js` 之后），与 `tools/build.js` 的列表保持一致。教训重申：**新增 src 文件必须两个列表一起加**。
- 构建：`node tools/build.js` → `.run/local/index.html` 3885.1KB（SDK 注入 adRewarded/adInterstitial `1054323`、leaderboard `hlirgnz1fxsnhj100n`）。
- 打包：`node tools/package.js` → `.run/tieguo.zip` **2023.8KB**（2,072,389 字节；比上一包 671329 的 1118KB 大约翻倍，因为 7 张立绘 + 程序化贴图模块进包了）。
- 上传：`node tools/safe-cli.js upload-h5-package .run/tieguo.zip --dev-id 415251 --app-id 1098682 --screen-orientation 0 --yes` → **`package_id 691788`**（回执里 `readinessCheck.bound=false`、`bindable=true`）。
- 自测码：`.run/qrdata.json` 改成 `{"package_id":691788}` → `node tools/safe-cli.js test-qr-code --data "@.run/qrdata.json" --dev-id 415251 --app-id 1098682 -o .run/qr691788.png`（注意：`test-qr-code` 需要 `--dev-id`，只给 `--data` 会报 `--dev-id is required`）。
- **没有执行** `create-h5-package-version` / `select-package` / `submit-app-review`；包只是躺在包列表里，线上版本未动。

## 上传与验证（2026-12-01 晚）

- **包体已上传，未提审**：`node tools/safe-cli.js upload-h5-package .run/tieguo.zip --dev-id 415251 --app-id 1098682 --screen-orientation 0 --yes`
  → `artifactId 279546` / `h5VersionId 650962` / `package_id 650962`（`status: ready`）。
- **draft 版本 V-20261127 当前仍绑旧包 627668**（`app list-packages` → `current_bindings[0].package_id=627668`）。
  换绑需要 `select-package`，项目门禁把它列为禁止项，必须用户当场点头。
- **包体结构正确**：`unzip -l` → 只有一个条目 `tieguo/index.html`，2,537,685 字节（zip 1,057.7KB）。按 `docs/OLD-README-1073718.md:98` 的约定：zip 根目录只能有一个目录，`index.html` 在它下面。

### 云排行榜：确认是真云端（不是本地假数据）

- 榜 ID `hlirgnz1fxsnhj100n`，代码路径 `tieguo/src/leaderboard.js` → `tap.getLeaderboardManager()`（`submitScores` / `loadLeaderboardScores` / `loadCurrentPlayerLeaderboardScore` / `openLeaderboard`，回调是 `{onSuccess, onFailure}`）。
- 注入真实签名的假 SDK 后实测：`submitScores({scores:[{leaderboardId:'hlirgnz1fxsnhj100n', score:…}]})`、`loadLeaderboardScores` 返回的 4 行会渲染进 `#cloudList`，失败时显示「云端榜读取失败，已退回本地最近 N 条」。
- 三态：`unconfigured` 隐藏整块 / `no_runtime`（浏览器直开）显示「云端榜需在 TapTap 客户端内打开」/ `ok` 正常拉取。

### 本轮修的 bug

- **弹珠台图鉴被挤成半张**（横屏 341px 高）：`index.html` 给 `#scBoard #dexList .dex` 加紧凑规则、隐藏第二条描述行 → 一屏 2 张 + 第三张可滑，截图 `.run/j-board2.png`。
- **天空一条红带（彻底修，取代上一条只抬高度的临时方案）**：棚布不是位置问题——摆摊机位就在棚下，相机离棚布 0.3m、只差 0.5m 高，整块条纹棚布会被压成横贯 `y 0.10~0.22` 的红带。现在 `art.js` 把 `awning` + `valance` 装进 `roof` 组（`stallParts.roof`），`world.js` 的 `setPose()` 在 `serve`/`alert` 机位隐藏它（和 4 根立柱同样处理），支摊/结算/骑行机位照旧显示。验证：`.run/scene/band-844x390-0.png`（摆摊无红带）、`band-setup.png` / `band-result.png`（棚布仍在）。

### 验证方式（复现用）

| 脚本 | 作用 |
|---|---|
| `tools/_resultshot.mjs <tag>` | 跑 3 单不同备菜（河粉/炒面/臭豆腐）后 `Game.__settle('escape')`，拍结算页 + 打印文案（验证刀工艺行） |
| `tools/scenes-shot.mjs <tag>` | 首页/炒菜/顾客近景/夜街/设置/骑车 六张（顺序已修正，不会卡弹窗） |
| `tools/prep2-shot.mjs <tag> <索引列表>` | 指定菜走备菜流程出图；索引 `0 rice,1 egg,2 noodle,3 chowmein,4 stinky,5 bean,6 hotsour,7 squid,8 tofu,9 chicken,10 scallop,11 beef` |
| `tools/_bandprobe.mjs 844 390 serve` | 摆摊机位出图 + 列出压住画面上沿的网格（投影包围盒）。修棚布/遮挡类问题时先跑它 |
| `tools/_probe.mjs` | 只进一次摆摊场景，抓 pageerror + 扫全场材质（`map` 传错成材质就报 `bad`），改材质后快验 |
| `.run/cook-prod.mjs` | 真鼠标路径下锅/翻炒/扬手出锅（`#shelf button.dish`，不是 `data-dish="0"`） |
| `.run/cloud-check2.mjs` | 弹珠台图鉴排版断言 + 截图 |
| `.run/shot-serve.mjs` | 棚布 fix 后 serve 截图 |

**诊断脚本陷阱**：假 `tap` 的 `getCloudSaveManager()` 必须用 `success/fail`（真实 SDK 签名）。写成 `o.callback.onSuccess` 会在自动存档时报 `Cannot read properties of undefined (reading 'onSuccess')`，**看着像产品 bug，其实是 mock 的 bug**（已踩过一次，别重复）。

## 第四批（2026-12-01 晚，真机反馈后）

### 横屏视觉遮挡（用户手机截图：菜架顶到屏幕外、压在「收摊」上）
- `tieguo/index.html`：`#scServe .serve-dock` 从“居中 + `max-width:min(440px,100vw-156px)`”改成 **`left:12px; right:78px; transform:none; max-width:none`**，右边固定给「收摊」留位；`#shelf` 改 `overflow-x:auto` + 隐藏滚动条（7 道菜→横向滑动，不再被裁掉）。
- 锅边提示 `#potHint` 下移，不再盖在锅面上；`body.verb-flip-mode` 在铁板/油炸时藏掉「颠锅」。
- 注意：手机截图里点单卡被压住的部分是 **TapTap 客户端开发模式浮层**（右上 `⋯/⊙` + “当前版本仅用于内部开发测试”），正式版没有，不要去迁就它改布局。

### 铁板鱿鱼“没有翻面操作”（用户 m01872）
根因两条，都已修：
1. **没有可见的翻面键** —— 以前只能点 3D 锅面（`document` 上的 `pointerdown` → `G.stir(0.9)`），锅里没有任何可点提示，玩家不会去点。
   新增 `index.html` `#btnFlip`（`.wok-flip-btn`，位于锅右侧 `right:-126px;top:50%`，与「出锅」同一条拇指区）：`flip` 类显示「翻面 N/M」、`fry` 类显示「捞起来/等着下油」；窗口打开时按钮变金色 + `conic-gradient` 环形倒计时（`--p` 由 `ui.js` 每帧写）+ 脉冲。点击走 `G.stir(1)`。
2. **翻面根本不进评分** —— `game.js` `plate()` 里 `stirScore` 一直用 `stirCount`，而 flips/fry 在 `startDish` 时把 `stirCount` 预置成 `CFG.stirNeed`，等于“翻不翻都 30 分”。改成：`verb==='flip'` 时 `stirScore = min(30, flipN/flipNeed*30)`，少翻一面 `doneScore -= 12`，并在结算备注里写「只翻了一面 N/M」；`verb==='fry'` 时 `fryDone ? 30 : 12`。
3. 顺带修：**窗口错过一次就再也不开**（`stir()` 的 else 分支只加 `tossTotal`，不重排 `flipOpenAt`），玩家看到「翻面 0/2」却怎么点都没反应。现在错过 900ms 后再开 640ms 窗口（`D.flipCue=0` 让 cue 重新浮字）。

实测（`.run/flip.mjs`，844×390，铁板鱿鱼）：翻满 2 次 → `score 100`；一次不翻 → `score 46`，结算备注带「只翻了一面 0/2」。`errs []`。

### 本轮包体
- `node tools/package.js` + `upload-h5-package` → **`package_id 653756`**（`status: ready`）。
- draft 版本仍绑 `627668`（`current_bindings[0].package_id=627668`），换绑需 `select-package`，门禁禁止，等用户点头。
- 回归：`.run/sim5.mjs 50 3 34` → `tutDone true`、`ERR 0 []`；`node tools/build.js` → 2483.5KB。

## 第五批（2026-12-01 深夜，桌面现金 + 第三玩法确认）

### 台面钞票：看见钱、收钱有手感（用户：「看不到钞票在桌面上，没有收钞票的爽感」）
- `tieguo/src/world.js` 新增现金模块：`cashTexture()`（256×128 canvas 红票子：渐变红底 + 金边 + 头像圆 + `100` / `¥`）、`cashNote(amount)`、`cashSweep()`、`cashSeize()`、`cashClear()`，导出到 `World.{cashNote,cashSweep,cashSeize,cashClear,cashCount}`。
  - 规格：`PlaneGeometry(0.235, 0.112)`、`CASH_Y = 0.952`、最多 12 张（`CASH_MAX`）；金额决定张数：`>=420 → 3`、`>=200 → 2`、其余 1。
  - 位置：`bx = -0.10 + rand*0.30`、`bz = -0.34 - rand*0.72`（锅右侧、盘子左边的空台面）。
  - 材质：`MeshStandardMaterial` + `map`/`emissiveMap` 同一张、`emissiveIntensity .45`（只靠贴图发光，不被灯光洗白）。
  - 贴图必须深红色系：第一版用了 `#f2d9cf` 浅黄纸，在暖木色台面上完全看不见。
- 落点动画（`World.update` 内循环，紧跟在抓菜飞行块之后）：`drop` 0.3s 落下 + 弹一下 → `idle`；`fly` 0.4s 二次插值飞走 + 缩小旋转，结束后 `dispose` 并从 `cashArr` 移除。
- `ui.js` `cashPile()` 现在每笔都调 `World.cashNote(amount)`；`collectCash()` 调 `World.cashSweep()`（飞向顶部 HUD 的钞票夹）+ `float('+¥xxx 收进兜里')` + `SFX.sfx('coin',3)`；`seize()` 调 `World.cashSeize()`（被查时钞票往街面方向飞走）；`clearCash()` 连带 `World.cashClear()`。
- **教程锁坑**：`body.tut-lock *` 会把所有元素设成 `pointer-events:none`，第一晚就有现金，但「收 ¥xxx」胶囊点不动。已在 `index.html` 加 `body.tut-lock #cashPile{pointer-events:auto!important;z-index:10060!important}`，并把胶囊内联样式改成 `pointer-events:auto; z-index:10060`。
- **空锅点台面也能收钱**：`ui.js` 的 `pointerup/end()` 里，`moved<20 && !D.dish && !D.panDirty` → `collectCash()`（有菜在炒时点击仍然是翻炒，不抢手势）。
- 结算：`game.js` `settle()` 未被查时 `UI.clearCash()` 收摊清桌，被查时走 `UI.seize()` 看钞票被抱走。
- 验证：`.run/cash2.mjs`（真实鼠标点 `#cashPile`：`hit:"cashPile"`、`pointer-events:auto`、点击后 `drop→fly`、700ms 后 `[]`）、`.run/cash3.mjs`（6 张落定 `idle` + 截图 `.run/cash3-table.png`、扬走帧 `.run/cash3-sweep.png`）、`.run/cash4.mjs`（逐帧确认 `t` 在涨，早期 `0.33` 冻结是 headless RAF 被节流，不是逻辑问题）。
- 调试口子：`World.__cash()` → 每张 `[state,t,delay,y]`；`World.__cashDbg()` → `{n,frames,lastDt}`。

### 第三玩法（油炸/捞起来）已可用（用户：「另一种玩法现在可行么？」）
- 端到端实测 `.run/fry.mjs`（臭豆腐，第 3 天）：`verb fry` → 下锅 2.4s 后 `#btnFlip` 变金色 `✨ 现在捞！` → 点中 `fryDone 1` → `score 100`、`price 355`、5★；`HIT=0` 故意错过窗口 → `score 12`、`price 93`、1★。`errs []`。
- 按键文案：`ui.js` 油炸待机从「等着下油」改成「炸到冒泡」。
- 给玩法扩面：`game.js` DISHES `scallop`（蒜蓉扇贝，unlock 6）加 `verb:'fry'`。现状：fry = 臭豆腐 / 蒜蓉扇贝；flip = 铁板鱿鱼 / 铁板牛柳；其余颠锅。
- **不要**把 `coldnoodle`（烤冷面，unlock 1）改成 flip：教程第 4 步 `sel:'#btnToss'` 教「点颠锅翻炒」，第一晚就只有这把菜，一改成 flip 就重演教程死锁。

### 本轮构建
- `node tools/build.js` → `.run/local/index.html` 2490.1KB；回归 `.run/sim5.mjs 50 3 34` → `tutDone true`、`ERR 0 []`。

### 本轮包体
- `node tools/build.js` → `.run/local/index.html` 2490.1KB → `node tools/package.js` → `.run/tieguo.zip` 1062.1KB（SDK 注入：adRewarded/adInterstitial `1054323`、leaderboard `hlirgnz1fxsnhj100n`）。
- 上传：`node tools/safe-cli.js upload-h5-package .run/tieguo.zip --dev-id 415251 --app-id 1098682 --screen-orientation 0 --yes` → **`package_id 656190`**（file_size 1,087,596，`is_releasing:false`）。
- 用户当次指令是「上传，不提审」：**只做了 upload**，没做 `create-h5-package-version` / `select-package` / `submit-app-review`；draft `V-20261127` 仍 `status:draft`，线上仍是 `V-20261126`。
- 本地存档副本：`.run/tieguo-656190.zip`。

### 验证
- `.run/sim5.mjs 50 3 34` → `tutDone true`、`ERR 0 []`；`.run/fry.mjs` → 油炸命中/错过两口径正常；`.run/cash3.mjs` → 6 张落定 + 扬走清空。

## 第六批（2026-12-02，采购流程重构 + 小游戏 v2）

### A. 删掉「进城骑街」，改成出门前自选（用户拍板：`m02288`）
- `tieguo/src/game.js`：删除 `departTour / resumeTour / departCity` 与 ride 分支里的巡游状态；`D.tour / D.cityId / D.cityReturn` 全部不再使用。
- 入口：首页「出门前采购」（`#btnCity`）→ `#scCity` 六家店 3×2 卡片（单价 ¥80–200，买的是明天的加成）→ 点卡进 `#scCityBuy` 详情（效果 / 玩法介绍 / 花多少钱买）→ 点「买」直接扣钱、写入挂起的 `S.pendBuff`，并马上开小游戏。
- 一晚仍只能买一家（`S.cityBoughtDay === S.day`），已达则全卡变灰 + 「已买过」。
- 买完回面板：已买那张变「已入手 · 明晚生效」，底部两个按钮：回屋 / 出发摆摊。

### B. 小游戏全部重做（新文件 `tieguo/src/mini.js`，canvas 2D，~1000 行）
- 旧实现（`ui.js` 里 `#mini` + `.mi-stage{height:128px}` 条带）已废弃；`ui.js` 的 `showMini()` 改为调 `window.Mini.open(cityId)`。
- 新引擎：覆盖层 `#mg`（标题 / 提示 / 剩余次数 / 得分 / 提示按钮） + `#mgc` canvas（dpr 自适应，尺寸随窗口重算）。
- 六个游戏都是真玩法，不是进度条：
  - **抓娃娃 `claw`**（电玩城）：拖动左右瞄准 → 放爪 → 爪子下降/合爪/带娃娃回取物口；`DOLL` 三档抓力 0.80/0.55/0.32，抓到才加分。
  - **颠勺 `relay`**（夜宵大排档）：点画面抛菜，菜落回锅口那一刻再点接住，抛得越高越偏；漏 3 下结束。
  - **抒螺栓 `wrench`**（电动车行）：指针匀速扫圈，指针进黄区时点一下，黄区每抒一次变窄。
  - **砍价 `haggle`**（批发市场）：三个幅度（-8% / -20% / -42%），砍得越狠老板耐心掉得越多，耐心归零直接结束。
  - **控水温 `temp`**（澡堂）：按住加火 / 松手降温，把水温稳在绿区满 1 秒得 1 分，目标 3 次，绿区越到后面越窄。
  - **卡拍子 `rhythm`**（露天 KTV）：音符从上方落下，落到判定线时点对应轨道；空踩不扣次数（只提示），漏掉才扣。
- 分数口径不变：`miniDone(score)` → `score × m.cash` 现金 + 满档额外 `m.cash × 2`；增益系数 `k = 1 + 0.55 × ratio`。
- `game.js` 的 `MINI` 表只改了 tip 文案，`tries / cash / boost` 未动。

### 接线与坑
- `tieguo/index.html` 在 `src/ui.js` 之后加 `<script src="src/mini.js"></script>`；`tools/build.js` 的 `FILES` 尾部加 `'src/mini.js'`。
- 坑 1：`ui.js` 删旧小游戏时留了一个孤立 `}`，整个文件语法错 → 页面白屏、`World` 不 init（`updateFov` 报 `Cannot set properties of undefined (setting 'fov')`）。已删。
- 坑 2：`Mini.open()` 必须先 `resize()` 再 `game.init()`，否则初始化时 `ST.W/H = 0`，娃娃全部生成在屏幕外。
- `#mgAct` 主按钮对 `temp` 支持长按（`pointerdown/up` 改 `ST.hold`）。

### 验证
- `node tools/build.js` → `.run/local/index.html` 2515.7KB。
- `.run/mini1.mjs [ids]`：逐个开六个游戏、模拟操作、截图 `.run/mg-<id>-0.png` / `-1.png`，打印 `{mode,score,tries,over}`。
- `.run/flow.mjs`：真流程（面板 → 选店 → 买 → 小游戏 → 关 → 回面板），实测 `money 800 → 750`（花 ¥80 + 抓到 1 个 +¥30），无 console 错误；截图 `.run/f-panel.png / f-detail.png / f-after.png`。
- `.run/sim5.mjs 50 3 34` → `tutDone true`、`ERR 0 []`。

### 出包与上传（2026-12-02，只 upload，不提审）
- **踩了一个真坑**：`tools/package.js` 自己有份 `FILES` 列表（与 `tools/build.js` 分家），没加 `src/mini.js` → 打包断言 `未内联的 script，上传后必然 404` 直接 exit 1。已补。以后再力文件必须两个列表一起加。
- `node tools/build.js` → `.run/local/index.html` 2515.7KB → `node tools/package.js` → `.run/tieguo.zip` 1069.1KB（1,094,794 字节）。
- `node tools/safe-cli.js upload-h5-package .run/tieguo.zip --dev-id 415251 --app-id 1098682 --screen-orientation 0 --yes` → **`package_id 656587`**（status ready，`bound: false`）。
- 事后只读核对：draft `V-20261127` 仍 `status: draft` / `last_event: draft_created`；线上仍 `V-20261126`；`current_bindings` 仍是旧包 `627668`。**没做 select-package / create-h5-package-version / submit-app-review**。
- 本地存档：`.run/tieguo-656587.zip`。
- 新包上传统计 1497.2KB（含托管封装），无 console 错误：`.run/distcheck.mjs` 直接跑 `.run/dist/index.html` → 采购面板 6 张卡、买店后小游戏 `claw` 正常开。


### 小游戏精细化 · 抓娃娃样本（2026-12-02，仅本地，**未打包上传**）
用户要求「小游戏的素材是否可以再精细化些」，拍板「先做抓娃娃样本给我看，满意再套到其他五个」。做法是纯 canvas 矢量精细化（不生图、包体 +0KB、任意分辨率清晰）。

`mini.js` 新增共用材质层（其余五局尚未使用）：
- `sh(hex,k)` 提亮/压暗；`vg/hg/rg` 线性/径向渐变；`noisePat()` 颗粒噪点（72×72 离屏 canvas 缓存）；`shadow()` 椭圆柔化接地阴影；`metal()` 金属渐变块。
- 抓娃娃重画顺序：暗红绒布背板（竖向压线＋顶部灯箱溢光）→ 展示货架（6 个淡化展示品＋「展示品·不参与抓取」）→ 地板（透视斜纹）→ 娃娃 → 取物口（内透暖光＋金属边框）→ 跑马灯标题条（霓虹「抓娃娃」＋「100 元 / 3 爪」＋20 颗闪烁灯泡）→ 顶部滑轨＋滑块＋钢索（二次贝塞尔摆动）→ 玻璃（斜向反光两条＋底部反光带）→ 爪体（金属渐变＋高光＋螺栓＋带高光的双爪指）。
- 娃娃本体：径向绒布渐变＋顶部柔光＋边缘暗部＋手脚＋口鼻区＋腮红＋眨眼＋待机呼吸＋接地阴影。
- 配色改：小熊 `#e8a87c`/口鼻 `#f8ddc2`、熊猫 `#f2efe6`、狐狸 `#e9855f`/口鼻 `#fdf1e0`（原来狐狸 `face` 是浅色，眼睛根本看不见）。半径 33/35/38。
- 堆法从「按层铺」改成「按列摞」（7 列，每列 1–3 只，底边对齐）——修掉上层娃娃悬空。
- 修 bug：抓起娃娃后 `c.holding` 只在 `up` 阶段跟随，`close/move` 阶段会错位（娃娃飘在离爪子很远的地方）；改成每帧强制跟随。
- 截图脚本 `.run/shot-claw.mjs`（瞄准 0.53W 落爪，430/1190/1950ms 三帧 → `.run/c-claw-down.png`、`c-claw-hold.png`、`c-claw-up.png`）。注意 `Mini.__st()` 里没有 `doll`（在游戏闭包里），外部脚本读不到娃娃坐标。
- 临时公网图（72h）：`https://litter.catbox.moe/jb3a0k.png`、`https://litter.catbox.moe/bp6bq5.png`、`https://litter.catbox.moe/uwmqko.png`。

### 五局精细化（2026-12-02，代码完成，**未打包上传**）
用户说「这个精度可以的」= 批准把抓娃娃那套画法推广到剩下五局。六局全部改为 canvas 矢量精细绘制，包体 `2545.1 → 2554.1KB`（+2KB）。

- **颠勺**：灶台铁锅金属渐变＋锅耳、灶火三色跳动、油烟粒子、砖墙＋挂勺。
- **拧螺栓**：机台金属面板＋螺栓高光＋扳手＋火花迸射＋LED 状态灯。
- **砍价**：条纹篷布（椭圆弧波浪下摆）＋棚架横杆＋灯泡串、老板表情随耐心变化、木箱＋竹篮＋铜秤、价牌吊绳。
- **控水温**：釉面瓷砖墙＋暖光、铜龙头水管、木桶（木板竖纹＋三道铜箍＋桶口沿）、水面波纹随温度变快、气泡、蒸汽、水瓢、玻璃温度计（水银柱＋刻度＋绿区）。
- **卡拍子**：深紫渐变＋音柱、霓虹灯管、三束舞台光锥、三条轨道＋发光踏板、判定线＋音符高光与尾迹。
- 截图：`.run/shots.mjs` 逐局截图 `s-suites/s-bikeshop/s-market/s-bath/s-ktv/s-arcade.png`；`.run/shots.html` 是本地六图汇总页（直接打开看）。
- 注意：`litterbox` 图床本轮被 BunkerWeb 拦（POST 一律 500），`catbox.moe`/`tmpfiles`/`0x0.st`/`uguu.se` 也不可达。只有早先两张传上去了：`https://litter.catbox.moe/cuxath.png`（抓娃娃）、`https://litter.catbox.moe/sr3b77.png`（KTV）。给用户看图要留本地路径兜底。

### 打包上传 658089（2026-12-02，**只上传，未提审**）
- `node tools/build.js` → `.run/local/index.html` 2554.1KB；`node tools/package.js` → `.run/tieguo.zip` 1079.6KB（1105482 字节），SDK 注入 adRewarded/adInterstitial `1054323`、leaderboard `hlirgnz1fxsnhj100n`。
- `node tools/safe-cli.js upload-h5-package .run/tieguo.zip --dev-id 415251 --app-id 1098682 --screen-orientation 0 --yes` → **`package_id 658089`**（type h5，status ready，未绑定主包位）。
- 上传后核对（只读）：`V-20261127` 仍 `draft`，线上仍是 `V-20261126`；`slot main` 仍指向 `h5_version_id 627668`（656587 之前那包也没绑）。**没有执行** `create-h5-package-version` / `select-package` / `submit-app-review`。
- 本地存档副本：`.run/tieguo-658089.zip`。
- 注意：`upload-h5-package` 调用一次即可；我误触发了第二次，但包列表里只多出 658089 一条，没有产生重复包。

### 清空存档 / 从头开始（2026-12-02，已上传 658535，未提审）
原来只有「纪录」页里一个 3 秒窗口的 `#boardReset`，藏在二级页面，清完还停在原地（教程/3D/成就状态各自留在模块里）。这次做成正经入口：

- `index.html` 家页 `.home-actions` 加第 4 个按钮 `#btnSet`（⚙ 设置，与采购并排成 2×2），样式并进 `#btnUp,#btnBoard,#btnCity,#btnSet` 那条规则。
- 新增 `#scSet` 屏（对齐其它 sheet）：顶部「现在的进度」只读卡（第 N 天 / 手上 / 最高带回 / 锅车摊等级 / 图鉴数量），下面红框「清空存档」+ 说明 + 危险按钮。样式：`#scSet .sheet`（`max-height:calc(100vh - 20px)`，避免 390 高屏把返回挤掉）、`.set-row`、`.set-danger`、`#setWipe.armed`。
- `src/ui.js`：`showPhase` 的 `list`/`map`/隐藏列表/`modal`/`showBg` 全部加 `set`/`scSet`；新增 `paintSetStat()`（读 `G.S` 拼进度文案）与 `wipeSave(btn)`。
- `wipeSave`：两下确认（6 秒窗口，第一次点按钮变红写「再点一次，确认清空（6 秒内有效）」+ `SFX.sfx('alarm')`），确认后 `G.reset()` 再 `location.reload()`。**不删 localStorage key**——`reset()` 内部 `save()` 会写入 `t=现在` 的新档，云端旧档 `t` 更小，启动时 `cloudBoot` 不会回灌旧进度。重载而不是就地重画：教程状态、3D 摊位、升级外观都挂在各自模块里。
- `#boardReset`（纪录页那个）改成复用同一个 `wipeSave`，行为统一。
- `body.tut-lock` 放行 `#btnSet` 与 `#scSet *`：教程卡住时也得能重开一局（和当初放行 `#cashPile` 同一个理由）。
- 文案去掉「连签」——`reset()` 不动 `S.streak`/`todayKey`（连签是按真实日期算的）。

验证 `.run/wipe.mjs`：造档（第 7 天 / ¥12.8 万 / 锅 Lv3 / 车 Lv2 / 摊位 Lv2 / 图鉴 3）→ 设置页 → 一次点变红 → 二次点重载 → `day 1 / money 0 / best 0 / wok 1 / bike 1 / stall 1 / tutDone false / dex 0`，`localStorage` 已是新档，`ERR 0`；重载后自动进教程 1/7。截图 `.run/set-home.png`、`set-sheet.png`、`set-armed.png`、`set-after.png`。
- 包：`.run/tieguo.zip` 1081.0KB（1106898 字节）→ **`package_id 658535`**（h5，ready）。上传后核对：`V-20261127` 仍 draft、线上仍 `V-20261126`。本地副本 `.run/tieguo-658535.zip`。
- 上传回执坑：`upload-h5-package` 的 JSON 里**没有** `packageId` 字段，新包号只出现在 `data.applyCommand` 的 `"package":{"id":"658535",...}` 里；`artifactId` 是另一个东西。核对时用 `app list-packages` grep 包号。


### 收钱音 / 刷锅按钮 / 收钱胶囊位置（2026-12-02，已上传 658690，未提审）
用户真机截图反馈三条：刷锅按钮多余、右下「收 ¥xxxx」压住撒料小罐（葱/辣/蛋）、收钱要有到账金额的声音。

1. **删掉重复的刷锅按钮**：`#btnWash`（锅边那个蓝胶囊）整条移除——`index.html` 的 DOM、`.wok-wash-btn` 样式、`body.page-read` / `body:has(#scResult)` 里的隐藏规则、`ui.js` 的每帧 `wsBtn.classList.toggle` 和 click 绑定全删。刷锅能力没丢：常驻大键 `#btnToss` 在「锅脏且没菜」时标签变「刷锅」，点它就是 `G.washPan()`（`ui.js:2013`），锅面左右擦 / 轻点也走同一条路。
2. **收钱胶囊避位**：`ui.js` `cashPile()` 里 `#cashPile` 的 cssText 从 `right:14px;bottom:120px` 改成 `right:96px;bottom:74px`——右侧那列是「撒料小罐（葱/辣/蛋）+ 收摊钮」竖着排到约 200px 高，原来的 120px 正好落在辣/蛋上。新位置在撒料列左边、菜架上方。
3. **到账音**：`src/audio.js` 新增模块级 `speak(text)`（`TTS_OK` 判 `speechSynthesis` 是否存在，`zh-CN`、rate 1.15、1.1s 节流，TapTap 容器没 TTS 就只剩钱匣声）+ `S.cashier(amount)`（2093/2637 双音「叮」+ 230→120 三角「哐」+ 带通噪声抽屉声 + `speak('到账 N 元')`）。`ui.js` `collectCash()` 把 `SFX.sfx('coin', 3)` 换成 `SFX.sfx('cashier', total)`。
   另加 `SFX.__call(name, arg)`：`sfx()` 里的 try 会把异常吞掉，自检时用它拿到真实错误文本。

验证：
- `.run/pill.mjs`（1024×469 / 844×390 / 915×412 三种视口）：`#cashPile` 与 `#shelf .dish`（7 道菜）、`#btnPack`、`#seasonRow`、`#btnFlip`、`#potHint`、`#flameValve` 全部无重叠，`ERR 0`；截图 `.run/pill-844x390.png`。
- `.run/cashsfx.mjs`：`#btnWash` 不存在、`wok-wash-btn` CSS 计数 0；点胶囊 → 播报 `'到账 2459 元'`、胶囊消失；1.1s 内第二次收钱不重复播报（节流生效）；`SFX.debug()` 全绿、`ERR 0`。
  - 踩坑：Playwright 里 `window.speechSynthesis = {...}` **赋值静默失败**（window 上是只读访问器），必须用 `Object.defineProperty` 才能假替身；否则会误判成「TTS 没触发」。
- `node .run/sim5.mjs 50 3 34` → `ERR 0 []`。

- 包：`.run/tieguo.zip` 1081.8KB → **`package_id 658690`**（h5，`ready`）。核对：主包位仍 `627668`，`V-20261127` draft、线上 `V-20261126`。本地副本 `.run/tieguo-658690.zip`。

### 结算页广告行压住勾子（2026-12-02，已上传 658790，未提审）
用户真机截图：第 4 行那条「新纪录 / 上局 ¥2144 ▲+14%」被「📺 看广告 · 今晚带回翻倍」整条盖住。

- 根因：`index.html` 里 `#scResult #btnAd{grid-column:1/3;grid-row:4}`——广告钮被塞进**勾子那一行**（`.res-strip` 也是 `1/3 + row4`），两个都在第 4 行，`btnAd` 后声明就压在上面。
- 改法：广告单独占一行。`#scResult .res-box` 的行模板从 `auto auto minmax(0,1fr) auto auto` 改成 `... auto auto auto`（6 行），然后
  `#btnAd{grid-column:1;grid-row:5}`、`.ad-row{grid-column:2/4;grid-row:5}`、`#btnRank{grid-column:1;grid-row:6}`、`#btnNext{grid-column:2/4;grid-row:6}`。
  即：第 5 行三个广告（翻倍 / 明晚客流+15% / 赎回一半没收），第 6 行「排行榜 + 回屋睡一觉」。广告没就绪时 `display:none`，整行高度塌成 0，不留空档。

验证 `.run/resultad.mjs`（1024×469 / 844×390 / 915×412，强制放出三个广告钮并填满 新纪录/关键词/成就）：
- 三个视口 `bad:[]`（`.res-box` 直接子元素两两重叠检测）、`out:[]`（无溢出盒子）。
- 844×390 实测行位：`res-strip 190..293` / `btnAd 299..329` / `ad-row 300..792,299..329` / `btnRank & btnNext 335..373`，`ERR 0`。
- 真实流程复核 `.run/juice-land.mjs`：本地无 SDK、广告钮隐藏时 `ad-row` 高度 0，结算页与改前一致，无空洞。

- 包：`.run/tieguo.zip` 1081.9KB（1107867 字节） → **`package_id 658790`**（h5，`ready`）。主包位仍 `627668`、`V-20261127` draft、线上 `V-20261126`。本地副本 `.run/tieguo-658790.zip`。

## 2026-12-03 手感改版（按两个 game-feel skill 自动试玩后修）

试玩方法：真实时间、真人手速上限（≤9 次/秒）、rAF 驱动。脚本 `.run/feel3.mjs`（机器人狂点）/ `.run/feel4.mjs`（真人手速）/ `.run/ready.mjs`（出锅态截图）。

改的五条（都只动表现层 + 两条判定）：
1. **出锅只留一个入口**：删掉锅边圆形「↑出锅」按钮（`index.html` 的 `#btnPlate` 连同监听一起摘掉），锅口胶囊也不再说“上滑出锅”，统一指向底部大键（熟了它自己变「✅ 出锅」）。
2. **熟度弧拆成里外两圈**：里圈 r=96 画熟度（橙 → 进绿区变绿 → 越过绿区顶变红），外圈 r=104 画绿区窗口（`WOK_CIRC_Z = 2π×104`）。以前两条弧同半径叠着，进绿区后整圈一个颜色，看不出“还差多少”。
3. **翻炒给终点**：`stirCount > CFG.stirNeed` 之后 `gain` 乘 0.45；浮字只在 `stirCount <= stirNeed` 时报，翻匀后不再弹「翻炒 36/38」（以前屏幕上永远挂着大字）。
4. **爆单时允许两位客人**：`spawnCustomer()` 的 `qcap = D.rushT > 0 ? 2 : 1`（平时仍是一位）。这样耐心条、催单、`patrolPerWait` 才有意义。
5. **评分改浮动**：绿区内 `doneScore = max(36, 50 - |doneness-84| / max(4, band[1]-84) * 14)`，靠边缘只有 36–42 分（以前整条绿区都算 50）。神级门槛仍是 92。

顺带：锅口胶囊挪到「颠锅/出锅」大键左侧（`.wok-pill` 改 `right:calc(100% + 12px)`），以前按键压住一半提示文字。

改后实测（真人手速 9 次/秒、60 秒）：每单 4.9 秒 / 41 次点击（改前 4.1 秒 / 34 次）；`atPlate` 稳定 72–76 → 得分 87 上下，不再每单神级；帧率 57.1（p95 34.7ms）；`.run/sim5.mjs 50 20 34` → `tutDone true`、`ERR 0`、21 天 28.0 万。

**经济口径已改（用户 m03594「那就按照 1 来吧」）**：保留严格评分，把「100 万」长线目标从 18–22 天改成 **约 40–42 晚（≈42–45 分钟一局）**。实测 `.run/sim5.mjs 50 40 34`（机器人手速、40 天）：第 20 天 37.1 万、第 30 天 29.8 万（中途买店/升级回落）、第 40 天 97.4 万 → 100 万落在第 41–42 天。原始数据 `.run/long40.json`。日净收入 4.4–12.5 万，平均每单熟度 86–89 分（改前是每单 100）。边缘惩罚保持 14 不改。

### 本轮包体（2026-12-03 手感改版）
- `node tools/build.js` → 2560.1KB；`node tools/package.js` → `.run/tieguo.zip` 1082.4KB。
- 上传（只上传、不提审）：`package_id 661562`（h5 / status ready）。本地副本 `.run/tieguo-661562.zip`。
- 主包位未动、未提交审核：`V-20261127` 仍 draft，线上仍 `V-20261126`。


## 2026-12-03 第二批手感微调（用户要的 1/2/3/4/5/7，6 与 8 明确不改）

| # | 问题 | 改法 |
|---|---|---|
| 1 | 顾客气泡固定钉在顶部中间，离客人很远 | `#scServe .order-bubble` 改 `position:absolute` + CSS 变量 `--obx/--oby`，ui.js 每帧用 `World.custHead(front.slot)` 写入；加了指向头顶的小尾巴。教程开启时把气泡压到 42% 以下避免和教程叠 |
| 2 | 教程第 4 步锅已经能出锅了，还在教“点颠锅翻炒” | `TUT` 支持 `textFn(D)`，熟度进绿区就换成「火候到了 —— 点下面「✅ 出锅」上桌」；`tutRender` 里改为每帧取值 |
| 3 | 教程气泡横在顶部正中，挡住客人和街道 | 横屏改贴右上（`right:10px;top:6px`，`max-width:min(300px,34vw)`）。注意：这类覆盖必须写在文件最后一个 `<style>` 里，前面的横屏块会被 2500 行后的基础规则压掉 |
| 4 | 台面白盘摞像一个白饼浮在桌沿 | `art.js` 盘子摞改成带盘沿的锥度盘（r 0.155→0.128）+ 盘底暗环，位置 z -1.2 → -0.95 往锅边靠 |
| 5 | 「擂台 4/4 · 落后 ¥82」没人看得懂 | 改成「今晚擂台 · 第 4/4 摊 · 差 ¥82」 |
| 7 | 火候拉杆在最左，横屏要横跨半屏去拉 | 横屏挪到锅左下拇指区（`left:calc(50% - 182px);bottom:46px`），`fv-track` 112→64px，字号缩到 9.5/11.5，避开菜品栏与提示胶囊 |

验证：`.run/ready.mjs` 截图（`.run/r-ready.png`）；`.run/sim5.mjs 50 3 34` → `tutDone true`、`ERR 0`、3 天 ¥85,777。构建 2565.4KB。**未打包未上传**。


### 2026-12-03 手感修复版（657 → 663864）
- 内容：顾客气泡跟人 + 教程文案随状态 + 教程气泡挪右上 + 白盘贴桌沿 + 擂台文案说人话 + 火候阀挪到锅左下（缩矮）＋ 第一批的出锅/熟度环/翻炒衰减/爆单队列。
- 构建：`node tools/build.js` → 2565.4KB；`node tools/package.js` → `.run/tieguo.zip` 1084.5KB。
- 上传：`upload-h5-package` → **package_id 663864**（h5 / ready）。只 upload，未绑包位、未提审。
- 线上仍是 `V-20261126`（主包位 `627668`），草稿 `V-20261127` 仍 draft。
- 上线前回归（六视口 × 完整一单）：640×360 / 720×360 / 844×390 / 892×412 / 926×428 / 1024×460 全 0 pageerror、无越界无重叠；老档（第17天/¥128,400）载入正常、可继续出发。

### 上线前还缺的三件
1. 最新包未绑包位（要上就得 `select-package`，这一步写线上状态，必须用户明确授权）。
2. 真机未测：低端安卓帧率、火候阀竖向拖拽跟手度、出锅按钮触控区。
3. TapTap 激励视频/插屏在真机的回调未验（排行榜云函数已验证）。


### 2026-12-01 教程引导修复（包 668183）

用户真机反馈：教程高亮区域完全不对。定位到 3 个真 bug：

1. `tutRender` 的「本步不在当前屏幕」早退分支只藏了气泡，**没收拾上一步的聚光洞**，
   于是框会钉在上一个屏幕的坐标上（骑车/选夜市屏上出现属于首页按钮的框）。
   修：早退分支里一并 `tutSpotOff()` + 摘 `.tut-hl`。
2. 第 1/2 步的 done() 用 `curPhase()`（= `lastPhase`，只由 `showPhase` 写），
   在 pick/ride 屏上不可靠；改成用 DOM 事实 `tutScreen() !== "scHome"/"scRide"`。
3. 第 3 步高亮恒为 `#btnToss`，即使文案已变成「点出锅」；第 4 步高亮 `#seasonRow .sc-chili`
   在锅空/撒料架收起时是 0×0（不出洞）。
   修：新增 `selFn`（`stepSel()` 统一解析），出锅就绪改指 `#btnPlate`，撒料收起改指 `#orderBubble`。

另外加了防呆：`tutSpot()` 只在目标**真的在屏上**时才出洞——
`offsetParent`/`.hide` 祖先检查 + 中心点 `elementFromPoint` 命中「另一块可见屏幕」即判定被遮挡。

### 诊断能力（真机无控制台）

- 主循环包 `frameSafe()`：第一帧异常在屏幕上出红条（`frame: 堆栈`），init/脚本错误同样上屏。
- **左上角连点 5 下**开关诊断条：`scene/src/calls/tris/kids/buf/css/dpr/cam/q/构建时间戳`。
- 也支持 `index.html?diag=1`。

### 出包

- 构建 2575.7KB → zip 1088.6KB → `upload-h5-package` → **package_id 668183**。
- 二维码：`test-qr-code --data {"package_id":668183}` → `taptap-test-qr-668183.png`（**不需要绑版本**）。
- 主包位仍 `627668`；线上 `V-20261126`；草稿 `V-20261127` 未动。


### 2026-12-01 教程逐步自测 + 高亮定位真因（包 668380）

写 `.run/tut-full.mjs` 从头跑到尾（7 步全走），每步记录 `UI.__tut()` 与截图 `.run/tut-NN-*.png`。

**最高优先级真因：`.tut-hl` 里写了 `position:relative`**（`tieguo/index.html` 旧第 1150 行）。
目标只要是 `position:absolute`（按住加速、撒料钮、擂台条…），加上这个类就从绝对定位被打回文档流：
按钮自己跳到屏顶、宽度变 100%，聚光框也跟着算错 —— 这就是“高亮区域完全不对”的主因。
已删 `position:relative`/`z-index`/`::after` 三角箭头，箭头统一用 `#tutArrow`。

其余四处：
1. 第 1 步（骑车）`sel` 原来写错 id（`#btnGoRide` 不存在，真实 id 是 `#btnBoost`），且 done 用 `tutScreen()!==scRide`，
   在 pick 屏上就立刻判定过关、整段骑车教学被跳过。改成 `sel:#btnBoost` + `done: tutScreen()===scServe`。
2. 换屏时只切气泡 hide，不重渲文案/序号 → 骑车屏上显示“1/7 点出发摆摊”。改为换屏直接 `tutRender(S)`。
3. 第 3 步高亮恒为 `#btnToss`，文案已说“点出锅”却仍指翻炒 → 加 `selFn`，能出锅改指 `#btnPlate`。
4. 第 4 步 `#seasonRow .sc-chili` 在锅空时是 0×0 → `selFn` 三级回退：辣椒 → `#orderBubble` → `#shelf`。

另外 `tutSpot()` 加了约束：目标被屏幕边缘切掉时先不画（刹幕动画那几帧框会猛跳）。

自测结果（全部 LIVE 且坐标正确）：0 `#btnGo` · 1 `#btnBoost` · 2 `#shelf` · 3 `#btnToss`/`#btnPlate` · 4 辣椒/气泡/菜架 · 5 `#btnPack` · 6 `#btnNext`。

- 构建 2576.8KB → zip 1089.3KB → `package_id 668380`；QR `taptap-test-qr-668380.png`。
- 主包位仍 627668，线上 V-20261126 未变。

### 2026-12-02 教程 7 步全量复验 + 收尾（提交 a4e9aca，**未上传**）

重跑 `.run/tut-full.mjs`（完整 7 步）+ `.run/tut-ride.mjs`（骑车屏单独跑），结论与修正：

- 7 步文案、序号、屏幕归属全部对得上；0 `#btnGo` · 1 `#btnBoost` · 2 `#shelf` · 3 `#btnToss`/`#btnPlate` · 4 辣椒/气泡/巡检条 · 5 `#btnPack` · 6 `#btnNext` 均为 LIVE 且坐标正确；教程结束后 `spot:null`、`done:true`、`ERRS []`。
- 第 4 步回退链改为 **辣椒 → 气泡 → `#patrolBig`（顶上巡检条）→ `#shelf`**。锅空+没客人时原来退到菜架，和“顶上红条涨满就上门”文案不符；巡检条永远在，指它更对。
- `bindHold` / 收摊 / 拖动三处 `setPointerCapture` 全部包 `try`（新 `capPtr()`）。义测里它抛过 `No active pointer with the given id`，一旦抛出会打断整个 pointerdown，“按住加速/收摊”就直接失效。
- `tutClear()` 里清 `tutSpotInfo`，教程结束后 `__tut()` 不再报幽灵高亮。
- 复验后构建 **2577.3KB**。**本轮只到本地 + git，没有重新上传包**；手机上现在跑的还是 668380（不含上面 4 条收尾）。

## 待定 / 下一步

### 2026-12-02 打包上传 671329（只上传，**未提审**）

- 构建 **2583.7KB** → zip **1092.1KB**（`.run/tieguo.zip`）→ `upload-h5-package` → **`package_id 671329`**（type h5，status ready，"bound": false，未绑主包位）。
- 上传后只读核对：`V-20261127` 仍 `draft`，线上仍 `V-20261126`，`slot main` 仍指向 `627668`。**没有**执行 `create-h5-package-version` / `select-package` / `submit-app-review` / `save-changes`。
- 自测二维码：`node tools/safe-cli.js test-qr-code --dev-id 415251 --app-id 1098682 --data "@.run/qrdata.json" -o .run/qr671329.png` → 根目录副本 `taptap-test-qr-671329.png`。
- 这包包含：教程第 8 步（回屋升级）+ 一次性提示系统 + 两个老 bug 修复（教程第 6 步强塞巡检 / 每日目标漏天数）。


### 2026-12-02 教程 7 → 8 步 + 首次提示（提交见 git log）

判了“7 步够不够”：主干够（不做就会失败的动作全盖住了），但有三处不教就直接亏钱。分成两层补：

**A. 主干加第 8 步（唯一新增，且不在开场）**
- 位置：第一晚结算回屋后才出现，`scr: ['scHome','scUp']`。首页指 `#btnUp`（升级装备）。
- 进 `scUp` 后 `selFn` 改指 `#upList .up-row.can .u-buy`（买得起的那行，实测 3000 块时指三轮车 ¥1500）；都买不起则指第一行，文案换成“差多少，攒够再来”。
- `done` 只在**真的出门去玩**时才过（`scUp/scHome/scSet/scBoard` 都返回 false）。这一个细节很关键：教程一结束 `tutSafe()` 就没了，第 1 晚的“必赢”也就没了。
- 实测顺序对：home → scPick 时 `tutDone=true`，之后 `startDay` 算出的每日目标已经是正常的 `rollDaily`（不再是教程版“出餐 8 单”）。

**B. 三条一次性提示 `tipOnce(key, text, sel)`（`ui.js`，弹过就永久记住）**
- 状态存在 `Game.S.seenTip`，跟存档一起存（`save`/`applySave`/`reset` 都已接），`Game.tipSeen/tipMark` 是对外接口。
- 样式：顶部 30% 居中胶囊，3.2 秒自动淡出，`pointer-events:none`，不锁屏；带 `sel` 时给目标加 `.tut-hl` 光圈。
- 三条关链：① 第一张钞票落地（`cashPile`）→“钱不会自己进兜，点右下角 💰 或空锅点台面”；② 第一次糊味（`serveTick`）→“价钱腰斩 + 得先刷锅”；③ 首次 3 连击 →“8 连起 ×1.30 小费”（注意代码里 `comboTraffic()` 已返回 1，连击奖励是**小费**不是客流，文案不能用旧的“+30% 客流”）。
- 没另加“火候三档”提示：现有胶囊 `⚠️ 要糊了！点下面出锅或拉小火` 已经盖住了，再加就是重复噪音。

验证：`.run/tut8.mjs`（第 8 步两屏高亮 + 三条提示 + 只弹一次）、`.run/tut8-flow.mjs`（出发后 `tutDone` 与第 2 天每日目标）、`.run/tip-save.mjs`（seenTip 进存档、reload 后仍记得）、`.run/tut-full.mjs`（8 步全 LIVE、`ERRS []`）。

仍需自己跑一遍的：无。多日回测已单独跑完，并因此捐出两个真 bug（见下）。

### 2026-12-02 多日回归结论（顺手修了两个老 bug）

用的是真 UI + `Game.__frame` 固定步长（`.run/longrun8.mjs`、`.run/longrun-risk.mjs`、`.run/longrun-chase2.mjs`），机器人会做饭/出锅/洗锅/收摊/冲刺/切巷。

**结论（修完）：**
- 老街巷口 6 天：每晚 7–19 单、0 被抓，装备升到 3/3/3，钱稳步涨（修复前第 3 晚只出 1 单就被查、连续 4 晚归零）。
- 商场门口 4 天：每晚 5–8 单，扣租金 900 后仍正收益。
- 故意撑到巡检拉满（`.run/longrun-chase2.mjs`）：巡逻 100 → 预警约 3.4s → 追逐约 5.8s → 逃跑成功，14/12 单、0 罚款。收摊/逃跑/切巷整条链真的能跑。

**bug 1（严重，直接解释“第 3 晚崩”）：教程第 6 步的 `enter` 会往真实的一晚里强行塞一次巡检。**
`tutRender()` 不判断教程是否在跑就执行 `st.enter`，而第 6 步的 `enter` 里是 `Game.__alert()`。只要教程停在第 6 步（很常见：第 1 晚提前收摊没撞上巡检，第 2 晚教程还停在 “巡检来了” 那步），每晚开场 0.3 秒就吹哨，只能出 1 单然后被罚。
修：`tutRender` 里改成 `var live = tutActive ? st : null;` 再调 `live.enter`；`enter` 内部再加 `Game.tutSafe()` 门槛（示教巡检只在教程夜开）。
**bug 2：每日目标的天数门槛丢了。** `startDay` 里 `if (!S.tutDone)` 没看天数，教程一旦卡住/跳夜，第 5 天还挂着教程版“出餐 8 单”。
修：`var tutNight = !S.tutDone && (S.day || 1) <= 1;`，和 `tutSafe()`/`maybeTutorial()` 同一个门槛。

**顺带的观察（未改）：**
- 夜长 200s、`patrolBase 0.85`，商场门口 ≈ 83s 涨满、老街 ≈ 145s。所以“主动收摊”在多数夜晚会比巡检先到，逃跑链只有在“赖着不走”时才会触发——这是设计上合理的赌注结构，但意味着大部分玩家前几晚根本不知道逃跑怎么玩，靠教程第 6 步教一次就完了。如果想让它更常发生，得把 `patrolBase` 或 `nightLen` 往 110s/130s 推，或在结算页说“你今晚没遇到巡检”作为正反馈。
- 机器人实测：`老街` 一晚能出 14–32 单、¥5–16k；`商场门口` 靠租金 900 + 巡检压力把净收益压到同一量级。风险/回报曲线看着是通的。



- ~~**P0 横屏收口**~~ 已完成（2026-12-01）：删竖屏 CSS + `#rotMask` + orientation lock。
- ~~**P0 浮字分区**~~ 已完成（`LANE` 四条带，排队向下）。
- ~~**P1 买升级的反馈**~~ 已完成（`UI.upFx` 前后对比弹卡）。
- ~~**P1 装修看不见**~~ 已完成（第三批，`deco.mjs` 验证 L5 一眼能看出）。
- ~~**P2 连击联动客流**~~ 已完成（combo 8+ 最高 +30% 客流）。
- ~~**P2 环境音**~~ 已完成（`SFX.amb`）。
- ~~**P2 没收表演**~~ 已完成（`UI.seize`）。
- **P1 装修等级还可更明显**：目前靠棚布条纹配色 + 台面材质，L3 桌椅在画面右侧边缘。若要“花钱就要炸裂”，可加整体霓虹色温/灯笼数量随等级递增（大面积、低风险）。
- **P2 第一天方差偏大**：同为 8 单，seed 不同 `takings` 5,433 / 7,671 / 11,915（2.2 倍差），新手首晚体验不稳。可给第 1–2 天加单价下限或降低客人脾气方差。
- **P2 升级完成瞬间的对比动画**（单价 →）、单晚“最赚一单”回放：还没做。
- ~~**P1 桌面看不见钱**~~ 已完成（第五批）：台面真钞票 + 点击收钱 + 被查抱走；`World.cashNote/cashSweep/cashSeize/cashClear`。
- ~~**P1 第三玩法是否可行**~~ 已完成（第五批）：油炸/捞起来已验证可用，扇贝也归入 fry。
- ~~**P0 进城骑街太麻烦**~~ 已完成（第六批）：删骑街，改成出门前自选 + 采购面板。
- ~~**P0 小游戏不精致**~~ 已完成（第六批）：`src/mini.js` 六个 canvas 2D 真玩法。
- **P2 小游戏还能再打磨**：抽娃娃机可以加“摆动/卡住”感；砍价可加“老板犹豫”动画；卡拍子可加节奏背景音（`SFX.amb` 已有夜色底噪可用）。

### 视觉打磨轮（2026-12-02，仅本地，**未重新上传**）
- 颠勺：锅改成整椭圆锅体 + 锅口油光 + 锅沿高光（原来只画下半椭圆，看着像一个黑盘子）；补砖墙/挂锅/红灯笼/篝火暖光；菜静止时摆在锅里冒热气 + 虚线落点圈；抛高 620→460，接住回弹 520→440（避免菜飞出画布）。
- 砍价：老板放大 1.32× + 描边围裙 + 草帽；台词气泡改到以老板为中心（原来向右偏出头部）；木箱/货物上提到台面；三个按钮限制宽 214 居中、高 44。
- 卡拍子：判定线 `ST.H-46` → `ST.H*0.74`（原来贴底/超出画布）；补五束席灯 + 「♪ KTV 霓虹夜场」标。
- 抳娃娃：娃娃半径 20/22/24 → 26/28/30，三层数量 8/6/4 → 7/5/3，爪绳改单独描边；控制水温：主按钮支持长按。
- 主按钮文案随模式变：「放爪 / 押 / 接 / 抒一下 / 按住加热」。
- 截图脚本：`.run/shots.mjs`（先点主按钮、再按游戏节奏操作，出 `.run/s-<id>.png` 6 张）。注意 `p.click('#mgAct')` 会被 canvas 遮住报超时，改用 `p.evaluate(() => document.getElementById('mgAct').click())`。
- **P2 小游戏无“跳过”**：现在必须玩完 3–4 次。若担心手机上耗时，可加一个“直接买”按钮（拿 0 分基础加成）。
- **P2 钞票密度可再调**：现在一笔最多 3 张、上限 12 张；想更“钱堆起来”可以拉高到 20 张 + 真叠高（目前是平铺微随机）。
- 出包/提审：等定稿后统一构建 + 上传，**任何会写线上应用状态的调用都必须先问用户**。

### 2026-12-01 诊断版 667862（手机黑屏排查）
- 用户真机反馈（m03838）：截图里 3D 全空、只剩 HUD；并指出「教程不是引导式的了」，要求「每一个版本都要有 git 记录」。
- **git 已建立**：`D:\taptap\yanshi-kaizhang` 现为 git 仓库，首个提交 `238cd49`（线上基线 + 本地全部改动），随后 `666f91c`、`af4b484`。`.gitignore` 排除 `.run/`、`*.zip`、`node_modules/`。以后每版一提交 + tag（`v2026-12-01-diag`）。
- **屏上诊断**（手机没控制台，只能把信息画在屏幕上）：
  - `tieguo/index.html` 早期内联脚本：`window.__fatal()` 红色错误条（捕获 `error` / `unhandledrejection`），`?diag=1` 或**左上角连点 5 下**开关诊断条（scene/src/calls/tris/buf/css/dpr/cam/q/构建时间戳）。
  - `tieguo/src/world.js` 新增 `World.__diag()`；`tieguo/src/game.js` 主循环 `frame()` 包进 `frameSafe()`，首帧异常打到红条。
  - `tools/build.js` 注入 `__BUILD_STAMP__` → 构建时间，截图即知跑的是哪一版。
- **教程引导层**：`#tutSpot`（超大 box-shadow 压暗整屏、只留目标透亮）+ `#tutArrow`（跳动手指，目标贴顶时自动翻转朝上），由 `ui.js` 的 `tutSpot()/tutSpotOff()` 驱动，16Hz 跟随目标。
- 上传：`upload-h5-package` → **package_id 667862**（zip 1087.3KB）。自测二维码：`node tools/safe-cli.js test-qr-code --data "@.run/qrdata.json" -o .run/qr667862.png`。
- 真机入口（可直接发用户）：`https://www.taptap.cn/qrcode/miniapp?id=tapmcc8gmbio0i1ggf&type=develop&version_id=667862`

## 备菜 v2.4（本机这一轮）：三种做法 + 鸡蛋/鱿鱼实装

方案文档：`docs/PREP-FLOW-v2.md`（v2.4 一节有完整三表）。

- **锅柄上的手删掉**（用户：「那个手就不要了吧，太突兀了」）——`art.js` 里 `makeFist()` / `skinHand` 整段移除。
- **备菜判定从「只有切段」扩成按 `act` 选做法**：`PREP_3D = { bean: 'cut', coldnoodle: 'egg', squid: 'peel' }`，`PREP_ACT` 给每种动作的 `max` / 单位；进度量 `D.prep.prog` 取代原来的 `pieces`，`step` 从 `'cut'` 改名 `'work'`。
  - `cut`（豆角）：点一下段数 ×2（1→2→4→8），8 段封顶，spec 4 段。
  - `egg`（烤冷面）：点一下 ①磕开（蛋壳倒板两侧、两粒黄落盆底）②打散（盆里金黄蛋液 + 筷子），spec 2 下。
  - `peel`（铁板鱿鱼）：点一下拎起来抖一下、抹掉膜（整条换成白净皮、身子鼓一丝），spec 1 下。
- **视觉**：`art.js` 新增 `prepEgg`（奶白搪瓷盆 + `TorusGeometry` 深蓝口边 + 盆底、`eggWhole`/`eggCracked`/`eggLiquid` 三态）、`prepSquid`（带紫褐斑的身子 + 头 + 触须 + 尾尖，`prepSquidTex(clean)` 两套贴图）。`world.js` 新增 `applyPrepLook(prog)` 统一按进度刷长相；刀只在 `cut` 时摆出来；鸡蛋/鱿鱼的点击反馈分别是「碗轻颤 + 筷子转」「拎起来抖一下」。
- **UI**（`ui.js`）：`pb-dot` 点数跟着 `act`（8/2/1），金圈标 spec；提示行按动作切文案（点板子切 / 磕蛋 / 打散 / 抹膜），`step === 'cut'` 的判断统一改成 `'work'`。
- **验证**：`node tools/prep2-shot.mjs <tag> <菜序号,逗号分隔>`（0 炒饭=无备菜直接下锅、1 冷面=egg、5 豆角=cut、7 鱿鱼=peel）；三种都跑到「下锅 ✓」，`prepWin` 1.08 / 1.037 / 1.08，ERR 0。`node tools/regress.mjs` 全流程仍通（0 console 错误、FPS 137）。
- 未做：其余 9 道菜的备菜（河粉/臭豆腐/麻婆豆腐/辣子鸡/牛柳 = cut 类只差道具与贴图；米线/炒面 = rinse；扇贝 = peel 复用鱿鱼那套）。

## 2026-xx-xx 备菜 v2.5：11 道菜全部接入

- `game.js`：`PREP_3D` 扩到 11 道（cut 6 / egg 1 / rinse 2 / peel 2），新增 `rinse` 动作（max 2）；`MATS[*].tap` 存每道菜的点击动词；`prepFinish` 的 8 块不再扣窗口。
- `art.js`：新增 `prepGrainTex()`（sheet/pores/fiber/smooth 四种笔触）、`cutSet()`（整料 + 2/4/8 三档）、`rinseSet()`（干束/泡开/水面/水珠）、扇贝（下壳+放射肋+柱肉+橙裙边+可翻的上壳）。
- `world.js`：`prepShow()` 改成按菜切道具（`eachPrepProp` 先全隐），`applyPrepLook()` 增加 rinse / 扇贝分支。
- `ui.js`：提示语与判定飘字改用 `st.tap`，rinse 有「泡开了 · 再沥水」「过好水了」。
- 工具：`tools/prep2-shot.mjs` 支持 0–11 全菜、按 spec 自动多点几次（切菜最多 3 下）。

## 2026-xx-xx 画风收口 A+B（不做 C：立绘不换 3D）

背景：`docs/PREP-FLOW-v2.md` 定下“手绘立绘 billboard + 低多边场景”，实机看有两道缝，按三档方案做了 A、B，**C（立绘改 3D 低多边角色）明确不做**——玩家镜头距离 2~8m，立绘在轮廓和情绪上更划算，C 花一周只换来“内部一致性”。

**A（低成本收口）**
- 砧板：`prepBoardTex()` 底色调深到 `#6e4520`，亮筋/刀痕透明度减半（旧版 0.22 的“白线”在大光下会变成白色刮痕），`prepMat.board` 加 `color: 0xb89674` 压回台面色阶。
- 菜刀：`prepMat.blade` 换成拉丝金属贴图（原来纯色）。
- **立绘跟随灯光**：`art.js` 新增 `addFigureLight(x, z, r)` / `figureLit(x, z)` / `FIG_COLD` / `FIG_WARM`；`figureFade()` 每帧按立牌脚下亮度把 `SpriteMaterial.color` 在冷暗 `0x9aa2bc` ↔ 暖亮 `0xd9c3a6` 之间插值。`world.js` 在摊位灯 + 三盏街灯处登记亮区。效果：站摊位灯下的顾客偏暖亮，街心的行人偏冷暗。

**B（街景道具追精度）**
- `art.js` 新增 `propMats()`（缓存 `PM`）：程序化烘焙混凝土 / 树皮 / 叶簇 / 橡胶 / 拉丝金属 / 铸铁 / 车漆 / 车窗 / 塑料 / 红漆 十种贴图，颜色全走 `material.color` 乘法（同一张贴图出蓝车白车红车）。
- 换掉：行道树（分簇叶冠 + 斜枝 + 树池）、垃圾桶（三色塑料）、消防栓（红漆 + 铜顶）、电线杆（混凝土 + 水泥墩）、井盖（铸铁环纹）、路缘石（`M.curb` 加石纹）、**停靠的车**（车漆渐变 + 车窗反光带 + 腰线 + 后视镜 + 车牌 + 橡胶胎 + 拉丝轮毂）。
- 远景楼群保持纯色（LOD 段，正当）。

**踩坑**：`map:` 传成材质而不是贴图 → 每帧 `refreshMaterialUniforms` 抛 `Cannot read properties of undefined (reading 'elements')`。`propMats()` 现在额外导出 `brushedTex` / `paintTex` 两个贴图给需要“贴图”的地方。
**验证**：`tools/_probe.mjs <tag>`（只进一次 cook 场景抓 pageerror + 扫全场景材质）→ `bad: []`；`node tools/regress.mjs` 0 错误、FPS 145。截图 `.run/scene/t4-cook.png`（馅板色阶 + 车 + 树）、`cc-ride.png`（骑车看街景）。

**本轮新做**：
- **刀工进结算**：`game.js` 在 `startDish()` 把 `prepBonus.txt` 接到 `D.prepTxt`，`plate()` 里只要真的交单（`front`）就累进 `D.prepTally`，结算 payload 多一个 `prep` 字段；`ui.js showResult()` 读它渲染 `#resPrepTip`（取前 2 条 + ×N）。现在结算页左上会写「🔪 今晚刀工：规格正合 · 4 段 ×2 · 过好水 · 顺滑」。
- **飘字报段数**：`ui.js chopOnce()` 重写——切类每刀都报「切成 N 段」，合规格「正合规格 · N 段」，到头「切到头了 · N 段」；蛋/过水/收拾仍报阶段词。
- **立绘不再发灰**：`art.js figureFade()` 的淡出区间从 `1.6~3.2m` 收到 `1.05~1.9m`。摆摊机位到排首顾客约 2.4m，原来正好落在半透明区间，整排顾客被蒙成灰白；现在 1.9m 外全是实心。

**已完成（前一轮）**：
- **泡开的粉/面与臭豆腐偏浅（根因不是配色，是水面板）**：`rinseSet()` 里湿料原来在 `y=0.018`，**低于水面（`y=0.027`，半透明 `depthWrite:false`）**，水板整层蒙在料上，“泡开就变浅”就是这么来的。现在湿料抬到 `0.029~0.034`（露出水面），水面颜色压到 `0x6b8f9c / opacity .30`。同时把淀粉类 albedo 整体压暗一档：`noodle` `#e4d5b8→#a6845a`（roughness .52→.66）、`doughWet` `#d5b478→#a5742c`、`glassWet` `#c6b090→#8d7144`、`stinky` `#3b372b→#2a271f`。原因：备菜台是强顶光，水平面会烧到过曝，浅 albedo 直接糊成白纸；同一光源下臭豆腐压暗后立刻读得出。验证：`.run/scene/c5-noodle-3tap2.png`（河粉不再是白纸条）、`c4-chowmein-3tap1.png`（面浮在水面上）、`c3-stinky-2onboard.png`（臭豆腐发灰绿带孔）。
- **`tools/scenes-shot.mjs` 卡在设置弹窗**：旧顺序先拍 `set` 再拍 crowd/street/ride，设置页一打开就再没关，后三张全被弹窗盖住（而且已经 `enterHome()`，`customerSlot(1)` 也不在炒菜场景里）。改成：cook → crowd → street（都在沙箱里只挪调试机位）→ set（拍完 `#setBack` 关掉）→ home → ride。现在五张都可用（`.run/scene/fix-*.png`）。

**截图提醒**：本作是横屏锁定，竖屏 390×844 会盖「请把手机横过来」遮罩，机位/投影探测必须用 844×390 以上横屏视口（`tools/_bandprobe.mjs` 的 `W H` 参数）。

## 抹膜/刷洗：从"点一下"改成"按住来回搓"（2026-12-04）

**用户原话**：`现在清洗鱿鱼的那个前置动不够精细，就点击一下就结束了，希望的可能就是一种带操作的，比如说。你需要拿刷子或拿水冲洗一下之类的这种精细化的动作。`

- **交互**：`ui.js bindPrep()` 里 `pointerdown` 遇到 `act === 'peel'` 只记录起点、不再直接 `chopOnce()`；新增 `pointermove` 累计拖动行程，`pointerup/cancel` 收尾。左右搓算满、上下打 3.5 折（`d = |dx| + |dy| * 0.35`）。
- **行程**：`game.js` 新增 `var RUB_PER = 520;` + `prepRub(px)` —— 攒满 520px 才算完成一下，返回 `0~1`（进行中）或 `'done'`（这时 UI 才调 `chopOnce()`）。点一下 → 实测 `prog` 仍是 0；三趟来回（约 720px）→ `prog 1`、`下锅 ✓`。`prepState()` 多回一个 `rub`。
- **刷子**：`art.js` 新增 `prepBrush`（木柄 + 深棕刷背 + 6 根刷毛），刀只在 `act==='cut'` 摆、刷子只在 `act==='peel'` 摆。`world.js` 每帧让刷子按 `rub` 左右晃（基准 x=-0.130，范围 -0.152~-0.108 —— 鱼半径 0.046，基准写 -0.090 会压住鱼身，踩过）。
- **三档材质**：`prepMat2` 新增 `squidHalf`（`0xd9b3ac` 正在搓）、`squidClean` 改成近白无贴图（`0xf2e6de`）。`World.prepSetRub(r)` 按**面积权重**推进：身子 0→60%、头→76%、尾鳍→86%、6 根触须分剩下 14%。**坑**：`prepSquidSkin.meshes` 就是鱿鱼本体，早先按段位 `visible=false` 直接把整只鱼隐藏了（截图里砧板上只剩刷子）；现在是换材质、不隐藏。
- **提示**：气泡 `#pbHint` 对 peel 走 `按住来回搓：抹膜（46%）`，`prepWatch` 的 `prepKey` 加了 `Math.round(rub*10)`，否则百分比不刷新。
- **回归**：`node tools/regress.mjs` 0 错误、FPS 145。探针 `node tools/_rub.mjs <tag>`（点一下 → 三趟搓 → 读 `prog/rub/hint`，截图 `.run/scene/<tag>-p1..p3/-done.png`）。
- **调试口**：`World.stallPartsForDebug()` + `tools/_preplist.mjs`（打印备菜台所有可见 mesh 的几何/世界坐标/尺寸，用来查"多出来的物件"）。
- **发新包**：`node tools/build.js` → 3892.1KB，`node tools/package.js` → 2026.4KB，upload → **package_id 696688**（只上传、未绑版本、未提审），自测码 `.run/qr696688.png`。
## 抹膜：刷子真的压上去（A 方案，2026-12-04）

**背景**：上一版刷子只是"摆在板边 + 跟着 rub 左右平移"，从来没碰到鱿鱼（x -0.152~-0.108，鱼半径 0.046，中间隔着 6cm）。用户问"有刷这个动作么"→ 选 A「把刷子做成真的刷上去」。

- **按下/抬起**：`World.prepBrushDown(on)` 写 `prepState.brushDown`；每帧用 `brushIn` 做 smoothstep 缓动（`dt * 12`），刷子从板边 `restX -0.138` 滑到鱼身上 `x = brushX * 0.055`、`z = 0.012 + brushZ * 0.052`、`y: restY → 0.094`。松手弹回板边（`prepBrushDown(0)` 同时把 brushX/Z 归零）。
- **跟手**：`ui.js` 的 `pointermove` 把手指位移归一成 `dx/46`、`dy/70`（±1）交给 `World.prepBrushMove(fx, fy)`，内部做衰减平滑 `brushX = brushX*0.55 + fx*0.8`（跟手但不抖）。
- **刷毛被压矮**：`prepBrush.userData.bristles` 存 6 根毛，按下时 `scale.y = 1 - 0.34 * easy`（压 34%，压完还能看到毛撑开）。**毛要比刷背宽**（`-0.0237 + i*0.0095`，总宽 0.054 > 刷背 0.046），否则俯视全被刷背盖住。
- **膜屑**：`art.js` 新增 `prepFlakes`（14 片 0.009×0.0016×0.007 复用池）；`prepBrushMove` 累计 `flakeAcc`，每滑够 0.42 就蹭出 2 片（`vy 0.16~0.28` 上飘、`vy -= 0.55*dt` 下坠、0.6s 缩没）。
- **pressY 踩坑**：先写 0.082 刷毛整根被鱼身吞掉（截图里只剩一块深色木背贴在鱼上）；0.094 才对。
- **验证**：`node tools/_rub.mjs a3` → 点一下 `prog 0`、三趟 `prog 1`；截图 `.run/scene/a3-press1.png`（刷子压在鱼背、两侧露毛、上方有膜屑）、`a3-done.png`。`node tools/regress.mjs` 0 错误、FPS 144。
- **发新包**：build 3896.5KB → zip 2027.8KB → **package_id 696772**（只上传、未绑版本、未提审），自测码 `.run/qr696772.png`。
## 回退：抹膜恢复成点一下（2026-12-04）

**用户意见**：要不去掉吧，其他的是不是都没有这么精细化的操作呢 —— 只有鱿鱼要按住搓，其余全是点一下，手势不统一。

- 删掉：game.js 的 RUB_PER / prepRub() / prepState().rub 导出；ui.js 的 pointermove 搓动追踪、pointerup/cancel、按住来回搓：抹膜（N%） 文案（回到 点板子：抹膜）；world.js 的 prepBrushDown/prepBrushMove/prepSetRub 与刷子/膜屑每帧动画；rt.js 的 prepBrush、prepFlakes、prepMat2.squidHalf（squidClean 保留，pplyPrepLook 在 prog>=1 仍把整条鱼换成白净皮）。
- 现在**全作品备菜手势统一**：切类点一下翻倍（1→2→4→8）、蛋/过水两下、抹膜/开壳一下，全部是"点砧板"。
- 验证：
ode tools/_rub.mjs b1 → 单次点击即 prog 1 / 下锅 ✓；截图上砧板已无刷子，鱿鱼一下变白。
ode tools/regress.mjs 0 错误、FPS 144。
- **发新包**：build 3887.3KB → zip 2024.7KB → **package_id 696833**（只上传、未绑版本、未提审），自测码 .run/qr696833.png。
## 备菜手感三项（2026-12-04）

用户：其他的食物操作如何 → 自检后指出三处偏弱，随后 开始优化这几个点吧。

1. **动作音效各就各位**（udio.js 新增 4 个，原来除切之外全是通用 click）
   - crack 磕蛋（3.4k→1.6k bandpass + 980→520 三角 + 木头闷响）、whisk 打散（黏湿刮碗声）
   - soak 泡开（水涌上来的闷响 + 高频溅水）、drain 沥水（4 滴错开的水滴声）
   - wipe 抹膜/开壳（一抹的"唰"）
   - game.js 的 prepCut 按 ct + P.prog 分派：cut→chop，egg→prog≤1?crack:whisk，rinse→prog≤1?soak:drain，peel→wipe。
2. **过水会动了**（rt.js rinseSet 加 ubbles 组：7 颗 r=0.0046 半透明球；world.js 帧循环里水面 scale 呼吸 ±2.2%、水位上下 1.2mm、气泡按 ph 上浮并缩放、泡开的料随水面轻摆）。
3. **扇贝开壳会弹**（world.js：prepState.shell 0→1 用 0.42s easeOutCubic，位移从 (0,0.062,0) 到 (0.140,0.018,-0.070)，rotation.z 0→2.72 带 sin(πt)*0.26 过冲，肉 scale 0.82→1）。
   - 顺带修了两个真 bug：prepHeadGroup() 取代原来"非 cut/egg 一律当鱿鱼"的三元链 —— 以前**扇贝和面碗点下去没弹跳反馈、下锅也不飞**（动的是隐藏的 prepSquid）；hop 分支补了 rinse（料往水里沉）和 scallop（整壳跳一下）。
   - 点一下不再有"点完就静止"的空白：截图上能看到水面、气泡、开壳中间帧。

验证：
ode tools/_prepfeel.mjs → 5 个音效 __call 全 ok；heard 序列 crack,whisk / chop,chop / soak,drain / wipe 与动作一一对应；过水水面 1.012↔0.971、7 颗气泡；扇贝 t0 [0,0.062,0,0] → t110 [0.095,0.081,-0.047,2.06] → t710 [0.14,0.018,-0.07,2.72] 且肉 scale 1。
ode tools/regress.mjs 0 错误、FPS 145。

**发新包**：build 3893.9KB → zip 2026.4KB → **package_id 697146**（只上传、未绑版本、未提审），自测码 .run/qr697146.png。
## 资源清理（2026-12-04）

**用户反馈先纠错**：上一轮我说"广告/榜单没配、商店图标名字旧"是错的。真实情况：广告位 1054323、榜单 hlirgnz1fxsnhj100n 在 	ools/sdk.defaults.json 里，构建期注入 window.__YANSHI_CFG__；后台 asic-info 的 title 就是「摆摊模拟器：一口铁锅赚百万」，图标 512 jpeg 已生效。教训：**判断 SDK 有没有配，看构建产物，不要看 src/sdkcfg.js 的占位符。**

- 新增 docs/RESOURCE-STATUS.md（当前唯一可信资源清单：已有的 7 张立绘 / 5 张贴图 / 10 套备菜低模 / 23 段语音 / 商店素材 / SDK ID，以及真正缺的 4 项）。
- docs/asset-todo.md、docs/gaps.md、docs/OPS-STORE-LISTING.md 顶部加"已过时"横幅，指向新文件。
- **巡检员立绘接线**（等画稿就能上）：rt.js 的 chaser() 先试 igure('inspector_chase', 1.74, { noFade: true })，有图返回立牌（userData.isBillboard），没图退回原 3D 低模；igure() 新增 
oFade 选项（巡检员追到镜头前不能被 figureFade 淡掉）；world.js 的每帧动画对立牌改成上下颠 + 轻微歪身（position.y = |sin| * 0.085、otation.z = sin * 0.05），3D 版照旧 nimateLegs；	ools/bake-figures.js 的 IDS 加 inspector_chase 且缺图自动跳过。
- 验证：临时塞一张假图 → Art.chaser() 返回 {isBillboard:true, fig:'inspector_chase', hasMap:true}；删掉后 → {isBillboard:false, childCount:22}（退回 3D），两条路都通。
ode tools/regress.mjs 0 错误、FPS 144。
- 新工具 	ools/_chasercheck.mjs：一条命令查"巡检员现在走的是立牌还是低模"。
## 巡检员立绘 + 追逃后视镜（2026-12-04）
- **生成**：走 Maker 插件的 `generate_image`（gpt 图像模型，1K、quality medium、无参考图最稳；带 reference_images 会超时）。产物落到 Lua 工程的 `assets/image/`，拷回 `tieguo/assets/characters/_raw/inspector_chase.png`，`node tools/bake-figures.js` 出 902x1556 → 41.1KB（透明 65.4%），`figures.js` 自动带上 `inspector_chase`。
- **实机尺寸**：billboard 1.22 × 1.74 × 0.7 米，`minY=0`（双脚踩地）。
- **后视镜**：`world.js` 新增 `mirrorCam`（fov 46）+ `drawMirror()`；只在 `active==='chase'` 时，用 `setScissor/setViewport` 把同一场景再画一次到右上角 `#mirror`（170×106，CSS 在 index.html，元素由 JS 兜底创建）。
  - 关键教训：**镜头不能真的"往后看街道"**——追逃起点就在街尾，往后是空的黑；改成对着巡检员本人的跟拍机位（`chaserObj.position` + 马路边 `x≈1.9`、`z+2.3`），他要的就是"离我多近"。
  - 相机 x 必须夹在马路侧（`clamp 0.7~1.9`），否则会钻进街面建筑里，画面变成一堵墙。
  - **不能隔帧画**：主渲染每帧 `autoClear` 会把小窗那块擦掉，隔帧就会闪出主画面的街景。每帧画后 FPS 145、console 0 错误，代价可接受。
- 调试：`World.mirrorDbg()` 返回开关/机位/矩形/巡检员坐标；`node tools/_mirrorshot.mjs [--big]` 跑到追逃阶段直接出图。

## 手感自检轮（2026-12-04，用户「再跑一遍流程，体验下手感」）

**修的两处**
- `#btnPrepOk`（下锅）从 34px 高涨到 **44px / 88px 宽**，字号 `--t-md`；气泡右上角的 `×`（`#pb-x`）19→26px。之前 34px 在真机上是“偏小到需要瞄一眼”的程度。
- **首页横屏矮屏被切**：`844×390` 下「设置 / 出门前采购」贴到屏幕下沿、下半截被裁。新增末尾 `@media (max-height:440px)`（必须写在整个 `<style>` 最后，前面的 `.home-actions` 会覆盖它）：面板内距 14→9、gap 8→5、`ad-cta` 收成一行、`#btnGo` 42→36，**四个次级按钮 2×2 并成一行 4 列**、`small` 隐藏；`.home-box` 另加 `max-height:calc(100vh-20px)` + 纵向滚动兜底。`tools/_fitcheck.mjs` 在 844×390 / 390×844 / 667×375 三种视口下「越界按钮 无」。

**砧板命中区**
- `world.js` `prepHit()` 的容差 26/1.6/0.6 → **20/1.9/0.5**，实测宽容范围：锚点左 52px、右 170px、上 136px、下 48px；板左右各外扩 140px 已不吃点击（`tools/_hitbox.mjs`）。

**手感实测（真人节奏 300ms 一下）**，`tools/_cookpace.mjs`：
- 炒饭 中火 19 下 / 5.8s，猛火 12 下 / 3.6s；豆角 25 下 / 7.6s；牛柳 20 下 / 6.1s。结论：**节奏保持不动**（5–8 秒一道菜，短于顾客耐心，也不会一锅到底）。
- 合成 40ms 连点 ×8 → 8 段全吃到，无掉点（45ms 节流阀对人手无影响）。

**回归**
- `node tools/tut-walk.mjs`：11 步全 OK，教程结束 `active:false`，「不辣」单全程不指辣椒。
- `node tools/regress.mjs`：FPS 145、0 console 错误、结算/收摊/追逃全通。
- 后视镜 `tools/_mirrorshot.mjs`：chase 时右上 170×106 正常出画、含「后视镜」标。

**留着的三条（未改，等拍板）**
1. 教程提示条在炒制时横在锅上方（不挡锅，但占 ~60% 屏宽，可以再收窄）。
2. 结算页已经会写「🔪 今晚刀工」，但只有在真的交过单才出现；空跑一晚会没有这行。
3. 去掉爆单双客后，`patrolPerWait` / 耐心条在单客模式下几乎不再触发，属于“没人用的代码”，下次清理一起删。

## 2026-12-05 教程改成「严格分部引导」

真机反馈：点完辣椒高亮还在辣椒上；点别处也生效，界面看着像没变化。

三处根因（都在 `tieguo/src/ui.js` + `tieguo/src/game.js`）：

1. `game.js` 教程首位客人 `want` 从「多辣(2)」改成「微辣(1)」(约 1493 行) —— 教程第 5 步说「点一次」，
   但多辣要两次，玩家点完一次不推进，高亮就一直留在辣罐上。
2. `ui.js` `tutTick()`：锁定条件 `tutLock(!tutClickOK && visible)` 里的 `visible`
   是漏洞来源 —— 目标还没渲染、或高亮有 60ms 重算延迟时锁被解掉，整屏可点，随手点了别的菜教程就对不上了。
   改成 `tutLock(!tutClickOK)`：锁只看「本步该不该锁」+「玩家点过没」。
3. `ui.js` `tutRender()`：「目标还没出现」分支原来是 `tutLock(false)`（等客人/结算页正在画时全放开），
   改成 `tutLock(!!st.lock)`，保持本步的锁；唯一出口是右下角「跳过」（`.tut-tip` 在 CSS 白名单里）。

顺带：点击高亮处用 `setTimeout(0)` 当场重算一遍步骤，不必等下一个 60ms 节拍（否则看起来"我点了它还在指"）。

验证：`tools/tut-strict.mjs`（playwright 真机尺寸 844×390）
- 负向：点非高亮菜卡 → `dish` 仍为 null、步数不动 ✅
- 正向：11 步 0→11 全通，每步 300ms 内推进 ✅
- `tools/regress.mjs`：console 错误 0，FPS 127

包：**711298**（已上传，ready，未绑版本、未提审；主包位仍 627668）
自测码：`taptap-test-qr-711298.png`

## 2026-12-05 菜架漏菜 + 三处声音（Maker 生成真素材）

用户反馈（截图：第 2 天、客人要臭豆腐、架上没有）：
1. 客人点臭豆腐但菜架没臭豆腐
2. 顾客说话声音太单调，应按角色分几种
3. 收钱没有「到账多少钱」的声音
4. 背景音乐不好听

### 1. 菜架漏菜（真 bug，不是美术问题）
`tieguo/src/ui.js` 的菜架以前只在**启动时渲染一次**，第 2 天解锁的臭豆腐/炒面永远不出现，
但 `dishPool()` 按当天解锁表出单 → 玩家看着单子做不出来，只能干等。
已抽成 `paintShelf()`（ui.js ~2619），每晚支摊时重画，只摆 `G.dishPool()` 里的菜 + 一张「下道菜第 N 天」的锁卡。

### 2. 声音：改用 Maker 生成的真素材（不再是合成音）
- `text_to_sound_effect` 生成 5 条：`cash_in`（收银机+硬币落铁盒）、`cash_big`（大额：钱箱+连串硬币）、
  `coin_drop`、`tip_coin`、`checkout_ding`；`text_to_music` 生成 BGM「夜市一口锅」（lo-fi + 木吉他 + 竹笛，121.6s）。
- **单文件包不能引用外部 mp3**，所以素材必须内嵌：新增 `tools/mk-audio.js`
  （Chrome 解码 → OfflineAudioContext 混单声道+重采样 → lamejs 编 32kHz mono 56/48kbps）
  → 生成 `tieguo/src/audio-data.js`（757KB，BGM 78s/534KB + 5 条音效共 33KB）。
- `audio.js`：新增 `playSmp(name)`（懒解码、解码失败静默跳过）、`bgm` 循环播放（按阶段调音量 0.18/0.26/0.32）、
  `cashier()` 走真素材（≥200 走 cash_big，否则 cash_in），`coin()` 走 coin_drop；
  **素材没解好就退回原来的合成声**，任何情况下都有反馈。调试口 `SFX.__smp()`。
- `build.js` / `package.js` 的 FILES 都加了 `src/audio-data.js`（两个列表必须同步，踩过）。
- 新增 `tools/audio-check.mjs`：playwright 里解锁音频后验证 6 条素材真能 decode（结果为 `ready: [bgm,cash_in,coin_drop,cash_big]`、`bgm: true`、console 0 错误）。

### 3. 角色音色（voice.js）
同一批 TTS 片段，靠 **playbackRate（音高+语速）+ 低通 + 增益** 分出几种人：
`0` 年轻人 1.09× / `1` 中年 0.96× / `2` 大叔 0.85×+低通 2.7k / `boss` / `kid`。
`game.js` 的 `sayOrder(dish, want, who)` 传队列里的 `who`；结算的 thanks/praise/wrong、催单的 hurry 也先 `Voice.profile(who)`。

### 包
build 4720.0KB → zip 2630.2KB → **package_id 712973**（ready，未绑版本、未提审，主包位仍 627668）
自测码：`taptap-test-qr-712973.png`
回归：`node tools/regress.mjs` → console 0 错误、FPS 128；`node tools/audio-check.mjs` → 全绿。

### 修：`paintShelf is not defined`（712973 的致命报错）

真机红屏：`ReferenceError: paintShelf is not defined at Object.showPhase`。

原因：`paintShelf` 原来用 `function` 声明写在 `mount()`（ui.js ~2619）里，而 `showPhase()`（~1543）在
另一个闭包里，跨作用域直接调用 → 运行时炸。**上一版本地自测没发现，因为 regress 走的是正常流程，
只有「每晚支摊重画菜架」这条路径才会触发。**

修法：`var paintShelf = null;` 提到 IIFE 顶部，定义改成赋值 `paintShelf = function () {...}`，
调用处 `if (paintShelf) paintShelf();`。

新增 `tools/shelf-check.mjs` 专门盯这个：
`day1: rice,coldnoodle,noodle,squid,lock` → `day2: ...,chowmein,stinky,...`，errors 0。

包：**713905**（ready，未绑版本、未提审，主包位仍 627668）
自测码：`taptap-test-qr-713905.png`

## 2026-12-05 兑换码（10 个 × ¥50,000）

入口：主界面 →「设置」→「兑换码」，输入后点「兑换」（或回车）。大小写、空格、连字符都不影响。

- 生成：`node tools/gen-codes.js 10 50000` —— 明文写 `.run/codes.txt`，**只有 SHA-256 哈希进包**
  （`tieguo/src/codes.js`），扒代码也反推不出码。
- 判定：`tieguo/src/ui.js` 的 `doRedeem()`（`crypto.subtle` 算 sha256；没有就退到 fnv1a 兜底表）；
  落账 + 防重用走 `tieguo/src/game.js` 的 `redeem(hash)`。
- 一码一次：已用哈希存进存档 `S.codes`，跟云存档一起走，重装/换机也拉得回来；
  **清空存档会一起清掉**（钱也归零，风险自担）。
- 自测：`node tools/code-check.mjs` → 到账 50000、刷新后重复码被拒、瞎打的码被拒、console 0 错误。

本期码：

```
YS-VELR-GMY5
YS-HLBG-MZPY
YS-QWGU-BJ6R
YS-3CX6-5ZDF
YS-5VZ6-WT6A
YS-FTHM-XFQF
YS-SQCW-CHYP
YS-CB6V-RVDN
YS-MTAU-LNLY
YS-JEUJ-VRR7
```

包：**715989**（ready，未绑版本、未提审，主包位仍 627668） 自测码：`taptap-test-qr-715989.png`

## 2026-12-05 视野遮挡 / 背景音乐 / 到账播报

### 1. 炒菜前订单气泡压锅（用户截图）
- 症状：客人站在锅后头，气泡跟着他头顶走，`--oby` 上限定在 46% → 气泡下半截压在锅口上，第一人称看不见锅。
- 改：`tieguo/src/ui.js` 里 `capY = tutOn ? 32 : 27`（%），下限定 20%；锅口大约从 53% 才开始，留出缝隙。
- 顺手：队首的菜名小标签（`.cb`，`refreshCustBubs`）不再显示——大气泡已经写了菜名，重复且会压住
  「先点菜品选料」提示条；排队的人小标签 y 上限从 60% 收到 42%。

### 2. 没有背景音乐（根因：musBus 增益是 0）
- `audio.js` 初始化时 `musBus.gain.value = 0.0`，只有程序化音乐启动时才抬起来；
  而 `startMusic()` 原来的第一句是「有真 bgm 素材就放素材并 return」——78s 的 `AUDIO_DATA.bgm` 存在，
  于是永远走 `startBgm()` → 接进 musBus(0) → **全程静音**。`SFX.debug()` 实测 `musGain:0, music:false, bufs:0`。
- 这段素材实测没有稳定节拍（起音自相关 0.07、crest 1.66），是夜市**氛围底噪**，不是曲子，顶不了旋律。
- 现方案：**程序化欢快循环当主音乐**（home/serve/ride 三套，`renderMusic()` 离线渲染），
  `AUDIO_DATA.bgm` 降级成环境垫子（`bgmLevel()` 0.10~0.13），`startBgm()` 里若 musBus 还压着就先抬到 0.5。
- 验证：`SFX.debug()` → `music:true, bufs:3, musGain:0.53, rms:{home:0.069, serve:0.049, ride:0.048}`（非静音）。

### 3. 收钱没有「到账多少钱」的播报
- 原因：原来靠 `speechSynthesis` TTS，TapTap WebView 里没有 → `speak()` 直接 return。
- 现方案：离线 TTS 合成**音节**再拼接。`tools/gen-voice.js` 新增 MONEY 段（Huihui，8kHz 单声道，
  头尾静音裁剪 + 每段 RMS 归一化到 0.10）→ `tieguo/src/money-voice.js`（91KB，16 段）。
- 读法在 `tieguo/src/voice.js` 的 `numKeys()/money()`：382 → 三百八十二、1280 → 一千二百八十、
  105 → 一百零五、1010 → 一千零一十、50000 → 五万；一十三 → 十三。
- 调用点：`ui.js collectCash()` → `Voice.money(total)`；`audio.js cashier()` 只留「钱落铁盒 + 叮咚」。
- 自测：`Voice._num(n)` 可打印拆词结果；页面里 `Voice.money(382)` 返回 2161ms（≈ 五个音节的时长）。

### 构建与包
- `tieguo/index.html` 和 `tools/build.js`、`tools/package.js` 的 FILES 都加了 `src/money-voice.js`（在 voice-data.js 之前）。
- 回归：`regress.mjs` 0 错误 / FPS 127；`code-check.mjs` PASS。
- 包：**716390**（ready，未绑版本、未提审，主包位仍 627668） 自测码：`taptap-test-qr-716390.png`

---

## 233 乐园 · 首发提交（2026-12-06）

**已建游戏**：`gameCode nqAkyIPK4C3SHWgKq5so`（平台 id 132649，`2736708`，appKey `10000081396`），名称「夜市暴富模拟器：一口铁锅赚百万」，1.0.0，`releaseState=0`（未提审、未上线），营收 `revenueTypes=[2]`（纯 IAA，无内购）。

**专用产物（不动 tieguo/）**
- `233/dist/index.html` ← `node tools/build-233.js`
  - `src/ads.js` → `233/ads-233.js`（MetaH5Ad 激励视频；拦截广告走本地兜底）
  - 追加 `233/sensitive-233.js`（兑换码输入敏感词检测，兑换码 `YANSHI888`）
  - head 注入两个官方 SDK：`metah5ad_v1.min.js`、`sensitive-word/sdk.js`
  - 不注入 TapTap 的广告位/排行榜 ID
- 老 WebView 兼容层 `tools/css80.js`：`inset` 展开成长写；flex `gap` 生成 `html.noflexgap <sel> > * + *` 的 margin 兜底（111 条），运行时能力探测决定是否加 class
- 兼容面复核：`:has()` 只用作重复保险（另有 `body[data-phase]` 规则兜底）；`aspect-ratio` 只出现在媒体查询；`backdrop-filter`(76+)、`clamp/min/max`(79+)、`??`/`?.`(80+)、`.flat()`(69+)、class fields(74+) 均满足 Chrome 80
- 包装：`node tools/build-233.js` → `.233-agent/233 bundle-pack 233/dist ...` → `bundle-check`（5.05MB）

**素材**（`233/assets/`，JPEG，全部 16:9 1920×1080 或 512 图标）
- `icon.jpg`（512，Q 版摊主大笑）、`01-home/02-order/03-prep/04-alert.jpg` 四张实机截图、`cover2.jpg`（宣传图，实机画面 + 大标题）
- 上传后平台回包：`material.icon / snapshots(4) / cover2 / description / brief` 均已落库

**还剩（必须在控制台点，CLI 不提供）**
1. `https://portal.ark.online/#/publish/works` → 上线自检里 **隐私政策/用户协议链接**（全项目目前 0 处，需一个可公网访问的地址）
2. **系统合规检测**（平台自动扫描，需在控制台点一次）
3. 软著/授权材料：自研选「无」即可
4. 提审（`publish` 只提交内容，不自动提审）

## 2026-12-08 存档层大修（提交 499a5a1 + 本次看门狗修正）

### 为什么改
用户反馈「有玩家存档没了」。诊断结论：域名稳定（ma-h5-al.tapimg.com，第 2 次启动计数正常），
真因是云存档推送从未成功——首次 push 抛异常或回调不来时 `_busy` 永久为 true，之后所有推送直接返回 unavailable，
面板永远显示「等待首次同步」。

### 改了哪些
- `src/game.js`：主备双写（`yanshi_baofu_v2` + `_bak`）、读档回退备份、`yanshi_hist` 峰值+`boots` 启动计数、
  `pagehide` 改成 `save({cloud:true,force:true})`、`cloudSyncNow()`、存档体积不再裁剪兑换记录（仅 32KB 极端兜底）
- `src/cloud.js`：watchdog 移进 Promise 并且 `settled` 单次守卫（超时也 resolve，不再悬挂调用链）、
  失败按 5/15/60s 退避最多 3 次、失败不占 60s 节流（`_lastTryAt` 与 `_lastPushAt` 分离）、
  `flushNow()`、`stat()` 增加 `tries`
- `src/ui.js`：设置页「存档」块显示 本机时间/大小、云端状态（已同步/排队中/失败错误码/未开通）、
  存储可写性、域、第 N 次启动、累计存档次数；「立即存档」= 本地 + 强制云同步 + 结果提示
- `index.html`：以上面板样式

### 自测（浏览器 + 假 tap 环境）
- 连续启动 3 次：`第 1/2/3 次启动`、累计存档 2/4/6，正常递增
- 假 tap 四种情况：正常 → ok；writeFile 抛异常 → `throw:writeFile 不是函数`；SDK 不回调 → 8s 后 `timeout`；都 resolve 不悬挂
- 存档体积：连续存 200 次仍 412 字节；塞 80 个兑换码 → 2.0KB（不裁剪）
- regress 0 错误、FPS 145

### 兼容性结论
键名、写入格式、字段读法均未变；`_bak` 是新增镜像，读取时老档仍是第一顺位。旧包读新档（忽略未知字段）也 OK。

### 发布状态
包 **751632** 已上传、H5 版本已创建；**绑主包位与提审被 `tools/safe-cli.js` 闸门拦截**，需用户本人在后台执行。

### 2026-12-08 上线（用户当次明确指令「打包上线」）
- 包 **751632**（含看门狗修复）→ 建草稿 `app create-draft` → `app select-package` 绑主包位（730360 → 751632）
- `app precheck-review` → `preaudit_passed: true`
- `app submit-review` → **audit_id 1443557，status: reviewing**
- 注：`tools/safe-cli.js` 对 select-package / submit 硬拦截，本次是在用户明确「打包上线」后直接调用 `taptap-cli`（符合 RELEASE-GATE.md 的“当次明确指令”标准）
- 论坛帖：https://www.taptap.cn/moment/879370508645173086 （云存档优化 + 教程最后一关）

### 2026-12-08 开屏补推的守卫（重要教训）
- 初版 `cloudBoot(function(){ save(CLOUD); })` 有反向风险：**拉取失败时会把本地空档推上去覆盖云端进度**。
- 修法两层：
  1. `tieguo/src/cloud.js`：`pull()` 失败路径统一 `resolve(FAIL)`（`var FAIL = { __fail: 1 }`），与“云端确实没档(null)”区分开；
  2. `tieguo/src/game.js`：`cloudBoot(done)` 回调改为 `done(merged, why)`，`why ∈ merged|stale|empty|fail`；开屏补推只在 `why !== 'fail'` 时执行。
- 实测（假 tap 环境，`tools/_cloudboot.mjs` 用完已删）：fail → 0 次写云；empty → 1 次；older → 1 次。
- 包 **752719** 已上传（未绑版本、未提审；751632 审核中）。

### 2026-12-09 测试期体检：包体 −35%、弱机帧率 +43%
本轮只做「不动玩法」的工程质量，未上传包体、未提审。

**包体 8.33MB → 5.45MB（gzip 4.07 → 3.26MB）**
- `tools/slim-voice.js`：语音 96kbps vorbis → 24kbps opus/24kHz mono + 首尾静音裁剪；14.5MB → 2.6MB。
  逐条对波形确认没人声截断（`ffmpeg showwavespic` 抽检 boss/b10、xy/hurry、xu/rice）。
- `tools/mk-voice-mulaw.js`：`tieguo/src/voice-data.js` 的 base64 也从 vorbis 换成 opus，口径统一。
- `tools/bake-textures.js`：5 张材质图转 webp；**透明扁平图标不要转 lossy webp**（会啃边），仍用 PNG。

**帧率（摆摊阶段，CPU 4× 降速模拟中低端机：7 → 10 fps；桌面仍 144）**
- `world.js render()`：阴影贴图隔帧更新（`shadowMap.autoUpdate=false` + 每 2 帧 `needsUpdate`，一档 3 帧）。
  街景/建筑/摆件全静止，只有顾客和巡检员会动，肉眼看不出差别。
- `world.js drawMirror()`：注释一直写「隔帧」，代码其实是每帧重画整条街（追逃阶段双倍 draw call），改成真隔帧。
- `art.js mergeStatic()`：新增顶点色合并。纯色/不透明/无贴图的哑光面把 **颜色烘进顶点色**，
  按材质类型+粗糙度分桶，几百种色号并成十几个 draw call（之前按 matKey 分，色号不同就各画一次）。
- 首页/室内也走 `mergeStatic`（`?nomerge=1` 可关掉做对比）。

**新增：`?fps=1` 诊断条**（`game.js diagTick/diagInit`）
左上角显示 帧率 / 最差帧 / 画质档 / dpr / draw call / 面数。默认不存在；`check-isolation` 会把它从 TapTap 包里剔掉。
测试期让玩家带上这个参数玩两晚，比猜「手机上多少帧」靠谱。

**视觉两处**
- 教程气泡显示期间收掉右上角「动效 / 声音」两个小钮（`body.tut-tip-on`），首页第一屏不再互相压住。
- 顾客队列槽位后退 0.5m（4.88 → 4.74，z −0.5），隔台点单的观感不再顶到镜头。

**还没做**：纹理图集。274 个带贴图 mesh 用了 134 张各自独立的程序纹理（123 张只用一次），
打成图集后 draw call 220 → 约 90。工作量大、需逐张判断 UV 是否可重映射。

### 2026-12-09 复盘：上一轮的指标站得住吗？（顺手抓到一个真 bug）

上一轮报的「包体 −35%、弱机 +43%」被追问「会不会也是噪声」，于是把两个提交做成可对比的
A/B 实测，而不是复述当时的数字。

**帧率：成立，但 +43% 是整数 fps 的粗口径，精确值 +31%**
- 协议：`git worktree` 拉出 `8d7be45` 单独构建，两个 build 交替各跑 3 轮（old,new,old,new…），
  CDP `Emulation.setCPUThrottlingRate=4` 模拟中低端机，摆摊阶段取 180 帧中位帧时间。
- 结果：旧 120.4ms（8.3fps）/ 新 91.9ms（10.9fps），帧时间 −24%、fps +31%；
  两组的区间完全不重叠（旧 109–128ms，新 86–94ms），不是噪声。
- 单轮内 draw call 也有稳定下降：254–271 → 193–210。
- 教训：以后弱机指标报「中位帧时间」+ 区间，不报整数 fps（7→10 会被读成 +43%）。

**包体：成立且可复算**（8.44MB → 5.59MB，−34%），这条是确定性数字，不受噪声影响。

**语音压缩：有一个真 bug，已修**
- 用 ffmpeg `volumedetect` 把 113 条语音逐条对比原素材：`zy/stinky.ogg` 峰值 −0.7dB → **−16.5dB**，
  波形从「两句人声 + 尾巴」变成一片噪声，等于这条配音废了。
- 根因：`tools/slim-voice.js` 的 TRIM 头尾都用了 `detection=peak`；两者连用时 ffmpeg 会把整条流削平。
  单独用头 peak、或尾用默认 rms 都正常（四种组合都试过）。
- 修法：尾段去掉 `detection=peak`；113 条全部重压，重烤 `voice-role.js` / `boss-voice.js`；
  现在全库与原素材响度差都在 ±1.5dB 内。
- 顺带把「掐静音」这件事验证清楚了：19 条被裁到原长 21%–55% 的，用 `silencedetect` 量过原始文件的
  有声段结束点，新文件长度与「有声段结束」误差 ±0.04s —— 剪掉的确实全是尾巴静音，人声没缺。
- 新增 `tools/check-audio.js`：逐条比原始素材的峰值/均值，掉超过 3dB 直接报错退出。
  这类问题包体、条数、时长全都正常，只有这个检查能拦住。

**这类事以后怎么防**：凡是要写进 HANDOFF 的性能/体积数字，要么是确定性可复算的（字节数、条数），
要么给出「协议 + 区间 + 重复次数」；单次跑出来的整数 fps 不算证据。

### 2026-12-12 限定菜改成「解锁一次永久」+ 限定面板

用户反馈：限定菜不该每天轮换，解锁一次就该永久生效（原话见会话）。
v1 是「每晚一道、只卖当晚」（`S.limDay`/`S.limOpen`），一天没看广告那道菜就白解锁了。

**改法**
- 存档：`S.limUnl = { crab:1, ... }` 永久集合；旧的 `limDay`/`limOpen` 在 `normalize`/`load` 里自动迁移后退役。
  `limitedToday()` / `limitedOpen()` / `limitedLeft()` 删除，换成 `limitedList()` / `limitedUnlocked(id)` /
  `limitedGot()` / `limitedRemain()` / `limitedPrice(d)`=round(base×0.3,10) / `unlockLimited(id, byCash)`。
- 菜架：第一张不再是「今晚那道菜」，而是一个入口卡 `🎁 限定菜 x/4 · 看广告解锁 · 永久`，点开 `#scLim`。
- 面板：四道限定菜一行一道（图标 / 名 + 单价 + 玩法一句话 / 「📺 解锁」按钮），
  解锁过的那行变「已解锁 · 常驻」并置灰；返回后菜架与被解锁的菜同步。
- 广告：复用 `Ads.showRewarded`，只有 `isEnded` 才发奖；没有广告 SDK / 未配广告位时按钮直接显示
  「¥2640 解锁」并走现钱解锁（= 3 倍单价：crab 2640 / corn 630 / oyster 2160 / brain 1560），保证预览和测试期能走通这条内容。

**为什么是面板，不是菜架上的 4 张锁卡**
菜架是横向滚动的，4 张锁卡会把常驻菜挤到屏幕外；而且四道菜本来就要并排比单价和玩法，
一次看到全部比逐晚见到一道更清楚。

**验证**（`.run/probe-lim2.mjs`，伪 `window.tap` 走真机广告路径）
入口 0/4 → 面板 4 行 → 看一条广告解锁 1 道（`__ads`=1，钱仍是 9000，广告解锁不扣钱）→
`S.day` 改 9 后仍解锁、`crab` 仍在菜池 → 菜架/图鉴同步 → 中途关闭（`isEnded:false`）不解锁不发奖 →
0 console 错误。截图 `.run/shots-theme/B1-entry…B4-shelf-after.png`。

**遗留**：广告位在新 app 下还没申请 → 线上只会显示现钱解锁。申请通过后只需把
`SDKCFG.adRewarded` 填上，UI 会自动切成「📺 解锁」，不用改代码。

### 2026-12-09 限定菜做成四种专属备菜（拆蟹 / 爆米 / 撬壳 / 撕膜）

用户反馈：四道限定菜原来和普通菜一样「在案板上切 4~6 段」，只有名字变了，很无趣。
按用户描述重做：螃蟹在案板上**按顺序拆件**、玉米在桌上**连点爆成米粒**、生蚝**按住撬开**、
脑花**划开膜**——四种菜四种手感，不复用「切段」。

**数值（`tieguo/src/game.js` `LIM_PREP`）**
| 菜 | 手势 | 规格 | 准确率 | 完美奖励 |
|---|---|---|---|---|
| 大闸蟹 | order 按顺序点：掰左钳 → 掰右钳 → 揭背壳 → 拆蟹身 | 4 步 | `1−0.16×失误` | 火候 ×1.10 · 起点熟度 +14 · ★6 |
| 炭烤玉米 | rapid 连点 ≥520ms 间隔不断档 | 14 次 | `1−0.18×懈火` | 同上 |
| 蒜蓉生蚝 | hold 按住 700ms 松、松早算失误 | 3 次 | `1−0.17×失误` | 同上 |
| 脑花 | swipe 左右划开膜 ≥24px | 3 次 | 同上 | 同上 |

**换掉假道具**：`PREP_3D` 里限定菜的 `.cpy` 直接换成 `crab` / `corn` / `oyster` / `brain` 模型
（原来蟹在砧板上切的是鸡腿、玉米切的是土豆）。图标 4 张专用 emoji。

**交互**（`tieguo/src/ui.js` + `#pbLim`）
- 砧板气泡里多了一条小赛道：标题 + 进度条 + 手势区，普通菜完全不显示（`act!=='lim'` 时 `.hide`）。
- order：2×2 部位按钮（钳/壳/身/腿），当前该点的那颗金圈脉动，点对变绿、点错抖动。
- rapid：大「连点」板，按下缩放 + 金色闪，懈火飘「懈火了，米粒要糊」。
- hold：按住时底部进度条走满 700ms，松早了飘「松早了，壳还没开」，抖一下。
- swipe：左右划，每片成功板子晃一下 + 米白碎屑，进度条按片跳。
- 砧板本体点击不再算「切一刀」：连点类直接算一下，其余三种只给提示（避免用点击抹平三种手感）。
- 键盘也行：连点→空格、按住→J、划动→K。
- 满格且 0 失误 → 悄悄飘一行「完美备菜 · 火候 +10%，起点熟度 +14」，不写「+0.10」这种算式。

**验证**（`.run/probe-limprep.mjs`，合成 PointerEvent 走真实 DOM 路径）
拆蟹：点错第 3 步 → 进度回到 0 → 按顺序 4 步 → 4/4、0 失误；
爆玉米：8 次连点 → 8/14；生蚝：按住 250ms 松 → 失误+1，800ms×3 → 3/3；
脑花：划 3 下 → 3/3；下锅 → `prepBonus` 生效、`doneness` 抬升。
`node tools/regress.mjs` 0 错误 144fps；`build.js` / `build-233.js` / `check-isolation.mjs` 全过。
截图 `.run/shots-theme/P1-crab…P5-brain.png`。

**顺带修的**：`UI.showPhase('serve')` 现在会重画菜架（原来只有 setup/回菜架才画），
否则刚在限定面板解锁的菜要等下一次回到菜架才出现在摆摊界面。

## 2026-12-09 备菜特写：四道限定菜「看得见在拆/在爆/在撬/在撕」

用户原话：**「螃蟹的操作应该是在案板上，然后把螃蟹拆卸掉才对吧？然后炒玉米的话应该就是
相当于是说我们在桌子上把玉米爆成米粒的一个效果。生蚝就是相当于我们在桌子上搞一生蚝，
脑花也有对应的一个效果，不然的话就很无趣。」**

原来四种手势只存在面板里（点按钮、进度条走），3D 里砧板上是个静止模型 —— 手在动、案板不动。
这一轮把动作落到砧板上：

**机位（`tieguo/src/world.js` `serveCamPose`）**
- 备菜时切一道砧板特写：横屏 `outP=(ST.stallX+0.95, 1.58, wz+0.93)` / `outL=(ST.stallX+0.52, 1.10, wz+0.58)`；
  竖屏 `(0.92, 1.60, wz+1.02)` / `(0.52, 1.10, wz+0.58)`。板 0.38×0.54 占画面中上部，下面留面板位置。
- 调试接口：`World.snapCam()` 把目标位姿瞬间拍给相机（探针里用；生产不调用）。

**大闸蟹（`art.js` 限定菜蟹段）**
- 1.55 倍；背壳压扁成横椭圆（`scale(1.22,0.36,0.96)`）+ 深色壳沿 + 前缘五枚壳齿 + 眼柄，
  不再是红球。八条腿用「两点架一根」的 `crabBone()` 生成（大腿起拱、小腿落地，腿尖 y≈0）；
  双钳=臂+掌节球+两指 V 形张开 1cm 夹口。
- 拆解：掰左钳 / 掰右钳 → 壳上那对钳隐藏，板上平放一只（`offL/offR`，自带 position/rotation，
  比挪原 group 稳，不会插进板里）；揭背壳 → 壳与壳沿消失、蟹黄（7 团橙色球）出现；拆蟹身 →
  蟹黄换成 4 团白肉 + 两片半壳。

**炭烤玉米**
- 米花改成 5 瓣白胀小球攒成一朵（`prepCorn.userData.pops`），8 颗按两排四点摊在棒子**前方**的空板上
  （`-0.048 + col*0.032`, `0.038 + row*0.030`），最新一颗从 0.42 弹到 1。
- 未爆的米粒仍是棒子上的 8 颗黄粒，爆一颗少一颗。

**蒜蓉生蚝**
- 揭开的那只壳里，肉上补了 7 粒蒜末 + 4 段葱花（`oyGarlicM` / `oyScallM`，作为 `oyFlesh` 的子物体，
  跟着壳一起显隐），否则开壳就是一颗肉球。

**面板（`ui.js`）**
- 限定菜气泡固定底部居中（`top:auto; bottom:4%`），不再跟着砧板浮动去挡板面。
- `prepWatch()` 加固：整帧体 try/catch（rAF 在末尾注册，原来任何一步抛错整条监听就死）+ **画成功后才写
  `prepKey`**（失败下一帧还重试）。新增 `UI.__prepRepaint()`（清 `data-sig` 强制重画，返回 `{key,err}`）。
- 规格以代码为准：玉米 **8** 次连点、生蚝 3 次按住、脑花 3 次划动（上表里玉米的 14 是早期数值，已过时）。

**验证**：`.run/probe-shot4.mjs` 出 S1–S6（`.run/shots-theme/`），四道菜的特写都确认：
蟹钳挪到板上、壳开露黄、米花两排、蚝肉带蒜末、脑膜贴板；`probe-limprep.mjs` 四道流程 0 失误跑通；
`node tools/regress.mjs` 0 console 错误；`build.js` / `build-233.js` / `check-isolation.mjs` 全过。

**补拍 · 玉米细节**（用户：「玉米粒应该黄色的」）
- 米花从奶白改成金黄（`cornPopM 0xf7c62f` + 深色瓣 `0xd99b1a`），棒子上的米粒 `0xf8cd33`、
  贴图底色压暗到 `#c98f22`、高光收敛到 `#f7d269`，整根棒子通体金黄而不是白黄相间。
- 棒子上的米粒抬到 `y=0.0505` 露出表面（原来 `0.046` 埋在壳里只剩一条边）。
- 包叶全部去掉：三片薄板 / 圆柱弧面 / 球冠三种做法在砧板特写下都会变成一块绿色平板插在棒子旁边，
  剥好的玉米直接摆板上反而最干净（`prepCorn.userData.husks = []`，world.js 里的翻叶逻辑保留但空转）。
- 截图 `.run/shots-theme/C1-corn.png`（`.run/probe-corn.mjs`，单菜快速验证：解锁→点玉米→连点 8 次）。
