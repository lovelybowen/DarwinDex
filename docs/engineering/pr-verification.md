# PR 验证与合并

每张 Issue 在一次开发会话中从最新 `origin/master` 新建独立分支。本地验证、评审通过后推送，向 `master` 创建一个 PR。禁止直接推送、强推或删除主干。[验证工作流](../../.github/workflows/verification.yml)在 PR 合并预览上运行，按目标分支和 PR 最新提交的完整差异选择检查。

## 合入前的两项检查

- **verification** 汇总代码检查。基线和 GitHub Dependency Review 并行，每次代码验证都必须成功。依赖图发现新增高危或严重漏洞时阻止合入，覆盖运行、开发和未知范围。存量风险在 Dependabot 告警中跟踪。应用检查按完整差异选取。在 Actions 的 application 摘要查看各阶段的秒数和退出码。部分阶段同时执行，耗时不能相加。评估合入等待时用整个 PR checks 从创建到完成的时长，另记排队和 npm 安装时间。
- **[pr-metadata](../../.github/workflows/pr-metadata.yml)** 只读核对[可选验收记录](../agents/issue-tracker.md#acceptance)。只有信息预检监听编辑事件。只改标题或正文时，正在运行或已完成的 verification 保持有效。若从其他目标分支改投 master，预检会提示关闭再重新打开该 PR，或推送新提交，以触发针对 master 的代码验证。验收信息错误只需更正描述，代码检查失败仍须修复代码或排查原运行。
- **仓库设置**　master 规则集要求分支最新，以上两项均由 GitHub Actions 提供。保持依赖图和 Dependabot 告警开启。[CodeQL](../../.github/workflows/codeql.yml) 在主干更新和每周一 UTC 05:17 扫描 Actions、JavaScript/TypeScript 和 Python，也可手动运行。在 Security 查看结果，扫描不占用 PR 必需检查时间。

## 本地复验

在干净的 Linux x64 检出中准备 Git、Bash、Python 3.12+、pip、Node.js 22.22+、curl 和 tar。以下命令检查已提交的改动。

```bash
target=master
git fetch origin "$target"
export BASE_SHA=$(git rev-parse "origin/$target")
export HEAD_SHA=$(git rev-parse HEAD)
git diff --no-renames --name-only -z "$BASE_SHA...$HEAD_SHA" | python3 ci/verify.py scope
bash ci/baseline.sh
```

[基线检查](../../ci/baseline.sh)每次执行，联网下载并校验工具，检查差异格式、敏感信息、工作流、设计规范、文档相对路径和 CI 脚本。页内锚点和外部链接需另行核对。

### 按差异选取应用检查

以 [scope](../../ci/verify.py) 的输出为准。仅当应用改动全部是同一前端 `app/` 或 `public/` 下已识别的源码、样式、字体或静态资源时才缩小范围。测试文件、未识别的扩展名和管理端共用的 H5 字体回退全量。重命名按删除和新增两个路径核对。仅文档和实验内容可随同前端改动。跨应用变更、API、迁移、共享包、测试、CI、前端配置、应用锁文件、未知路径或无法取得完整差异时执行全量。

| scope | 隔离复验参数 | 构建和浏览器范围 | 数据与接口 |
| --- | --- | --- | --- |
| `[]` | 不执行应用检查 | 仅文档、项目说明或实验 | 无 |
| `["www"]` | `www` | 官网和 H5，跑官网用例，含跨站语言共享 | 拦截玩家请求，无需数据库 |
| `["h5"]` | `h5` | API、H5 和官网，跑管理端以外的用例 | 完整 |
| `["admin"]` | `admin` | API 和管理端，跑管理端授权及会话用例 | 完整 |
| `["application"]` | 不传参数 | 四端、全部浏览器用例、Vercel API 构建 | 完整 |

非空范围都要求 application 成功。按[隔离复验 PR](local-development.md#隔离复验-pr)传入表中参数，保留两套契约生成及兼容检查、设计校验、ESLint 和类型检查。完整数据与接口检查使用临时 Supabase、RustFS、模拟邮件和受控家猫，覆盖数据库类型、迁移、队列、游客升级及全部 Node 测试。新增跨端依赖或浏览器测试时，同步核对[用例和服务选择](../../playwright.config.ts)及[范围测试](../../ci/test_verify.py)。`poc/` 不做实验专属语法、测试或链接检查，仓库级敏感路径和凭据扫描照常执行。

### 并行准备与缓存

[应用脚本](../../ci/application.sh)在安装 Chromium 的同时检查契约，随后让隔离环境启动与静态检查、独立构建并行。H5 游客回归需等隔离匿名密钥就绪。管理端测试会临时关闭玩家注册，共用数据库的浏览器用例保持串行。镜像预拉取可回退到正常启动，服务启动和所选检查失败仍阻止合入。

主干的根锁文件或[缓存工作流](../../.github/workflows/npm-cache.yml)变更时预热 npm 下载缓存。PR 按根锁文件恢复，始终执行 `npm ci --prefer-offline`。未命中时正常下载。缓存不包含 node_modules、测试数据或服务凭据。

## 读取 CI 证据

打开 PR checks 的 verification 摘要，先核对头提交、合并预览、范围和必需任务。基线报告脚本测试数。应用检查实际启动后，application 摘要记录各阶段耗时、退出码和测试统计。正常完成或失败时从 Actions 下载 `evidence-运行号-尝试次数`，保留 7 天。只改文档、启动前失败或取消时可能没有应用产物，须核对任务状态。

[报告生成器](../../ci/evidence.py)写入 `report.json`。其中 `passed` 仅针对本次应用范围，`exit_code` 是生成报告前的脚本退出码。核对 `missing`、`phases`、`node` 和 `browser`。未运行的套件记为 null。失败定位按阶段退出码、浏览器用例文件和行号查原任务。缺少要求的截图或回归记录会使应用检查失败。测试统计和工程截图可供填写[验收记录](../agents/issue-tracker.md#acceptance)，业务实得、独立评审和待验范围仍需逐项核实。

| 范围 | 双语工程截图 | 游客像素回归 |
| --- | --- | --- |
| www | W101 共 6 张 | 不运行 |
| admin | A101 共 4 张 | 不运行 |
| h5 | W101、H101 共 12 张 | 拍摄和卡片中英文各 1 张 |
| application | W101、H101、A101 共 16 张 | 拍摄和卡片中英文各 1 张 |

[入口检查](../../tests/entry.ts)使用全新会话、空表单和受控未登录响应。文件名依次记录页面编号、语言、视口和根字号百分比。W101、H101 覆盖 390 × 884、320 × 568、640 × 320，A101 覆盖 1440 × 960、800 × 420。每组首个视口为 100%，其余为 125%。检查关键文案、语言、页面宽度和主操作可见性。截图只作工程记录。已有四份游客样例沿用原比较容差，失败时附上 Playwright 实际生成的预期图、实得图和差异图。CI 不更新基线，新增基线遵循[人工确认流程](visual-verification.md#三图对照与评审)。

仅允许公开上述工程截图、受控样例差异和脱敏统计。不得上传整个测试目录、原始报告、Trace、请求响应、真实邮箱、签名地址、玩家素材或私有画布。调试步骤见[本地报告](local-development.md#本地报告)。

## 1.0 任务如何验收

- **物种目录**　按 [ADR 0009](../adr/0009-catalog-publication.md)，管理员通过后台和 API 维护数据库中的草稿与版本。随实现验证审核、发布、暂停和回滚，按 [UAT-52](../product/darwindex-1.0-prd.md#uat-52) 和 [UAT-53](../product/darwindex-1.0-prd.md#uat-53) 留证。
- **界面**　按[页面编号](../product/screens-1.0.md)查 [Stitch 私有画布](../product/screen-map.md#v1-canvas)，分别报告[原稿一致性检查](visual-verification.md#source-review)与工程还原结论。附上确认的修订和同步状态、逐状态三图、评分、独立视觉审查与对应 UAT 结论。

<a id="auto-merge"></a>

## 项目代理自动合并

按 [ADR 0012](../adr/0012-agent-auto-merge.md)，提交 PR 的项目代理负责启用自动合并。维护者已授权协调会话接手时，沿用同一 PR 和验证要求。其他 PR 仍由维护者确认。

1. **评审**　独立审查实际变更，在 PR 中记录评审范围、结论、本地验证及待验事项。满足本项验收条件时，按[自动关单格式](../agents/issue-tracker.md#acceptance)将记录与已评审的头提交绑定。草稿、明确暂缓、评审未完成或阻塞问题未解决时不启用。已启用但需要暂停时，对仍开放的 PR 执行 `gh pr merge "$pr" --disable-auto` 并核实状态。
2. **启用**　确认 PR 来自本仓库的任务分支、目标为 `master`，且远端头提交与已评审的本地提交一致。在任务分支执行下列命令，`pr` 为当前 PR 编号。检查已满足时可能立即合并。检查尚未完成时由 GitHub 等待。禁止绕过保护。

   ```bash
   reviewed=$(git rev-parse HEAD)
   gh pr merge "$pr" --squash --auto --match-head-commit "$reviewed"
   ```

3. **变更与失败**　主干前进时同步最新 `origin/master` 并处理冲突。检查失败时从首个异常任务排查。更新已启用的 PR 前先取消自动合并。复核差异、重做受影响的独立评审和本地验证，推送后对新提交重新启用。若发现其他人推送，先暂停并复核，不能沿用旧的评审结论。
4. **核验**　跟进到合并或具体阻塞。用 `gh pr view "$pr" --json state,headRefOid,autoMergeRequest,statusCheckRollup,mergeCommit` 核对实际状态、已评审的头提交、必需的 `verification`、`pr-metadata` 和合并提交。只有范围外的任务可跳过。合并后由仓库删除远程工作分支。
5. **验收**　已填写验收记录的 PR，合并后跟进 [Issue 验收](../agents/issue-tracker.md#acceptance)，在交付结果中附评论链接、关闭原因与直接解锁的任务。若没有评论或状态仍为开放，查明原因并处理，不以 PR 合入代替完成关单。

按[发布规则](darwindex-1.0-architecture.md#ops)分别核对官网变更和业务应用的正式 GitHub Release。部署需查实际运行版本，业务验收按[追踪表](darwindex-1.0-acceptance.md)留证。
