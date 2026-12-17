# Production 接入与发布

[ADR 0011](../adr/0011-master-and-releases.md) · [技术方案](darwindex-1.0-architecture.md#ops) · [发布流程 #111](https://github.com/lovelybowen/DarwinDex/issues/111) · [实际升级与回退 #89](https://github.com/lovelybowen/DarwinDex/issues/89)

**接入状态**　第四阶段交付时两个仓库开关均为 `false`。生产账号、正式域名和应用配置尚未接入。仓库已有 API 和玩家 H5，官网和 Admin 尚待实现。工作流跳过、模拟测试通过或 Release 发布成功均不能证明应用已上线。

## 1. 准备资源

只维护 Local 和 Production。GitHub 的 `production-www` 与 `production` 是同一生产环境的两组发布权限。不要复用旧 develop 的项目、凭据或测试数据。按[旧环境清单](develop-preview.md)另行处置。

| 资源 | 接入前核对 |
| --- | --- |
| 域名与 DNS | 确定正式主域，根域跳转 www，分别绑定 www、app、admin、api，验证 HTTPS。官网跳转与分享目标应兼容当前线上应用 |
| Vercel | 四个独立生产项目，不连接 Git 自动发布。项目根分别为 `apps/www`、`apps/h5`、`apps/admin`、`apps/api`，前三个用 Next.js，API 用 Nitro。启用根目录外源码、Node.js 22、根目录锁文件安装和各工作区的 build 脚本 |
| Supabase | 独立正式项目，核对项目引用、Session pooler、迁移历史和备份恢复方式。按产品规则限制注册，停用匿名登录。不要将本地 Auth、测试身份、旧游客授权或样例写入生产 |
| R2 与恢复 | 个人资产、目录素材与备份分桶，核对最小权限、上传来源、私有读取、备份和撤权重放。迁移前另做备份 |
| 邮件、调度及监控 | 核准发件域和 SMTP，验证跨域会话。配置同环境的 Supabase Cron 与 API，核对工作流、积压、失败和费用告警。真实模型调用须单独授权 |

Vercel 各项目先用无业务数据的占位部署初始化 Production 并绑定目标域名。关闭自动分配生产域名，确认无其他工具会自动切换流量。发布脚本须能从域名查到该项目已有的可恢复生产部署。首发前保留访问限制。受保护的候选地址和正式域名使用各项目自己的[自动化绕过密钥](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)，不要为通过探测而公开服务。

## 2. 填写配置

仓库 Settings 中在 Environments 分别配置下表。GitHub 操作用 `gh`，例如 `gh secret set VERCEL_TOKEN --env production-www` 交互录入。不要将值写入仓库、Issue、命令参数或日志。主机名只填写小写域名，不带协议、路径或端口。

| GitHub Environment | 来源限制 | Variables | Secrets |
| --- | --- | --- | --- |
| `production-www` | 分支 `master` | `VERCEL_TEAM_ID`、`WWW_PROJECT_ID`、`WWW_HOST` | `VERCEL_TOKEN`、按需 `WWW_BYPASS` |
| `production` | 标签 `v*` | `VERCEL_TEAM_ID`、`API_PROJECT_ID`、`API_HOST`、`H5_PROJECT_ID`、`H5_HOST`、`ADMIN_PROJECT_ID`、`ADMIN_HOST`、`SUPABASE_PROJECT_REF`、`DB_POOLER` | `VERCEL_TOKEN`、`DB_PASSWORD`、按需 `API_BYPASS`、`H5_BYPASS`、`ADMIN_BYPASS` |

两组 `VERCEL_TOKEN` 需分开发放，在服务端核实权限边界。若团队令牌能访问其他项目，使用独立团队或等效权限隔离。官网不授予数据库、业务项目或存储权限。`DB_POOLER` 为 Session pooler 主机名，连接固定使用 5432 和 TLS。发布版本用 `v主.次.修订`，例如 `v1.0.0`。仓库规则限制 `v*` 标签的创建、更新和删除。只从已评审的 master 提交创建，已发布版本不移签。

在 Vercel 的 Production 配置应用自身的环境，修改后需重新构建。当前代码已读取以下配置，后续应用和模型接入时逐项补齐。

- **API**　`H5_ORIGIN`、`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`R2_BUCKET_URL`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`PLAYER_SMTP_URL`、`PLAYER_MAIL_FROM`。核对数据库、存储及正式来源均指向同一环境。禁止启用受控家猫样例。
- **H5**　`NEXT_PUBLIC_API_URL`、`NEXT_PUBLIC_WEBSITE_URL` 为正式 HTTPS 来源。浏览器不得持有管理密钥。旧游客样例仅在本机运行。
- **官网与 Admin**　对应工作区实现后，按实际代码确认入口、API 来源、访问保护与构建输入。官网静态内容不能依赖业务密钥。

## 3. 分别启用

先合入生产流程和对应应用代码，完成上表与真实资源核对后，按需分别在仓库 Variables 开启。开关只控制新运行，不会主动部署或停止已经运行的任务。

| 通道 | 开启命令 | 触发与预期 |
| --- | --- | --- |
| [官网](../../.github/workflows/website.yml) | `gh variable set WWW_RELEASE_ENABLED --body true` | 下一次 master 更新时对比线上提交。首次接管占位部署会构建，此后忽略其他应用、文档、测试、迁移和 CI 文件。官网、共享包、锁文件或未知输入变化会构建。Tag、Release 不触发 |
| [业务应用](../../.github/workflows/release.yml) | `gh variable set BUSINESS_RELEASE_ENABLED --body true` | 用 `gh release create` 指定已合入 master 的提交和新正式版本，发布前检查版本说明及备份。仅[正式 Release 发布事件](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#release)触发。普通合入、仅推标签、草稿、预发布不部署 |

业务通道须等待三个工作区齐备。每次只发一个版本，等本次运行结束后再发布下一版。按[发布脚本](../../ci/production.py)核对以下结果。

1. 事件提交与标签一致，属于 master 第一父链。受保护的生产作业再次核对 Release、标签、既有部署记录、应用和项目归属。已成功的同一发布跳过，拒绝降级和同版本换提交。
2. 业务应用先以锁定的 Supabase CLI 预检并应用待执行迁移，保留迁移记录。只做兼容迁移。官网不执行此步骤。
3. 从指定提交取构建输入，写入各端 `/revision.json`，通过 [Vercel 分阶段部署](https://vercel.com/docs/cli/deploy#skip-domain)构建候选。核对元数据、版本及只读探测，依次切换 API、玩家 H5 和 Admin。已运行同一版本的端保留并复核。
4. 核对 Actions 摘要中的新旧部署编号、各端实际 SHA 和版本。API 未登录会话应返回 401 与 `unauthorized`，前端根路径应返回 200。真实工作流调度、目录与契约版本、首卡和单端回退另按 #89 留证。首次开放前保持注册关闭，开放由 Sam 另行决定。

## 4. 失败处理

- 任一通道可将对应仓库开关设回 `false` 以阻止后续发布。开关关闭不会撤销已经切换的版本。
- 候选未通过时不切换流量。已开始切换时按相反顺序尝试恢复本次改动过且仍指向本次候选的端。域名被外部改动、切换结果未知、任务中断或回退失败时，逐端检查生产域名、部署编号和运行提交。必要时在 Vercel 恢复先前兼容的生产部署，再核实运行结果。
- 数据库不自动回滚。检查迁移历史、未完成任务和费用后再决定修复。发布失败可在核对标签、运行版本及迁移状态后重跑原任务。已成功版本的修复使用新版本，不反复发布旧标签。
