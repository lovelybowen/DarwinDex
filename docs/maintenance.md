# 文档维护与追溯

## 先确定规则归属

按[目标版本](README.md#按版本查规格)定位要改的条款。在权威来源修改决定。关联文档引用编号和章节，只补充本层需要的操作、可观察预期或证据。

| 变更内容 | 维护位置 |
| --- | --- |
| 产品行为、权限、限额、端到端操作与预期 | 对应版本 PRD 和其中的 UAT。2.0、3.0 的增量按版本索引继承 |
| 页面入口、状态和用例关联 | 对应版本页面清单。体验路线、私有画布定位和修订记录归[页面关系](product/screen-map.md) |
| 共享视觉与组件 | [设计规范](../DESIGN.md)的共享值只改 YAML。按[生成步骤](engineering/local-development.md#修改与复验)更新产物。组件复用归[UI 开发](engineering/ui-development.md)，取证和基线归[视觉验收](engineering/visual-verification.md) |
| 术语、应用与模块边界 | [术语表](../GLOSSARY.md)、[技术方案](engineering/darwindex-1.0-architecture.md)、[代码架构](engineering/codebase-architecture.md)。长期取舍按[领域约定](agents/domain.md)记录 ADR |
| 模型选型与实测 | [模型与样本](engineering/player-models.md)。[外部核验](engineering/external-conditions.md)区分供应商声明、项目配置、真实运行和待验项 |
| 工程验收 | [追踪表](engineering/darwindex-1.0-acceptance.md)维护故事、页面、UAT、任务关联和工程附测。任务状态、依赖和执行证据留在 GitHub Issues |
| 开发与交付 | [本地环境](engineering/local-development.md)、[PR 操作](engineering/pr-verification.md)、[关单记录](agents/issue-tracker.md#acceptance)、[生产操作](engineering/production.md)。[CI 参考](engineering/ci-verification.md)解释工作流和脚本的检查范围 |
| 入口与授权 | [项目首页](../README.md)介绍产品和起步方式。[文档索引](README.md)按任务导航。[代理入口](../AGENTS.md)维护授权边界和读取条件 |

## 处理冲突

1. 核对当前分支的目标版本规格、父规格及已确认的补充决定。Issue 中的固定提交保存当时依据。旧样例、实现和测试可用于对照。
2. 已确认的决定回填相应条款，保留决定出处。例如 [#72](https://github.com/lovelybowen/DarwinDex/issues/72) 的分享图要求已按 #42 第 7 节回填到[分享规则](product/darwindex-1.0-prd.md#share)和 [UAT-17](product/darwindex-1.0-prd.md#uat-17)。
3. 仍有冲突时列出条款、影响范围和待确认事项。先核实决定，再修改受影响部分。

## 核对引用

- 新增或移动文档时，更新对应任务入口、主题索引及引用。在仓库根目录用 `git ls-files '*.md'` 核对清单。
- 保留需求、页面、UAT 和 ADR 编号。变更已发布的路径或标题时，保留原锚点和指向新位置的链接。引用历史代码时用当时提交及路径。
- [基线检查](engineering/pr-verification.md#本地复验)核对文档相对路径。另查章节锚点、外部链接及其指向的内容是否适用。

## 历史证据

[早期开发样例](engineering/darwindex-1.0-architecture.md#development-baseline) · [工程效率与架构专项](history/engineering-initiatives.md)

[原始需求与旧 MVP](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/README.md) · [十轮工程评审](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/architecture-review.md) · [实拍实验](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md) · [成本对照](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-cost-review.md) · [Stitch 修订过程](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/product/screen-map.md)。
