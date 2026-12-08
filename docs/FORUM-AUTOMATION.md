# 论坛维护自动化方案

> 目标：把「每周发帖、回评论、看数据」这三件重复劳动压到 10 分钟以内，
> 同时保证**任何公开动作都经过人确认**。

---

## 一、能自动化的和不能自动化的

| 环节 | 自动化程度 | 理由 |
|---|---|---|
| 拉数据（点赞/评论/新回复） | **全自动** | 纯读，跑错了也不会有后果 |
| 评论分类 + 建议回复草稿 | **全自动** | 只是给建议，发不发由人定 |
| 周更帖正文（更新日志 + 兑换码） | **全自动出草稿** | 模板固定，内容来自 git 与兑换码库 |
| 截图/视频生产 | **全自动** | Playwright 已有，产出实机素材 |
| 发布帖子 | **半自动（人点确认）** | 公开动作，说错话要撤回，代价高 |
| 回复玩家 | **半自动（人点发送）** | 同上 |
| 处理差评/投诉 | **纯人工** | 涉及情绪与判断 |

一句话：**机器做“准备”，人做“签字”。**

---

## 二、工具：`tools/forum/run.mjs`

一个脚本，四个子命令。

```bash
# ① 数据汇总：近 30 天帖子 + 点赞/评论 → .run/forum/digest.md
node tools/forum/run.mjs digest

# ② 收件箱：新回复 → 按关键词分类 → 生成建议回复 → .run/forum/inbox-YYYY-MM-DD.md
node tools/forum/run.mjs inbox

# ③ 周更帖草稿（更新日志 + 本周兑换码）
node tools/forum/run.mjs weekly --code YS-XXXX-XXXX --bullets tools/forum/weekly-bullets.txt
#   不带 --bullets 会用 git 提交标题（技术口径，仅预览用）

# ④ 发布指定草稿（唯一会发帖的命令，必须显式调用）
node tools/forum/run.mjs publish <draftId>
```

状态文件 `.run/forum/state.json` 记录每个帖子已读到的最后回复时间，所以 `inbox` 只报新增的，不会重复。

### 当前自动分类规则

| 命中关键词 | 建议回复方向 |
|---|---|
| 兑换码 / 礼包码 / 激活码 | 指向 设置 → 兑换码，说明每周五更新、每人一次 |
| 闪退 / 打不开 / 白屏 | 问机型 + 卡在哪一步 |
| 存档 / 进度 / 丢了 | 引导「从云端恢复」，要具体进度 |
| 广告 / 奖励没到 | 说明平台侧偶发失败，重进确认，仍不行要机型 |
| 卡 / 掉帧 / 发热 | 问机型 + 场景 |
| 建议 / 希望 / 能不能加 | 记下，追问具体用法 |
| 其它 | 标记「需人工判断」 |

规则在脚本顶部的 `RULES` 数组里，加一条就是加一行正则。

---

## 三、内容配比（每周 2~3 条，不要更多）

| 类型 | 占比 | 举例 |
|---|---|---|
| 更新日志 | 40% | 本周改了什么 + 兑换码 |
| 攻略 / 技巧 | 25% | 「第一天怎么活下来」「哪道菜最赚钱」 |
| 玩家反馈回应 | 15% | 「你们说的存档问题修好了」 |
| 活动 / 福利 | 10% | 兑换码、挑战赛 |
| UGC 转发 | 10% | 玩家晒的成绩单、二创 |

**不要刷屏。** 一周三条是上限，超出会让推荐系统判断为低质量内容。

---

## 四、定时触发

两种，按需选：

### 方案 A：Windows 计划任务（推荐，零成本）

```powershell
# 每周五 10:00 生成周更草稿
schtasks /create /tn "taptap-weekly-draft" /sc weekly /d FRI /st 10:00 ^
  /tr "cmd /c cd /d D:\taptap\yanshi-kaizhang && node tools/forum/run.mjs weekly --code YS-XXXX-XXXX --bullets tools/forum/weekly-bullets.txt"

# 每天 20:00 拉新回复
schtasks /create /tn "taptap-inbox" /sc daily /st 20:00 ^
  /tr "cmd /c cd /d D:\taptap\yanshi-kaizhang && node tools/forum/run.mjs inbox"
```

优点：确定性执行，不消耗 agent 额度，失败就是失败，不会有意外动作。
缺点：只能跑固定命令，不能"看情况写文案"。

### 方案 B：Cindy 定时任务（需要 agent 判断时）

用 `schedule_create` 建一个每周五的 agent 任务，让它读 `.run/forum/digest.md` 和 git log，
自己写一版玩家口径的更新日志，然后调用 `run.mjs weekly --bullets`。

优点：文案质量高，能根据本周实际内容调整语气。
缺点：消耗额度，输出不完全确定。

**建议：先 A 跑两周，确认流程顺了再考虑 B。**

---

## 五、每周五的 10 分钟流程

```
1. node tools/forum/run.mjs digest        ← 看这周数据（1 分钟）
2. node tools/forum/run.mjs inbox         ← 处理新评论（3 分钟）
3. 改 tools/forum/weekly-bullets.txt      ← 写这周玩家能感知的变化（2 分钟）
4. node tools/forum/run.mjs weekly --code <本周码> --bullets …   ← 出草稿（10 秒）
5. 打开预览链接看一眼                    ← （2 分钟）
6. node tools/forum/run.mjs publish <draftId>   ← 发布（10 秒）
```

---

## 六、还没做的部分

| 缺口 | 说明 | 难度 |
|---|---|---|
| 自动截图/视频生产 | Playwright 已有能力，但还没接进这个脚本 | 中 |
| 回复直接发（不用手动粘） | 目前只出建议文本，粘贴还要人做 | 低（加个 `reply` 子命令） |
| 玩家 UGC 自动收集 | 需要按话题搜帖子，接口未验证 | 中 |
| 情绪分析 | 现在只有关键词匹配，判断不了"骂人但其实是真建议" | 中 |

---

## 七、红线

- 脚本**永远不会自己发帖**，`publish` 必须人敲命令
- 不刷评论、不刷点赞、不买榜
- 差评不删、不对线，只回复
- 更新日志不写"技术口径"（`git log` 那种），写玩家能感知的变化
- 一周不超过三条帖
