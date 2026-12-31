# 架构决策索引

按主题查决定及后继记录。旧记录保留当时的依据和操作。交付时按[现行 PR 指南](../engineering/pr-verification.md)执行，验收格式见[Issue 指南](../agents/issue-tracker.md#acceptance)。

## 决策与适用范围

| 主题 | 决策记录 |
| --- | --- |
| 同仓与独立发布 | [0004 同仓与目录独立发布](0004-monorepo-catalog.md)的部署范围和内容维护方式分别由 0005、0009 更新。 |
| 应用与代码 | [0005 四个应用与后端职责](0005-application-boundaries-and-recovery.md) · [0016 模块边界与复用](0016-codebase-architecture.md) · [0021 管理端 UI](0021-admin-ui.md) |
| 身份与收藏 | [0006 登录与授权](0006-identity-and-sessions.md) · [0007 入鉴历史、原照与插画](0007-collection-history-and-assets.md)取代 0002 的单独删除和 0003 的原照备份规则。 |
| 扫描与恢复 | [0001 数据库与工作流分工](0001-observation-workflow.md) · [0008 扫描受理与到期结算](0008-scan-recovery-and-settlement.md) · [0010 定时核对与恢复顺序](0010-environment-recovery.md) |
| 物种目录 | [0009 后台维护、整版发布与暂停](0009-catalog-publication.md) |
| 环境与发布 | [0011 单主干与分开发布](0011-master-and-releases.md)取代 0010 的双云环境安排。[0014 共用 Vercel 团队](0014-shared-vercel-team.md)更新官网发布条件。 |
| 交付与验收 | [0012 自动合并](0012-agent-auto-merge.md) · [0013 验收与关单](0013-issue-acceptance.md) · [0017 小 PR 与原生堆叠](0017-small-pull-requests.md) |
| 验证与自查 | [检查范围与对照](../engineering/ci-verification.md#按差异选取应用检查) · [0015 夜间验证](0015-nightly-verification.md) · [0018 按风险分配验证](0018-verification-strategy.md) · [0019 验证分工（独立评审已取消）](0019-parallel-review.md) · [0020 开发者自查](0020-developer-self-check.md) |

## 查询后继决定

- 查游客时期的工作流时，保留 0001 的状态与调度分工。受理和到期裁决查 0008，周期核对与恢复顺序查 0010。
- 查交付时，0012、0013 分别说明自动合并和验收关单。0017 说明何时拆分和堆叠。0018、0019 说明验证分工的演变。涉及强制独立评审的旧条款由 0020 取代，视觉基线仍需人工确认。
- [新增或更新决定](../agents/domain.md)时，保留已发布编号和后继关系。
