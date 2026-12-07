# H5 小游戏从 0 到上线：完整作业手册

> 来源：`夜市暴富模拟器：一口铁锅赚百万`（app 1098682 / dev 415251）从空目录到**已上线 + 双渠道（TapTap + 233）+ 社区运营**的全过程复盘。
> 文中所有命令都是本项目真实跑通过的，可直接照抄，改 ID 即可。

---

## 0. 一张图看懂全流程

```
① 准备账号 → ② 建 H5 应用 → ③ 定技术方案 → ④ 搭工程链 → ⑤ 写玩法
      → ⑥ 接 SDK（广告/云存档/排行榜）→ ⑦ 本地回归 → ⑧ 打包上传
      → ⑨ 真机扫码自测 → ⑩ 商店信息 → ⑪ 提审 → ⑫ 上线后运营
```

整条链里，**只有 ⑪ 提审和商店图文的最后确认必须人来点**，其余都能脚本化。

---

## 1. 准备：账号与工具

| 需要什么 | 从哪来 |
|---|---|
| `developer_id` | TapTap 开发者中心 → 账号信息 |
| `app_id` | 创建应用后分配 |
| `taptap-cli` | `npm i -g taptap-cli`（本项目 `tools/safe-cli.js` 是带安全闸门的包装） |
| AI Agent 技能（可选但强烈建议） | `taptap-cli skills list` / `taptap-cli skills read taptap-community-management` |

**创建应用**（开发者中心 → 创建游戏）：

- 平台类型选 **H5**（`package_type: h5`），不要选 Android/iOS，否则后面上传包体会走错流程
- 分类按玩法选（本项目 `simulation`）
- 屏幕方向要和游戏一致（本项目**横屏** → 上传包时 `--screen-orientation 0`）

> ⚠️ 踩过的坑：本项目一度建了 `1098681` 和 `1098682` 两个 app，代码、包体、素材全部只认一个（1098682）。**建应用前先确认没有重复**，多出来的那个删掉。

---

## 2. 技术方案：为什么选「单文件产物」

H5 小游戏的运行环境是**沙箱 WebView**，不是普通浏览器。它没有同源服务器、没有可靠的相对路径资源加载，还经常限制 `fetch`。

所以本项目的硬约束是：

```
源码多文件（好维护） → 构建期全部内联 → 一个 index.html（好运行）
```

| 层 | 做法 |
|---|---|
| 渲染 | three.js（`three.min.js` 内联进产物，不走 CDN） |
| 美术 | **纯程序化几何 + Canvas 生成贴图**，零外部图片资源 |
| 音频 | 音频转 base64 内联进 `src/audio-data.js`（程序合成 WAV，不是 mp3，避免解码差异） |
| 立绘 | AI 生成 PNG → 压成 base64 内联进 `src/figures.js` |
| 字体 | 系统字体栈，不引外部字体文件 |

**产物体积参考**：源码 ~16k 行 / 8.4MB 单文件（含 three.js 1.2MB + 音频 3MB + 立绘 2MB），打包 zip 4.9MB。这个量级在 H5 小游戏里是可接受的，但**音频和图片是体积大头，加之前先算**。

---

## 3. 工程结构

```
<项目根>/
  tieguo/                 游戏源码
    index.html            外壳 + 全部 CSS
    src/
      env.js              运行环境探测（是否在小游戏容器里）
      sdkcfg.js           构建期注入的 SDK 配置占位（广告位 / 榜单 ID）
      ads.js              激励视频 + 插屏
      cloud.js            云存档
      leaderboard.js      排行榜
      game.js             玩法与状态机
      world.js            3D 场景
      ui.js               界面层
      art.js              程序化模型
      audio.js            音频引擎
      *_data.js           内联的二进制/音频/base64 资源
  tools/
    build.js              内联构建 → .run/local/index.html
    serve.js              本地静态服务（8788）
    package.js            打 zip → .run/tieguo.zip
    regress.mjs           Playwright 回归（0 console 错误 + FPS + 存档字段）
    safe-cli.js           包了安全闸门的 taptap-cli
  docs/                   设计/运营/流程文档
  .run/                   构建产物（不入库）
```

**为什么要有 `sdkcfg.js` 这种"空占位"**：同一份源码要同时服务 TapTap 和 233 两个渠道，广告实现完全不同。把渠道相关的 ID 全部收敛到一个配置对象，构建期用占位符替换，避免改代码。

---

## 4. 本地开发与调试

```bash
node tools/serve.js              # http://127.0.0.1:8788 （热看源码，不构建）
node tools/build.js              # 构建单文件产物 .run/local/index.html
node tools/regress.mjs           # 回归：0 console 错误、FPS、存档字段、关键 UI 存在
```

回归脚本是这套流程里**性价比最高的一件东西**：它用 Playwright（headed Chrome，真 GPU）跑一遍开局→炒菜→交付→结算，喷出 `console 错误 / FPS / 关键断言`。每次改完跑一次，能在打包前拦住 90% 的低级事故。

真机验证永远要做，但**不要靠人工点**——用 `page.evaluate` 直接跳到目标状态：

