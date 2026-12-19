# 本地开发

在仓库根目录使用 Bash、Linux x64、Node.js 22.22+ 和 Docker。所有 npm 工作区共用根目录的锁文件。预留 3000、3043、3048、56320 至 56326 和 [Supabase 辅助端口](../../supabase/config.toml)。

## 首次准备

先按[代码架构](codebase-architecture.md)查业务归属和复用范围。移动文件前先核对[测试发现与证据路径](codebase-architecture.md#测试如何迁移)。单独调试组件见[本地 Storybook](#本地-storybook)。

独立改动从最新 `origin/master` 新建分支，同一任务内有真实代码依赖时才从[直接父层](pr-verification.md#原生堆叠的检查范围和发布来源)继续。首次安装依赖和下载镜像需要联网。只使用合成数据、本地凭据、邮件捕获和受控模型。

```bash
npm ci
bash tests/local.sh --start
```

[启动脚本](../../tests/local.sh)启动本地 Supabase、Mailpit 与 RustFS，准备[测试桶和家猫样例](../../tests/fixtures/bucket.ts)。每次启动一套服务只执行一次。开发期间可保留服务，直接在终端加载环境。已有数据库需要应用新迁移时见[修改与复验](#修改与复验)。

后台 A115 在物种编辑页点“管理素材”。上传正方形 PNG，标准图与剪影可分次上传，每份最大 512 KiB、边长最多 2048 像素。核对候选、署名和三个审核项，确认替换只修改草稿。A116 在“出处与分布”添加[分布图层](darwindex-1.0-architecture.md#catalog)。对应集成测试见[素材审核与费用](../../tests/api/scans/catalog.test.ts)。

A112 与 A120 通过 `GET /v1/admin/rarity-suggestions` 分别查看每个物种的历史首次入鉴人数和当前持有卡数。手动、自动入鉴共用首次记录。已有发现者时，展示与发布来源一致、版本不晚于已发布资料的最近一次收集难度初评及建议档。缺评分或暂无发现者时建议保留。人数阈值待[实测校准](../product/darwindex-1.0-prd.md#open)。保留不写入。选择不同档位后，`POST /v1/admin/rarity-suggestions/{id}` 按发布编号与草稿版本建稿，已有不同档位的草稿先到 A117 复核。用[发布用例](../../tests/e2e/admin/review.spec.ts)复验保留、建稿、分类变更、发布与旧卡奖励。

A110 在隔离环境用 `GET /v1/admin/settings` 读取设置。确认时 `PATCH` 带对应的 `revision` 和唯一 `requestId`，丢失回执按原编号查询。注册、扫描、额度、经验与扫描预算共用一次提交。制作预算独立提交。每日次数和各项 XP 接受 0 至 9999 的整数，升级系数至少为 1。用[配置集成测试](../../tests/api/scans/budgets.test.ts)核对并发、失败回滚、各账号换日和成卡奖励。仅在可丢弃的隔离库运行。

A114 在隔离环境逐行粘贴学名，每批最多 100 行，每行最多 160 个字符。先在 A110 开放制作预算。依次输入 `Erinaceus europaeus`、同名重复行、`Vulpes vulpes`、`Lynx lynx`、`Erithacus rubecula`，分别模拟新建、重复、缺来源、外部编号冲突和线索失败。离开后用同一管理员打开历史记录，展开费用核对逐次回执。重试线索后回到编辑页复核。重放提交和重试沿用各自的请求编号。按原编号读取 `GET /v1/admin/operations/{id}` 时发送 `Accept: application/vnd.darwindex.batch+json`。默认响应仍用于发布操作。中断在预留前可继续排队项，预留后只查原结果。合成出处只用于本地回归。

A115 在同一隔离环境按核对过的物种来源生成模拟建议。先在 A110 开放制作预算。整次生成或单模块重试各预留 1,000 微美元。A115 可核对预设、最新调用和实际费用，A109 可核对制作合计。中断后用原请求核对，未知账单保留预留。建议为合成样例，不能作为真实物种依据。

本地绘图仅在隔离模拟环境返回合成猫图。先在 A110 给制作预算留出至少 50,000 微美元。每次确认绘图按此金额模拟预留和结算。真实绘图未启用。上传、查看、采纳和隐藏分布不占用制作费用。

RustFS 初始化身份负责建桶、分配策略和写入目录样例。应用分别取得 observations 对象读写删除、catalog 对象只读和 catalog 对象仅写三套独立凭据。升级前已在运行的旧容器需先按下文停止本地存储，再重新执行 `bash tests/local.sh --start` 和 `source tests/local.sh`。用 `node --import tsx --test tests/api/storage/storage.test.ts` 复验权限。

## 本地 Storybook

从根目录运行。只看示例无需 Docker、应用服务、环境变量或登录。使用根锁文件，先执行一次 `npm ci --prefer-offline`。

```bash
npm run storybook
# 在 http://127.0.0.1:6006/ 查看，按 Ctrl+C 退出。
npm run build:storybook
# 首次运行浏览器检查时按下节安装 Chromium。
npm run test:storybook
```

[配置](../../tools/storybook/.storybook/main.ts)只收录 [stories](../../tools/storybook/stories) 下的 `*.stories.tsx`。静态产物在 `tools/storybook/storybook-static/`，每次检查前重新构建。工具栏可切换 100% 和 125% 根字号。用 320 × 568 视口、减少动效和键盘复查下表，[Chromium 检查](../../tools/storybook/check.ts)自动验证全部示例。新增示例时同步补检查，脚本会对照构建目录的 `index.json` 核对实跑集合。

| 分组 | 调用处和检查点 |
| --- | --- |
| Shared UI / Design tokens | 三端布局引用的 [设计包](../../packages/design/tokens.css)，核对双语标题和正文。共享组件通过包的公开导出接入示例 |
| Shared UI / Primary action | [共享样式](../../packages/ui/action.module.css)用于[官网](../../apps/www/app/page.tsx)直达链接和[后台](../../apps/admin/app/page.tsx)主按钮。[调用示例](../../tools/storybook/stories/action.stories.tsx)演示双语链接、提交和等待，核对键盘焦点、触控、按压与减少动效 |
| Website / W101 Demo | [官网入口](../../apps/www/app/page.tsx)使用的静态演示。切换 English、Chinese，核对图像及三步文案 |
| H5 / H101 Handheld | [玩家登录](../../apps/h5/app/_features/auth/sign-in.tsx)使用的掌机、邮件图标和协议。发送键禁用，状态灯仍可用。用 Enter 打开隐私政策，Esc 返回原链接 |
| H5 / Dex | [图鉴示例](../../tools/storybook/stories/dex.stories.tsx)用[筛选弹窗](../../apps/h5/app/_features/dex/dex-filters.tsx)和[读取反馈](../../apps/h5/app/_ui/read-feedback.tsx)演示双语重试、空结果与加载。Esc 取消草稿并恢复入口焦点，清空名称后应用进入加载态 |
| H5 / Cards | [卡片示例](../../tools/storybook/stories/cards.stories.tsx)复用[个体卡与图鉴的展示逻辑](../../apps/h5/app/_features/cards/index.ts)。核对五档双语标签、英文筛选大小写、林博士讲解与开关焦点。只加载展示代码 |
| Admin / A101 Sign in | [管理入口](../../apps/admin/app/page.tsx)空表单禁用发送。Unavailable 切到中文并提交合成邮箱，显示可重试错误。[本地替身](../../tools/storybook/.storybook/admin-session.ts)不读写会话、不发邮件 |

按[示例约定](ui-development.md#storybook-工作区)只使用公开素材、合成数据和本地响应。按[应用布局](ui-development.md#字体加载与静态检查)选择字体，默认加载 H5 与后台的 FieldPixel，官网通过 `parameters.fieldPixel` 指定官网子集。全局 CSS 用 `?inline` 传给当前示例的 `parameters.appCss`，避免切换应用后残留样式。不要加载会话、后端、模型或生产服务。示例不作为页面视觉基线。

根目录 `npm run typecheck` 和 `npm run lint` 检查隐藏配置目录、示例与共享 TSX。每个非空 [PR 范围](pr-verification.md#按差异选取应用检查)都单独构建示例及其依赖，再运行浏览器检查。可临时在示例中添加 `import './missing.css'`，确认 `npm run build:storybook` 失败，移除后重新构建。根 `npm run build` 仍只构建四个应用。[发布归档](../../ci/production.py)不含 tools，示例不部署。

## 隔离复验 PR

只复验 PR 时，在干净检出安装依赖后直接执行以下命令，无需先启动开发服务。

```bash
node_modules/.bin/playwright install --with-deps chromium
BASE_SHA="${BASE_SHA:-$(git rev-parse origin/master)}" bash ci/application.sh
```

`npm test` 在 Node 测试子进程中将模拟绘图等待固定为 1 毫秒。直接用 `node --import tsx --test tests/api/scans/recovery.test.ts` 可复现默认等待，浏览器独立使用 2200 毫秒。

这里的 `ci/application.sh` 用于主动复现隔离套件，默认执行全量。日常推送前用[本地验证入口](pr-verification.md#本地复验)，不要再追加一轮相同的隔离套件。若[验证范围](pr-verification.md#按差异选取应用检查)为单个前端，在命令末尾加对应参数，例如 `BASE_SHA=$(git rev-parse origin/master) bash ci/application.sh www`。官网范围只运行本地官网和 H5，不启动数据库。

其他范围的[应用检查](../../ci/application.sh)为本次验证创建临时 Supabase 项目、邮件服务和 RustFS 容器，预留 56420 至 56426。验证退出时清理本次服务和临时数据库。开发用的 Supabase 和 RustFS 可以保留。API、H5、官网和 Admin 分别使用 56324、3000、3043 和 3048，请先停止这四个应用的开发进程，同一台机器一次执行一组完整检查。本地 `ci/application.sh` 使用 `flock` 在 Git 共用目录加锁，同一仓库的多个工作树自动排队。锁覆盖清理和本地报告发布。通过 `ci/local.sh` 进入时，等待中的候选若已变更会停止，运行中的旧候选清理后不得发布有效报告。独立克隆之间仍需手动错开。写代码、基线检查和远端 CI 不占用这把锁。

检查包括兼容迁移、相对 BASE_SHA 的玩家和管理端 OpenAPI 兼容性、两套契约和生成文件、登录邮件、受控家猫、构建和浏览器回归。真实邮件、真机及生产部署另行验收。详见[验证指南](pr-verification.md)。

### 本地报告

在已完成安装的干净检出中，将 `EVIDENCE_DIR` 指向新的空路径。脚本会创建该目录，避免混入旧结果。以下命令执行全量，也可按[检查范围](pr-verification.md#按差异选取应用检查)追加单端参数。

```bash
export HEAD_SHA=$(git rev-parse HEAD)
export BASE_SHA=$(git rev-parse origin/master)
export EVIDENCE_DIR="$(mktemp -d)/evidence"
bash ci/application.sh
cat "$EVIDENCE_DIR/report.json"
```

需要查看交互细节时，在已准备好本地服务和构建的[快速复验环境](#修改与复验)中，用 `npm run e2e -- --trace retain-on-failure` 重现。仅在本机用 `node_modules/.bin/playwright show-trace` 打开失败用例的 trace.zip。Trace 可能含会话和请求数据，禁止上传或提交。

## 启动两端

保留本地依赖服务，开两个 Bash 终端。每个终端都要加载[本地环境](../../tests/local.sh)。

**终端一 · API**

```bash
source tests/local.sh
npm run dev -w @darwindex/api
```

**终端二 · H5**

```bash
source tests/local.sh
npm run dev -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000
```

打开 [本地 H5](http://127.0.0.1:3000)。显式指定 3000，避免继承 API 的 `PORT=56324`。Next.js 启动时可能在应用目录生成 `AGENTS.md`，项目约定维护在[根目录](../../AGENTS.md)。

## 走查邮箱登录

首页使用本地 Supabase Auth 和 Mailpit。停止旧版服务后重新执行 `bash tests/local.sh --start`，确保 Auth 使用六位码，且 Mailpit 的收件箱与 SMTP 均已启动。只用合成测试地址，避免在公开网络暴露测试服务。

在可丢弃的本地库中为一个合成邮箱准备准入通过的结果。

```bash
docker exec supabase_db_darwindex-t01 psql -U postgres -c "insert into public.player_admissions(email) values ('scout@example.test') on conflict do nothing"
```

用该邮箱勾选成年声明和协议，发送后从 [Mailpit](http://127.0.0.1:56325/) 读取最新验证码。首次登录查看默认资料和游戏时区，刷新后退出。换用未配置的合成邮箱，正确验证后也应拒绝准入。受控结果只用于本地验证，实际地区与年龄核验由 [#92](https://github.com/lovelybowen/DarwinDex/issues/92) 和 [#94](https://github.com/lovelybowen/DarwinDex/issues/94) 承接。

[本地环境](../../tests/local.sh) 为 API 配置 `PLAYER_SMTP_URL` 和 `PLAYER_MAIL_FROM`，不向外部投递。邮箱每 60 秒限发一次，同一来源每分钟最多 20 次。验证码 10 分钟过期，连续错误五次或重发后失效。测试使用本地共享来源，Vercel 部署按平台转发的客户端地址分组。登录页的两份协议以弹窗展示，摘要下方可查更多说明。暂停注册时仍可用已有邮箱登录。H5 构建环境配置了 `NEXT_PUBLIC_WEBSITE_URL` 才提供返回官网的链接，未配置时可返回登录页。协议为 H5 内的双语评审稿，官网完整文档见 [#46](https://github.com/lovelybowen/DarwinDex/issues/46)。

用两个独立浏览器上下文登录同一邮箱，核对昵称与注册时区一致。在其中一端再开一个标签，退出后检查两个标签都回到空白登录表单，另一端刷新仍可查看本人资料。换号后旧照片和提交记录不应重现。玩家会话在不活跃满 30 天或登录满 180 天时失效，标签页不会在到期时自动续期。

退出时 H5 发送当前会话的 `X-Player-Session` 标记，仅用来拒绝与 Cookie 不匹配的旧操作。API 只撤销本次会话，退出响应不覆盖 Cookie，避免迟到的响应删除新登录。核验退出结果应检查旧 Cookie 请求返回 401。重新登录会覆盖失效的 Cookie。

## 走查玩家扫描受理

在已有开发库先应用迁移，再执行一次 `bash tests/local.sh --start`。本地测试桶初始化时启用受控扫描，每 UTC 日使用 100 美元模拟预算，每笔预留 0.06 美元，不连接计费渠道。迁移本身默认停扫、预算为零，正式环境不能套用测试配置。

登录后以合成后摄画面点一次 SCAN。仅取景和临时上传不扣次。H5 用随机浏览器实例标识恢复占用，按账号和实例临时保留已上传文件的提交编号、摘要与长度，不持久化照片或签名地址。玩家 API 用会话认证，`X-Player-Id` 只用于发现切换账号的旧请求。由服务器校验 JPEG，按注册时区预占当天一次，同时按 UTC 日预留预算。重放或丢失回执时查原提交。

[#52](https://github.com/lovelybowen/DarwinDex/issues/52) 到写入待办为止。正常受理停在估算 12%，刷新仍显示原照片。需要重新走查时使用新的合成账号或浏览器上下文。[家猫识别](https://github.com/lovelybowen/DarwinDex/issues/56)、[长等待退出](https://github.com/lovelybowen/DarwinDex/issues/60)、[完整今日总结](https://github.com/lovelybowen/DarwinDex/issues/75)和[私有资产清理](https://github.com/lovelybowen/DarwinDex/issues/83)分别交付。存储写成功但数据库提交结果未知时，保留私有副本供核对，清理前必须排除已受理引用。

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
- 在 `private_cleanup` 按 `kind` 查 `due_at`、`attempts`、`retry_at` 和 `cleaned_at`。每轮固定截止时刻，每批领取 50 条，持续处理到没有可领任务。未完成的任务一分钟后可由后续调度重领。成功后清空路径和玩家关联。仅导出分类数量和时间。迁移前从未提交、没有数据库记录的孤立上传需另做存储清点。
- 反馈附件和文字分别保留 90 和 365 天。扫描结束后清除满 30 天的工作流和告警信息，已结算调用的发送与报告时间保留 30 天。调用费用、预算与分类操作日志保留 365 天。分类创建仅保留核对重放所需的请求号、授权编号、分类编号、版本与原始设置，清除操作时间。旧目录调用只有 UTC 账务日，从当日结束起算。
- [目录控制回归](../../tests/api/scans/publication.test.ts)核对暂停和回滚撤下后的原照与未结费用。满 365 天时清除未生效的暂停、恢复记录和失败或被阻止的发布及回滚记录。已生效的暂停和恢复保留物种、修订号、请求号、结果、时间与请求摘要，去掉管理员、动作和基础版本。原请求可重放，其他管理员不能代用。已发布的版本和回滚清单继续保留。

在线清理不能证明备份已淘汰。恢复后删除与撤权重放由 [#97](https://github.com/lovelybowen/DarwinDex/issues/97) 单独演练。

## 走查管理员登录与撤权

加载上述本地环境并启动 API。另开终端执行以下命令，仅在可丢弃的本地库预授权合成地址。

```bash
source tests/local.sh
docker exec supabase_db_darwindex-t01 psql -U postgres -c "insert into public.admin_grants(email) values ('admin@example.test') on conflict do nothing"
npm run dev -w @darwindex/admin -- --hostname 127.0.0.1 --port 3048
```

打开[独立管理入口](http://127.0.0.1:3048)，选择语言，向指定邮箱发码，从本机 Mailpit 取码。验证后仅显示管理会话与退出入口。管理端使用独立的 [OpenAPI](../../packages/contracts/admin.json) 和 Cookie。API 的 `ADMIN_ORIGIN` 只允许管理端来源，未配置时不挂载管理入口。`ADMIN_SMTP_URL` 与 `ADMIN_MAIL_FROM` 在本地指向邮件捕获服务。

保留已登录页面，在另一个终端撤权。

```bash
docker exec supabase_db_darwindex-t01 psql -U postgres -c "delete from public.admin_grants where email='admin@example.test'"
```

删除授权立即作废全部关联会话和在途验证码。再授权时重新插入，旧凭据不能恢复。前台每两秒检查一次，隐藏时收起工作区，返回时复核。检查失败也收起内容。仅用户操作更新活跃时间，闲置 30 分钟或登录满 12 小时需重新验证。

走查[同邮箱双身份 #51](https://github.com/lovelybowen/DarwinDex/issues/51)时，先用已准入邮箱成功登录玩家端，再为同一邮箱授予管理权限。两端分别发码，互换验证码应被拒绝。用各自的验证码登录后撤销管理授权，玩家端刷新后仍显示原账号。

两端分别生成六位码并核对各自的一次性挑战。挑战通过后，API 才向 Supabase Auth 申请并兑换内部登录链接，取得同一个邮箱身份。为避免后发的链接使先发的失效，[数据库租约](../../supabase/migrations/20261219005100_email_verification.sql)只在兑换期间按邮箱串行处理。请求中断后租约最多保留 30 秒。

## 走查游客样例

打开 [本地游客回归入口](http://127.0.0.1:3000/guest)。玩家首页不提供游客入口。

[初始化脚本](../../tests/fixtures/bucket.ts)把[家猫测试资料](../../tests/fixtures/cat.json)写入本地数据库，把[固定样图](../../tests/fixtures/01D.png)写入测试桶。1.0 的物种草稿、审核和整版发布由[管理后台与 API](../adr/0009-catalog-publication.md)负责，测试资料只用于复验游客样例。

使用合成 JPEG。新浏览器首次确认时创建匿名身份，提示需要邀请资格。只在隔离测试库中，将该游客在本地 Auth 的 UUID 写入 `public.eligible_guests(owner_id)` 后重试。确认后看学名和预设家猫卡，刷新后在私有日志核对同一编号与接收时间。自动化用例自行准备资格。

[浏览器用例](../../tests/e2e/h5/capture.spec.ts)和[接口用例](../../tests/api/guest/discoveries.test.ts)使用受控模型。它们覆盖现有流程，真实服务、手机相机和新版入鉴另按[验收追踪表](darwindex-1.0-acceptance.md)验证。改造旧数据前查[兼容升级 #44](https://github.com/lovelybowen/DarwinDex/issues/44)。

## 修改与复验

界面工作从[原稿定位与视觉验收](visual-verification.md)开始。保留未通过状态的对照，等待人工确认后再更新截图基线。

- **契约和设计**　修改[玩家或管理契约](../../packages/contracts/)或 [DESIGN.md](../../DESIGN.md) 后执行 `npm run generate` 和 `node ci/design.mjs`，核对并提交 OpenAPI、两端类型与 CSS 变量的变化。[生成器](../../packages/design/generate.ts)读取文件开头的 YAML，转换颜色、间距、圆角和字体，组件组合不单独生成变量。格式见 [Google Labs 规范](https://github.com/google-labs-code/design.md/blob/main/docs/spec.md)。
- **数据库**　迁移放入 [supabase/migrations](../../supabase/migrations/)。本地库启动后执行 `node_modules/.bin/supabase migration up --local`，用 `node_modules/.bin/supabase gen types typescript --local --schema public | node_modules/.bin/prettier --no-config --parser typescript > apps/api/src/database.types.ts` 更新并提交 [database.types.ts](../../apps/api/src/database.types.ts)。

如需快速复验，先安装 Chromium，保留依赖服务并停止 API、H5、官网和 Admin 开发进程。以下测试会写入当前开发库，完整 PR 检查请用[隔离复验](#隔离复验-pr)。Playwright 会自行启动构建产物。

```bash
source tests/local.sh
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
```

## 停止服务

```bash
docker stop darwindex-t01-storage
node_modules/.bin/supabase stop
```

RustFS 容器停止后自动移除。下次启动时重新准备测试桶和样图。

## 游客样例升级演练

[兼容迁移](../../supabase/migrations/20261216000100_guest_isolation.sql)保留旧回执，按 `guest-v0` 区分来源。旧观察、待办和卡片通过原外键关联，整组仅供游客工作流使用。玩家身份、扫描调度、入鉴、成长、费用和运营统计均不得从这些表推导。迁移本身保留旧客户端兼容期，停止受理是单独的操作。

[应用检查](../../ci/application.sh)已包含以下演练。在本地依赖服务和测试桶已就绪时，可从仓库根目录单独复验。

```bash
source tests/local.sh
bash tests/migration/upgrade.sh
```

[演练脚本](../../tests/migration/upgrade.sh)只连接本地测试容器，用独立 schema 分别验证空库和旧库，事务最后回滚。两条路径按文件名顺序执行目录内全部 SQL，再核对管理员授权与会话隔离。旧库在前两份迁移之后分别插入回执和任务样本，改变这两个版本时须同步核对插入位置。旧库使用六张合成照片、一张受控插画和四笔结果未明的调用。脚本核对升级前后的文件内容、回执、任务与卡片，演练异常阻断、重复切换以及旧客户端重放。只清理本次生成的随机对象。完整应用检查还会在可丢弃的本地库中[模拟关闭受理](../../tests/migration/guest-api.ts)，核对停签、新提交被拒和旧回执重放。此项串行执行，只还原本次写入的测试时间。

### 在隔离副本中核对切换条件

1. 按环境分别备份数据库和私有对象。在隔离副本中应用兼容迁移，暂停自动派发。由数据库维护者运行 `select guest_upgrade.inventory('{}');`。报告只含计数和异常分类。首次清点时，所有未核准回执都列入 `unverified_sample`。照片和插画数量按引用计，文件可读性另验。
2. 将旧提交、归属、原照及插画与独立的测试记录逐项比对。只有确认是样例且所需文件可读，才从 `guest_upgrade.samples` 取对应的观察编号和指纹，组成以编号为键、指纹为值的 JSON 对象。指纹绑定回执、任务和卡片，核准后任一内容变化都需复核。不得用全表编号、匿名身份或邀请资格代替该清单。编号、私有路径和备份留在隔离环境内。用 `guest_upgrade.unresolved_calls` 按原调用编号核查识别、绘图和待复核任务。旧库未记录独立账单，未知结果不重发、不补记零费用。
3. 兼容 API 和工作流就绪后，在隔离副本中将核准清单作为 `jsonb` 参数传给 `guest_upgrade.close_intake`。该函数会短暂锁定旧表并复查。若 `issues` 非空，停止切换，用同一清单查询 `guest_upgrade.problems` 定位异常编号，保留证据待处置。通过时检查 `guest_intake.closed_at`，重跑不得改变首次关闭时间。兼容 API 停签新上传，数据库拒绝新回执，原回执仍能重放，原任务继续按原编号核对。回退应用不重开受理。

真实环境的应用切换与回退由 [#89](https://github.com/lovelybowen/DarwinDex/issues/89) 验证，备份恢复与撤权由 [#97](https://github.com/lovelybowen/DarwinDex/issues/97) 验证。
