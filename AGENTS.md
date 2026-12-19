# DarwinDex

当前开发 [1.0](docs/README.md#开发-10)。现有游客自动开卡仅作[迁移基线](docs/engineering/darwindex-1.0-architecture.md#current)。按新版规格决定行为，旧代码和测试只说明迁移前的实现。

## Agent skills

### Issue tracker

工程规格、任务、依赖与证据在 GitHub Issues。领取、拆分、更新或关闭任务时读 [Issue 约定](docs/agents/issue-tracker.md)。GitHub 操作用 `gh`，API 用 `gh api`，代码和分支用 Git。

查询下一批可做的 Issue、推荐并行组合或准备云端分工时，参照 [`$issue-queue`](.agents/skills/issue-queue/SKILL.md)。默认只读，明确要求开发后才分派。

### Triage labels

分流任务时按[五个标签](docs/agents/triage-labels.md)区分缺信息、可实施和不处理。

### Domain docs

理解业务或调整架构时按[领域约定](docs/agents/domain.md)查根目录术语表和相关 ADR。发现冲突时指出具体条款，列明需重新决定的内容。

## 按任务取上下文

- 新功能和重构遵循[代码架构](docs/engineering/codebase-architecture.md)。开发前查所属业务、应用内公共模块、共享包和已有示例，优先复用。跨业务只用公开入口，公共能力优先用现有消费场景验证，缺少代表性覆盖时补示例或测试，评审核对重复实现、依赖方向和有效覆盖。
- 实现功能前读任务与父规格，再[按版本查规格](docs/README.md#按版本查规格)，核对需求、页面和验收编号。Issue 中的固定提交是历史证据。遇到差异按[维护与追溯](docs/README.md#维护与追溯)核实后续决定。
- 修改官网、H5、分享图片或后台的界面前先读 [DESIGN.md](DESIGN.md)，再从目标版本的页面清单定位状态稿。共享设计值只改 YAML，流程、权限和验收条件归产品规格。私有稿件、玩家素材、凭据和签名地址留在仓库外。
- 按[视觉影响](docs/engineering/visual-verification.md)取证。新改状态核对 Stitch 原稿、一致性、逐状态三图与交互，原稿缺失或冲突未决时暂停对应界面。纯逻辑或无视觉变化的重构说明依据并复验受影响行为。回归基线须人工确认。
- 修改应用、契约、设计值或迁移时按[本地开发指南](docs/engineering/local-development.md)生成并核对产物。真实模型调用需另获授权。
- 一张 Issue 对应一个交付目标和一次开发会话。每个 PR 完成一个可独立验证、安全合入的变更，简单任务保留单 PR。独立改动均从最新 `origin/master` 创建分支。只有同一任务内真正依赖尚未合入的代码时才用[原生堆叠](docs/adr/0017-small-pull-requests.md)，跨任务遵守原生阻塞。
- 普通单 PR 用 [并行评审](docs/engineering/pr-verification.md#并行评审) 分支，本地验证和专项通过后推送，独立评审与 CI 并行。全量任务、多 PR 与其他分支先评审再推送。独立评审通过后才能启用自动合并。按直接父层评审，按主干累计差异验证。项目代理为自己提交的独立 PR 分别[启用自动合并](docs/engineering/pr-verification.md#auto-merge)，依赖链整组就绪后只在顶层启用。跟上主干，每层最新提交的 `verification` 和 `pr-metadata` 通过后 Squash 合入 `master`，每个 PR 保留一个提交。明确暂缓时停止自动合并。
- 多 PR 任务先[登记清单](docs/agents/issue-tracker.md#多-pr-交付清单)，中间 PR 不关单。单 PR 或最终验收 PR 逐项核验全部交付证据，按[验收与自动关单](docs/agents/issue-tracker.md#acceptance)填写唯一任务及已评审提交。合并后核实验收评论、关闭状态与后续依赖。明确暂缓或本项仍有待验条件时保持开放。
- [交付计时](docs/engineering/pr-verification.md#交付时间线)从并行分支自动取任务号，其他分支设置 `DARWINDEX_ISSUE`。统计不阻塞交付。
- 推送前按[验证指南](docs/engineering/pr-verification.md#本地复验)选一次本地检查并验证受影响行为。普通改动用 `bash ci/local.sh`，身份、隐私、计费、写入和迁移做风险专项。范围不明、门禁变更或隔离条件不等价时用 `bash ci/local.sh --full`。同一候选和环境复查可加 `--reuse`。区分本地实测与待 CI 验证项，合并前核对适用证据和两项必需检查。证据不足暂停自动合并。分别报告验证、部署和业务验收。
- 维护文档时更新规则的原始出处及入口。研究过程和评审流水留在历史快照。