```js
await page.evaluate(() => {
  const g = window.Game;
  g.S.tutDone = 1; g.S.day = 12;
  g.enterCookSandbox(); window.UI.showPhase('serve');
});
```

---

## 5. SDK 能力接入

### 5.1 广告（激励视频 + 插屏）

**广告位 ID 从哪来**：不要手填、不要问运营，用开发者 MCP 的 `get_ad_integration_guide` 拿官方下发的 spaceId（本项目：横屏 `1054323` / 竖屏 `1054324`，插屏与激励共用）。

**五条硬性规则**（审核和结算都会查，写进 `src/ads.js` 头部注释了）：

1. **只有 `onClose` 里 `res.isEnded === true` 才发奖**，中途关闭不发
2. 加载失败**必须有降级提示**，绝不锁死主流程（玩家该能继续玩）
3. 插屏两次展示间隔 **≥ 120000ms**
4. 广告实例**全局单例**，不要每次 `new`
5. 退到后台时不得继续播放/悬浮

```js
// 方向决定广告位，且方向变了要重建实例
function orient() { return innerWidth >= innerHeight ? 'landscape' : 'portrait'; }
// 发奖点在 onClose 里，不在点击处
if (res && res.isEnded) giveReward();
```

**收益模型要提前想清楚**：本项目是「看广告 → 今晚带回翻倍」「看广告 → 明晚客流 +15%」，即**纯 IAA**（无内购）。

### 5.2 云存档

平台 API：`tap.getCloudSaveManager()` / `tap.getFileSystemManager()` / `tap.env.USER_DATA_PATH`。

设计原则（`src/cloud.js`）：

- 云档**永远只是本地存档的第二份**，任何一步失败都静默降级，绝不阻塞开局
- 推送做 **60s 节流**，命中 `400001`（上传频率超限）就跳过
- 拉取只在启动时做一次，并且**本地更新就不覆盖**（避免老云端盖回新进度）
- 槽位名按官方要求：无空格无中文（`tieguo_save`）

错误码：`400001` 频率超限 / `400003` 存档数量超限 / `400101` 文件不存在。

### 5.3 排行榜

**前置是人工的**：在开发者中心 `rank_v4` 建榜 → 拿到 **20 位 `leaderboardId`** → 把测试账号加进白名单。

```js
var BOARD = { main: 'hlirgnz1fxsnhj100n' };  // 构建期被 sdkcfg 覆盖
```

三态设计（`src/leaderboard.js`）：`unconfigured`（没配 ID）/ `no_runtime`（配了但容器里没有 `tap`）/ `ok`。
云端不可读时**用本地存档里的最近 5 条兜底**，界面上永远有东西显示。

常见错误码：`500001` leaderboard not found（ID 错 / 索引延迟 / 不在白名单，先别改代码）；`1025` 未申明好友信息（去掉 `collection:'friends'`）。

---

## 6. 打包与上传

```bash
node tools/build.js                              # 1) 构建
node tools/package.js                            # 2) 打 zip → .run/tieguo.zip
node tools/safe-cli.js upload-h5-package .run/tieguo.zip \
     --dev-id 415251 --app-id 1098682 \
     --screen-orientation 0 --yes                # 3) 上传，返回 h5VersionId
```

上传只产生一个**包体版本**（如 `h5VersionId 730360`），它还不是「发布版本」。之后两步是人工的：

1. 后台把该包**绑定成版本**（首发就是主包位）
2. 点**提审**

> ⚠️ 这条边界必须守住：**AI/脚本只打包上传，不绑定、不提审、不发布**。项目根有 `RELEASE-GATE.md` 明确写了"未获当次明确指令禁止上传/建版本/绑主包/提审/发布"。理由很现实：上传可以重来，提审和发布是对外动作。

---

## 7. 真机自测（扫码）

```bash
printf '{"package_id":730360}\n' > .run/qrdata.json
node tools/safe-cli.js test-qr-code --dev-id 415251 --app-id 1098682 \
     --data "@.run/qrdata.json" -o .run/qr/taptap-test-qr-730360.png
```

手机扫这个码就是**当前这个包体**，不需要提审、不需要等审核。这是整个流程里最快的"真机验收"通路，建议每版都生成一个，文件名带包号。

---

## 8. 商店信息（图文素材）

用 `app save-changes` 一次性提交（`--data @changes.json`），字段按后台返回的 key 走，例如：

| 素材 | 规格 | 备注 |
|---|---|---|
| 图标 | 512×512 PNG | 后台会显示"素材待优化：android 图标为默认图"这类提示，别忽略 |
| 截图 | 3 张横屏（本项目 1280×720） | 至少覆盖：首页 / 核心操作 / 结算 |
| 宣传视频 | 15~20 秒 | 用真机录屏，不压缩转发 |
| 横版 banner | 1920×1080 | 用 AI 生成主视觉（本项目 `assets/store/cover-A.png`） |

**素材生成可以用 AI**（本项目用 TapTap Maker MCP 的 `generate_image` / `batch_generate_images`），但注意：产物会落在工作区根目录的 `assets/image/`，需要手动拷进项目。

