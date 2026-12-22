# DarwinDex

默认开发 [1.0](docs/README.md#按版本查规格)。GitHub 操作用 `gh`，API 用 `gh api`，代码和分支用 Git。查询候选、推荐并行组合或准备云端分工时只读。明确要求开发后才分派。

真实模型调用须另获授权。私有稿件、玩家素材、凭据和签名地址留在仓库外。

<a id="agent-skills"></a>

## 按任务读取

<a id="issue-tracker"></a><a id="triage-labels"></a><a id="domain-docs"></a>

- 查询、领取、拆分或分流任务，按 [Issue 指南](docs/agents/issue-tracker.md)选择对应章节。
- 改业务行为，先核对任务、父规格和补充决定。按目标版本查相关需求、页面和 UAT。查术语或架构取舍见[领域约定](docs/agents/domain.md)。
- 新功能和重构先查[模块边界](docs/engineering/codebase-architecture.md)。契约、设计值或数据库变更按[本地指南](docs/engineering/local-development.md#修改与复验)更新生成物。
- 改界面或分享图，先读 [DESIGN.md](DESIGN.md)，再按[视觉影响](docs/engineering/visual-verification.md)定位状态稿和取证。缺稿或冲突未决时暂停对应界面。回归基线须人工确认。
- 改文档或发现冲突，按[维护与追溯](docs/maintenance.md)核对规则出处、影响和引用。

<a id="开发与交付"></a>

## 交付

开工时[绑定任务并选分支](docs/engineering/pr-verification.md#交付时间线)。推送前按该指南复验并自查实际差异。多 PR 先读[交付清单](docs/agents/issue-tracker.md#多-pr-交付清单)。

自查通过后按[自动合并](docs/engineering/pr-verification.md#auto-merge)为自己的 PR 启用 Squash。明确暂缓或证据不足时暂停。合入后[核对验收与关单](docs/agents/issue-tracker.md#acceptance)。分别报告本地验证、CI、部署和业务验收。
