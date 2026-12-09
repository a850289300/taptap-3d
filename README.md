# 铁锅一响：黄金万两

低多边形 3D 夜市经营 H5 游戏。横屏、纯程序化几何、单文件产物（three.js 内联）。

| 项 | 值 |
|---|---|
| **app_id（主用）** | **1098682** |
| app_id（误建重余） | 1098681（建议在后台删除）|
| developer_id | 415251 |
| package_type | h5 |
| category | simulation |
| 状态 | **已上线**（2026-11-27 10:08 发布，version `V-20261126` / id `1350483`），后台标记「素材待优化：android 图标为默认图」|
| 旧项目（只读参考，已冻结） | `D:\taptap\夜市暴富-h5`（app 1073718，2026-11-26 00:22 删除；该目录 `AGENTS.md` 有冻结说明）|

> **本项目是唯一主线。** 2026-11-27 之前有一段时间误在旧目录改代码（广告/榜单/UI 修复都落在了已删除 app 的副本上），
> 2026-11-27 10:39 已把其中真正有价值的增量（SDK 三态、榜单本地兑底、配置来源排障）移植回 `tieguo/src/`。
> 新任务请一律在本目录开，旧目录只读。

## 发布规则

见 `RELEASE-GATE.md`：未获用户当次明确指令，**禁止**上传包体 / 创建版本 / 绑主包位 / 提审 / 发布。

## Git 提交规则（硬规则，不要等用户提醒）

**每完成一个可验收的功能点，就单独提交一次。** 不攒批、不等指令、不把多个不相关改动塞进一条提交。

什么算“一个功能点”：玩家或维护者能单独感知/验收的最小完整单位。例如“备菜：鱿鱼抹膜改成点一下”“结算页叠字修复”“233 激励视频发奖修复”都各自一条。

提交前必须过的三项（缺一项不提交）：

```bash
node tools/build.js           # TapTap 构建能过（产物 .run/local/index.html）
node tools/build-233.js       # 233 构建能过（产物 233/dist/index.html）
node tools/check-isolation.mjs # 一套代码/两套广告 的隔离校验必须 ✓
node tools/regress.mjs        # 回归 0 console 错误（需先 node tools/serve.js）
```

提交信息格式（第一行 50 字内说清“改了什么”，正文写“为什么/影响面”）：

```
<类型>: <一句话改动>

- 具体改了什么（文件级）
- 玩家能感知到的变化
- 顺带修的相关问题
```

类型用 `feat` / `fix` / `refactor` / `docs` / `build`。**不要把“上传了包”“提审了”当成提交理由**，包号写进正文即可（如 `h5VersionId 732745`）。

不入库的东西：`.run/`（构建产物）、`233/dist/`（可再生产物）、`.233-agent/`（可重装工具链）、`*.zip`、`node_modules/`。商店素材放 `assets/store/`，测试二维码放 `.run/qr/`。

回滚粒度：一条提交 = 一个可单独 revert 的功能。发现改错时用 `git revert <sha>`，不要用 `git reset --hard` 抹掉别人的工作。

## 目录

```
夜市开张了/
  tieguo/               游戏源码（index.html + src/*）
    _obsolete/          旧项目遗留的一次性 patch 脚本，不参与构建
  tools/                build.js（单文件构建）、package.js（打包 zip）、serve.js、regress.mjs、ttmcp.mjs
  docs/                 参考文档
  .run/                 构建产物（不入库）
RELEASE-GATE.md         发布闸门（硬规则）
```

## 玩法基线（沿用旧版已验证的骨架）

