# 夜市暴富模拟器：一口铁锅赚百万（H5 版）

TapTap 轻量上架轨的 H5 条目，和本地 UrhoX/制造版分离，互不影响。

## 线上身份

| 项 | 值 |
| --- | --- |
| developer_id | 415251 |
| app_id | **1073718** |
| 包体类型 | h5（已读回校验） |
| H5 包体 package_id | **210679**（artifact 244183，225,480B，2026-11-22 上传） |
| 开发版本 version_id | **574402**（自测二维码指向它） |
| 主包位当前绑定 | h5_version_id **518384**（未切换；新版本已上传但未绑主包位） |
| 屏幕方向 | **横屏 screen_orientation=0** |

> **没有提审、没有发布、没有改主包位**，只用于开发验证。
>
> 2026-11-22 变更点（version 550749）：街景铺满（双向靠右车流 + 行人 + 摊货 + 跨街横幅）、
> 全局 UI 换 wood/paper/copper 皮肤、骑行撞车与逆行警告、BGM 预渲染单循环降卡顿、静态合批（draw call 2245→534、竖屏 fps 26→104）。

上一版（2026-11-21 横屏 P1）：package_id 206658 / version_id 539365。
最上一版（已废弃，竖屏、90 秒厨房节奏玩法）：package_id 194907 / version_id 502983。

自测二维码（TapTap 客户端扫，当前开发版本 550749）：

```
https://www.taptap.cn/qrcode/miniapp?id=tapmcwaxsq3dt9x9r6&type=develop&version_id=550749
```

开发者后台：<https://developer.taptap.cn/v3/415251/app/1073718/store/update>

## 目录

```
夜市暴富-h5/
  yanshi-baofu/            # 源码（dist 单文件可直接 file:// 调试）
    index.html             # 结构 + 样式
    src/three.min.js       # three.js（内联进产物）
    src/env.js             # 运行时探测（tap 是否存在）
    src/ads.js             # 激励视频封装（⚠️ 广告位 ID 占位）
    src/leaderboard.js     # 排行榜封装（⚠️ 排行榜 ID 占位）
    src/art.js             # 低多边形美术：人物/摊位/锅/街道/家/三轮车/蒸汽火花
    src/world.js           # 三套场景、机位、锅与顾客动画、城管
    src/game.js            # 玩法内核 + 数值 CFG/UP/PLACES/DISHES + 存档
    src/ui.js              # 全部界面层
  tools/build.js           # 只内联 → .run/local/index.html（截图自测用这个）
  tools/package.js         # 一条命令打包 → .run/yanshi-baofu.zip（内联 + 标准 zip）
  tools/shot.mjs           # playwright 竖屏/横屏 10 张截图 + console/fps 检查
  tools/shot-phone.mjs     # 真机横屏尺寸（780×360 CSS = 2340×1080@3x）9 屏验收图
  tools/test-p0.mjs        # P0 回归 15 项（数值/结局/存档/广告/声音）
  tools/test-p1.mjs        # P1 回归 19 项（赌注/骑车/三道菜/目标/成就/广告位/收摊）
  tools/accept.mjs         # 玩法验收：被抓没收 / 逃跑全带走 / 存档 / 排行榜
  .run/                    # 产物、截图与上传状态
```

## 玩法（低多边形 3D 夜市跑摊，一天一局）

> **屏幕方向：横屏为主**（TapTap 条目按 screen_orientation=0 即横屏建版本）。
> 横屏按真机 CSS 尺寸 780×360 验收（`node tools/shot-phone.mjs`，9 屏）：家/升级/纪录/选地/骑车/摊上/警报/逃跑/结算。
> 竖屏（1080×1920）同样完整可玩，只是界面更紧凑。

一条完整的「出门 → 摆摊 → 炒菜 → 收摊跑路 → 结算 → 升级」循环，目标攒到 **100 万**盘下街边小店。

1. **家**：钱 / 天数 / 口碑 / 升级装备 / 本地纪录 / 出发摆摊
2. **选地点**（3 张卡，各自标人流、城管强度、体力消耗、场地费）：老街巷口（宽松，免场地费）· 主街口（一般）· 商场门口（很凶）
3. **骑车**：第一人称 54m 程序化街道，按住屏幕蹬车，速度按三轮车等级，沿途门头/路边小摊/灯串滚过
4. **支摊 2 秒 → 炒菜**：点菜架下锅（炒饭 150 / 河粉 260 / 鱿鱼 400）→ 调火（小火/中火/猛火烧熟度）→ 白线扫进绿区点「翻锅」→ 熟度进 82~96 点「出锅」
5. **顾客**：排队付钱，熟度分高给更多（神级出餐 / 连击加成），太久不端走会走人
6. **城管**：巡查条攒满 → 喇叭预警 8 秒 → 按住「收摊」，收完立刻骑车逃；甩掉全额带走，被追上按强度没收流水并扣口碑
7. **结算**：带走 / 被没收 / 房租 分开列，另有出餐数、神级数、最高连击、口碑
8. **升级**：三轮车（速度 1.0→1.6 / 单价 1.0→1.35 / 体力 100→160）· 铁锅（绿区 1.0→1.45 / 单价 1.0→1.15）· 折叠摊（收摊 1.0→1.7 / 被查 1.0→0.8）· 盘店 30 万（无城管 / 客流 ×1.3 / 单价 ×1.1 / 日租 2000）

