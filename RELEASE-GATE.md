# 发布闸门（硬规则，不可绕过）

本文件是《夜市开张了》项目的风控约定。任何自动化（包括 AI 助手）在未获得用户**当次明确指令**时，禁止执行下列动作：

| 禁止动作 | 对应命令 |
|---|---|
| 打包上传 | `package-management upload-h5-package`、`complete-h5-package-upload` |
| 创建版本 | `package-management create-h5-package-version` |
| 绑主包位 | `app select-package` |
| 提审 | `app submit-app-review`、`precheck-app-review` 之外的任何提交 |
| 发布 / 定时上线 | `publish-scheduled-release`、`reschedule-release` |

## 判定标准

“用户当次明确指令”指：用户在最近一条消息中明确说出「上传这一版」「提审」「发版」之一，且已确认过版本号与变更点。

不构成指令的说法（一律视为未授权）：
- 「继续」「搞完它」「做完就发」
- 「你自己看着办」
- 「上传供预览」（预览 ≠ 上线，需单独确认是否会走审核）

## 事故记录

2026-11-25：在旧项目（app 1073718）中，于用户说「上传供预览」后执行了 upload → create-version →
submit-app-review，平台自动过审并上线一个未完成版本，导致计划中的三天冷启动推流被打乱，用户被迫下架。
教训：`upload-h5-package` 之后的 `create-h5-package-version` + `submit-app-review` 会让**审核通过的版本直接可见**，
不能当作“预览”使用。任何链路只要经过 `submit-app-review`，就必须先经用户确认。

## 允许无确认执行的操作（只读）

`app get-version` / `app list-versions` / `package-management get-test-qr-code` /
`dashboard-stats` / `player-feedback` / `auth status` 等只读查询。
