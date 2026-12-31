# 本地走查玩家与管理员流程

先按[本地开发](local-development.md#首次准备)准备测试桶和隔离库，再[启动对应应用](local-development.md#启动两端)。只使用合成数据和受控模型。

[玩家登录](#走查邮箱登录) · [扫描](#走查玩家扫描受理) · [恢复](#离线恢复与核账) · [清理](#核查私有资产清理) · [管理员权限](#走查管理员登录与撤权) · [后台操作](#走查后台设置和物种制作)

## 走查邮箱登录

首页使用本地 Supabase Auth 和 Mailpit。如仍运行旧版依赖服务，先[停止服务](local-development.md#停止服务)，再按[首次准备](local-development.md#首次准备)重启。确认 Auth 使用六位码，且 Mailpit 的收件箱与 SMTP 均已启动。只用合成测试地址，避免在公开网络暴露测试服务。

在可丢弃的本地库中为一个合成邮箱准备准入通过的结果。

```bash
docker exec supabase_db_darwindex-t01 psql -U postgres -c "insert into public.player_admissions(email) values ('scout@example.test') on conflict do nothing"
```

输入该邮箱并勾选同意隐私政策和用户协议，发送后从 [Mailpit](http://127.0.0.1:56325/) 读取最新验证码。首次登录点档案昵称查看邮箱与加入日期，刷新后退出。换用未配置的合成邮箱，正确验证后也应拒绝准入。受控结果只用于本地验证，实际地区与年龄核验由 [#92](https://github.com/lovelybowen/DarwinDex/issues/92) 和 [#94](https://github.com/lovelybowen/DarwinDex/issues/94) 承接。

[本地环境](../../tests/local.sh) 为 API 配置 `PLAYER_SMTP_URL` 和 `PLAYER_MAIL_FROM`，不向外部投递。邮箱每 60 秒限发一次，同一来源每分钟最多 20 次。验证码 10 分钟过期，连续错误五次或重发后失效。测试使用本地共享来源，Vercel 部署按平台转发的客户端地址分组。登录页的两份协议以弹窗展示，正文与补充说明连续显示，点底部关闭按钮或遮罩即可返回，支持浏览器返回和 Esc。暂停注册时仍可用已有邮箱登录。H5 构建环境配置了 `NEXT_PUBLIC_WEBSITE_URL` 才提供返回官网的链接，未配置时可返回登录页。协议为 H5 内的双语评审稿，官网完整文档见 [#46](https://github.com/lovelybowen/DarwinDex/issues/46)。

用两个独立浏览器上下文登录同一邮箱，核对昵称与注册时区一致。在其中一端再开一个标签，退出后检查两个标签都回到空白登录表单，另一端刷新仍可查看本人资料。换号后旧照片和提交记录不应重现。玩家会话在不活跃满 30 天或登录满 180 天时失效，标签页不会在到期时自动续期。

退出时 H5 发送当前会话的 `X-Player-Session` 标记，仅用来拒绝与 Cookie 不匹配的旧操作。API 只撤销本次会话，退出响应不覆盖 Cookie，避免迟到的响应删除新登录。核验退出结果应检查旧 Cookie 请求返回 401。重新登录会覆盖失效的 Cookie。

## 走查玩家扫描受理

在已有开发库先应用迁移，再执行一次 `bash tests/local.sh --start`。本地测试桶初始化时启用受控扫描，每 UTC 日使用 100 美元模拟预算，每笔预留 0.06 美元，不连接计费渠道。迁移本身默认停扫、预算为零，正式环境不能套用测试配置。

登录后以合成后摄画面点一次 SCAN。仅取景和临时上传不扣次。H5 用随机浏览器实例标识恢复占用，按账号和实例临时保留已上传文件的提交编号、摘要与长度，不持久化照片或签名地址。玩家 API 用会话认证，`X-Player-Id` 只用于发现切换账号的旧请求。由服务器校验 JPEG，按注册时区预占当天一次，同时按 UTC 日预留预算。重放或丢失回执时查原提交。

按[扫描用例](../../tests/e2e/h5/camera/scan.spec.ts)核对结果。提交后显示 ANALYZING，处理期间不能重复提交。受控家猫场景应出现 Felis catus 和待收藏卡。模拟丢失回执时，确认找回同一笔提交且只上传一次。重新走查时使用新的合成账号或浏览器上下文。存储写成功但数据库提交结果未知时，保留私有副本供核对，清理前必须排除已受理引用。

[受理 #52](https://github.com/lovelybowen/DarwinDex/issues/52) 只覆盖写入待办。后续分支见[家猫识别](https://github.com/lovelybowen/DarwinDex/issues/56)、[长等待退出](https://github.com/lovelybowen/DarwinDex/issues/60)、[今日总结](https://github.com/lovelybowen/DarwinDex/issues/75)和[私有资产清理](https://github.com/lovelybowen/DarwinDex/issues/83)。

### 离线恢复与核账

[#61](https://github.com/lovelybowen/DarwinDex/issues/61) 的[调度入口](../../apps/api/src/recovery.ts)仅接入本地受控模型。启动 API 前为当前进程配置独立的随机 `SCAN_RECOVERY_SECRET`，至少 32 个字符。用同一临时密钥向本地 API 的 `POST /internal/scan-recovery` 发送 Bearer 请求。未配置或鉴权失败时返回 404。不要用玩家、管理员或数据库密钥代替。入口不接收指定观察、费用或结果，按数据库记录处理到期任务。生产定时触发、实际供应商查询与账单另验。

[#65](https://github.com/lovelybowen/DarwinDex/issues/65) 的到期处理不依赖模型或玩家会话。使用上述入口模拟每分钟触发，按玩家串行处理到期卡，跳过其他事务正在处理的账号。错过触发时，通过下一次调度或打开取景器、图鉴及卡片核对补写。按原截止时间和当时的目录结算，实际处理时间单列。关闭浏览器后验证 NEW 和红点，不补播庆祝。

在可丢弃的隔离库中模拟每分钟触发，断开玩家浏览器。首五分钟内保留仍在执行的原调用，满五分钟主动核对其回执。明确未发出或未受理且未计费时，约两秒、五秒后只重试失败步骤。满十五分钟后仍未核清的观察保留占用并告警，只有证据充分的最终失败才释放并返还。每五分钟独立核对未结账单。模拟识别和插画的费用分别为 1,000 和 50,000 微美元，未知账单保持空值。可运行以下[扫描集成测试](../../tests/api/scans/recovery.test.ts)复验。

```bash
source tests/local.sh
CONTROLLED_DRAW_MS=1 node --import tsx --test tests/api/scans/recovery.test.ts
```

### 核查私有资产清理

[#83](https://github.com/lovelybowen/DarwinDex/issues/83) 复用上述调度入口。按[保留目标](../product/darwindex-1.0-prd.md#profile)在隔离环境运行[上传](../../tests/api/scans/acceptance.test.ts)、[未成卡](../../tests/api/scans/processing.test.ts)、[丢弃与删卡](../../tests/api/collection/discard.test.ts)、[注销](../../tests/api/profile/deletion.test.ts)、[管理员访问](../../tests/api/profile/admin-feedback.test.ts)和[账务](../../tests/api/scans/budgets.test.ts)用例。固定时钟只传给内部清理函数，HTTP 入口不接受时间参数。

- 上传签发与原照写入前登记对象。受理事务接管原照。临时对象从登记起算，最终未成卡从结算起算，满 22 小时即可清理。按每小时调度计算，24 小时目标内可尝试两次。未提交的反馈图片同样处理。未决扫描保留原照。丢弃、删卡看 `card_discards.discarded_at` 和 `cleaned_at`，首次尝试立即执行，上传许可失效后再核对。
- 注销在 `player_deletions.requested_at` 撤权。给五分钟上传许可和在途写入留出十分钟，随后清除玩家资料，断开账务关联并记录 `scrubbed_at`。仍有管理授权的邮箱保留认证身份。对象删除全部成功后，比较 `cleaned_at` 与 `cleanup_due`。未结账单继续按原调用核对。
- 在 `private_cleanup` 按 `kind` 查 `due_at`、`attempts`、`retry_at` 和 `cleaned_at`。每轮固定截止时刻，每批领取 50 条，持续处理到没有可领任务。未完成的任务一分钟后可由后续调度重领。成功后清空路径和玩家关联。仅导出分类数量和时间。启用清理记录前从未提交、没有数据库记录的孤立上传需另做存储清点。
- 反馈附件和文字分别保留 90 和 365 天。扫描结束后清除满 30 天的工作流和告警信息，已结算调用的发送与报告时间保留 30 天。调用费用、预算与分类操作日志保留 365 天。分类创建仅保留核对重放所需的请求号、授权编号、分类编号、版本与原始设置，清除操作时间。旧目录调用只有 UTC 账务日，从当日结束起算。
- [目录控制回归](../../tests/api/scans/publication.test.ts)核对暂停和回滚撤下后的原照与未结费用。满 365 天时清除未生效的暂停、恢复记录和失败或被阻止的发布及回滚记录。已生效的暂停和恢复保留物种、修订号、请求号、结果、时间与请求摘要，去掉管理员、动作和基础版本。原请求可重放，其他管理员不能代用。已发布的版本和回滚清单继续保留。

在线清理不能证明备份已淘汰。恢复后删除与撤权重放由 [#97](https://github.com/lovelybowen/DarwinDex/issues/97) 单独演练。

## 走查管理员登录与撤权

加载[本地环境并启动 API](local-development.md#启动两端)。另开终端执行以下命令，仅在可丢弃的本地库预授权合成地址。

```bash
source tests/local.sh
docker exec supabase_db_darwindex-t01 psql -U postgres -c "insert into public.admin_grants(email) values ('admin@example.test') on conflict do nothing"
npm run dev -w @darwindex/admin -- --hostname 127.0.0.1 --port 3048
```

打开[独立管理入口](http://127.0.0.1:3048)，选择语言，向指定邮箱发码，从本机 Mailpit 取码。验证后检查管理工作区和退出入口。管理端使用独立的 [OpenAPI](../../packages/contracts/admin.json) 和 Cookie。API 的 `ADMIN_ORIGIN` 只允许管理端来源，未配置时不挂载管理入口。`ADMIN_SMTP_URL` 与 `ADMIN_MAIL_FROM` 在本地指向邮件捕获服务。

只评审界面时，登录后按[工作区走查表](visual-verification.md#管理端工作区)检查各菜单。已有验收环境使用对应实例的 Mailpit，按收件人取最新的管理员验证码。默认开发库的收件箱是 [56325](http://127.0.0.1:56325/)，通过 `tests/local.sh --load` 加载的隔离库使用 [56425](http://127.0.0.1:56425/)。界面评审无需撤权或重建数据。

### 在可丢弃的本地库验证撤权

保留已登录页面，在另一个终端撤销上述测试地址的授权。

```bash
docker exec supabase_db_darwindex-t01 psql -U postgres -c "delete from public.admin_grants where email='admin@example.test'"
```

删除授权立即作废全部关联会话和在途验证码。再授权时重新插入，旧凭据不能恢复。前台每两秒检查一次，隐藏时收起工作区，返回时复核。检查失败也收起内容。仅用户操作更新活跃时间，闲置 30 分钟或登录满 12 小时需重新验证。

走查[同邮箱双身份 #51](https://github.com/lovelybowen/DarwinDex/issues/51)时，先用已准入邮箱成功登录玩家端，再为同一邮箱授予管理权限。两端分别发码，互换验证码应被拒绝。用各自的验证码登录后撤销管理授权，玩家端刷新后仍显示原账号。

两端分别生成六位码并核对各自的一次性挑战。挑战通过后，API 才向 Supabase Auth 申请并兑换内部登录链接，取得同一个邮箱身份。为避免后发的链接使先发的失效，[数据库租约](../../supabase/migrations/20261219005100_email_verification.sql)只在兑换期间按邮箱串行处理。请求中断后租约最多保留 30 秒。

## 走查后台设置和物种制作

A110 在隔离环境用 `GET /v1/admin/settings` 读取设置。确认时 `PATCH` 带对应的 `revision` 和唯一 `requestId`，丢失回执按原编号查询。注册、扫描、额度、经验与扫描预算共用一次提交。制作预算独立提交。每日次数和各项 XP 接受 0 至 9999 的整数，升级系数至少为 1。用[配置集成测试](../../tests/api/scans/budgets.test.ts)核对并发、失败回滚、各账号换日和成卡奖励。仅在可丢弃的隔离库运行。

A114 在隔离环境逐行粘贴学名，每批最多 100 行，每行最多 160 个字符。先在 A110 开放制作预算。依次输入 `Erinaceus europaeus`、同名重复行、`Vulpes vulpes`、`Lynx lynx`、`Erithacus rubecula`，分别模拟新建、重复、缺来源、外部编号冲突和线索失败。离开后用同一管理员打开物种库，筛选异常，制作费用在用量与预算中核对。重试线索后回到编辑页复核。重放提交和重试沿用各自的请求编号。按原编号读取 `GET /v1/admin/operations/{id}` 时发送 `Accept: application/vnd.darwindex.batch+json`。默认响应仍用于发布操作。中断在预留前可继续排队项，预留后只查原结果。合成出处只用于本地回归。

A115 在同一隔离环境按核对过的物种来源生成模拟建议。先在 A110 开放制作预算。整次生成或单模块重试各预留 1,000 微美元。A115 可核对预设、最新调用和实际费用，A109 可核对制作合计。中断后用原请求核对，未知账单保留预留。建议为合成样例，不能作为真实物种依据。

自动建稿优先读取已核实的透明底参考图。API 环境变量 `CATALOG_SILHOUETTE_REFERENCES` 可配置 JSON 数组，每项包含唯一匹配的规范学名 `scientificName`、目录私有桶中 `artwork/<digest>.png` 的 SHA-256 `digest` 和含出处与许可的 `rights`。只登记已授权加工的抠图。命中后提取透明轮廓，不发起绘图。缺图时本地受控环境使用物种轮廓样例。先在 A110 给制作预算留出至少 50,000 微美元。每次确认绘图按此金额模拟预留和结算。真实绘图未启用。上传、查看、采纳和隐藏分布不占用制作费用。

后台 A115 在物种编辑页点“物种剪影”。上传透明底剪影或动物抠图 PNG，最大 512 KiB，最多 2048 × 2048 个像素。服务端等比缩放到 64 × 64 像素网格，按透明度生成单色轮廓，以最近邻放大到 256 × 256，仅保存剪影。候选剪影有署名与使用权时可直接采用，缺失时补填。确认替换只修改草稿。A116 在“出处与分布”添加[分布图层](darwindex-1.0-architecture.md#catalog)。对应集成测试见[素材审核与费用](../../tests/api/scans/catalog.test.ts)。

A112 与 A120 通过 `GET /v1/admin/rarity-suggestions` 分别查看每个物种的历史首次入鉴人数和当前持有卡数。手动、自动入鉴共用首次记录。已有发现者时，展示与发布来源一致、版本不晚于已发布资料的最近一次收集难度初评及建议档。缺评分或暂无发现者时建议保留。人数阈值待[实测校准](../product/darwindex-1.0-prd.md#open)。保留不写入。选择不同档位后，`POST /v1/admin/rarity-suggestions/{id}` 按发布编号与草稿版本建稿，已有不同档位的草稿先到 A117 复核。用[发布用例](../../tests/e2e/admin/review.spec.ts)复验保留、建稿、分类变更、发布与旧卡奖励。
