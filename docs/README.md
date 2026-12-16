# DarwinDex 产品规划、原型与工程方案

**2026-12-16** · 三版产品规格均为 v0.2 评审稿。1.0 已完成 Stitch 界面评审、十轮工程技术复审和玩家扫描模型选型，已发布[工程父规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42)。旧版任务已停用。[1.0 开发任务](engineering/darwindex-1.0-ticket-review.md)已通过评审，60 个子 Issue 和 123 条直接依赖已在 GitHub 发布。53 条验收场景仍待执行。2.0 和 3.0 保留产品规划和页面清单，暂不拆开发任务。

## 1.0 工程入口

| 工作 | 从这里开始 |
| --- | --- |
| 查阅开发范围、任务和验收条件 | [任务索引](engineering/darwindex-1.0-ticket-review.md) · [工程规格第一版](engineering/darwindex-1.0-spec.md) · [父规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42) · [1.0 发现与收藏](https://github.com/lovelybowen/DarwinDex/milestone/1) |
| 核对实现边界与现有差距 | [工程技术方案](engineering/darwindex-1.0-architecture.md) · [十轮 85 项决定](engineering/architecture-review.md) |
| 核对业务和数据归属 | [四应用与后端](adr/0005-application-boundaries-and-recovery.md) · [身份与会话](adr/0006-identity-and-sessions.md) · [收藏与历史](adr/0007-collection-history-and-assets.md) |
| 核对任务、发布与恢复 | [到期与结算](adr/0008-scan-recovery-and-settlement.md) · [物种目录](adr/0009-catalog-publication.md) · [环境与恢复](adr/0010-environment-recovery.md) |
| 核对识别、插画与成卡 | [实验结论与待验证项](engineering/ai-photo-experiment.md#closeout) · [调用与费用](engineering/ai-cost-review.md#trial-usage) · [本机样卡回放说明](../poc/ai-cards/README.md) · [外部核验](product/darwindex-1.0-prd.md#open) |
| 关联工程任务和验收证据 | [53 条验收追踪表](engineering/darwindex-1.0-acceptance.md) · [测试与交付规则](engineering/architecture-review.md#round-10) · [Issues 约定](agents/issue-tracker.md) |

## 三个版本

先看[版本范围](product/product-planning.md#release-plan)和[共用术语](../GLOSSARY.md)。后续版本继承前版，新增和调整的规则以对应版本的产品规格为准。评审记录保留每轮决定及当时的背景。

| 产品规格 | 玩家体验 | 页面清单 | 评审记录 | 验收场景 |
| --- | --- | --- | --- | --- |
| [1.0 发现与收藏](product/darwindex-1.0-prd.md) | 邮箱登录、实拍成卡、入鉴、基础成长、分享图片 | [64 个编号](product/screens-1.0.md) | [十三轮与补充决定](product/product-planning.md) | [53 条](product/darwindex-1.0-prd.md#acceptance) |
| [2.0 探索与成长](product/darwindex-2.0-prd.md) | 附近图鉴、个人地图、日周任务、套装、成就与装扮 | [新增 18 个编号](product/screens-2.0.md) | [47 项决定](product/darwindex-2.0-review.md) | [50 条](product/darwindex-2.0-prd.md#acceptance) |
| [3.0 社交与冒险](product/darwindex-3.0-prd.md) | 好友、动态与爪印、排行榜、多人 Safari 与结算 | [新增 37 个编号](product/screens-3.0.md) | [58 项决定](product/darwindex-3.0-review.md) | [64 条](product/darwindex-3.0-prd.md#acceptance) |

[三版页面关系与评审路线](product/screen-map.md)串起玩家操作和后台响应。按首次引入的版本去重，共 [119 个界面编号](product/screen-map.md#coverage)。三版共列出 **167 条待执行的验收场景**。

## 走查 1.0 Stitch 原型

从[首张家猫卡](product/screen-map.md#core)开始。成年玩家用邮箱登录，点 SCAN 拍摄，等插画生成后点 SAVE TO DEX。回到图鉴找到这张卡，分享 PNG。收图人扫码进入官网，再用自己的账号开始探索。

[完整画布索引](product/screen-map.md#v1-canvas)记录了 150 张英文业务稿。同一编号可有多张状态稿。按画布标签找稿，用[统一设计规范](../DESIGN.md#overview)核对样式，用页面清单末列的编号回查验收场景。

| 走查范围 | 对照稿件 | 重点核对 |
| --- | --- | --- |
| 玩家 App | [登录与扫描](product/screens-1.0.md#access) · [入鉴与图鉴](product/screens-1.0.md#save) · [个人中心](product/screens-1.0.md#profile) | [手动入鉴、30 分钟超时自动入鉴、丢弃与多设备恢复](product/darwindex-1.0-prd.md#save) |
| 分享收藏卡 | [I101 图片模板](product/screens-1.0.md#i101) · [五档卡框](../DESIGN.md#稀有度与卡框) | [导出内容与隐私](product/darwindex-1.0-prd.md#dex)，[分享图及其预览使用六条属性条，详情保留雷达图](engineering/ai-photo-experiment.md#trait-design)。图片不带原照和发现地点，二维码指向官网 |
| 官网 | [桌面四组](product/screen-map.md#web-desktop) · [自适应四组](product/screen-map.md#web-responsive) | [UAT-01 八组检查表](product/darwindex-1.0-prd.md#uat01-index)，桌面扫码与手机、平板直接进入 |
| 管理后台 | [Admin r14](product/screen-map.md#admin-r14) · [物种制作](product/screens-1.0.md#catalog) · [九项业务规则](product/product-planning.md#admin-1-rules) | [UAT-39 至 UAT-53](product/darwindex-1.0-prd.md#admin-acceptance)，覆盖运营、预算、审核与发布，已计入 1.0 的 53 条 |

原稿保存在 Stitch 私有项目。仓库保留索引、设计规范和验收要点，不收录导出 HTML、设计截图、私有分享地址或玩家原照。界面评审已通过，真实设备、双语排版、服务行为和外部条件仍需验证，详见各版第 13 节（[1.0](product/darwindex-1.0-prd.md#open) · [2.0](product/darwindex-2.0-prd.md#open) · [3.0](product/darwindex-3.0-prd.md#open)）。

## 历史材料与工程现状

旧版 MVP 的游客、邀请、自动开卡和公开链接等流程已调整。旧父规格和开发任务均已关闭。下表仅供查阅旧实现及当时的依据。

| 用途 | 资料 |
| --- | --- |
| 追溯原始需求 | [Google Docs 评审稿](https://docs.google.com/document/d/1C8X35DffnE3ItMevARF_mNhhtStafc5PV0jJp8Z-L5I) · [本地 v0.1](<DarwinDex H5 产品规格 v0.1.md>) · [首次发现决定](product/first-discovery-decisions.md) · [旧路线图](product/release-scope-review.md) |
| 追溯旧版 MVP | [产品规格](<product/DarwinDex H5 1.0（MVP）产品规格.md>) · [原型评审结论](product/mvp-prototype-acceptance.md) · [旧版 Stitch 索引](product/stitch-index.md) · [首次发现原型](https://github.com/lovelybowen/DarwinDex/tree/b3060a0c4e344bc4bb1211eb052451f4523502ce/prototype) |
| 对照早期家猫实验 | [样卡记录](../poc/ai-cards/README.md) · [可点击电子图鉴原型](../poc/card-detail/README.md) · [林博士提示词](../poc/card-detail/guide-prompt.md) |
| 复查工程方案 | [技术方案与成本](engineering/mvp-technical-review.md) · [工程决策记录](engineering/mvp-review-decisions.md) · [工程规格第四版](engineering/mvp-engineering-spec.md) |
| 追溯早期架构决策 | [观察与工作流](adr/0001-observation-workflow.md) · [发现地点](adr/0002-private-discovery-location.md) · [备份](adr/0003-collection-backups.md) · [仓库与目录发布](adr/0004-monorepo-catalog.md) |
| 查阅旧任务 | [父规格 #1](https://github.com/lovelybowen/DarwinDex/issues/1) · [30 个任务索引](engineering/mvp-ticket-review.md) · [Issues 约定](agents/issue-tracker.md) · [分流标签](agents/triage-labels.md) |
| 核对已合入 develop 的工作 | [游客提交 #2](https://github.com/lovelybowen/DarwinDex/issues/2) · [PR 验证 #4](https://github.com/lovelybowen/DarwinDex/issues/4) · [受控家猫自动开卡 #3](https://github.com/lovelybowen/DarwinDex/issues/3) · [固定测试环境](engineering/develop-preview.md) |
