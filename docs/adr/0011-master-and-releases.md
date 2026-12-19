# 单主干开发，官网与业务应用分开发布

[ADR 0019](0019-parallel-review.md) 更新普通单 PR 的验证和评审时机、测试取舍与迁移顺序。

**后续决定**　[ADR 0017](0017-small-pull-requests.md) 在 CI-06 #210 验收通过后调整同一 Issue 的 PR 数量及分支选择。

**补充**　[ADR 0015](0015-nightly-verification.md) 细化推送前本地验证范围、主干夜间检查和发布前置条件。

**补充**　[工程检查 #127](https://github.com/lovelybowen/DarwinDex/issues/127) 将验收信息预检从代码验证中分开。合入须同时通过 [verification 和 pr-metadata](../engineering/pr-verification.md#合入前的两项检查)，合入后复核两项结果。

**更新**　[ADR 0012](0012-agent-auto-merge.md) 替代下文对项目代理 PR 逐张确认的要求，[ADR 0014](0014-shared-vercel-team.md) 取消首次部署时官网等待隔离授权的条件。其他交付和发布约定继续有效。

**2026-12-16 · 已确认**　长期维护两套云服务会重复配置身份、存储、凭据和调度。官网需要随时更新内容，玩家端和后台则共用 API 与数据结构，需要明确哪次变更进入生产。具体实施和验收见[技术方案第 8 节](../engineering/darwindex-1.0-architecture.md#ops)与 [#89](https://github.com/lovelybowen/DarwinDex/issues/89)。

## 决定

- 只保留 `master` 一个长期分支。一张 Issue 对应一次开发会话、一个短期分支和一个 PR。从最新 `origin/master` 开始，本地验证、评审后推送并开 PR。保持分支最新且通过 `verification`，经维护者确认后仅用 Squash Merge。合并后自动删除远程工作分支。
- 只维护 Local 与 Production。CI 使用临时隔离资源。生产资源独立新建，旧开发资源在完成清点、备份和异常处置后下线。未核实的资产与调用保留证据，游客样例不导入生产。
- 官网随 `master` 上影响官网或其依赖的变化自动发布。官网须兼容当前线上版本，不能提前开放未上线的功能入口。
- 玩家 H5、Admin、API、后台任务和数据库迁移共用正式版本。唯一发布入口是正式 GitHub Release。各应用保留独立构建、版本核对和兼容回退能力。合入主干与发布业务应用分开操作。

## 第五阶段实施记录（2026-12-17 UTC）

按[生产配置记录](../engineering/production.md#resources)，正式主域名为 `darwindex.app`，API 与 Supabase 均配置在东京，生产库与旧开发库相互独立。Cloudflare 管理 DNS 与 R2 私有桶，Resend 负责验证码邮件。两组 GitHub 发布权限共用一个生产环境。

四个 Vercel 项目已绑定域名。维护者决定在应用就绪前保留 404，暂不初始化占位部署，官网和业务发布开关均保持关闭。启用前仍须按[首次部署步骤](../engineering/production.md#first-deploy)建立可恢复目标。配置证据见 [#113](https://github.com/lovelybowen/DarwinDex/issues/113)，真实升级与回退继续由 #89 验收。

## 首次部署更新（2026-12-17 UTC）

[维护者决定 #122](https://github.com/lovelybowen/DarwinDex/issues/122)结束应用就绪前的暂缓。业务三端先行，官网等待隔离授权。允许正式域名直接访问，不做宣传，取消网络白名单。保留候选部署保护、关闭公开注册、限制账号准入，正式开放注册另行决定。[发布说明](../engineering/production.md)记录初始化和检查。

## 影响

取消固定云端测试站后，Local 和 CI 承担集成与迁移验证。真实邮件、域名、真机和调度需要在 Production 受控验证。首次开放前限制账号准入并关闭公开注册，正式开放由 Sam 另行决定。恢复演练使用临时隔离副本。新增真实模型调用仍需单独授权。

本决定替代 [ADR 0010](0010-environment-recovery.md) 的两套云环境安排。Production 的 Supabase Cron 只触发生产 API，Local 手动或模拟触发。继续执行原有备份、撤权重放、费用核对与恢复顺序。
