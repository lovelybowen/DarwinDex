# 一个仓库，H5、Admin、API 各自部署，物种目录独立发布

> 共享设计与 UI 的归属见 [ADR 0016](0016-codebase-architecture.md)。

> 2026-12-15 · 部署范围已由 [ADR 0005](0005-application-boundaries-and-recovery.md) 更新为四个应用。目录内容改由 Admin 和数据库维护，见 [ADR 0009](0009-catalog-publication.md)。下文保留历史依据。

**2026-12-12 · 修订并确认**　DarwinDex 采用 Monorepo。MVP 建立 H5、Admin、API 三个独立部署项目，各自构建、配置、发布和回滚。官网使用 www 命名，本期只预留位置。此决定取代[第十轮](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/mvp-review-decisions.md)及初版 ADR 中后台随 H5 部署的安排，管理功能和原照访问权限不变。

未来 Android 和微信小程序需要复用身份、观察、发卡和分享规则。独立 API 统一执行业务规则和管理员授权，维护一套数据库与迁移历史。自 MVP 起用 OpenAPI 描述接口，按玩家和管理用途生成客户端。新增客户端按同一契约接入，本期不交付原生应用或小程序。

**独立 API 选型已确认**　H5 和 Admin 继续使用 Next.js。独立 API 使用 Node.js、Hono、Zod 与 OpenAPI，取代原定的 Next.js Route Handlers。Hono 负责 HTTP 入口，Zod 校验请求，OpenAPI 作为各端共用契约。任务逻辑与调度按 [ADR 0001](0001-observation-workflow.md) 分开，MVP 仍为三个部署项目。

物种目录（Catalog）在同仓独立目录维护。目录和应用可以在同一 PR 核对兼容性。调整一种动物的资料只需校验并发布整版目录，无需重新部署应用。每个环境独立记录使用的目录版本，失败时保留旧版，回滚时保留既有收藏及撤回状态。

后台可单独修复或回滚。代价是需要维护跨域访问、独立环境变量和新旧客户端兼容性。内容维护者需要相应仓库访问权限。若将来必须隔离源码读取权限，再评估独立内容仓库，沿用版本化目录的交付方式。

检查与验收见[工程规格第 4.6 节和第 5 节](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/mvp-engineering-spec.md)。

## 仓库布局（应用名称已定，共享包路径为建议）

| 建议位置 | 作用 |
| --- | --- |
| `apps/www` | 官网预留，本期不创建部署项目 |
| `apps/h5` | 面向玩家的拍摄、图鉴和分享 |
| `apps/admin` | 管理后台，独立登录与发布 |
| `apps/api` | Hono 接口、服务端鉴权和 Vercel Workflows 编排入口 |
| `packages/contracts` | OpenAPI 契约、兼容性检查与客户端生成入口 |
| `packages/design`、`packages/ui` | 同源设计值和共享控件 |
| `packages/jobs` | 独立任务逻辑，调用领域规则和模型适配器 |
| `packages/domain`、`packages/ai` | 领域规则和独立模型适配 |
| `catalog/`、`packages/catalog-schema` | 单独发布的内容与格式校验 |
| `supabase/migrations`、`.github/workflows` | 数据库迁移与自动验证、发布 |
