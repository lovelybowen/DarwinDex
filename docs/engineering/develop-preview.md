# develop 固定测试环境首发与验收

**首次手动发布已验证。** [H5 固定地址](https://darwindex-h5-develop-runtars.vercel.app) · [H5 运行版本](https://darwindex-h5-develop-runtars.vercel.app/revision.json) · [API 运行版本](https://darwindex-api-develop-runtars.vercel.app/revision.json)。两端首次运行 `e2eb6cb`。云端用合成 JPEG 验证了无资格拒绝、定向授权、R2 上传、家猫首卡、刷新找回和跨游客隔离。复核观察、待办、卡片和测试资格已清理。模型结果为预置样例。首次合入触发的自动发布需单独看 [Actions 运行记录](https://github.com/lovelybowen/DarwinDex/actions)。

[PR 检查](../../.github/workflows/verification.yml)仅接本地依赖。[发布工作流](../../.github/workflows/develop.yml)仅在 develop 收到推送后运行，通过 GitHub 的同名环境提供发布权限。管理员在仓库设置中将此环境限制为 develop 分支，创建环境后需单独配置该策略。

## 首发范围

沿用[环境决策](mvp-review-decisions.md#第十二轮评审记录--环境隔离与发布2026-12-12)和[部署边界](../adr/0004-monorepo-catalog.md)。在开发环境先完成 H5、API 两个 Vercel 项目，分别保留平台提供的固定地址。API 携带 Vercel Workflows。只连接开发专用 Supabase 和私有 Cloudflare R2。测试者使用独立身份，自动冒烟另用专门身份。禁止开放自助授予资格。

识别和绘图继续使用[受控适配器](../../packages/ai/controlled.ts)。输入不同动物也会得到预置的家猫结果，使用合成或获准的测试照片。第一轮不接付费识别、生图和真实邮件。受控适配器禁止在 Production 使用，勿将 develop 设置为生产分支来获取固定地址。

保留 [#27](https://github.com/lovelybowen/DarwinDex/issues/27) 的三端隔离、升级及独立回滚验收。Admin 在应用就绪后接入。普通 PR 预览、master 正式发布、[真实模型验证](https://github.com/lovelybowen/DarwinDex/issues/28)及[真机双人验收](https://github.com/lovelybowen/DarwinDex/issues/31)分别留证。

## 准备资源

| 位置 | 要准备的内容 | 如何核对 |
| --- | --- | --- |
| Supabase 测试项目 | 独立 PostgreSQL、匿名登录、按序应用仓库迁移，导入[家猫测试资料](../../tests/cat.json) | 首次确认提交才按需创建游客。服务端核对身份，普通游客无法写入资格 |
| R2 私有测试桶 | 放置已审[家猫样图](../../poc/card-detail/art/01D.png)于 `fixtures/01D.png`。S3 读写凭据仅限该桶 | 只允许指定 H5 来源按签名 PUT 上传 JPEG，直接匿名读取原照或插画失败 |
| API 的 Preview 配置 | `H5_ORIGIN`、`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`R2_BUCKET_URL`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`CONTROLLED_SPECIES=Felis catus` | H5 来源精确匹配固定地址。工作流能读私有样图，环境里没有正式凭据 |
| H5 的 Preview 配置 | `NEXT_PUBLIC_API_URL`、`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY` | 构建时指向同一测试环境。浏览器端没有管理密钥、数据库连接串和存储凭据 |
| GitHub Actions | develop 独立部署环境，限制发布来源。部署和迁移凭据只给对应发布步骤 | PR 检查、分支预览和外部贡献者代码均不能取得固定测试环境的发布权限 |

两个项目专供 develop，不关联 Git 仓库，不给普通分支共享。仅这两个项目关闭 Vercel 登录拦截，允许浏览首页，应用仍验证身份和资格。项目根目录分别设为 `apps/api` 和 `apps/h5`，框架分别用 Nitro 和 Next.js，Node.js 22，构建命令为 `npm run build`。启用根目录以外的源码，安装时运行 `cd ../.. && npm ci --no-audit --no-fund`。H5 的 Preview 另设 `NEXT_PUBLIC_DEVELOP_TESTERS=1`，显示测试说明与未授权时的本机编号。新 Vercel 项目的首次部署可能自动进入 Production，建项时已取消首次构建，确认无正式别名切换。发布脚本拒绝直接向未初始化的项目发送业务源码。

GitHub 的 develop 环境变量包括 `VERCEL_TEAM_ID`、`VERCEL_API_PROJECT_ID`、`VERCEL_H5_PROJECT_ID`、`API_HOST`、`H5_HOST`、`SUPABASE_PROJECT_REF` 和 `DB_POOLER`。主机名均不含协议及端口。环境密钥包括 `VERCEL_TOKEN`、`DB_PASSWORD`、`SUPABASE_SERVICE_ROLE_KEY`、`R2_BUCKET_URL`、`R2_ACCESS_KEY_ID` 和 `R2_SECRET_ACCESS_KEY`。运行时的密钥放在测试项目 Preview。替换密钥时同步核对两边，再重新构建受影响项目。R2 仅对固定 H5 来源允许带 Content-Type 的 PUT。

不要直接运行[本地测试夹具](../../tests/fixtures.ts)操作云资源，保留其本机地址保护。

## 合入后自动发布的验收条件

1. 合入 develop 后以实际合入提交启动发布。按完整差异判断受影响项目，共享包覆盖所有使用端。仅文档变更记录无需部署。构建与发布不得由两条独立流程抢先更新同一固定地址。
2. 同一环境串行发布。先确认目标提交、资源归属、已有版本及迁移历史。兼容迁移每个环境只执行一次，失败时停止切换。应用构建失败保留原版本。
3. 先核验能服务现有客户端的 API 和工作流，再切换依赖新接口的 H5。切换前再次检查是否已有更新版本。仅变更一端时保留另一端原版本。
4. 从固定地址读取两端实际运行版本，分别核对预期提交。记录部署标识、迁移版本、固定访问入口及冒烟结果。验证失败时标明失败阶段并恢复受影响端的兼容版本，复核恢复后的实际版本。禁止自动清库或反向执行破坏性迁移。
5. 从首次部署起保留验收记录。再用一笔合入验证自动触发和地址不变。涉及页面的 Issue 按 [Stitch 索引](../product/stitch-index.md)核对已审中英文稿。仅后端变更用相应接口和工作流证据验收。

## 指定测试者上机

收到指定测试者私下提供的本机编号后，管理员在仓库根目录使用已配置开发项目的安全终端执行以下命令。先通过密钥管理器注入测试项目的 `SUPABASE_PROJECT_REF` 和 `SUPABASE_SERVICE_ROLE_KEY`。只输入界面显示的 UUID，不收集浏览器会话或访问令牌。

```bash
read -r -p '本机测试编号 ' guest_id
DEPLOY_ENV=develop node ci/develop-guest.mjs "$SUPABASE_PROJECT_REF" "$guest_id"
unset guest_id
```

[授权脚本](../../ci/develop-guest.mjs)只给指定项目内已有的匿名身份添加资格。重复执行不增加名额。测试设备首次使用时应先走以下未授权路径。自动冒烟的授权仅对本次新建的测试身份生效。

- **指定测试者**　在固定地址打开 H5，选取测试照片并首次确认。此时才创建匿名身份。未授权时应提示需要邀请资格。经私下核对该设备对应的测试身份后，由受控脚本定向授权，回到同一浏览器重试。不能按注册时间猜测身份。换设备或清除存储后重新核对。
- **自动冒烟**　独立身份提交合成 JPEG，核对接收回执、学名、自动开卡、刷新后私有日志与同笔仅一张卡。另一身份不可读该观察、原照或插画。新身份未授权时不能提交。仅清理本次自动化创建的资源。
- **留证**　记录两端运行提交、操作、预期与实得、结果和时间。公开记录中不放测试者身份、原照、令牌、签名地址或私有稿件。注明模型为受控样例，真机结果与自动化结果分列。
