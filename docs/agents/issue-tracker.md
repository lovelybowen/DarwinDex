# GitHub Issues

DarwinDex 的工程规格和开发任务发布到 `lovelybowen/DarwinDex` 的 GitHub Issues。发布时引用相应需求来源。1.0 按[产品规格 v0.2](../product/darwindex-1.0-prd.md)、[工程技术方案](../engineering/darwindex-1.0-architecture.md)和[验收追踪表](../engineering/darwindex-1.0-acceptance.md)对齐。Google Docs 的 [v0.1 产品规格评审稿](https://docs.google.com/document/d/1C8X35DffnE3ItMevARF_mNhhtStafc5PV0jJp8Z-L5I) 保留为原始需求来源。

1.0 开发任务归入[发现与收藏里程碑](https://github.com/lovelybowen/DarwinDex/milestone/1)，以[父规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42)（[仓库副本](../engineering/darwindex-1.0-spec.md)）为准。引用相应故事、需求、界面和 UAT 编号，并写明可验证的预期结果。旧版 #1 至 #31 已关闭，保留历史记录。[已发布的 60 个子任务](../engineering/darwindex-1.0-ticket-review.md)完全依据 #42，不沿用旧任务编号、验收条件或阻塞关系。2.0、3.0 暂不拆开发任务。

## 日常操作

- 发布前用 `gh repo view --json nameWithOwner` 核对目标仓库。
- 用 `gh issue create` 发布规格或任务，用 `gh issue list` 查找任务，用 `gh issue view <编号> --comments` 读取任务与讨论。
- 用 `gh issue comment` 记录进展，创建 Issue 或评论时用 `--body-file` 提交多行正文。
- 用 `gh issue edit` 增减[分流标签](triage-labels.md)。关闭任务前在评论中记录结论，再运行 `gh issue close`。
- 使用 GitHub 子 Issue 将任务关联到父规格，使用原生阻塞关系记录依赖。原生关联不可用时，在子任务正文中用 `Part of #<父任务编号>` 或 `Blocked by: #<阻塞项编号>` 链接对应 Issue。

## Wayfinder

主 Issue 使用 `wayfinder:map` 标签，记录目标与已作决策。每个子 Issue 解决一个问题，按类型使用 `wayfinder:research`、`wayfinder:prototype`、`wayfinder:grilling` 或 `wayfinder:task`。

从开放、尚无人认领且所有阻塞项均已关闭的子 Issue 中按地图顺序选择，先指派给负责人。解决后在子 Issue 记录答案并关闭，将结论摘要和链接写回主 Issue。

## Pull requests as a triage surface

**PRs as a request surface: no.**
