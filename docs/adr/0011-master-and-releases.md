# 单主干开发，官网与业务应用分开发布

**后续决定**　[ADR 0020](0020-developer-self-check.md) 以开发者自查取代独立评审，交付步骤以[现行指南](../engineering/pr-verification.md#开发者自查)为准。

分支与 PR 拆分见 [ADR 0017](0017-small-pull-requests.md)，评审时机见 [ADR 0019](0019-parallel-review.md)。[ADR 0014](0014-shared-vercel-team.md) 确认官网和业务共用 Vercel 团队，取消官网等待隔离授权的条件。

**2026-12-16 · 已确认**　长期维护两套云服务会重复配置身份、存储、凭据和调度。官网需要随时更新内容，玩家端和后台则共用 API 与数据结构，需要明确哪次变更进入生产。具体实施和验收见[技术方案第 8 节](../engineering/darwindex-1.0-architecture.md#ops)与 [#89](https://github.com/lovelybowen/DarwinDex/issues/89)。

## 决定

- 只保留 `master` 一个长期分支。按[合入前的两项检查](../engineering/pr-verification.md#合入前的两项检查)核对最新提交。项目代理按 [ADR 0012](0012-agent-auto-merge.md) 启用自动合并，每个 PR 只保留一个 Squash 提交。合并后自动删除远程工作分支。
- 只维护 Local 与 Production。CI 使用临时隔离资源。生产资源独立新建，旧开发资源在完成清点、备份和异常处置后下线。未核实的资产与调用保留证据，游客样例不导入生产。
- 官网随 `master` 上影响官网或其依赖的变化自动发布。官网须兼容当前线上版本，不能提前开放未上线的功能入口。
- 玩家 H5、Admin、API、后台任务和数据库迁移共用正式版本。唯一发布入口是正式 GitHub Release。各应用保留独立构建、版本核对和兼容回退能力。合入主干与发布业务应用分开操作。

## 首次部署更新（2026-12-17 UTC）

[首次部署 #122](https://github.com/lovelybowen/DarwinDex/issues/122)结束应用就绪前的暂缓。业务三端先行，正式域名允许直接访问，不做宣传。资源、注册限制、候选部署保护与回退目标见[生产指南](../engineering/production.md#first-deploy)。

## 影响

取消固定云端测试站后，Local 和 CI 承担集成与迁移验证。发布前置检查见 [ADR 0015](0015-nightly-verification.md)。真实邮件、域名、真机和调度需要在 Production 受控验证。首次开放前限制账号准入并关闭公开注册，正式开放由 Sam 另行决定。恢复演练使用临时隔离副本。新增真实模型调用仍需单独授权。

本决定替代 [ADR 0010](0010-environment-recovery.md) 的两套云环境安排。Production 的 Supabase Cron 只触发生产 API，Local 手动或模拟触发。继续执行原有备份、撤权重放、费用核对与恢复顺序。
