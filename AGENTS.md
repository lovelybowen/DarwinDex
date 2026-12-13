## Agent skills

### Issue tracker

DarwinDex 的工程规格和开发任务使用 GitHub Issues。操作约定见 [issue-tracker.md](docs/agents/issue-tracker.md)。

### Triage labels

任务分流使用五个默认标签，含义见 [triage-labels.md](docs/agents/triage-labels.md)。

### Domain docs

项目共用一份 `GLOSSARY.md`，决策记录放在 `docs/adr/`。使用约定见 [domain.md](docs/agents/domain.md)。

### Visual design

设计或修改 H5、管理后台、分享图片和官网时，先读根目录 [DESIGN.md](DESIGN.md)。共享设计值在该文件中维护。

### 工程验证

在仓库根目录使用 npm workspaces 和单一锁文件。运行 `npm run generate` 同步玩家契约与设计变量，`npm run typecheck` 检查严格类型。H5、API 和本地隔离服务的构建及测试见[游客观察](docs/engineering/guest-observation.md)与 [PR 验证](docs/engineering/pr-verification.md)。
