# 资源现状（2026-12-04 核对）

> 这份是**当前唯一可信**的资源清单。`asset-todo.md`、`gaps.md`、`OPS-STORE-LISTING.md` 都是 11-27 的快照，
> 里面提到花甲粉/炸鸡锁骨/麻辣烫、`voice.js`/`sfx.js`、城管、旧 app id 等内容**已经作废**，只作历史留存。
> 口径：只写能对着代码/后台核到的东西；"没做"与"不需要"分开写。

## 一、已有（不用再做）

| 类别 | 内容 | 位置 |
|---|---|---|
| 立绘 | 7 张：摊主正面、摊主炒菜侧面、顾客 A~E | `tieguo/assets/characters/*.png` → 烘焙进 `tieguo/src/figures.js` |
| 场景贴图 | 5 张手绘：木纹、路面、卷帘门、灰墙、条纹 | `tieguo/assets/tex/*.png` → `textures.js` |
| 备菜低模 | 米线/臭豆腐/嫩豆腐/鸡块/牛柳、蛋(整/裂/液)、面饼、红薯粉、鱿鱼、扇贝 | 全程序化生成，`art.js` 无外部资源 |
| 语音 | 23 段 zh-CN 人声（Huihui，8kHz 16bit 单声道，约 530KB） | `tieguo/src/voice-data.js`，`tools/gen-voice.js` 可重生成 |
| 音效 | 全程序化合成，含备菜 5 种动作音（切/磕蛋/打散/过水/沥水） | `tieguo/src/audio.js` |
| 商店素材 | 图标 512（jpeg，已上传生效）、商店图 6 张、keyart、15s 宣传片 | `docs/store/`，`.run/store-compose2.mjs` 可重跑 |
| SDK 配置 | 广告位 `1054323`（横屏 rewarded+interstitial）、排行榜 `hlirgnz1fxsnhj100n` | `tools/sdk.defaults.json`，构建期注入 `window.__YANSHI_CFG__` |

**注意**：`src/sdkcfg.js` 里的 `__REWARDED_AD_UNIT_ID__` 是"源码层默认占位"，真实值在
`tools/sdk.defaults.json`，由 `tools/build.js` 注入。**判断广告/榜单有没有配，看构建产物，不要看 sdkcfg.js。**

## 二、缺的

| 项 | 现状 | 影响 | 谁来补 |
|---|---|---|---|
| 巡检员立绘 | `art.js` 的 `chaser()` 已改成"有画稿就用立牌、没有就退回 3D 低模"；`tools/bake-figures.js` 的 `IDS` 已加 `inspector_chase`（缺图自动跳过） | 现在是唯一一个用几何体的人物，追人时最刺眼 | 需要 `_raw/inspector_chase.png`（提示词见下） |
| 立绘只有正面 | `FIG_CUSTOMERS` 5 张全正面 + 摊主 2 张 | 8 方向/蹲坐/表情都没有；不影响当前玩法 | 按需 |
| 隐私政策 / 用户协议 | 全项目 0 处（唯一"隐私"命中是 localStorage 注释） | 视平台审核要求 | 需你确认是否强制 |
| 分享 / 周榜 | `share` 0 处；周榜只有 `game.js:451` 一行注释 | 属功能未做，不是资源缺 | 按需 |

## 三、巡检员画稿怎么进（等图就能上）

1. 把画好的全身 PNG 放到 `tieguo/assets/characters/_raw/inspector_chase.png`（透明背景）
2. `node tools/bake-figures.js` → 自动烘焙进 `figures.js`
3. `node tools/build.js` → 游戏里 `chaser()` 自动切成立牌，并带跑动上下颠 + 轻微歪身

提示词（和现有 7 张同一套风格）：

> 半写实厚涂手绘 Q 版 3.5 头身男性巡检员，35 岁，短平头，深蓝制服外套（左臂红袖章）、深色长裤、大盖帽配帽徽，
> 一手举白色喇叭、一手举小红旗，身体前倾作奔跑/驱赶姿态，正面朝镜头。夜市暖橙色调，顶光偏左上，
> 阴影偏冷紫，无黑描边，深棕柔和边缘线，无地面阴影，无文字，完整全身居中留白 8%，背景纯透明。