存档在 `localStorage`（键 `yanshi_baofu_v2`：钱、天数、口碑、升级、最高带回、本地纪录前 5）。
排行榜目前是**本地纪录**，没有联网榜单。

按键：竖屏按住屏幕蹬车/收摊即可；桌面上按钮都能点。

## 本地试玩（改完立刻看）

```bash
node tools/build.js      # 源码 → .run/local/index.html（单文件，file:// 直接双击也能跑）
node tools/serve.js      # → http://localhost:8788/（推荐，避免 file:// 的音频/存储限制）
node .run/t-shop.mjs     # 竖屏 + 横屏各跑一遍关键流程，输出截图到 .run/shots/
```

> 2026-11-22 本地版已重做 UI 与操作（深色夜市 HUD），**线上 version 550749 还是旧 UI**，
> 需要重新上传才能让扫码端看到新样子（上传前先跟用户确认版本号与变更点）。

## 一条命令重打包

```bash
node tools/package.js     # → .run/yanshi-baofu.zip（根目录只有一个游戏目录）
```

**包结构硬要求**（踩过的坑）：

- zip 根目录里必须**只有一个目录**（如 `yanshi-baofu/`），`index.html` 在它下面
- 条目路径必须是正斜杠 `/`。PowerShell `Compress-Archive` 会写反斜杠，TapTap 解析报
  `MULTIPLE_ROOT_ENTRIES`（压缩包根目录包含 5 个文件或目录）；bsdtar 打的 zip 报 `INVALID_ZIP`
- 所以统一用 `.NET ZipArchive.CreateEntry('yanshi-baofu/index.html')`

## 上传流程（已验证跑通）

```bash
ART=$(taptap-cli package-management upload-h5-package --dev-id 415251 --app-id 1073718 \
      --idempotency-key <key> --yes --json | jq -r .data.result.artifact_id)
# 拿 upload.fields 表单直传 curl POST 到 upload.url，file 字段传 zip
taptap-cli package-management complete-h5-package-upload --dev-id 415251 --app-id 1073718 \
  --data "{\"artifact_id\":$ART,\"file_name\":\"yanshi-baofu.zip\"}" --idempotency-key <key> --yes
taptap-cli package-management get-h5-package-upload-status --dev-id 415251 --app-id 1073718 \
  --data "{\"artifact_id\":$ART}"          # 等到 status=ready 拿 package_id
taptap-cli package-management create-h5-package-version --dev-id 415251 --app-id 1073718 \
  --data '{"h5_package_id":<新包体ID>,"screen_orientation":0}'   # 0=横屏（本作以横屏为准）
taptap-cli package-management get-test-qr-code --dev-id 415251 --app-id 1073718 \
  --data '{"package_id":502983}'
```

## 还差什么才能真跑广告 / 云端排行榜

1. **广告位**：结算页「📺 看广告 · 今晚带回翻倍」已接 `tap.createRewardedVideoAd`
   （`res.isEnded === true` 才发奖）。开发者中心建激励视频位 → 替换 `src/ads.js` 的
   `AD_UNIT.rewarded`（现为 `__REWARDED_AD_UNIT_ID__`）。没有 `tap`/`Ads.ready()` 为 false 时按钮直接隐藏，
   不影响主流程。
2. **排行榜**：目前是**本地纪录**（`localStorage` 只存前 5，游戏内「纪录」页）。
   要云端榜就去开发者中心建榜，替换 `src/leaderboard.js` 的 `BOARD.main`（现为 `__LEADERBOARD_ID__`）；
   已在收摊时 `Leaderboard.submit(带回)`。
3. 商店资料：图标 512×512、16:9 宣传图（含清晰游戏名）、≥3 张实机截图、简介、录屏
4. 资质：资质认证页跑预检，按缺口补（联网则 ICP 必需）
5. 提审 → 通过后发布（首次定时上线需 ≥ 当前时间 6 小时）
