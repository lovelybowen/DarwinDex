# DarwinDex

当前开发 [1.0](docs/README.md#开发-10)。先读任务、父规格及补充决定，再[按版本](docs/README.md#按版本查规格)核对需求、页面和验收编号。旧游客自动开卡只作[迁移基线](docs/engineering/darwindex-1.0-architecture.md#current)。遇到冲突按[维护与追溯](docs/README.md#维护与追溯)列出条款、影响及待确认事项。

## Agent skills

### Issue tracker

按 [Issue 约定](docs/agents/issue-tracker.md)管理工程规格、任务、依赖和证据。GitHub 操作用 `gh`，API 用 `gh api`，代码和分支用 Git。查询候选、推荐并行组合和准备云端分工默认只读，明确要求开发后才分派。

### Triage labels

分流时按[五个标签](docs/agents/triage-labels.md)判断任务状态。

### Domain docs

理解业务或调整架构时按[领域约定](docs/agents/domain.md)查术语和 ADR。修改文档时同步规则出处、索引和引用。

## 开发与交付

- 新功能和重构先读[代码架构](docs/engineering/codebase-architecture.md)。优先复用，跨业务只用公开入口。评审核对重复实现、依赖方向与有效覆盖。
- 改界面或分享图片先读 [DESIGN.md](DESIGN.md)，再按页面清单定位状态稿。共享设计值只改 YAML，流程、权限和验收归产品规格。按[视觉影响](docs/engineering/visual-verification.md)取证，缺稿或冲突未决时暂停对应界面。回归基线须人工确认。
- 按[本地开发指南](docs/engineering/local-development.md)生成并核对产物。真实模型调用需另获授权。私有稿件、玩家素材、凭据和签名地址留在仓库外。
- 每张 Issue 一个交付目标、一次开发会话。按 [ADR 0017](docs/adr/0017-small-pull-requests.md)选择分支与拆分方式，跨任务遵守原生阻塞。多 PR 先[登记清单](docs/agents/issue-tracker.md#多-pr-交付清单)，中间 PR 不关单。
- 开始时按[交付时间线](docs/engineering/pr-verification.md#交付时间线)绑定任务，计时不阻塞交付。推送前按[本地复验](docs/engineering/pr-verification.md#本地复验)选一次检查并验证受影响行为。普通单 PR 用[并行评审](docs/engineering/pr-verification.md#并行评审)，全量、多 PR 和其他分支先独立评审再推送。
- 独立评审通过后，项目代理按[自动合并](docs/engineering/pr-verification.md#auto-merge)为自己的 PR 启用 Squash，依赖链整组就绪后只在顶层启用。明确暂缓或证据不足时暂停。按[验收与自动关单](docs/agents/issue-tracker.md#acceptance)核对合并、验收评论、关闭状态与后续依赖。分别报告本地验证、CI、部署和业务验收。
