# 给 Gemini 的任务书：只做「爽感」，不要加压力

## 一句话目标

把已经算好但没被使用的数据接上演出，让**同一次操作**的观感明显变爽。**不加难度、不加计时压力、不改数值曲线。**

## 项目在哪

| 用途 | 路径 |
|---|---|
| 工程根目录 | `D:\taptap\yanshi-kaizhang\` |
| **要改的源码** | `D:\taptap\yanshi-kaizhang\tieguo\src\`（game.js / ui.js / world.js / art.js / audio.js / ads.js） |
| **要改的 HTML/CSS** | `D:\taptap\yanshi-kaizhang\tieguo\index.html`（单文件模板，内含全部 CSS） |
| 构建脚本 | `D:\taptap\yanshi-kaizhang\tools\build.js` |
| **构建产物（可玩）** | `D:\taptap\yanshi-kaizhang\.run\local\index.html`（2.4MB，three.js 已内联） |
| 本地服务 | `node tools/serve.js 8790` → `http://127.0.0.1:8790/index.html` |
| 数值设计卡 | `D:\taptap\yanshi-kaizhang\docs\CARD-RIDE-01.md` |
| 数值长回归 | `D:\taptap\yanshi-kaizhang\docs\NUM-RUN.md` |
| 两份评审报告 | `D:\taptap\yanshi-kaizhang\docs\REVIEW\A-planner.txt`（策划视角）、`D:\taptap\yanshi-kaizhang\docs\REVIEW\B-gamefeel.txt`（手感视角） |

**先读 `docs/REVIEW/B-gamefeel.txt`**，那份是专门讲爽感的，里面每条都标了函数名和行号。

## 硬性约束（违反就不用交了）

1. **单文件产物**：`tools/build.js` 会把 `src/*.js` 内联进 `index.html`，产物必须仍是单个 HTML、无外部依赖、无 CDN。
2. **不许引入新库**、不许请求网络、不许加图片/音频文件（音效必须是 WebAudio 程序化合成，见 `audio.js`）。
3. **不改数值平衡**：`CFG` 里的经济/难度参数（单价、绿区、巡查、体力、房租）不要动。`docs/NUM-RUN.md` 的曲线必须仍然成立。
4. **不加压力**：不要加倒计时、不要加顾客流失、不要加排队、不要加惩罚。用户明确反对。
5. **横屏优先**（桌面 1440×810 / 手机横屏），竖屏能看即可。
6. **每改一处都能单独验证**：`node tools/build.js` 后打开 `.run/local/index.html`，console 必须 0 报错。

## 这次只做这 6 件（按顺序，做完一件验一件）

### 1. 出锅评级演出（最高优先）
- 现状：`plate()`（`src/game.js:761`）算出了 `D.lastPlate = {score, stars, demandNote}`（`:822`），但 UI 从不读，玩家只看到一个 `+¥`。
- 要什么：出锅瞬间弹 5 星（anghua 按 `stars` 亮几颗）+ 「神级！」/「完美」/「不错」存档大字 + 轻微镜头前推。
- 落点：新增 `UI.showGrade(r)`（`src/ui.js`），在 `plate()` 末尾调用；镜头用现成的 `World.camKick`。

### 2. 颠锅音高阶梯
- 现状：`SFX.toss`（`src/audio.js:94`）8 下完全同音；`stir()`（`src/game.js:676`）只数次数。
- 要什么：第 n 下音高 +2 个半音，第 8 下升八度收尾；配合锅边火苗 pip 闪白。
- 落点：`SFX.toss(step)` 加参数，`stir()` 里传 `D.stirCount`。

### 3. 吹哨真红闪
- 现状：红闪代码已经写好了，但只写在教程 `enter` 回调里（`src/ui.js:972`），真实对局被巡检吹哨时**没有**全屏红闪。
- 要什么：抽成 `UI.alertFlash()`，在 `startAlert()`（`src/game.js:1085`）里调用 + `World.camKick(0.16, 0.5)`。
- 注意：元素 `#alarmFlash` 必须挂在 `<body>` 直下（放进 `display:none` 的父级里动画不会跑，这是踩过的坑）。

### 4. 钱会跳
- 现状：`refreshHud()`（`src/ui.js:1176`）每 5 帧直接 `textContent = ...` 覆盖，涨钱毫无反馈。
- 要什么：金额变化时给 `#hMoney` 加 `.pop`（scale 1.12 → 1，120ms）+ 金币数量随单价变化（现在是固定 3 枚，`src/ui.js:68`）。
- 落点：`refreshHud` + `index.html` 里加 3 行 CSS。

### 5. 招牌菜「爆款时刻」
- 现状：每天有 `DGOAL`（每日目标），但没有"某道菜今天特别值钱"的概念。
- 要什么：每天随机抽一道**招牌菜**（HUD 上标个小金标）；炒这道菜出锅时全场客人转头欢呼 + 屏幕金色脉冲 + 该单收益 ×1.8。
- 落点：`src/game.js` 的日初始化处加 `D.signature`，`plate()` 里判；演出用 CSS 脉冲 + 现成 `SFX.fanfare`。

### 6. 宴席大单（三连）
- 现状：一人一客，`spawnCustomer()`（`src/game.js:962`）永远只生成 1 个需求。
- 要什么：小概率（建议 12%）来一位「宴席」客人，气泡显示 ×3，连出 3 份同菜 → 第 3 份结算 ×3 奖金 + 金色气泡 + 专属音效。
- 落点：`spawnCustomer()` 里给 `want.n = 3`，`plate()` 里累计 `q.done`。
- **不要**因此加时间压力，宴席客人也不倒计时——奖励向，不是惩罚向。

## 交付要求

- 每件做完，跑 `node tools/build.js`，用 1440×810 截一张图放在 `.run/shots/juice-NN.png`。
- 最后写一份 `docs/REVIEW/JUICE-DONE.md`：改了什么文件、什么函数、加了多少行、截图路径、有没有改数值（应该没有）。
- 如果某条做不下去（比如和现有动画冲突），**写清楚原因再跳过**，不要硬塞。
