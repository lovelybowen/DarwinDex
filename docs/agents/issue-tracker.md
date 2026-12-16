# GitHub Issues

在 `lovelybowen/DarwinDex` 按版本关联里程碑与工程父规格。当前范围见[开发 1.0](../README.md#开发-10)。任务状态、负责人和直接依赖以 GitHub 为准。

- **领取**　用 `gh issue view <编号> --comments` 读目标、验收和讨论。再查父规格的补充决定与[当前版本文档](../README.md#按版本查规格)。用 `gh api repos/lovelybowen/DarwinDex/issues/<编号>/dependencies/blocked_by --paginate` 核对前置任务状态。
- **拆分**　引用同一版本的父规格故事、产品需求、界面及验收编号，写出可复验的预期结果。关联子 Issue 和直接阻塞项，在该版验收追踪表中更新对应关系。发布时分别标明现行文档入口和依据快照。
- **验收**　按该版父规格的交付条件记录环境、运行版本、预期、实得与脱敏证据。未验证的范围注明承接任务。

## 日常操作

- 发布前用 `gh repo view --json nameWithOwner` 核对目标仓库。
- 用 `gh issue create` 发布规格或任务，用 `gh issue list` 查找任务。
- 用 `gh issue comment` 记录进展，创建 Issue 或评论时用 `--body-file` 提交多行正文。
- 用 `gh issue edit` 增减[分流标签](triage-labels.md)。关闭任务前在评论中记录结论，再运行 `gh issue close`。
- 使用 GitHub 子 Issue 将任务关联到父规格，使用原生阻塞关系记录依赖。原生关联不可用时，在子任务正文中用 `Part of #<父任务编号>` 或 `Blocked by: #<阻塞项编号>` 链接对应 Issue。

## Wayfinder

主 Issue 使用 `wayfinder:map` 标签，记录目标与已作决策。每个子 Issue 解决一个问题，按类型使用 `wayfinder:research`、`wayfinder:prototype`、`wayfinder:grilling` 或 `wayfinder:task`。

从开放、尚无人认领且所有阻塞项均已关闭的子 Issue 中按地图顺序选择，先指派给负责人。解决后在子 Issue 记录答案并关闭，将结论摘要和链接写回主 Issue。

## Pull requests as a triage surface

**PRs as a request surface: no.**
