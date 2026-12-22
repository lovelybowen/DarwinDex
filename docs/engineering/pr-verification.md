# PR 验证与合并

[本地复验](#本地复验) · [开发者自查](#开发者自查) · [检查结果](#合入前的两项检查) · [自动合并](#auto-merge) · [多 PR](#原生堆叠的检查范围和发布来源)

## 交付时间线

每张 Issue 在一次会话内交付一个目标。按 [ADR 0017](../adr/0017-small-pull-requests.md) 选择分支。独立变更从最新 `origin/master` 开始。仅同一任务内有真实代码依赖时才从直接父层继续。多 PR 先查[清单](../agents/issue-tracker.md#多-pr-交付清单)。

普通单 PR 使用 `parallel/任务号-说明`，仅限同仓直接面向 master，自动绑定任务。多 PR、堆叠、门禁及本地全量任务使用其他分支，在当前工作树执行 `export DARWINDEX_ISSUE=239`，将 239 换成实际任务号。结束后执行 `unset DARWINDEX_ISSUE`。计时失败不阻塞交付。[诊断时查看时间线](delivery-diagnostics.md#交付时间线)。

## 本地复验

在干净的 Linux x64 检出中准备 Git、Bash、Python 3.12+、pip、Node.js 22.22+、curl 和 tar。检查已提交的改动。应用检查先按[本地开发](local-development.md#隔离复验-pr)安装依赖，全量检查还需 Docker、Chromium 和空闲端口。

```bash
git fetch origin master
bash ci/local.sh  # 门禁、范围不明、隔离不等价改用 bash ci/local.sh --full
```

[本地入口](../../ci/local.sh)按[本地选取规则](../../ci/local_scope.py)给出 `baseline`、`static` 或 `full`。两条命令选一条，都运行[基线](../../ci/baseline.sh)。用例按验收条件另做专项，基线中已经实跑的离线检查直接引用。PR 按累计差异独立选取。基线在本地按 SHA-256 缓存三个工具的压缩包，每次重新校验后解压。缓存缺失或校验不符时重新下载。GitHub Actions 直接下载并校验。基线检查差异格式、敏感信息、工作流、设计规范、文档相对路径和 CI 脚本。页内锚点和外部链接需另行核对。

复查前重新获取主干。相同工作树、HEAD 和 origin/master 且验证环境未变时，可在所选命令后加 `--reuse`。全量阶段会核对上次本地成功报告的摘要、两个提交和检查结果，命中时输出报告路径。缺失、损坏、上次全量失败或版本变化时重新执行。报告仅在本工作树 Git 目录保留最新一份。另核对工具、依赖安装文件元数据、工作区环境文件和相关运行设置的摘要。该检查不覆盖所有外部环境变化。依赖、环境或测试配置改变时省略该选项。指定 [EVIDENCE_DIR](local-development.md#本地报告) 始终新跑并生成完整产物。复用仅限本地全量阶段，专项、自查和远端检查照常执行。

| 风险与范围 | 推送前本地检查 | PR |
| --- | --- | --- |
| 文档、项目说明、已登记的离线工具 | `baseline`，核对条款、引用、对应测试及必要的只读回放 | 普通文档只需基本检查。离线工具仍跑全量 |
| 可识别的普通前端文件、已登记的浏览器用例、共享 `packages/ui/action.module.css` | `static`，基线、设计、Lint、类型与受影响行为。按影响做视觉自查 | 同端按[CI 范围](ci-verification.md#按差异选取应用检查)。跨端、共享样式或混入工程工具时全量 |
| 只在已登记的同端浏览器文件中追加用例，同步修改对应测试 | `static`，另跑 `python3 ci/inventory.py --list`。清单和发现结果须一致，新增行为另做专项 | 仍跑全量，摘要列出单端建议 |
| API 源码、工作流业务代码、契约、AI 与任务包的常规 TS、数据库类型、规范命名的 SQL 迁移、已登记 Node 测试及成长样例 | `static`，基线、重新生成契约和设计值、检查工作树、设计、Lint、类型与受影响行为 | 远端全量，数据库类型、迁移和契约兼容以实际报告为准 |
| 门禁、测试环境、未知或不完整差异、删除普通文档以外的文件、非普通文件、主干未同步、显式风险增项 | `full`，隔离全量及专项 | CI 独立验证 |
| 身份、权限、隐私、费用、写入与迁移 | 在所选级别上验证拒绝路径、并发或升级等实际风险。隔离不等价或无法证明远端覆盖时用 `--full` 并补专项 | 核对全量，必要时用[强制全量](ci-verification.md#按差异选取应用检查) |

[已登记路径](../../ci/verify.py)见 `OFFLINE_TESTS`。混合改动取本地最高级别。显式指定 `EVIDENCE_DIR` 请求新的全量产物，优先于复用。即使 CI 预计全量，也只在本地需要独有证据或上表要求时重复执行全量。

开发者按 [ADR 0018](../adr/0018-verification-strategy.md) 复核风险分级。说明本地命令、专项实得和待 CI 证明的条件。若实际 CI 范围未覆盖所需行为，暂停合并并补验。主干、提交或工作树在等待或执行期间变化时重新核对。不要把上一候选成功记录用于新提交。

### 队列执行约定

每层只选一次验证命令，记录本地级别、专项与待 CI 证明项。按[计时约定](#交付时间线)绑定任务。不要关闭其他工作树的应用或借用其报告。

<a id="并行评审"></a>

## 开发者自查

按 [ADR 0020](../adr/0020-developer-self-check.md)，开发者在原会话自查代码、业务和视觉。所有风险级别、门禁变更及多 PR 均由开发者负责，无需独立评审。

对照任务和父规格检查实际差异，核对复用、依赖方向、权限、异常分支、风险分级及测试覆盖。执行[本地复验](#本地复验)、风险专项及适用的[视觉取证](visual-verification.md)。确认生成物、差异及敏感信息检查通过。

按[验收记录表](../agents/issue-tracker.md#acceptance)填写标题和正文。缺少记录或提交不符时更正正文，无需空提交。开 PR 后才发现门禁或隔离风险时，在原分支补做全量和自查。草稿转正式仍触发验证。

## 1.0 任务如何验收

- **物种目录**　按 [ADR 0009](../adr/0009-catalog-publication.md)，管理员通过后台和 API 维护数据库中的草稿与版本。随实现验证审核、发布、暂停和回滚，按 [UAT-52](../product/darwindex-1.0-prd.md#uat-52) 和 [UAT-53](../product/darwindex-1.0-prd.md#uat-53) 留证。
- **界面**　按[视觉影响](visual-verification.md#确定受影响状态)选择证据。有视觉变化时，附上确认的修订和同步状态、逐状态三图、评分与自查记录。分别报告原稿一致性、工程还原和对应 UAT 结论。无视觉变化时记录影响路径和复验证据。

## 合入前的两项检查

[验证工作流](../../.github/workflows/verification.yml)在合并预览上运行，按最终主干与最新头提交的完整差异选取检查。查[CI 证据](ci-verification.md#读取-ci-证据)核实范围和结果。确认信息预检通过后再启用自动合并。

- **verification** 汇总代码检查。基线和 GitHub Dependency Review 并行，每次代码验证都必须成功。依赖图发现新增高危或严重漏洞时阻止合入，覆盖运行、开发和未知范围。存量风险在 Dependabot 告警中跟踪。应用检查按完整差异选取。在 Actions 各分项摘要查看各阶段的秒数和退出码。部分阶段同时执行，耗时不能相加。评估合入等待时用整个 PR checks 从创建到完成的时长，另记排队和 npm 安装时间。
- **[pr-metadata](../../.github/workflows/pr-metadata.yml)** 只读核对[适用的自查、分层或验收记录](../agents/issue-tracker.md#acceptance)。只有信息预检监听编辑事件。只改标题或正文时，正在运行或已完成的 verification 保持有效。若从其他目标分支改投 master，预检会提示关闭再重新打开该 PR，或推送新提交，以触发针对 master 的代码验证。验收信息错误只需更正描述，代码检查失败仍须修复代码或排查原运行。
- **仓库设置**　master 规则集要求分支最新，以上两项均由 GitHub Actions 提供。保持依赖图和 Dependabot 告警开启。[CodeQL](../../.github/workflows/codeql.yml) 在主干更新和每周一 UTC 05:17 扫描 Actions、JavaScript/TypeScript 和 Python，也可手动运行。在 Security 查看结果，扫描不占用 PR 必需检查时间。

<a id="auto-merge"></a>

## 项目代理自动合并

按 [ADR 0012](../adr/0012-agent-auto-merge.md)，提交 PR 的项目代理负责启用自动合并。维护者已授权协调会话接手时，沿用同一 PR 和验证要求。其他 PR 仍由维护者确认。

1. **自查**　开发者核对实际变更，在 PR 中记录自查范围、结论、本地验证及待验事项。满足本项验收条件时，按[自动关单格式](../agents/issue-tracker.md#acceptance)将记录与已自查的头提交绑定。草稿、明确暂缓、自查未完成或阻塞问题未解决时不启用。已启用但需要暂停时，对仍开放的 PR 执行 `gh pr merge "$pr" --disable-auto` 并核实状态。
2. **启用**　只为本仓库自己交付的 PR 操作。独立 PR 分别以 `master` 为目标。原生堆叠须逐层确认同仓、同一任务、最终主干为 `master`、自查的 SHA 与远端一致。整组就绪后仅在顶层执行，禁止逐个为下层启用。在任务分支执行下列命令，`pr` 为当前 PR 编号。检查已满足时可能立即合并。检查尚未完成时由 GitHub 等待。禁止绕过保护。

   ```bash
   head_sha=$(git rev-parse HEAD)
   gh pr merge "$pr" --squash --auto --match-head-commit "$head_sha"
   ```

3. **变更与失败**　主干前进时同步最新 `origin/master` 并处理冲突。检查失败时从首个异常任务排查。更新已启用的 PR 前先取消自动合并。复核差异、重做受影响的自查和本地验证，推送后对新提交重新启用。若发现其他人推送，先暂停并复核，不能沿用旧的自查结论。
4. **核验**　对每层跟进到合并或具体阻塞。用 `gh pr view "$pr" --json state,headRefOid,autoMergeRequest,statusCheckRollup,mergeCommit` 核对实际状态、已自查的头提交、必需的 `verification`、`pr-metadata` 和合并提交。只有范围外的任务可跳过。合并后由仓库删除远程工作分支。
5. **验收**　已填写验收记录的 PR，合并后跟进 [Issue 验收](../agents/issue-tracker.md#acceptance)，在交付结果中附评论链接、关闭原因与直接解锁的任务。若没有评论或状态仍为开放，查明原因并处理，不以 PR 合入代替完成关单。

按[发布规则](darwindex-1.0-architecture.md#ops)分别核对官网变更和业务应用的正式 GitHub Release。部署需查实际运行版本，业务验收按[追踪表](darwindex-1.0-acceptance.md)留证。

## 原生堆叠的检查范围和发布来源

按 [ADR 0017](../adr/0017-small-pull-requests.md)，[CI-06 #210](https://github.com/lovelybowen/DarwinDex/issues/210) 启用按依赖选择分支的规则。[GitHub 原生堆叠](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests)按整组目标分支触发 Actions。工作流保留 `master` 过滤，每层都要求 `verification` 和 `pr-metadata`。普通 PR 仍直接以 `master` 为目标。

- **逐层自查**　以事件中直接父层的 `pull_request.base.sha` 为起点，执行 `git diff <直接父层提交>...<本层头提交>`。例如下层修改 API，上层仅调用新接口时，上层自查只看调用方，CI 仍需跑全量。
- **累计验证**　[目标核对脚本](../../ci/stack_target.py)按原生 [REST 字段](https://github.com/github/gh-stack/blob/v0.3.0/docs/src/content/docs/reference/rest-api.md)核对事件、当前 PR、同仓有序成员、直接父层和主干。基线用 Git 逐层核实祖先关系。基线、选取范围、GitHub Dependency Review、契约兼容、应用检查和回执统一用 `pull_request.stack.base.sha` 作为 `BASE_SHA`。元数据预检和最终汇总再次只读核对。缺少可信关系、接口不可用或主干与下层发生变化时停止合入，按 ADR 更新分支并重验。
- **发布来源**　[官网与业务发布检查](../../ci/release_check.py)从目标提交找到唯一对应 PR。对原生堆叠，从底层到该 PR 逐层核对仓库、分支、头提交和两项必需检查。各层的堆叠编号、可用的 ID 和主干指针必须一致。首个 Squash 的父提交必须等于底层原始基准，逐层核实头提交的祖先关系。合入后的堆叠指针若已前移，须指向合入提交或包含它的当前主干。若已合并的 PR 明确返回 `stack.base.sha = null`，则须核对原生堆叠底层记录、底层 PR 原始主干与首个 Squash 父提交三者一致。字段缺失、未合入或关联无法证实时拒绝。每层在主干上保留一个独立、连续、单父的合并提交，文件树与该层头提交一致。业务正式发布仍需最近一次已完成的夜间核心回归成功。缺少原生记录或无法追溯时停止发布。

只读核实仓库支持情况可执行 `gh api repos/lovelybowen/DarwinDex/stacks --jq length`，再用 `gh api repos/lovelybowen/DarwinDex/pulls/<编号> --jq .stack` 核对具体 PR。空列表仅说明当前没有返回堆叠记录。离线复验用 `PYTHONPATH=ci python3 -m unittest test_stack_target test_release_check`。实测与夹具的验证边界见 [#209](https://github.com/lovelybowen/DarwinDex/issues/209)。

使用官方 `gh stack` 扩展管理原生关系。对已用 Git 建立的线性分支，按自底向上顺序执行 `gh stack init --base master <下层分支> <上层分支>`。先核对每层的本地提交和自查记录，再执行 `gh stack submit --auto` 创建草稿。取得全部 PR 编号后按[交付清单](../agents/issue-tracker.md#多-pr-交付清单)登记并更新各层正文。逐个用 `gh pr ready` 从草稿转为正式 PR，确认最新两项检查均已触发。主干或下层变化后先停顶层自动合并，更新整条受影响分支链，重新验证、自查并更新同一份登记和各层正文。

无法核对原生堆叠时，暂停受影响的自动合并并保留任务。按[多 PR 交付清单](../agents/issue-tracker.md#多-pr-交付清单)核对已合入部分，余下的改动依次基于最新主干提交、复验和自查。仅关闭本次任务中自己提交且确认废弃的未合入 PR 并更新同一份登记，已合入层须继续留证。不得以改投主干为由沿用旧提交的验证结果。

## 专项参考

<a id="按差异选取应用检查"></a>[按差异选取应用检查](ci-verification.md#按差异选取应用检查)

<a id="离线工具对照"></a>[离线工具对照](ci-verification.md#离线工具对照)

<a id="测试发现与迁移核对"></a>[测试发现与迁移核对](ci-verification.md#测试发现与迁移核对)

<a id="node-分片"></a>[Node 分片](ci-verification.md#node-分片)

<a id="并行准备与缓存"></a>[并行准备与缓存](ci-verification.md#并行准备与缓存)

<a id="夜间检查"></a>[夜间检查](ci-verification.md#夜间检查)

<a id="读取-ci-证据"></a>[读取 CI 证据](ci-verification.md#读取-ci-证据)

<a id="比较-pr-检查耗时"></a>[比较 PR 检查耗时](delivery-diagnostics.md#比较-pr-检查耗时)

<a id="回放交付与发布保护"></a>[回放交付与发布保护](delivery-diagnostics.md#回放交付与发布保护)
