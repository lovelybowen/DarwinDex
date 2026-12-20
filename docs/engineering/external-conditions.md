# DarwinDex 1.0 外部条件核验 · D52

**2026-12-20 UTC，待验。** [#92](https://github.com/lovelybowen/DarwinDex/issues/92) 尚无已核准的首发地区或生产模型渠道。当前官网已公开演示素材与政策评审稿。优先核实这些文件的发布权及收件渠道。业务开放、正式政策和删除承诺均未获本次核准。

依据 [#42 §5、故事 32、36、57](https://github.com/lovelybowen/DarwinDex/issues/42)、[外部清单 §13](../product/darwindex-1.0-prd.md#open)、[准入 UAT-32](darwindex-1.0-acceptance.md#uat-32)、[来源 UAT-36](darwindex-1.0-acceptance.md#uat-36)。下文各项共用上述查阅日期。公开条款说明适用条件，项目事实区分生产回读、历史配置和代码。没有签约版本、实际账户或授权证据的结论均保留待验。

## 核验环境与可复查证据

在 Linux 工作树只读比对 Git、公开 HTTPS、DNS 与供应商官网。预期按实际版本还原从准入、照片提交到删除及对外展示的处理路径。未读取私有账户、生产数据或日志，未注册、发信、调用模型、写入存储或变更部署。

| 输入和检查方法 | 实得与边界 |
| --- | --- |
| 根域 HEAD，www、app、admin、api 各取 `/revision.json` 核对应用与 SHA | `darwindex.app` 308 到 www。官网 [f8d5dbe](https://github.com/lovelybowen/DarwinDex/commit/f8d5dbe0dad3044880dd6306b298ed29eb60fe81)，H5、后台和 API 均为 [812d0f1](https://github.com/lovelybowen/DarwinDex/commit/812d0f14e8f1644928243dedb31f0d9b21269686)（v0.1.0）。下文主干指 f8d5dbe，不能据此认定业务已升级 |
| 官网 GET `/privacy`、`/terms`、`/credits`，检索联系入口、审核状态与署名 | 三份响应都有英文待核定提示及待定邮箱，未见 mailto。W107 含家猫来源与许可文本。未验证双语交互、实际受理或权利人许可 |
| [#113 配置记录](production.md#resources)及 [#122 首版回读](https://github.com/lovelybowen/DarwinDex/issues/122#issuecomment-7800717892) | 12 月 17 日业务注册与旧游客受理关闭，未有玩家准入、管理授权或物种记录。本次未复查数据库、开关或套餐。域名可达不证明可注册 |
| 分别读取三端首页 CSS 引用的字体、各自 `/licenses/` 三份声明，与运行提交逐字节比较。官网另按 [public](../../apps/www/public) 路径逐个 GET 图片 | 9 个字体引用、9 份许可、18 个官网图片文件一致。H5 与后台线上 FieldPixel 均匹配旧版 H5 字体（SHA-256 前 12 位 `c5ca65aab792`），与主干新子集有别。未测登录后页面和导出 |

## 地区与成年准入

[产品决定](../product/darwindex-1.0-prd.md#open)首发仅限成年人，监护流程延期。没有指定发行地，以下按服务条款分区筛查，未从语言、微信入口、时区或机房推定市场。每个拟发行地还须按运营主体、当地成年标准和分发方式单独复核。

| 地区与用途 | 来源和适用条件 | 项目核准结论及缺口 |
| --- | --- | --- |
| 所有地区，官网引流、H5 注册、扫码回流与正式拍摄 | [Gemini API 条款](https://ai.google.dev/gemini-api/terms)（2026-03-23 生效）要求开发者满 18 岁，限专业或业务开发用途。该条款与 [Google Cloud §20(d)](https://cloud.google.com/terms/service-terms)各自在适用时均限制面向或很可能由未满 18 岁者访问的应用 | 待验。公开动物收集演示、分享二维码及微信回流均须纳入受众评估。未见分地区年龄核验和拒绝证据。邮箱验证仅证邮箱归属，勾选和准入名单无法证明年龄或实际受众 |
| Gemini Developer API 访问地及终端用户所在地 | [地区清单](https://ai.google.dev/gemini-api/docs/available-regions)列有日本、新加坡、美国等，未列中国大陆。欧洲经济区、瑞士和英国面向用户仅可用付费服务，仍须逐地核对清单和账户 | 列入地区仍待核准，未列地区无此渠道放行依据。东京 API 或代理出口不能代替用户地区检查。Cloud 渠道须另核地域、型号、合同和受众 |
| 日本、亚太及美国涉及的数据处理 | 下表的东京服务、R2 亚太配置、美国邮件数据及工作流例外均应进入处理清单 | 无全程单一区域保证。待按实际发行地确认跨境依据、处理方、告知与删除例外。其他地区同样待验 |

线上 [登录页](https://github.com/lovelybowen/DarwinDex/blob/812d0f14e8f1644928243dedb31f0d9b21269686/apps/h5/app/page.tsx)默认未勾选并限制发码，[准入表](../../supabase/migrations/20261216000300_players.sql)以邮箱为键。按 [UAT-32](../product/darwindex-1.0-prd.md#uat-32) 仍须逐地区留存允许、拒绝与无法判定三组结果，复核 W101 FAQ、W105/W106、H101–H103，覆盖协议返回、注册和扫描拦截、首次告知及后续提示。受众风险未解决时不接入上述生成服务。

## 照片与模型

[实验记录](https://github.com/lovelybowen/DarwinDex/blob/62c93f57190974e73315dc2b286ed52cb389727c/docs/engineering/ai-photo-experiment.md)使用本机代理访问 Google Gemini Developer API。[线上工作流](https://github.com/lovelybowen/DarwinDex/blob/812d0f14e8f1644928243dedb31f0d9b21269686/apps/api/workflows/discovery.ts)引用[生产禁用的模拟模型](https://github.com/lovelybowen/DarwinDex/blob/812d0f14e8f1644928243dedb31f0d9b21269686/packages/ai/controlled.ts)。主干[扫描适配器](../../apps/api/src/infrastructure/models.ts)也限定本机。未核实生产外发端点、合同或账单。

| 用途 | 核对依据与范围 | 结论与缺口 |
| --- | --- | --- |
| 取景、上传、识别与插画 | 主干[照片处理](../../apps/api/src/infrastructure/photos.ts)在临时上传后校验摘要、拒绝带指定元数据的玩家 JPEG 并重编码。[反馈附件](../../apps/api/src/modules/feedback/attachments.ts)另行处理。[识别输入](../../packages/jobs/identification.ts)无坐标，[地区辅助](../../apps/api/src/modules/scans/region.ts)受单独许可限制 | 待验。临时对象先落桶，画面仍可能含人脸、招牌或位置。须核对首次告知、管理员查看及审计、临时副本清理和实际请求。仅保存地点不外发，辅助识别核准前关闭，获准后限当次野生候选的国家或省州。绘图只传同一张处理后实拍和文字，不传地点、历史图、反馈或样卡 |
| Developer API 的照片、文字与结果 | [附加条款](https://ai.google.dev/gemini-api/terms)一般免费服务可能用于改进及人工审阅，须考虑地区例外。付费输入输出不用于改进产品，但可跨国暂存。[滥用监控](https://ai.google.dev/gemini-api/docs/usage-policies)列明文本提示、上下文和输出保留 55 天。[留存说明](https://ai.google.dev/gemini-api/docs/zdr)另列 Files、缓存、搜索增强和默认保存的 Interactions 状态 | 未核准外发。确认图片字节及衍生内容的实际覆盖、人工访问、删除时点和凭证。不能套用 24 小时或 7 天目标。改用 Cloud 仍须核实 §20(h)、例外、地点与账户设置 |
| 玩家识别和个体插画 | [选型](player-models.md)与 [Gemini 标准价](https://ai.google.dev/gemini-api/docs/pricing)对照。美元每百万 token，`gemini-3.5-flash-lite` 图文输入 0.30、输出 2.50，项目请求的输出上限为 2,048 token。`gemini-nano-banana-3` 输入 1.50、文字和思考输出 7.50、图片输出 30，1K 方图仅图片输出 0.0336 美元 | 仅公开单价。实验估算未对账。待验账户可用性、配额、切换回滚、输出权利、真实用量和重试。按[双预算](darwindex-1.0-architecture.md#cost)分账，预算不授权调用 |
| 超时、拒绝与找回 | [计费规则](https://ai.google.dev/gemini-api/docs/billing)列明 HTTP 4xx/5xx 不计费但占配额，200 安全截断可计输入，流式取消可能部分计费。[Interactions](https://ai.google.dev/gemini-api/docs/interactions)有状态且依赖原标识 | 本地超时不能推断供应商终态。未证原请求可查或可安全重试。待测丢回执、迟到、最长处理时限、终止与追账。未知费用单列，禁止按零或自动重发处理 |
| 后台资料与素材 | [DeepSeek Flash](https://api-docs.deepseek.com/quick_start/pricing)仅文本候选，当前 `deepseek-flash` 指向 V4.1-Flash-1214，按缓存、峰谷和输入输出计价。[开放平台条款](https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html)要求核对输入权利和使用责任。[目录制作](darwindex-1.0-architecture.md#catalog)另有上传与明确绘图 | 两条渠道均未核准。待按地区查实际文本及绘图供应商、输入许可、处理地点、保留、产物再利用与费用。资料生成不附带绘图或玩家照片 |

## 服务、邮件与删除证明

以下沿用 [#113](production.md#resources) 的配置基线。供应商数据处理附录（DPA）须逐份核对适用版本、签约主体及分包商。终止整个服务的删除条款不能直接用于单个玩家注销。

| 服务及地域 | 项目用途和公开承诺 | 核准结论及缺口 |
| --- | --- | --- |
| Cloudflare DNS、Vercel 官网及业务应用 | #113 记录 DNS 未开代理，静态资源可全球分发。[函数区域](https://vercel.com/docs/functions/configuring-functions/region)按项目配置，API 为东京 hnd1。[运行日志](https://vercel.com/docs/logs/runtime)依套餐限时查看，[DPA §12](https://vercel.com/legal/dpa)约定终止后在商业合理期限内删除 | 配置有据。待验请求、源 IP、边缘和错误日志、日志导出、分包商地域及清除凭证。不能从函数区域或查询窗口推算全部副本 |
| Vercel Workflows，两个版本的 workflow 均锁定 5.10.1 | 主干[启动入口](../../apps/api/src/infrastructure/workflow.ts)传任务 ID，玩家 hook 含 ID。[默认运行区域](https://vercel.com/docs/workflows)跟随发起函数。[保留规则](https://vercel.com/docs/workflows/retention)区分载荷、元数据与 hook，hook 记录默认在美国 iad1，可观测元数据可跨区。按 Hobby、Pro、Enterprise，运行结束后载荷默认可读 1、7、30 天，副本最长 66、96、126 天，元数据最长一年 | 待验实际运行区、计划、错误载荷、提前删除和 ID 去关联。不得向元数据写入邮箱、照片或坐标。工作流不可读不足以证明删除 |
| Supabase Auth、PostgreSQL，东京 ap-northeast-1 | [项目区](https://supabase.com/docs/guides/platform/regions)定位主数据。[每日备份](https://supabase.com/docs/guides/platform/backups)Pro、Team、Enterprise 可访问最近 7、14、最多 30 天。[DPA §11.2](https://supabase.com/legal/dpa)删除项目或客户账户后原则上 30 天内清除含备份的副本，系统日志可至 365 天，另有例外 | 待验套餐、时间点恢复、Auth 身份、审计、日志和单玩家删除路径。不得删除整个项目取证。另有管理资格时仅保留管理所需身份 |
| Cloudflare R2 Standard 亚太区 | 私人、目录、备份分桶，未开公开域名。历史应用凭据桶 HEAD 依次 200、403、403。[APAC 提示](https://developers.cloudflare.com/r2/reference/data-location/)为尽力放置，不能保证辖区。[删除强一致](https://developers.cloudflare.com/r2/reference/consistency/)针对对象读取，[DPA](https://www.cloudflare.com/cloudflare-customer-dpa/)规定服务终止等情形的返还或删除 | 待验实际位置限制、独立备份权限、临时及孤立对象、缓存、生命周期、复制与物理清除。403 只说明该请求受拒。须按身份和对象分别验证 |
| Resend，东京 SMTP 发信、美国存储 | 玩家与管理验证使用 `mail.darwindex.app`。[地区说明](https://resend.com/docs/dashboard/domains/regions)确认美国保存账户数据含邮件元数据、日志与 API 记录。[安全说明](https://resend.com/security)列 Free、Pro、Scale 邮件与日志 30 天，备份 7 天，账户终止后余留客户数据 90 天内删除。[分包商](https://resend.com/legal/subprocessors)另核 | 历史发信域验证有据。待验实际计划、SMTP 正文含验证码的可见性与脱敏、反滥用抽检、退信和抑制名单、删号后逐地址处理及跨境依据。验证码过期不清除邮件，外部收件箱不受项目控制 |

**发信域复查。** 以 Google Public DNS 查 `send.mail.darwindex.app` 的 MX 指向东京 SES 反馈端点，TXT 含 SES SPF，`resend._domainkey.mail.darwindex.app` 有 DKIM TXT。Cloudflare 与 Google 两个公共解析器均查得上述 TXT，查询 `_dmarc.mail.darwindex.app` 和 `_dmarc.darwindex.app` 的 TXT 均返回 NXDOMAIN。未核实 #113 第四条记录的类型，不能据此认定丢失或发信域失效。按[域名说明](https://resend.com/docs/dashboard/domains/introduction)和 [DMARC 指引](https://resend.com/docs/dashboard/domains/dmarc)回查控制台、策略和真实邮件头对齐。未改 DNS，未验证投递、回复地址或预算告警。

**费用。** 按 [Vercel](https://vercel.com/pricing)、[Supabase](https://supabase.com/pricing)、[R2](https://developers.cloudflare.com/r2/pricing/) 和 [Resend](https://resend.com/pricing) 对应套餐，分别补团队及执行量、计算与备份、容量及读写次数、邮件量及超额账单。实际套餐、共享额度、税费和预算余量未核实，不能按免费计。

### 删除如何验收

按[产品 §8.3–8.4](../product/darwindex-1.0-prd.md#profile)与[恢复目标](darwindex-1.0-architecture.md#ops)，以下均**未实测**。主干[清理迁移](../../supabase/migrations/20261219200500_private_retention.sql)仅供定位。各服务用同一脱敏样本编号串联事件、UTC 截止和完成时间、操作者角色、旧地址响应、对象及行数、任务回执、异常与复查结果。供应商副本另附适用合同条款及删除证明编号。

- **立即撤权与 24 小时。** 丢弃、删卡、注销后从本人、其他会话和管理员复验旧地址。核对未完成上传、最终未成卡（从处理结束计）、丢弃、注销各自 24 小时目标。结果未知不得提前清理。分别检查原照、插画、地点、附件和独立头像，删卡保留已独立使用的头像。
- **日常留存。** 收藏至删卡或注销。反馈图 90 天、文字 365 天，扫描技术日志 30 天，模型费用与管理员记录各 365 天。注销后在线个人数据 24 小时内清理，必要账审记录去标识化。对可关联的第三方日志、邮件和模型副本逐项解决超期风险。
- **备份。** 数据库每日、图片每日增量，临时文件不备份。验证注销后常规备份 7 天内淘汰，在隔离副本重放删除、禁用、撤权，重查旧地址和未决费用。记录 RPO 24 小时、RTO 4 小时目标与实测差值。服务商可读期限、用户侧拒绝访问和全副本清除分开报告。

## 资料、图片与字体

| 对象与用途 | 来源、实得和许可范围 | 核准结论及缺口 |
| --- | --- | --- |
| W107 家猫、示例讲解与大洲示意 | [署名实现](../../apps/www/app/_features/documents/credits.tsx)链接 [ADW 家猫](https://animaldiversity.org/accounts/Felis_catus/)，作者 Nicolle Birch、Anna Toenjes。[使用条件](https://animaldiversity.org/about/use_conditions/)的文字许可链接指向 [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)，图片逐件另计 | 链接和作者有据。待核实实际摘编、翻译、非商业限制、相同方式共享及署名。不得把家猫引用延伸到照片、其他动物或正式分布数据 |
| H5、后台地理底图 | [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)公开为公有领域，允许改制和商用。复取 [1:50m 5.1.1 来源记录](../../apps/h5/public/map-sources.txt)所列压缩包，SHA-256 一致。两端 land.png 相同，H5 另含 regions.json | 底图许可支持概览和简化，保留加工说明。待核发行地区的地图展示要求、边界与精度。不得当作物种分布或玩家点位 |
| 正式分类、图文和分布候选 | [COL](https://www.catalogueoflife.org/tools/checklistbank)按清单版本追溯。[GBIF](https://www.gbif.org/terms) 的出现记录含 CC0、CC BY、CC BY-NC 等不同许可。[iNaturalist 分布](https://www.inaturalist.org/pages/range_maps)为 CC BY 预测数据，[照片及观察](https://www.inaturalist.org/pages/developers)另核 | 未核准正式物种集。逐种补来源 ID、版本、日期、原址、权利人、许可、改编与署名，复核 A112–A117、H122、H132、H138 与 W107。缺可靠地图时隐藏，缺必备权利不发布 |
| 已公开的官网演示、品牌与分享复用 | [文案](../../apps/www/app/_features/documents/copy.data.ts)注明 samples 下 mallard、rabbit、kingfisher、fox 四图用 OpenAI 生成。[个人条款](https://openai.com/policies/terms-of-use/)与[服务协议](https://openai.com/policies/services-agreement/)在法律允许范围内约定输出归属，输入须有权使用，输出可能不唯一 | 待核生成账户、地区及当时适用条款、输入授权和归属转移。其余 14 件包括 samples 中 legendary、paws、sleepy 系列和 sunlit，以及根目录品牌、角色、插画、背景与二维码。逐件核官网展示、宣传、裁切、导出、分享和期限，另核 H5 登录猫及后台图标。公开文件与设计稿均不能证明授权 |
| Press Start 2P、VT323 | 用 gh api 比对 [Google Fonts 两个上游目录](https://github.com/google/fonts/tree/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/ofl)与[设计包](../../packages/design/fonts)。两份 TTF Git 对象一致。VT323 声明一致，Press Start 2P 许可仅差一处行尾空格，保留字体名限制 | [OFL 1.1](https://openfontlicense.org/open-font-license-official-text/)支持随软件嵌入及分发，保留版权和许可、不得单卖字体，修改版遵守保留名称。当前拉丁字体及声明核对通过，最终发布包与分享 PNG 另验 |
| FieldPixel、回退与署名 | 据随附声明，官网与业务使用不同的 [GNU Unifont](https://unifoundry.com/unifont/) 16.0.04 子集，随附作者和 OFL 1.1。W107 有三份原文，[H138](../../apps/h5/app/_features/profile/about.tsx)主干有文档入口 | 许可支持按 OFL 改名和分发子集。待核原始版本到各子集的构建记录、动态字形与导出署名。系统回退不随包分发，新增字体另查 |

## 待外部确认

1. 发行地专业审核方核对实际受众、准入及拒绝机制、分发营销、运营主体、双语协议与首次告知、跨境、地图和删除措辞。
2. 模型渠道方明确各用途与地区的合同、存储和训练例外、原调用找回及超时费用、输出使用权。邮件、计算、存储和备份方分别出具账户对应的处理清单、分包商、删除能力、时限与例外。
3. 权利人或供稿方逐件确认照片、角色、插画、背景、数据与字体来源，补足现有公开许可未能覆盖的地域、商业使用、改编和转授权证明。只在此记录脱敏索引，合同与原件留在仓库外。

## Sam 待决定及承接

- 指定运营主体、首发地区及排除地区、分发入口、成年核验方案和隐私联系渠道。决定已上线但缺证的素材如何处置。
- 指定拟用渠道及账户类型，提供已有审核或合同的脱敏索引。处理跨境及超期风险后再决定接入，真实试验与新增费用另批。
- [#92](https://github.com/lovelybowen/DarwinDex/issues/92) 保留开放，按地区、用途、版本补审核人、日期、有效期和证据。独立实测由 #94 邮件和准入、#96 模型及核账、#98 逐种内容、#97 删除与恢复、#99 真机与分享、#100 预算监控与容量、#101 界面承接。按[故事 57](darwindex-1.0-acceptance.md#production)汇合 UAT-24、25、36、51，#102 由 Sam 决定是否开放。此记录不解除原生阻塞。
