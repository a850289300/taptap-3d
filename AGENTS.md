# AGENTS.md —《铁锅一响：黄金万两》项目规范

## 🚫 绝对禁止（最高优先级，覆盖任何"做完就发""继续"之类的含糊说法）

**任何 AI / 自动化 / 脚本，都不得代替用户执行提审或上线。** 包括但不限于：

| 禁止的行为 | 具体命令 / 工具 |
|---|---|
| 提交审核 | `taptap-cli app submit-app-review` |
| 提审前快照 / 预检提交 | `taptap-cli app prepare-review-snapshot`、`app precheck-app-review` 的任何**提交**用法 |
| 发布 / 定时上线 | `taptap-cli app publish-scheduled-release`、`app reschedule-release`、`app cancel-scheduled-release` 之外的发布类写操作 |
| 绑定主包位 | `taptap-cli app select-package` |
| 清包 / 改发布状态 | `taptap-cli app clear-package`、`app reset-draft`、`app save-changes` 中的发布相关字段 |
| **MCP 通道做同类事** | 任何 `cindy_mcp_call_tool` / `ghost_call` / 自建 MCP 客户端（`tools/ttmcp.mjs`）中触发提审、发布、绑包的工具调用 |
| **MCP 写操作（全禁）** | `update_app_info`（内部会「创建APP游戏版本」）、`create_app`、`update_app`、`publish_leaderboard`、`clear_auth_data` 等一切写接口 |
| **CLI 写操作（全禁）** | `app save-changes`、`app create-draft`、`app reset-draft`、`app create-version` |

> 2026-11-26 教训：我调 `update_app_info` 想写 `screenOrientation`，平台把它实现成「创建APP游戏版本」，
> 直接撞上首发额度限制（滚动 24 小时 1 款 / 168 小时 3 款）报 HTTP 400。**这次是失败，没有建出任何版本、没有上线**
> （版本列表仍只有 `V-20261126` / `draft`），但它暴露了「MCP 写接口会隐式建版本」的风险——所以 MCP 写操作一并列入禁止。

### 为什么

2026-11-25，在旧项目（app 1073718）里，用户说"上传供预览"，执行链是
`upload-h5-package → create-h5-package-version → submit-app-review`，平台**自动过审并直接上线**了一个未完成版本，
打乱了用户计划中的三天冷启动推流，最终被迫下架、重开新条目（现在的 1098682）。

**结论：上传包体和提审之间没有安全缓冲。只要链路里出现 `submit-app-review`，版本就会出现在玩家面前。**

## ✅ 允许执行（无需额外确认）

| 动作 | 说明 |
|---|---|
| `node tools/build.js` | 构建单文件 |
| `node tools/package.js` | 打 zip |
| 本地截图 / 回归 / 桌面预览 | `tools/*.mjs` 里的验证脚本 |
| 只读查询 | `app get-version`、`app list-versions`、`app analyze-status`、`package-management list-h5-packages`、`get-test-qr-code`、`get-h5-package-upload-status`、`dashboard-stats`、`player-feedback`、`auth status`；MCP 侧只有 `get_current_app_info`、`list_leaderboards`、`check_ads_status`、`get_*_integration_guide` |

## ⚠️ 需要用户当次明确指令（一句一条，不做默认）

| 动作 | 所需指令示例 |
|---|---|
| 上传包体 | "上传这一版" |
| 创建版本 | "建版本" / "创建版本" |
| 绑主包位 | "绑包体" |
| **提审** | "提审" —— **任何情况下都不得由 AI 主动发起** |
| **发布/上线** | "上线" —— 用户在开发者后台亲自操作 |

## 工程约定

- 形态：**H5 网页游戏**（`package_type: h5`，`category: simulation`），不是 TapTap 制造（spark）。
- 横屏：`screen_orientation: 0`。
- 术语：统一用「巡检员」，源码中不得出现「城管」。
- 产物：单文件 `index.html`（three.js 内联），zip 根目录只有一个 `tieguo/`。
- 广告位与榜单 ID 属于旧 app，**新 app 需重新申请**；未配置时代码自动降级（按钮隐藏、榜单落本地）。

## 当前身份

| 项 | 值 |
|---|---|
| app_id | **1098682** |
| developer_id | 415251 |
| Miniapp ID | `tapmcc8gmbio0i1ggf` |
| 包体 | `package_id` 222802（462KB，ready）|
| 版本 | `version_id` 590509（横屏，**草稿未提审**）|
| 旧项目（只读） | `D:\taptap\夜市暴富-h5`（app 1073718，已下架）|

<!-- BEGIN 233 (auto-managed) -->
## 233 Agent Toolchain (project-scoped)

Read .233-agent/233-skill.md, then run ./.233-agent/233 check.
<!-- END 233 -->
