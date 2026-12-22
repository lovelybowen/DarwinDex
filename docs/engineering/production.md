# Production 配置与发布

[ADR 0011](../adr/0011-master-and-releases.md) · [技术方案](darwindex-1.0-architecture.md#ops) · [发布流程 #111](https://github.com/lovelybowen/DarwinDex/issues/111) · [配置记录 #113](https://github.com/lovelybowen/DarwinDex/issues/113) · [验收追踪](darwindex-1.0-acceptance.md#production)

以下配置和首次部署决定按核验日期记录。查当前状态时，按[部署检查](#first-deploy)回读运行提交和开关。

**2026-12-17 UTC · [首次部署 #122](https://github.com/lovelybowen/DarwinDex/issues/122)**　四个工作区均已实现首批功能。维护者决定先发布业务应用，正式域名允许直接访问，不限制测试网络，不做宣传。Supabase Auth 已关闭公开注册，业务注册开关须在首次应用数据库变更后关闭并回读。管理员单独授权。[官网与业务应用共用现有 Vercel 团队](../adr/0014-shared-vercel-team.md)。域名可访问、账号准入和完整业务验收分别记录。

首次发布前为每个项目初始化无业务数据的静态回退目标。此时 `/revision.json` 返回应用名及 `bootstrap: true`，根路径仍可返回 404。发布后核对应用名和实际运行提交。发布版本、运行结果和开关状态见 [#122](https://github.com/lovelybowen/DarwinDex/issues/122)。

<a id="resources"></a>

## 1. 生产资源与核验结果（#113 配置基线）

| 入口 | 域名 | 工作区与配置 |
| --- | --- | --- |
| 根域 | `darwindex.app` | 已配置 308 跳转至 www，首次部署后再核对实际响应 |
| 官网 | `www.darwindex.app` | `apps/www`，Next.js |
| 玩家 H5 | `app.darwindex.app` | `apps/h5`，Next.js |
| 管理后台 | `admin.darwindex.app` | `apps/admin`，Next.js |
| 业务 API | `api.darwindex.app` | `apps/api`，Nitro，东京（`hnd1`） |

- **Cloudflare 与 Vercel**　9 条记录均未启用代理，5 条站点解析和 4 条发信验证记录与公网查询相符。Vercel 确认五个域名配置正确，HTTPS HEAD 均返回 404。四个项目使用 Node.js 22，允许引用工作区外源码，按仓库根锁文件安装并在对应工作区构建。未连接 Git 自动发布，自动分配生产域名已关闭。
- **Supabase**　生产使用维护者指定的东京项目（`ap-northeast-1`），已核对与旧 develop 项目不同。Auth 站点地址为 `https://app.darwindex.app`，公开注册与匿名登录已关闭，邮箱验证码 6 位、有效期 10 分钟。数据库连接与[业务注册开关](#registration)仍待实测。
- **Cloudflare R2**　私人资产、目录素材和备份分别使用亚太区的三个 Standard 私有桶。均已关闭 `r2.dev`，未绑定公开域名。上传桶 CORS 仅允许 `https://app.darwindex.app` 发起带 `Content-Type` 的 PUT。用应用凭据签名 HEAD，私人资产桶返回 200，目录桶和备份桶各返回 403。尚未验证对象上传、恢复或清理。
- **Resend**　发信区为东京，`mail.darwindex.app` 的 4 条记录均已验证。业务 API 通过 SMTP 使用限域发送密钥，发件人为 `login@mail.darwindex.app`。双语投递、费用与玩家及管理员准入由 [#94](https://github.com/lovelybowen/DarwinDex/issues/94) 验证。

只维护 Local 和 Production。GitHub 的 `production-www` 与 `production` 是同一生产环境的两组发布权限。旧 develop 资源按[退役检查](#旧-develop-资源退役检查)另行处置，不导入游客样例。

## 2. 维护配置

在仓库的 Settings → Environments 中分别维护下表配置。GitHub 操作用 `gh`，例如 `gh secret set VERCEL_TOKEN --env production-www` 交互录入。不要将值写入仓库、Issue、命令参数或日志。主机名只填写小写域名，不带协议、路径或端口。

| GitHub Environment | 来源限制 | Variables | Secrets |
| --- | --- | --- | --- |
| `production-www` | 分支 `master` | `VERCEL_TEAM_ID`、`WWW_PROJECT_ID`、`WWW_HOST` | `VERCEL_TOKEN`、按需 `WWW_BYPASS` |
| `production` | 标签 `v*` | `VERCEL_TEAM_ID`、`API_PROJECT_ID`、`API_HOST`、`H5_PROJECT_ID`、`H5_HOST`、`ADMIN_PROJECT_ID`、`ADMIN_HOST`、`SUPABASE_PROJECT_REF`、`DB_POOLER` | `VERCEL_TOKEN`、`DB_PASSWORD`、按需 `API_BYPASS`、`H5_BYPASS`、`ADMIN_BYPASS` |

表中主机名、团队与项目引用、数据库项目和连接池主机均已配置。`DB_PASSWORD` 已写入 `production`，每次发布前核对连接和待执行的 SQL。

两个 GitHub 环境分别配置 `VERCEL_TOKEN`，使用同一个 `VERCEL_TEAM_ID`。团队令牌可能访问其他项目。官网作业只指定 `WWW_PROJECT_ID`，不注入数据库、邮件或存储凭据。

`DB_POOLER` 为 Session pooler 主机名，连接固定使用 5432 和 TLS。发布版本用 `v主.次.修订`，例如 `v1.0.0`。仓库规则限制 `v*` 标签的创建、更新和删除。只从已自查且通过必需检查的 master 提交创建，已发布版本不移签。

Vercel Production 已配置下列业务变量。轮换凭据时只更新对应项目，核对变量类型与作用域，再按发布流程重新构建并验证。临时管理令牌与运行凭据分开管理。

- **API**　`ADMIN_ORIGIN`、`ADMIN_MAIL_FROM`、`ADMIN_SMTP_URL`、`H5_ORIGIN`、`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`R2_BUCKET_URL`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`PLAYER_SMTP_URL`、`PLAYER_MAIL_FROM`。其中服务角色密钥、R2 密钥对和 SMTP 连接串均为敏感变量。核对数据库、存储及正式来源均指向同一环境。禁止启用受控家猫样例。
- **H5**　`NEXT_PUBLIC_API_URL`、`NEXT_PUBLIC_WEBSITE_URL` 为正式 HTTPS 来源。浏览器不得持有管理密钥。旧游客样例仅在本机运行。
- **官网与 Admin**　Admin 的 `NEXT_PUBLIC_API_URL` 指向 `https://api.darwindex.app`。官网静态内容不能依赖业务密钥。

<a id="first-deploy"></a>

## 3. 首次部署前后

1. **初始化发布目标。** 等对应应用就绪并获准后，再用无业务数据的占位部署初始化该通道的项目。核对绑定域名、根域跳转和可恢复的生产部署编号。[发布脚本](../../ci/production.py)要求已有生产目标。保留候选部署访问保护，正式域名不发送绕过凭据。按需配置各项目的[自动化绕过密钥](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)。
2. **验证数据库变更条件。** 业务发布前验证 Session pooler 的 TLS 连接和迁移历史，确认备份可恢复、迁移兼容旧版。官网发布不访问数据库。
3. **核对运行结果。** 首次部署后确认实际运行提交、API 和工作流、Supabase Cron、告警及回退路径。按[追踪表](darwindex-1.0-acceptance.md#production)分别提交真实邮件、真机、备份恢复和开放评审证据。真实模型调用另行授权。

<a id="registration"></a>

<a id="首次迁移时核对注册"></a>

### 首次应用数据库变更时核对注册

Supabase Auth 公开注册、业务注册与邮箱准入独立生效。[玩家建表脚本](../../supabase/migrations/20261216000300_players.sql)默认允许已准入邮箱创建玩家。仅当三个业务端都仍在使用已核验的回退标记时，迁移后执行[首次初始化](../../ci/first-release.sql)。遇到旧游客数据则中止。空库关闭旧游客受理和玩家注册。应用回退后重试可以重复执行。

每次应用业务数据库变更后，在构建候选前用[独立查询](../../ci/check-internal.sql)回读注册关闭和旧入口停写。记录缺失或开关不符即停止发布。数据库不随应用回退。未来开放注册前，需同步调整这项检查。公开登录页仍可能产生验证码邮件，请监控投递量和费用。

由 [#94](https://github.com/lovelybowen/DarwinDex/issues/94) 验证新玩家不能注册、已有账号可以登录、管理员独立准入。正式开放由 Sam 另行决定。

## 4. 分别启用

在对应通道的应用、权限和首次部署条件齐备后，按需分别在仓库 Variables 开启。开关只控制新运行，不会主动部署或停止已经运行的任务。

| 通道 | 开启命令 | 触发与预期 |
| --- | --- | --- |
| [官网](../../.github/workflows/website.yml) | `gh variable set WWW_RELEASE_ENABLED --body true` | 下一次 master 更新时对比线上提交。首次接管占位部署会构建，此后忽略其他应用、文档、测试、迁移、CI 文件及 `tools/storybook/` 下的开发文件。官网、共享包、锁文件或未知输入变化会构建。Tag、Release 不触发 |
| [业务应用](../../.github/workflows/release.yml) | `gh variable set BUSINESS_RELEASE_ENABLED --body true` | 用 `gh release create` 指定已合入 master 的提交和新正式版本，发布前检查版本说明及备份。仅[正式 Release 发布事件](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#release)触发。普通合入、仅推标签、草稿、预发布不部署 |

[发布前核验](../../ci/release_check.py)用目标 SHA 查唯一已合入 master 的 PR，核对其头提交、来源和 verification、pr-metadata 两项成功记录。[原生堆叠](pr-verification.md#原生堆叠的检查范围和发布来源)还须核对从底层到目标提交的每一层、连续 Squash 和文件树。无法确认来源、检查失败或记录缺失时停止。业务正式 Release 还须通过最近一次已完成的 master 夜间 regression 检查。预检和生产迁移前各查一次，单独重跑发布作业也会复核。这是主干健康条件，发布提交自身的依据仍是对应 PR。尚无记录或核心失败时，先修复并执行 `gh workflow run nightly.yml --ref master`，确认核心成功后再重试。仅 browsers 失败由故障单跟踪。历史工作流缺少新检查时，选择有完整证据的新版本，不移动旧标签。

<a id="website-inputs"></a>

官网按已探测的线上提交与目标提交之间的累计差异决定是否构建。除表中列出的范围外，还忽略根目录 `playwright.config.ts`。若之前有尚未上线的官网、共享包或锁文件变更，即使最后一次提交只改说明，也会构建。首次发布始终构建。见[官网构建判定 #246](https://github.com/lovelybowen/DarwinDex/issues/246)。

业务先发布，确认正式玩家域名可用后再接入官网。每次只发一个版本，等本次运行结束后再发布下一版。按[发布脚本](../../ci/production.py)核对以下结果。

1. 事件提交与标签一致，属于 master 第一父链。受保护的生产作业再次核对 Release、标签、既有部署记录、应用和项目归属。已成功的同一发布跳过，拒绝降级和同版本换提交。
2. 业务应用先以锁定的 Supabase CLI 预检并应用待执行迁移，保留迁移记录。只做兼容迁移。官网不执行此步骤。
3. 从指定提交取构建输入，写入各端 `/revision.json`，通过 [Vercel 分阶段部署](https://vercel.com/docs/cli/deploy#skip-domain)构建候选。核对元数据、版本及只读探测，依次切换 API、玩家 H5 和 Admin。已运行同一版本的端保留并复核。
4. 核对 Actions 摘要中的新旧部署编号、各端实际 SHA 和版本。玩家与管理端分别携带正式来源查询自己的未登录会话，须返回 401、`unauthorized` 和允许凭据的跨域响应头。互换来源须返回 403 与 `forbidden`。前端根路径须返回 200，官网还检查 H5 链接和根域 308 跳转。真实工作流调度、目录与契约版本、首卡和单端回退另按 #89 留证。首次开放前保持注册关闭，开放由 Sam 另行决定。

### 首发后的人工验收

- 从手机打开正式玩家端，使用已获准的既有玩家和受控邮箱完成验证码登录，刷新后确认会话、相机取景和拒绝权限的降级提示，再退出并复查会话失效。验证未准入邮箱不能创建玩家。注册关闭时，只有邮箱准入记录仍无法创建新玩家。
- 在独立浏览器用已预授权的管理员完成登录，核对玩家身份无法访问后台，撤权后刷新确认会话失效。官网启用后从根域进入官网，再点入口进入同一玩家域名。
- 在 #122 分项记录设备、版本、预期与实得、脱敏投递及回退证据。禁止记录验证码、邮箱、会话或绕过凭据。未实际执行的项保持待验。

## 5. 失败处理

- 任一通道可将对应仓库开关设回 `false` 以阻止后续发布。开关关闭不会撤销已经切换的版本。
- 候选未通过时不切换流量。已开始切换时按相反顺序尝试恢复本次改动过且仍指向本次候选的端。域名被外部改动、切换结果未知、任务中断或回退失败时，逐端检查生产域名、部署编号和运行提交。必要时在 Vercel 恢复先前兼容的生产部署，再核实运行结果。
- 数据库不自动回滚。检查迁移历史、未完成任务和费用后再决定修复。发布失败可在核对标签、运行版本及迁移状态后重跑原任务。已成功版本的修复使用新版本，不反复发布旧标签。

## 旧 develop 资源退役检查

旧分支已删除，部署工作流已停用。云资源仍需逐项核实，保留脱敏处置记录。

1. 清点旧 Vercel 项目、别名、写入口、自动任务和在途操作。停止受理后按原编号处理待办。
2. 按[开发样例清点步骤](local-development.md#清点早期开发资源并验证停写)核对旧 Supabase 身份、回执、私有 R2 对象和备份恢复结果。归属不明、非样例数据或未知费用单独处理。生产不导入游客样例。
3. 核对 GitHub 的 develop 环境、部署策略、Vercel Preview 配置和服务授权。确认无其他使用方和恢复依赖后，才撤销专用凭据、移除旧别名和资源。最后核实旧地址不可访问。