1. 家：钱、升级、出发
2. 选地点：人流 / 巡查强度 / 路上体力
3. 第一人称骑车：程序化街道
4. 支摊 → 颠锅炒菜 → 顾客排队付钱
5. 巡查条满 → 巡检预警 → 走近 → 按住收摊 → 骑车脱身
6. 结算：带走 / 被没收 / 房租 分开显示
7. 升级：三轮车 / 铁锅 / 折叠摊 / 盘店
8. 存档 localStorage（`yanshi_baofu_v2`，存 S.board 最近 5 条）；云榜 `hlirgnz1fxsnhj100n` 已接入，云端不可读时自动退回本地榜
9. SDK 配置三态（`SDKCFG.state()`）：`unconfigured` 没配 ID / `no_runtime` 配了但宿主没注入 tap / `ok` 正常
10. **广告位仍未在新 app 下申请**（代码里旧的是 1054323，属已删除的 1073718）→ 广告入口按 `unconfigured` 自动隐藏，属预期行为
11. 限定菜：4 道（香辣虾 / 炭烤玉米 / 蒜蓉生蚝 / 麻辣脑花），菜架首张「🎁 限定菜 x/4」进面板，
    看一条广告解锁一道，**解锁一次永久**（`S.limUnl`）；广告不可用时降级成现钱解锁

> 术语：旧版「城管」统一改「巡检员」，降低审核风险。

## 立绘纸片人（顾客 / 街上摊主）

人物不再是方块人，而是 AI 画好的整身立绘做成**始终朝相机的面片**（billboard）：远近都用同一张图，转方向靠换图不靠转模型。

管线（改图必跑全部三步）：

```
tieguo/assets/characters/_raw/<id>.png   原图（透明背景，1000+ 像素高）
      ↓ node tools/bake-figures.js      裁到内容框 → 统一 448×640 画框（脚底贴底边）→ 降饱和 + 描形色阶 → 索引色 PNG
      ↓                                 写 tieguo/assets/characters/<id>.png + tieguo/src/figures.js（base64，单文件构建才对）
      ↓ node tools/build.js              产物 .run/local/index.html
```

**画风参数**（`tools/style.js`，不传=原样输出）：跟方块场景割裂感主要来自“立绘太细腻”——

| 参数 | 作用 | 当前默认 |
|---|---|---|
| `colors=` | 索引色调色板大小，越小色块越粗 | `64` |
| `desat=` | 向亮度方向降饱和，贴近场景灰调 | `0.18` |
| `rim=` / `rimMix=` | 沿剪影内侧描深棕内轮廓线（宽度 / 强度） | `2` / `0.45` |
| `post=` | 每通道压色阶（更“色块”，但衣服渐变上会出噪斑） | `0` |

例：`node tools/bake-figures.js colors=44 post=7 desat=0.22 rim=2 rimMix=0.5`（更狠、更平面，代价是衣料上有斑驳）。

- 现有 id：`vendor_front` / `vendor_side_cook`（摊主正·侧）、`customer_a_young_woman` / `customer_b_middle_man` / `customer_c_student` / `customer_d_worker` / `customer_e_elderly_woman`
- 代码入口（`src/art.js`）：`A.figure(id, 身高, opt)` 造立牌（含脚下软影）、`A.setFigure(node, id)` 换图不换节点、`A.FIG_CUSTOMERS` / `FIG_MALE` / `FIG_FEMALE` 分池
- 面片高度 = 人物身高（1.6–1.78m），宽度 = 高度 × `FIGURE_FRAME.w / h`；夜里统一乘 `FIG_TINT` 压暗，免得比场景亮一档
- 回头客把立绘 id 存进 look（`regulars[].fig`），旧存档没有该字段的用长相字段做种子取图，永远同一张脸
- 验收：`node tools/serve.js` + `node tools/figure-shot.mjs <tag>` → `.run/figure/<tag>-{serve,crowd,street,ride}.png`
- **背景路人可以更狠**：远景人物看不出细节，可以单独用 `colors=40 post=7` 的粗色块版（要两套就烘到两个目录各存一份 `figures.js`）
- 仍是方块人：坐着吃的食客、巡检员（要坐姿/制服立绘才能替）

