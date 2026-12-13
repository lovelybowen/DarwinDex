# DarwinDex H5 1.0 · MVP 评审入口

**2026-12-12 · 工程规格与任务拆分已通过**　[父规格 #1](https://github.com/lovelybowen/DarwinDex/issues/1) 下已发布 [30 个开发任务](engineering/mvp-ticket-review.md)。已合入 develop 的工作包括游客提交 [#2](https://github.com/lovelybowen/DarwinDex/issues/2)、PR 验证 [#4](https://github.com/lovelybowen/DarwinDex/issues/4) 和受控家猫自动开卡 [#3](https://github.com/lovelybowen/DarwinDex/issues/3)。

## 从哪里读起

**开发前置工作**　暂停接续 MVP 功能任务。先完成 [Stitch 界面评审](product/stitch-index.md)和 [develop 固定测试环境首发](engineering/develop-preview.md)。恢复后，涉及界面的任务按已确认稿核对，合入后在测试地址检查对应版本。GitHub 上的任务标签仍表示各任务本身的准备情况。

| 用途 | 资料 | 当前效力 |
| --- | --- | --- |
| 核对产品规则 | [MVP 产品规格](<product/DarwinDex H5 1.0（MVP）产品规格.md>) 与[已确认的补充规格](product/mvp-prototype-acceptance.md) | 合并阅读。补充规格逐项标明覆盖的旧规则，其余沿用产品规格原编号 |
| 跟踪开发任务 | [工程规格第四版](engineering/mvp-engineering-spec.md) · [任务索引](engineering/mvp-ticket-review.md) | 已核对 30 个子 Issue 和 55 条直接阻塞关系。任务状态以 GitHub 为准，实施前待定项见工程规格第 7 节 |
| 跨端视觉 | [DESIGN.md](../DESIGN.md) | 以已审原型为基准，统一 H5、后台、分享图片和未来官网。危险文字颜色为建议值 |
| 仓库与发布 | [Monorepo 决策](adr/0004-monorepo-catalog.md) | 同仓维护。H5、Admin、API 独立部署，www 预留。OpenAPI 从 MVP 启用。物种目录独立校验、发布和回滚 |
| 独立 API 与后台任务 | [技术方案第 9 节](engineering/mvp-technical-review.md) | Hono、Zod、OpenAPI 与 Vercel Workflows 已确认。任务逻辑独立，Graphile Worker 留作迁移备选 |
| 复查选型与成本 | [技术方案](engineering/mvp-technical-review.md) · [十三轮决策](engineering/mvp-review-decisions.md) | 技术方案已通过，费用为情景测算。最新展示规则以补充规格为准 |
| 统一名词与架构 | [术语](../GLOSSARY.md) · [观察和工作流](adr/0001-observation-workflow.md) · [发现地点](adr/0002-private-discovery-location.md) · [备份](adr/0003-collection-backups.md) | 工程规格、后续任务与验收共用 |
| 走查首次发现 | [首次发现原型 b3060a0](https://github.com/lovelybowen/DarwinDex/tree/b3060a0c4e344bc4bb1211eb052451f4523502ce/prototype) | 游客、等待、目录外和朋友回流的交互依据。与后续样卡冲突的视觉细节以后者为准 |
| 走查当前界面 | [电子图鉴原型说明](../poc/card-detail/README.md) · [角色提示词](../poc/card-detail/guide-prompt.md) | 已通过。两张 D 版插画、双语导出、连续滚动、林博士逐字讲解 |
| 核对实验证据 | [样卡实验记录](../poc/ai-cards/README.md) | 2 张实拍、4 张 A/B 对照插画、2 张 D 版插画。仅家猫，未用 Gemini |
| 追溯原始依据 | [Google Docs 评审稿](https://docs.google.com/document/d/1C8X35DffnE3ItMevARF_mNhhtStafc5PV0jJp8Z-L5I) · [本地 v0.1](<DarwinDex H5 产品规格 v0.1.md>) · [首次发现决定](product/first-discovery-decisions.md) · [路线图评审](product/release-scope-review.md) | 历史材料保留，包括后来修订过的规则 |
| 发布与任务关联 | [GitHub Issues 约定](agents/issue-tracker.md) · [标签](agents/triage-labels.md) | 父规格与子任务以原生关系关联，任务已标记为 `ready-for-agent`。开始前核对前置任务状态 |

## 已通过与仍需验证的边界

- **已通过**　界面和操作方向。可点击原型里用两只家猫模拟同物种多卡，选择语言、放大插画和地图、保存 PNG、打开讲解或模拟再拍。原型用演示署名及时间，刷新可重置。
- **已实测**　本机 Codex CLI 识别和生成家猫样卡。前端原型有桌面 Chromium、窄屏、放大字号和中英文交互检查记录。真实账户、付费模型、两台手机在微信内获得首卡等均需单独留证。
- **工程验收主线**　甲拍摄、刷新、得到唯一首卡并分享。乙从微信打开同一张卡，以自己的游客身份完成首次发现。两人互换设备角色，补查异常、后台复核、隐私、撤回和数据恢复。详见工程规格第 5 节。
- **材料保管**　原始照片、竞品截图、带图实验包与含照片的对照页留在本机私有目录。正式工程仓库不依赖本机临时地址。可携带的评审副本仅需原型代码、两张生成插画、角色、字体和授权。两张 D 版生成插画随电子图鉴原型提供。
