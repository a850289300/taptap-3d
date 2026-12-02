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

## 验证工具

- `.run/sim5.mjs <反应ms> <天数> <步长ms>`：0 存档 → 教程 → 连续 N 天全流程机器人。例：`node .run/sim5.mjs 50 12 34`（完美）、`node .run/sim5.mjs 700 5 50`（人速）。
- `.run/simdbg.mjs`：逐帧诊断（phase / 锅 / 队列 / 教程步）。
- `.run/verb3.mjs`：flip/fry 回归。
- `.run/shots.mjs`、`.run/shots-land.mjs`、`.run/shot-portrait-serve.mjs`：截图（竖屏 390×844 / 横屏 844×390）。
- 最近一次全流程：教程 11 步全走完、`tutDone true`、ERR 0、caught 0；12 天在第 11 天破 100 万。
- DISHES 索引：0 rice / 1 coldnoodle / 2 noodle / 3 chowmein / **4 stinky(fry)** / 5 bean / 6 hotsour / **7 squid(flip)** / 8 tofu / 9 chicken / 10 scallop / **11 beef(flip)**。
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
- **天空一条红带**：`art.js` 棚布 `awning.position` 从 `(-0.14, 2.78, 0)` 抬到 `(-0.30, 2.96, 0)`，横屏不再被棚沿切出红色横条（`.run/s-awning.png`）。

### 验证方式（复现用）

| 脚本 | 作用 |
|---|---|
| `.run/smoke-prod.mjs` | 走 home→up→pick→serve→alert→result→board→home，`errs []`，云榜 `submit` 持到 `hlirgnz1fxsnhj100n` |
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
