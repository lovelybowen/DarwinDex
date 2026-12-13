## Agent skills

### Issue tracker

DarwinDex 的工程规格和开发任务使用 GitHub Issues。操作约定见 [issue-tracker.md](docs/agents/issue-tracker.md)。

### Triage labels

任务分流使用五个默认标签，含义见 [triage-labels.md](docs/agents/triage-labels.md)。

### Domain docs

项目共用一份 `GLOSSARY.md`，决策记录放在 `docs/adr/`。使用约定见 [domain.md](docs/agents/domain.md)。

### Visual design

设计或修改 H5、管理后台、分享图片和官网时，先读根目录 [DESIGN.md](DESIGN.md)。共享设计值在该文件中维护。

## 工程开发

`apps/h5` 是 Next.js 玩家端，`apps/api` 是独立 Hono 服务。`packages/contracts` 维护玩家契约，`packages/design` 生成设计变量。测试在 `tests/`，验证脚本在 `ci/`。模块边界见 [ADR 0004](docs/adr/0004-monorepo-catalog.md)。

### 安装与启动

在仓库根目录用 Bash 执行命令。使用 Node.js 22.22+，运行 `npm ci` 安装依赖。所有 npm 工作区共用根目录的 `package-lock.json`。

首次按[本机复验](docs/engineering/guest-observation.md#本机复验)准备 Docker、Chromium 并启动本地 Supabase 和 RustFS。在两个终端分别执行 `source tests/local.sh`，再各启动一端。

- API 用 `npm run dev -w @darwindex/api`，监听 56324。
- H5 用 `npm run dev -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000`，显式指定端口以免继承 API 的 `PORT`。启动时 Next.js 会自动生成 `apps/h5/AGENTS.md`。

### 变更与验证

- 修改玩家契约或 `DESIGN.md` 后运行 `npm run generate`，一并提交 OpenAPI、玩家端类型和 CSS 变量。
- SQL 迁移放在 `supabase/migrations/`。本地库启动后用 `node_modules/.bin/supabase migration up --local` 应用待执行迁移。数据库类型按[应用检查脚本](ci/application.sh)单独生成并提交。
- 运行 `npm run lint` 和 `npm run typecheck` 检查代码与严格类型。
- 在已执行 `source tests/local.sh` 的终端用 `npm test` 验证接口和契约，`npm run build` 构建两端。运行 `npm run e2e` 前停止两端开发进程，Playwright 会启动构建产物。

### PR 验证

按 [PR 验证与合并](docs/engineering/pr-verification.md) 执行基线检查并判定范围。目标为 `develop` 且命中 `application` 时，在干净的隔离环境运行 `BASE_SHA=$(git rev-parse origin/develop) bash ci/application.sh`。在 GitHub Actions 核对最新提交的汇总检查 [verification](.github/workflows/verification.yml)。
