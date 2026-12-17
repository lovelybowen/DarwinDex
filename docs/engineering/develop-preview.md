# 旧 develop 测试环境 · 游客样例

> 本文保留旧工作流与资源清点依据。按 [ADR 0011](../adr/0011-master-and-releases.md) 停用这条交付路径。以下均为历史操作，不再创建 develop 分支、发布预览或分配测试资格。旧云资源待清点后另行下线。

[H5 固定地址](https://darwindex-h5-develop-runtars.vercel.app) · [H5 运行版本](https://darwindex-h5-develop-runtars.vercel.app/revision.json) · [API 运行版本](https://darwindex-api-develop-runtars.vercel.app/revision.json) · [发布记录](https://github.com/lovelybowen/DarwinDex/actions/workflows/develop.yml)

## 当前范围

邮箱登录版本部署后，首页为玩家登录。游客冒烟使用独立的 `/guest`，只在本地或设置了测试标记的构建中可用。该冒烟不验证玩家准入、发信或会话。实际邮件与双端准入由 [#94](https://github.com/lovelybowen/DarwinDex/issues/94) 验证，需另核对 SMTP 配置和跨域会话条件。

[develop 工作流](../../.github/workflows/develop.yml)只发布 API 和 H5 的测试预览。两个 Vercel 项目共用开发专用 Supabase 和私有 R2 桶。测试者使用独立的匿名身份，自动冒烟另建临时身份。识别和绘图使用[受控适配器](../../packages/ai/controlled.ts)，不同照片也会返回预设家猫。只使用合成或获准的测试照片。

官网、管理后台和正式环境的自动发布属于 [1.0 部署目标](darwindex-1.0-architecture.md#ops)。[四应用升级与回退](https://github.com/lovelybowen/DarwinDex/issues/89)、[真实模型](https://github.com/lovelybowen/DarwinDex/issues/96)和[双人真机](https://github.com/lovelybowen/DarwinDex/issues/99)分别验收。

## 合入后如何核对

1. 每次推送到 develop 都会触发工作流。同一环境串行执行，先核对分支提交并[应用待执行迁移](../../ci/develop-migrate.sh)，再判断哪些应用需要重新部署。
2. [发布脚本](../../ci/develop.py)分别比较 API、H5 的实际运行提交与目标提交。单独改 `poc/`、`docs/` 或根目录 README、AGENTS、GLOSSARY 通常不用重建。`DESIGN.md` 属于共享输入，即使只改正文，也会触发两端构建。
3. 对照运行日志中的 `Affected projects` 和两端的 `revision.json`。受影响的应用先构建候选版本，再按 API、H5 顺序切换固定地址。未重建的一端应保持原提交。列表为空时仍核对两个地址，跳过[家猫冒烟](../../ci/develop-smoke.mjs)。
4. 记录运行链接、迁移结果、两端实测提交和冒烟结果。切换或冒烟失败时，脚本尝试按相反顺序恢复已切换的地址。逐端复核回退结果，数据库不自动回滚。

## 准备资源

| 位置 | 要准备的内容 | 如何核对 |
| --- | --- | --- |
| Supabase 测试项目 | 独立 PostgreSQL、匿名登录、按序应用仓库迁移，导入[家猫测试资料](../../tests/cat.json) | 首次确认提交才按需创建游客。服务端核对身份，普通游客无法写入资格 |
| R2 私有测试桶 | 放置已审[家猫样图](../../tests/fixtures/01D.png)于 `fixtures/01D.png`。S3 读写凭据仅限该桶 | 只允许指定 H5 来源按签名 PUT 上传 JPEG，直接匿名读取原照或插画失败 |
| API 的 Preview 配置 | `H5_ORIGIN`、`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`R2_BUCKET_URL`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`CONTROLLED_SPECIES=Felis catus` | H5 来源精确匹配固定地址。工作流能读私有样图，环境里没有正式凭据 |
| H5 的 Preview 配置 | `NEXT_PUBLIC_API_URL`、`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY` | 构建时指向同一测试环境。浏览器端没有管理密钥、数据库连接串和存储凭据 |
| GitHub Actions | develop 独立部署环境，限制发布来源。部署和迁移凭据只给对应发布步骤 | PR 检查、分支预览和外部贡献者代码均不能取得固定测试环境的发布权限 |

两个项目专供 develop，不关联 Git 仓库，不给普通分支共享。仅这两个项目关闭 Vercel 登录拦截，允许浏览首页，应用仍验证身份和资格。项目根目录分别设为 `apps/api` 和 `apps/h5`，框架分别用 Nitro 和 Next.js，Node.js 22，构建命令为 `npm run build`。启用根目录以外的源码，安装时运行 `cd ../.. && npm ci --no-audit --no-fund`。H5 的 Preview 另设 `NEXT_PUBLIC_DEVELOP_TESTERS=1`，显示测试说明与未授权时的本机编号。新 Vercel 项目的首次部署可能自动进入 Production，建项时已取消首次构建，确认无正式别名切换。发布脚本拒绝直接向未初始化的项目发送业务源码。

GitHub 的 develop 环境变量包括 `VERCEL_TEAM_ID`、`VERCEL_API_PROJECT_ID`、`VERCEL_H5_PROJECT_ID`、`API_HOST`、`H5_HOST`、`SUPABASE_PROJECT_REF` 和 `DB_POOLER`。主机名均不含协议及端口。环境密钥包括 `VERCEL_TOKEN`、`DB_PASSWORD`、`SUPABASE_SERVICE_ROLE_KEY`、`R2_BUCKET_URL`、`R2_ACCESS_KEY_ID` 和 `R2_SECRET_ACCESS_KEY`。运行时的密钥放在测试项目 Preview。替换密钥时同步核对两边，再重新构建受影响项目。R2 仅对固定 H5 来源允许带 Content-Type 的 PUT。

不要直接运行[本地测试夹具](../../tests/fixtures.ts)操作云资源，保留其本机地址保护。

## 指定测试者上机

收到指定测试者私下提供的本机编号后，管理员在仓库根目录使用已配置开发项目的安全终端执行以下命令。先通过密钥管理器注入测试项目的 `SUPABASE_PROJECT_REF` 和 `SUPABASE_SERVICE_ROLE_KEY`。只输入界面显示的 UUID，不收集浏览器会话或访问令牌。

```bash
read -r -p '本机测试编号 ' guest_id
DEPLOY_ENV=develop node ci/develop-guest.mjs "$SUPABASE_PROJECT_REF" "$guest_id"
unset guest_id
```

[授权脚本](../../ci/develop-guest.mjs)只给指定项目内已有的匿名身份添加资格。重复执行不增加名额。测试设备首次使用时应先走以下未授权路径。自动冒烟的授权仅对本次新建的测试身份生效。

- **指定测试者**　在固定地址打开 [H5 游客样例](https://darwindex-h5-develop-runtars.vercel.app/guest)，选取测试照片并首次确认。此时才创建匿名身份。未授权时应提示需要邀请资格。经私下核对该设备对应的测试身份后，由受控脚本定向授权，回到同一浏览器重试。不能按注册时间猜测身份。换设备或清除存储后重新核对。
- **自动冒烟**　独立身份提交合成 JPEG，核对上传许可、学名、自动开卡、刷新后日志条目及数据库中唯一的观察和卡片。另一身份读取该观察或插画均返回 404。回执编号、接收时间和原照访问隔离需单独核验。新身份未授权时不能提交。仅清理本次自动化创建的资源。
- **留证**　记录两端运行提交、操作、预期与实得、结果和时间。公开记录中不放测试者身份、原照、令牌、签名地址或私有稿件。注明模型为受控样例，真机结果与自动化结果分列。
