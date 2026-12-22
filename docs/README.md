# DarwinDex 文档

[项目起步](../README.md) · [术语表](../GLOSSARY.md) · [协作规则](../AGENTS.md) · [共享视觉规范](../DESIGN.md)

[按版本查规格](#按版本查规格) · [开发 1.0](#开发-10) · [任务与交付](#任务与交付) · [架构决策](#架构决策) · [维护与追溯](#维护与追溯)

## 按版本查规格

当前开发 1.0，后续版本仅供核对兼容性。2.0 和 3.0 只列增量，未调整的行为沿用前版。

| 产品版本 | 按需求编号查规则 | 按页面编号查状态 | 按验收编号查操作和预期 |
| --- | --- | --- | --- |
| 1.0 发现与收藏 | [产品规格](product/darwindex-1.0-prd.md) | [页面清单](product/screens-1.0.md) · [Stitch 画布](product/screen-map.md#v1-canvas) | [UAT](product/darwindex-1.0-prd.md#acceptance) |
| 2.0 探索与成长 | [增量规格](product/darwindex-2.0-prd.md) | [增量页面](product/screens-2.0.md) | [UAT2](product/darwindex-2.0-prd.md#acceptance) |
| 3.0 社交与冒险 | [增量规格](product/darwindex-3.0-prd.md) | [增量页面](product/screens-3.0.md) | [UAT3](product/darwindex-3.0-prd.md#acceptance) |

[三版页面关系](product/screen-map.md)按玩家目标串联页面。首次走查可从[拍到第一张卡](product/screen-map.md#first-card)开始，再看[后台与玩家端对照](product/screen-map.md#admin)。

## 开发 1.0

从[里程碑](https://github.com/lovelybowen/DarwinDex/milestone/1)查任务和依赖，按[工程规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42)核对交付条件。

| 要做的事 | 入口 |
| --- | --- |
| 启动应用，复现玩家或管理员操作 | [本地开发与走查](engineering/local-development.md) · [游客样例升级演练](engineering/local-development.md#游客样例升级演练) |
| 确定应用职责与迁移范围 | [技术方案](engineering/darwindex-1.0-architecture.md) · [迁移前的工程基线](engineering/darwindex-1.0-architecture.md#current) |
| 选择模块，查复用和迁移规则 | [代码架构](engineering/codebase-architecture.md) · [前端目录](engineering/frontend-architecture.md) · [后端与数据一致性](engineering/backend-architecture.md) · [架构专项](engineering/darwindex-1.0-acceptance.md#architecture) |
| 实现界面，核对设计稿 | [UI 复用与 Storybook](engineering/ui-development.md) · [Stitch 原稿与视觉验收](engineering/visual-verification.md) |
| 验证识别、绘图和费用 | [首发模型与样本](engineering/player-models.md) · [用量与成本](engineering/player-models.md#cost) · [外部待核验项](product/darwindex-1.0-prd.md#open) |
| 按场景查承接任务和验收要求 | [UAT 追踪表](engineering/darwindex-1.0-acceptance.md) · [设备和测量目标](engineering/darwindex-1.0-acceptance.md#verification) · [外部条件核验](engineering/external-conditions.md) · [开放条件](engineering/darwindex-1.0-architecture.md#release) |

## 任务与交付

| 要做的事 | 入口 |
| --- | --- |
| 分流、领取或拆分任务 | [分流标签](agents/triage-labels.md) · [GitHub Issues](agents/issue-tracker.md) · [查询候选与调度](agents/issue-tracker.md#查询候选与调度) |
| 拆分 PR，核对差异 | [独立分支与堆叠](adr/0017-small-pull-requests.md) · [多 PR 清单](agents/issue-tracker.md#多-pr-交付清单) · [开发者自查](engineering/pr-verification.md#开发者自查) |
| 验证变更，查运行结果 | [本地复验](engineering/pr-verification.md#本地复验) · [CI 证据](engineering/pr-verification.md#读取-ci-证据) · [夜间检查](engineering/pr-verification.md#夜间检查) |
| 合入并验收任务 | [PR 验证与合并](engineering/pr-verification.md) · [自动合并](engineering/pr-verification.md#auto-merge) · [验收与自动关单](agents/issue-tracker.md#acceptance) |
| 核对生产配置与发布 | [环境与发布](engineering/darwindex-1.0-architecture.md#ops) · [资源与权限](engineering/production.md#resources) · [首次部署与注册检查](engineering/production.md#first-deploy) · [生产验收](engineering/darwindex-1.0-acceptance.md#production) |
| 清点旧环境 | [旧 develop 资源与退役前检查](engineering/production.md#旧-develop-资源退役检查)。部署工作流已停用，资源是否删除需逐项核实。 |

## 架构决策

按主题查 ADR。部分更新的决定见文首链接，已完全替代的决定按原编号查后继记录。

| 主题 | 决策记录 |
| --- | --- |
| 同仓与独立发布 | [0004 同仓与目录独立发布](adr/0004-monorepo-catalog.md)的部署范围和内容维护方式分别由 0005、0009 更新。 |
| 应用与代码 | [0005 四个应用与后端职责](adr/0005-application-boundaries-and-recovery.md) · [0016 模块边界与复用](adr/0016-codebase-architecture.md) |
| 身份与收藏 | [0006 登录与授权](adr/0006-identity-and-sessions.md) · [0007 入鉴历史、原照与插画](adr/0007-collection-history-and-assets.md)取代 0002 的单独删除和 0003 的原照备份规则。 |
| 扫描与恢复 | [0001 数据库与工作流分工](adr/0001-observation-workflow.md) · [0008 扫描受理与到期结算](adr/0008-scan-recovery-and-settlement.md) · [0010 定时核对与恢复顺序](adr/0010-environment-recovery.md) |
| 物种目录 | [0009 后台维护、整版发布与暂停](adr/0009-catalog-publication.md) |
| 环境与发布 | [0011 单主干与分开发布](adr/0011-master-and-releases.md)取代 0010 的双云环境安排。[0014 共用 Vercel 团队](adr/0014-shared-vercel-team.md)更新官网发布条件。 |
| 交付与验收 | [0012 自动合并](adr/0012-agent-auto-merge.md) · [0013 验收与关单](adr/0013-issue-acceptance.md) · [0017 小 PR 与原生堆叠](adr/0017-small-pull-requests.md) |
| 验证与自查 | [检查范围与对照](engineering/pr-verification.md#按差异选取应用检查) · [0015 夜间验证](adr/0015-nightly-verification.md) · [0018 按风险分配验证](adr/0018-verification-strategy.md) · [0019 验证分工](adr/0019-parallel-review.md) · [0020 开发者自查](adr/0020-developer-self-check.md) |

## 维护与追溯

- 改产品规则或验收步骤，更新对应版本的 PRD。页面清单维护入口、状态和用例关联。共享样式改设计规范，技术约束改技术方案，长期取舍按[领域约定](agents/domain.md)新增 ADR。
- 任务状态、依赖和执行证据留在 GitHub Issues。新增或移动文档时同步本索引和引用，保留已发布编号。在仓库根目录用 `git ls-files '*.md'` 核对清单。
- 实现以当前分支的目标版本规格和已确认的补充决定为准。旧游客样例只供迁移复验。Issue 中固定提交保存当时的依据。例如 [#72](https://github.com/lovelybowen/DarwinDex/issues/72) 的分享图要求已按 #42 第 7 节回填到[分享规则](product/darwindex-1.0-prd.md#share)和 [UAT-17](product/darwindex-1.0-prd.md#uat-17)。仍有冲突时，列明条款与受影响的行为，先核实决定。

### 历史证据

- [工程效率与验证专项](engineering/darwindex-1.0-acceptance.md#efficiency)记录任务与结论。当前操作见 [PR 验证指南](engineering/pr-verification.md)。
- [原始需求与旧 MVP](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/README.md) · [十轮工程评审](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/architecture-review.md) · [实拍实验](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md) · [成本对照](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-cost-review.md) · [Stitch 修订过程](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/product/screen-map.md)。
