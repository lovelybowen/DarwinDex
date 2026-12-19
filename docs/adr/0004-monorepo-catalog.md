# 同仓维护应用，独立发布物种目录

**2026-12-12 · 已确认。** [ADR 0005](0005-application-boundaries-and-recovery.md) 增加官网部署，[ADR 0009](0009-catalog-publication.md) 将目录内容从 Git 迁至后台和数据库。[ADR 0016](0016-codebase-architecture.md) 确定共享设计与控件的归属。

官网、H5、Admin 和 API 在同一仓库分别构建、配置、发布与回滚。共用一套契约与迁移历史，便于在同一 PR 核对兼容性。代价是各端需要独立配置，并处理跨域访问与新旧客户端兼容。

H5 和 Admin 使用 Next.js。独立 API 使用 Node.js、Hono、Zod 和 OpenAPI，统一执行业务规则和管理员授权，按玩家和管理用途生成客户端。后续客户端可沿用同一契约。

物种目录整版发布，修改资料无需重新部署应用。各环境独立记录目录版本，发布失败保留旧版，回滚保留既有收藏与撤回状态。应用与共享包的归属见[代码架构](../engineering/codebase-architecture.md#归属与依赖)。
