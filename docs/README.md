# DarwinDex 文档

[项目起步](../README.md) · [术语表](../GLOSSARY.md) · [共享视觉规范](../DESIGN.md) · [三版页面关系](product/screen-map.md)

## 按版本查规格

先按任务所属版本选一行。用需求编号查产品规则，用页面编号查入口和状态，再用验收编号查操作和预期。后续版本只描述增量，未调整的行为沿用前版。

| 产品版本 | 业务规则 | 页面与状态 | 验收用例 |
| --- | --- | --- | --- |
| 1.0 发现与收藏 | [产品规格](product/darwindex-1.0-prd.md) | [页面清单](product/screens-1.0.md) · [Stitch 画布](product/screen-map.md#v1-canvas) | [UAT](product/darwindex-1.0-prd.md#acceptance) |
| 2.0 探索与成长 | [增量规格](product/darwindex-2.0-prd.md) | [增量页面](product/screens-2.0.md) | [UAT2](product/darwindex-2.0-prd.md#acceptance) |
| 3.0 社交与冒险 | [增量规格](product/darwindex-3.0-prd.md) | [增量页面](product/screens-3.0.md) | [UAT3](product/darwindex-3.0-prd.md#acceptance) |

## 开发 1.0

从[里程碑](https://github.com/lovelybowen/DarwinDex/milestone/1)查子任务和依赖，按[工程规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42)核对实施约束与交付条件。2.0 和 3.0 供检查兼容性，不提前实现。

| 要解决的问题 | 入口 |
| --- | --- |
| 新功能放在哪里，怎样复用和迁移 | [代码架构](engineering/codebase-architecture.md) · [前端](engineering/frontend-architecture.md) · [UI 与 Storybook](engineering/ui-development.md) · [后端](engineering/backend-architecture.md) · [专项追踪](engineering/darwindex-1.0-acceptance.md#architecture) |
| 哪一端负责，如何从游客样例升级 | [技术方案与相关 ADR](engineering/darwindex-1.0-architecture.md) · [迁移边界](engineering/darwindex-1.0-architecture.md#current) |
| 识别、绘图和费用如何验证 | [模型选型与验证](engineering/player-models.md) · [用量与成本](engineering/player-models.md#cost) · [外部待核验项](product/darwindex-1.0-prd.md#open) |
| 如何定位原稿并验收界面 | [界面开发与视觉验收](engineering/visual-verification.md) · [共享视觉规范](../DESIGN.md) |
| 如何拆分 PR，何时采用堆叠 | [ADR 0017](adr/0017-small-pull-requests.md) · [CI-06 #210](https://github.com/lovelybowen/DarwinDex/issues/210) · [多 PR 清单](agents/issue-tracker.md#多-pr-交付清单) |
| 怎么启动和交付 | [本地开发](engineering/local-development.md) · [PR 验证与自动合并](engineering/pr-verification.md) · [CI 证据](engineering/pr-verification.md#读取-ci-证据) · [夜间检查](engineering/pr-verification.md#夜间检查) · [验收与自动关单](agents/issue-tracker.md#acceptance) · [环境与发布](engineering/darwindex-1.0-architecture.md#ops) · [ADR 0011](adr/0011-master-and-releases.md) · [官网与业务共用团队](adr/0014-shared-vercel-team.md) |
| 如何分配本地与远端验证 | [ADR 0019](adr/0019-parallel-review.md) · [ADR 0018](adr/0018-verification-strategy.md) · [实施与验收清单](engineering/verification-rollout.md) |
| 生产已配置什么，首次部署前还缺什么 | [资源与权限](engineering/production.md#resources) · [首次部署与注册检查](engineering/production.md#first-deploy) · [后续验收](engineering/darwindex-1.0-acceptance.md#production) |
| 哪些任务共同覆盖一个场景 | [验收追踪表](engineering/darwindex-1.0-acceptance.md) · [设备和测量目标](engineering/darwindex-1.0-acceptance.md#verification) · [开放条件](engineering/darwindex-1.0-architecture.md#release) |

## 维护与追溯

- **当前实现依据**　按目标版本读当前分支的规格和已确认的补充决定。旧游客样例只用于复验迁移前的行为。Issue 中带提交号的链接保存发布当时的依据。例如 [#72](https://github.com/lovelybowen/DarwinDex/issues/72) 的分享图要求已按 #42 第 7 节回填到[分享规则](product/darwindex-1.0-prd.md#share)和 [UAT-17](product/darwindex-1.0-prd.md#uat-17)。模型选型同样以[首发决定](engineering/player-models.md)为准。若仍有冲突，列明两处条款和受影响的行为，先核实决定。
- **修改位置**　产品行为与验收步骤改在对应 PRD，页面清单维护入口、状态和用例关联。共享样式归设计规范，技术约束归技术方案，长期取舍记入 [ADR](agents/domain.md)。任务状态、依赖和执行证据留在 [GitHub Issues](agents/issue-tracker.md)。变更时同步最近的索引和引用，保留已发布编号。
- **历史证据**　[原始需求与旧 MVP](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/README.md) · [十轮工程评审](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/architecture-review.md) · [实拍实验](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md) · [成本对照](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-cost-review.md) · [Stitch 修订过程](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/product/screen-map.md)。
