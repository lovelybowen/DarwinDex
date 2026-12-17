# 官网与业务应用共用 Vercel 团队

**2026-12-17 · 已确认**　[首次部署 #122](https://github.com/lovelybowen/DarwinDex/issues/122)中，四个项目已经建在同一团队。维护者决定沿用现有团队发布官网，取消 [ADR 0011](0011-master-and-releases.md) 首次部署更新中等待隔离授权的条件。变更记录见 [#124](https://github.com/lovelybowen/DarwinDex/issues/124)。

## 发布范围

- 官网使用独立的 `apps/www` 项目。GitHub 的 `production-www` 环境只允许 `master`。官网或共享构建输入变化时发布，工作流不注入业务运行凭据或数据库密码，不执行迁移。
- API、H5 和 Admin 仍由 `production` 环境按正式 GitHub Release 发布。标签限制、版本检查、迁移和逐端回退规则不变。

## 权限与代价

GitHub 环境分别控制作业能取得哪些凭据。Vercel 团队令牌可能操作同一团队内的其他项目，即使官网工作流只指定官网项目。维护者接受这一范围。评审官网发布流程变更时需核对部署目标及令牌使用位置。轮换与发布检查见[生产配置](../engineering/production.md)。

官网公开访问不改变玩家注册和管理员准入规则。真实邮件、账号和真机验收单独记录。
