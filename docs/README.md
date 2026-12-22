# DarwinDex 文档

[项目起步](../README.md) · [术语表](../GLOSSARY.md) · [协作规则](../AGENTS.md) · [共享视觉规范](../DESIGN.md)

[按版本查规格](#按版本查规格) · [开发 1.0](#开发-10) · [任务与交付](#任务与交付) · [架构决策](adr/README.md) · [维护与追溯](maintenance.md)

## 按版本查规格

当前开发 1.0，后续版本仅供核对兼容性。2.0 和 3.0 只列增量，未调整的行为沿用前版。

| 产品版本 | 按需求编号查规则 | 按页面编号查状态 | 按验收编号查操作和预期 |
| --- | --- | --- | --- |
| 1.0 发现与收藏 | [产品规格](product/darwindex-1.0-prd.md) | [页面清单](product/screens-1.0.md) · [Stitch 画布](product/screen-map.md#v1-canvas) | [UAT](product/darwindex-1.0-prd.md#acceptance) |
| 2.0 探索与成长 | [增量规格](product/darwindex-2.0-prd.md) | [增量页面](product/screens-2.0.md) | [UAT2](product/darwindex-2.0-prd.md#acceptance) |
| 3.0 社交与冒险 | [增量规格](product/darwindex-3.0-prd.md) | [增量页面](product/screens-3.0.md) | [UAT3](product/darwindex-3.0-prd.md#acceptance) |

首次了解产品，从[拍到第一张卡](product/screen-map.md#first-card)开始，再查[后台与玩家端对照](product/screen-map.md#admin)。按编号查规则时，直接定位对应章节或表格行。

## 开发 1.0

从[里程碑](https://github.com/lovelybowen/DarwinDex/milestone/1)查任务和依赖，按[工程规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42)核对交付条件。

| 任务 | 先读 | 按需查 |
| --- | --- | --- |
| 运行应用 | [本地开发](engineering/local-development.md) | [玩家与管理员走查](engineering/local-walkthroughs.md) |
| 确定职责或重构 | [技术方案](engineering/darwindex-1.0-architecture.md) · [模块边界](engineering/codebase-architecture.md) | [前端](engineering/frontend-architecture.md) · [后端与数据一致性](engineering/backend-architecture.md) |
| 改界面或分享图片 | [设计规范](../DESIGN.md) · [视觉影响](engineering/visual-verification.md) | [组件复用和 Storybook](engineering/ui-development.md) · [Stitch 画布](product/screen-map.md#v1-canvas) |
| 核对识别和绘图 | [首发模型与样本](engineering/player-models.md) | [用量与成本](engineering/player-models.md#cost) · [外部待验条件](product/darwindex-1.0-prd.md#open) |
| 查 UAT 承接任务 | [验收追踪表](engineering/darwindex-1.0-acceptance.md) | [设备与测量](engineering/darwindex-1.0-acceptance.md#verification) · [外部核验](engineering/external-conditions.md) · [开放条件](engineering/darwindex-1.0-architecture.md#release) |

## 任务与交付

| 任务 | 入口 |
| --- | --- |
| 推荐、领取、拆分 | [查询候选](agents/issue-tracker.md#查询候选与调度) · [领取与拆分](agents/issue-tracker.md#领取与拆分) · [分流标签](agents/triage-labels.md) |
| 准备 PR | [绑定任务和选分支](engineering/pr-verification.md#交付时间线) · [多 PR 清单](agents/issue-tracker.md#多-pr-交付清单) |
| 推送前 | [本地复验](engineering/pr-verification.md#本地复验) · [开发者自查](engineering/pr-verification.md#开发者自查) |
| 检查与合入 | [CI 证据](engineering/ci-verification.md#读取-ci-证据) · [自动合并](engineering/pr-verification.md#auto-merge) · [验收与关单](agents/issue-tracker.md#acceptance) |
| 排查 CI | [范围选择](engineering/ci-verification.md) · [夜间检查](engineering/ci-verification.md#夜间检查) · [交付诊断](engineering/delivery-diagnostics.md) |
| 发布 | [环境与发布](engineering/darwindex-1.0-architecture.md#ops) · [资源与权限](engineering/production.md#resources) · [首次部署](engineering/production.md#first-deploy) · [生产验收](engineering/darwindex-1.0-acceptance.md#production) |
| 清点旧开发资源 | [旧 develop 资源退役检查](engineering/production.md#旧-develop-资源退役检查) · [验证样例隔离](engineering/local-development.md#验证空库建表与游客样例隔离) |

## 架构决策

[按主题查 ADR 和替代关系](adr/README.md) · [维护术语和决定](agents/domain.md)

## 维护与追溯

<a id="历史证据"></a>

[规则归属与冲突处理](maintenance.md) · [历史证据](maintenance.md#历史证据) · [工程专项](history/engineering-initiatives.md)