---

## 9. 上线与审核

- 提审后状态是 **`submitted`**，含义是"已提交"，**不代表已公开可见**
- 审核中帖子/游戏通常只有自己可见，**这不是失败**
- 过审后才是真上线（本项目 `V-20261126` / version id `1350483`）

上线后的固定动作：

1. 每版生成测试码存档（`.run/qr/`）
2. 包里带版本号，结算页或设置页能看到（排查线上问题全靠它）
3. `HANDOFF.md` 记录本轮改了什么，跨会话不断线

---

## 10. 双渠道：一套代码、两套广告

同一款游戏要同时上 TapTap 和 233，正确做法是**代码同源、构建分叉**：

```
tieguo/src/*.js         ← 唯一真相，两边共用
233/ads-233.js          ← 只替换广告层（233 只有激励视频）
233/sensitive-233.js    ← 渠道各自的敏感词/审核适配
tools/build.js          →  TapTap 产物
tools/build-233.js      →  233 产物（替换广告层 + 注入渠道配置）
tools/check-isolation.mjs ← 硬校验：两边产物里的广告实现不能串
```

`check-isolation` 是本项目自己写的护栏：它扫两个产物，确认 TapTap 产物里没有 233 的广告代码、反过来也没有。**没有这个检查，一次复制粘贴就会让两个渠道的广告互相污染**，而这种事往往到上线结算才被发现。

---

## 11. 社区运营（论坛发帖）

用 `taptap-cli community-management` 系列：

```bash
# 1) 看论坛和子版块（本项目：综合=0 / 玩家说=4515137 / 攻略=4514997 / 反馈=4514998）
taptap-cli community-management get-community-forum-publish-options --app-id 1098682

# 2) 传图（返回可作为封面/正文图的 https URL）
taptap-cli community-management upload-community-moment-image --dev-id ... --app-id ... \
     --data '{"image":"assets/store/cover-A.png"}' --yes

# 3) 建草稿（contents 是 JSON **字符串**，不是数组）
taptap-cli community-management create-community-topic-draft --dev-id ... --app-id ... \
     --data @draft.json --yes

# 4) 用户看过 preview_url 后再发布
taptap-cli community-management publish-community-topic-draft --dev-id ... --app-id ... \
     --data @pub.json --yes
```

**正文节点格式**（踩了很久才摸对）：

```jsonc
{"type":"paragraph","children":[{"text":"段落"}]}
{"type":"heading","info":{"level":2},"children":[{"text":"标题"}]}
{"type":"list","children":[{"type":"list-item","info":{"li-level":1},"children":[{"text":"项"}]}]}
{"type":"image","info":{"img_url":"https://…","width":1280,"height":720,"description":"alt"}}
{"type":"app","info":{"app_id":"1098682"}}
```

要点：

- `heading` 的层级在 `info.level`，**不是** `level` 字段；`list-item` 必须有 `info.li-level` ≥ 1
- `update` / `publish` 是**整份替换**：`draft_id` 放顶层，文档包在 `document` 里，`forum_bindings` 必须原样带上，传空数组等于把帖子从论坛撤掉
- **已发布的帖子没有"编辑"接口**，改内容只能发新帖 + 删旧帖
- 官方身份（`identity:"official"`）需要该 app 的官方发布资格，逐论坛生效

---

## 12. 踩过的坑（真实清单）

| 症状 | 原因 / 解法 |
|---|---|
| 打包后游戏白屏 | 资源用了相对路径引用 → 必须构建期内联 |
| `graphics`/音频在真机不响 | 音频格式用 mp3 解码不一致 → 合成 WAV 内联 |
| 教程卡成 4fps | 高亮遮罩每帧改 `box-shadow`/`clip-path` 引发全屏重绘 → 改成固定四块 div 拼洞，只改几何 |
| 结算页文字互相重叠 | CSS 多轮补丁后 `overflow` 生效为 `visible` → 末尾统一收口 + 关键行单行省略 |
| 广告发奖没到账 | 发奖写在点击处而不是 `onClose` → 必须判 `res.isEnded` |
| 排行榜一直 500001 | 不是代码问题：ID 错 / 排名索引延迟 / 白名单没加 |
| 云存档报 400001 | 推送没有 60s 节流 |
| 两个渠道广告互相污染 | 缺 `check-isolation` 校验 |
| 提审后"看不到帖子/游戏" | `submitted` 只是已提交，审核中通常只有自己可见 |
| 论坛发帖 503 ambiguous_outcome | 正文节点格式不合法（`heading`/`list-item` 的 `info` 写法） |

---

## 13. 建议的工作循环

```
改玩法 → node tools/build.js → node tools/regress.mjs（0 错误）
      → git commit（一个功能一条）
      → 需要真机时：build → package → upload → test-qr-code
      → 稳定一版 → 更新商店素材 → 提审（人工）
```

三个"永远不要省"的环节：

1. **每次改完跑回归**（比新写三个功能更值）
2. **每版留测试码 + 包号**（线上问题定位全靠它）
3. **提交粒度 = 可验收的功能点**（回滚时救命）
