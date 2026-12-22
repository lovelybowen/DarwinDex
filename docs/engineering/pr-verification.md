# PR 验证与合并

每张 Issue 在一次会话内按可验证变更交付一个或多个 PR。能独立合入就从最新 `origin/master` 建分支。仅同一任务内存在真实代码依赖时使用原生堆叠。推送前完成适用的本地验证和开发者自查。[验证工作流](../../.github/workflows/verification.yml)在 PR 合并预览上运行，按最终主干与 PR 最新提交的完整差异选择检查。

<a id="并行评审"></a>

## 开发者自查

按 [ADR 0020](../adr/0020-developer-self-check.md)，开发者在原会话自查代码、业务和视觉。所有风险级别、门禁变更及多 PR 均由开发者负责，无需独立评审。

1. 对照任务和父规格检查实际差异，核对复用、依赖方向、权限、异常分支、风险分级及测试覆盖。执行[本地复验](#本地复验)、风险专项及适用的[视觉取证](visual-verification.md)。确认生成物、差异及敏感信息检查通过。
2. 普通单 PR 使用 `parallel/任务号-说明` 分支，仅限同仓直接面向 master。多 PR、堆叠、门禁及本地全量任务使用其他分支。标题含唯一任务号，满足验收条件时直接附[验收记录](../agents/issue-tracker.md#acceptance)。仅暂缓关单的 `parallel/` 分支在正文首行写 `<!-- darwindex-checked #169 0123456789abcdef0123456789abcdef01234567 -->`，替换任务号和完整头提交，下方写自查结论和暂缓原因。两种记录只能选一种。
3. 缺少对应记录或提交不符时更正正文，无需空提交。确认信息预检通过后按[自动合并](#auto-merge)操作。主干或提交变化时同步、复验受影响行为并更新自查记录。若开 PR 后发现门禁或隔离风险，在原分支补做全量和自查后再更新。

草稿转正式仍触发验证。

## 合入前的两项检查

- **verification** 汇总代码检查。基线和 GitHub Dependency Review 并行，每次代码验证都必须成功。依赖图发现新增高危或严重漏洞时阻止合入，覆盖运行、开发和未知范围。存量风险在 Dependabot 告警中跟踪。应用检查按完整差异选取。在 Actions 各分项摘要查看各阶段的秒数和退出码。部分阶段同时执行，耗时不能相加。评估合入等待时用整个 PR checks 从创建到完成的时长，另记排队和 npm 安装时间。
- **[pr-metadata](../../.github/workflows/pr-metadata.yml)** 只读核对[可选验收记录](../agents/issue-tracker.md#acceptance)。只有信息预检监听编辑事件。只改标题或正文时，正在运行或已完成的 verification 保持有效。若从其他目标分支改投 master，预检会提示关闭再重新打开该 PR，或推送新提交，以触发针对 master 的代码验证。验收信息错误只需更正描述，代码检查失败仍须修复代码或排查原运行。
- **仓库设置**　master 规则集要求分支最新，以上两项均由 GitHub Actions 提供。保持依赖图和 Dependabot 告警开启。[CodeQL](../../.github/workflows/codeql.yml) 在主干更新和每周一 UTC 05:17 扫描 Actions、JavaScript/TypeScript 和 Python，也可手动运行。在 Security 查看结果，扫描不占用 PR 必需检查时间。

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
| 可识别的普通前端文件、已登记的浏览器用例、共享 `packages/ui/action.module.css` | `static`，基线、设计、Lint、类型与受影响行为。按影响做视觉自查 | 同端按下表。跨端、共享样式或混入工程工具时全量 |
| 只在已登记的同端浏览器文件中追加用例，同步修改对应测试 | `static`，另跑 `python3 ci/inventory.py --list`。清单和发现结果须一致，新增行为另做专项 | 仍跑全量，摘要列出单端建议 |
| API 源码、工作流业务代码、契约、AI 与任务包的常规 TS、数据库类型、规范命名的 SQL 迁移、已登记 Node 测试及成长样例 | `static`，基线、重新生成契约和设计值、检查工作树、设计、Lint、类型与受影响行为 | 远端全量，数据库类型、迁移和契约兼容以实际报告为准 |
| 门禁、测试环境、未知或不完整差异、删除普通文档以外的文件、非普通文件、主干未同步、显式风险增项 | `full`，隔离全量及专项 | CI 独立验证 |
| 身份、权限、隐私、费用、写入与迁移 | 在所选级别上验证拒绝路径、并发或升级等实际风险。隔离不等价或无法证明远端覆盖时用 `--full` 并补专项 | 核对全量，必要时用下文增项机制 |

[已登记路径](../../ci/verify.py)见 `OFFLINE_TESTS`。混合改动取本地最高级别。显式指定 `EVIDENCE_DIR` 请求新的全量产物，优先于复用。即使 CI 预计全量，也只在本地需要独有证据或上表要求时重复执行全量。

开发者按 [ADR 0018](../adr/0018-verification-strategy.md) 复核风险分级。说明本地命令、专项实得和待 CI 证明的条件。若实际 CI 范围未覆盖所需行为，暂停合并并补验。主干、提交或工作树在等待或执行期间变化时重新核对。不要把上一候选成功记录用于新提交。

### 队列执行约定

每层只选一次验证命令，记录本地级别、专项与待 CI 证明项。按[计时约定](#交付时间线)绑定任务。不要关闭其他工作树的应用或借用其报告。

### 原生堆叠的检查范围和发布来源

按 [ADR 0017](../adr/0017-small-pull-requests.md)，[CI-06 #210](https://github.com/lovelybowen/DarwinDex/issues/210) 启用按依赖选择分支的规则。[GitHub 原生堆叠](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests)按整组目标分支触发 Actions。工作流保留 `master` 过滤，每层都要求 `verification` 和 `pr-metadata`。普通 PR 仍直接以 `master` 为目标。

- **逐层自查**　以事件中直接父层的 `pull_request.base.sha` 为起点，执行 `git diff <直接父层提交>...<本层头提交>`。例如下层修改 API，上层仅调用新接口时，上层自查只看调用方，CI 仍需跑全量。
- **累计验证**　[目标核对脚本](../../ci/stack_target.py)按原生 [REST 字段](https://github.com/github/gh-stack/blob/v0.3.0/docs/src/content/docs/reference/rest-api.md)核对事件、当前 PR、同仓有序成员、直接父层和主干。基线用 Git 逐层核实祖先关系。基线、选取范围、GitHub Dependency Review、契约兼容、应用检查和回执统一用 `pull_request.stack.base.sha` 作为 `BASE_SHA`。元数据预检和最终汇总再次只读核对。缺少可信关系、接口不可用或主干与下层发生变化时停止合入，按 ADR 更新分支并重验。
- **发布来源**　[官网与业务发布检查](../../ci/release_check.py)从目标提交找到唯一对应 PR。对原生堆叠，从底层到该 PR 逐层核对仓库、分支、头提交和两项必需检查。各层的堆叠编号、可用的 ID 和主干指针必须一致。首个 Squash 的父提交必须等于底层原始基准，逐层核实头提交的祖先关系。合入后的堆叠指针若已前移，须指向合入提交或包含它的当前主干。若已合并的 PR 明确返回 `stack.base.sha = null`，则须核对原生堆叠底层记录、底层 PR 原始主干与首个 Squash 父提交三者一致。字段缺失、未合入或关联无法证实时拒绝。每层在主干上保留一个独立、连续、单父的合并提交，文件树与该层头提交一致。业务正式发布仍需最近一次已完成的夜间核心回归成功。缺少原生记录或无法追溯时停止发布。

只读核实仓库支持情况可执行 `gh api repos/lovelybowen/DarwinDex/stacks --jq length`，再用 `gh api repos/lovelybowen/DarwinDex/pulls/<编号> --jq .stack` 核对具体 PR。空列表仅说明当前没有返回堆叠记录。离线复验用 `PYTHONPATH=ci python3 -m unittest test_stack_target test_release_check`。实测与夹具的验证边界见 [#209](https://github.com/lovelybowen/DarwinDex/issues/209)。

使用官方 `gh stack` 扩展管理原生关系。对已用 Git 建立的线性分支，按自底向上顺序执行 `gh stack init --base master <下层分支> <上层分支>`。先核对每层的本地提交和自查记录，再执行 `gh stack submit --auto` 创建草稿。取得全部 PR 编号后按[交付清单](../agents/issue-tracker.md#多-pr-交付清单)登记并更新各层正文。逐个用 `gh pr ready` 从草稿转为正式 PR，确认最新两项检查均已触发。主干或下层变化后先停顶层自动合并，更新整条受影响分支链，重新验证、自查并更新同一份登记和各层正文。

### 按差异选取应用检查

[范围优化 #261](https://github.com/lovelybowen/DarwinDex/issues/261) 在 `Full verification triggers` 按原因列出全量触发路径数量和每组最多三个示例。逐文件列表只显示前 80 项，触发原因统计覆盖完整差异。遇到跨端改动、强制全量或停用分组时先核对这些提示。

PR 摘要列出必跑范围 `Required` 和建议范围 `shadow only`。作业只用必跑范围。建议、抽样标记和夜间对照均不减免检查。[本地入口](#本地复验)独立选取推送前的验证，不能用本地结果缩小 PR 范围。

[验证工作流](../../.github/workflows/verification.yml) 在检出目录外读取当前主干规则，核对累计差异和合并预览。汇总时重算计划并核对提交、运行、尝试次数、阶段和用例回执。缺失主干场景、身份不一致或混用重跑回执均失败。修改工作流本身仍需自查，现有分支保护不能锁定工作流定义。未建立独立可信约束前，不启用新的裁剪。

普通文档的新增、修改、删除和文档间移动只跑基线与依赖审查，仍须通过信息预检。范围包括根目录的 `README.md`、`AGENTS.md`、`GLOSSARY.md` 和 `docs/` 下的 `.md`、`.png`、`.svg`、`.webp`、`.jpg`、`.pdf` 普通文件。`DESIGN.md` 始终全量。移动按删除旧路径和新增新路径分别判断，混合改动同时核对其他文件。

删除非文档文件、文件类型异常、已登记的登录或写入入口等会升级到全量。若自查还发现路径无法识别的风险，先暂停自动合并。让新的候选提交消息单独包含一行 `Verification-Risk: full`，对新提交重验并核对摘要。只编辑 PR 正文不能升级代码验证。需要暂停选取时，在主干规则的 `STOP` 中登记对应分组或 `all`，按门禁改动全量验证和自查。同步所有在途分支再确认结果。测试迁移须先让主干规则能验证新旧用例对应关系。

应用变更中，只有同一前端的已识别文件可以缩小范围，包括 `app/`、`public/` 下的源码、样式、字体和静态资源，以及该端已登记的浏览器测试。可单改测试，也可连同该端代码、文档和项目说明提交。

按[逐例清单](../../ci/test-cases.json)中的直接归属核对 `tests/e2e/<端>/**/*.spec.ts`。路径必须存在且只属于一端，嵌套目录的端名必须匹配。H5 套件运行官网用例，官网测试仍归官网。重命名按删除和新增两条路径核对。删除浏览器测试、改动清单、新增未登记测试、修改其他测试或公共夹具时，PR 均执行全量。

对照建议按以下规则生成。启用远端减量仍需满足 [ADR 0018](../adr/0018-verification-strategy.md#缩小远端范围的条件)。

- 单端只改已识别的样式、字体或静态资源时，建议保留构建和对应浏览器作业，H5 仍跑 camera。路径中的登录或扫描关键字对这些资源只影响必跑范围。混入源码或测试后恢复该端的数据与 Node 检查，敏感代码仍建议全量。
- 清单变更只允许在一个端已有的用例列表末尾追加唯一、非空标题，且同时修改对应测试文件。可随同普通同端代码与文档提交。新增文件、删除、重排、混改其他分组、重复键、未登记路径或风险升级均不能使用本地追加规则。主干已有场景缺失仍阻止通过。
- 离线工具按[已登记模块](#离线工具对照)对照。核对基线中的 `Offline modules verified once` 和应跑模块。只有逐例执行与成功记录完全匹配后才输出各模块通过数。

跨端变更、API、迁移、共享包（含共享字体）、CI、前端配置、应用锁文件、未知路径或无法取得完整差异时执行全量。

| scope | 隔离复验参数 | 构建和浏览器范围 | 数据与接口 |
| --- | --- | --- | --- |
| `[]` | 不执行应用检查 | 仅文档或项目说明 | 无 |
| `["www"]` | `www` | 官网和 H5，跑官网用例，含跨站语言共享 | 拦截玩家请求，无需数据库 |
| `["h5"]` | `h5` | API、H5 和官网，跑管理端以外的用例 | 完整 |
| `["admin"]` | `admin` | API 和管理端，跑管理端授权及会话用例 | 完整 |
| `["application"]` | 不传参数 | 四端、全部浏览器用例、Vercel API 构建 | 完整 |

[契约检查](../../ci/application.sh)先生成并核对工作树，再从 `BASE_SHA` 分别读取玩家和管理端基线。整份契约逐字节一致时直接判等。文件有变化时，按 [#101](https://github.com/lovelybowen/DarwinDex/issues/101) 补充决定先[逐路径核对](../../ci/contract_paths.py)，再执行 `openapi-diff`。

- 只对静态路径判等。要求全局元数据、授权等非模型组件一致，路径下的全部操作、参数、响应和直接或间接引用的本地模型均一致。两边只移除通过核对的同名路径，保留组件定义。可在日志中查看判等范围。
- 新增、删除、变化、带路径参数或无法证明相同的接口交给 `openapi-diff`。不支持的引用形式或文档结构回到原文件比较。生成、读取、判等或兼容检查报错，以及超时均阻止通过。操作日志等含多种响应的接口自身变更时，语义比较仍可能耗时较长。
- 在仓库根目录运行 `PYTHONPATH=ci python3 -m unittest test_contract_paths test_local.ApplicationChecks`，核对引用变化、删除、异常输入和失败传播。

非空范围都要求 build 与 browser 成功，除官网外还要求 data 和 node 成功。H5 和全量还要通过 camera，全量另需 management。各范围在 Lint 和类型检查后执行[独立 Storybook 构建与示例验证](local-development.md#本地-storybook)，报告中须有 `Storybook build` 和 `Storybook examples` 两项。示例不计入下表的应用回归用例。如需在本地复现对应范围，按[隔离复验 PR](local-development.md#隔离复验-pr)传入表中参数，保留两套契约生成及兼容检查、设计校验、ESLint、[依赖检查与规模预警](codebase-architecture.md#检查与预警)和类型检查。完整数据与接口检查使用临时 Supabase、RustFS、模拟邮件和受控家猫，覆盖数据库类型、迁移、队列、游客升级及全部 Node 测试。新增跨端依赖或浏览器测试时，同步核对[用例和服务选择](../../playwright.config.ts)及[范围测试](../../ci/test_verify.py)。

### 离线工具对照

下表的离线工具仅给出选测建议，实际仍跑全量。摘要的 `Expected in baseline` 列出要核对的模块。混改时合并模块，保留受影响端的检查。跨端、未登记脚本、验证规则、验收写入或发布保护仍建议全量。

| 精确路径 | 基线内证据 | 单独变更时的建议 |
| --- | --- | --- |
| `ci/timing.py` | 只读统计运行与重试，`test_timing` 及其调用方测试 `test_cycle` | `offline` |
| `ci/issue_queue.py` | 只读查询任务和交付记录，`test_issue_queue`、`test_delivery` 核对阻塞、暂停与恢复 | `offline` |
| `ci/test_timing.py`、`ci/test_issue_queue.py`、`ci/test_delivery.py` | 相应模块用固定输入或模拟接口执行，含交付、关单和发布拒绝场景 | `offline` |

[基线](../../ci/baseline_tests.py)只发现和运行一次 Python 测试。对上述四个测试模块，按候选源码的类名和方法名逐例核对开始和成功记录。未发现、重复、跳过或失败均不通过。基线对比基准提交，将移除或改名的用例列在日志与摘要中。方法名无法证明断言等价。删改测试时，自查须逐项核对主干原断言和候选断言。未确认时暂停合并。

验证计划不能授权或跳过[官网发布](production.md#website-inputs)。满足 [ADR 0018 的启用条件](../adr/0018-verification-strategy.md#缩小远端范围的条件)前保持原范围。

### 测试发现与迁移核对

[逐例清单](../../ci/test-cases.json)从 #164 开始记录相对路径和断言场景。对照基准为 [dec9f0b 的 tests](https://github.com/lovelybowen/DarwinDex/tree/dec9f0b3a3d30a72226fb4cf0de2201bcedfda10/tests)。该次迁移前后沿用相同文件和用例，跳过项为零。后续增删、改名或拆分时，逐项更新清单，在 PR 说明原场景和新断言的对应关系。不要按最新输出批量覆盖清单。

| 范围 | 基准文件和用例 | 发现与核对 |
| --- | --- | --- |
| Node | 19 个文件，103 条 | [npm test](../../ci/node-tests.mjs) 递归选取 tests、apps、packages 下的 `*.test.ts`，排除隐藏目录、node_modules 和 dist。核对仓库相对路径、名称、次数和 TAP 统计 |
| 官网 | 1 个文件，11 条 | [官网场景](../../tests/e2e/www/website.spec.ts)，保留官网与 H5 语言联动，核对 FAQ、文档与来源返回 |
| H5 | 按清单合计 | 官网 11 条及 H5 用例，排除后台 |
| 后台 | 2 个文件，8 条 | [后台场景](../../tests/e2e/admin/)只启动 API 和后台 |
| 全量浏览器 | 按清单合计 | 相对 tests 目录按路径、分组、用例标题和出现次数核对，嵌套同名文件按所在端区分 |
| 夜间 | 1 个文件，14 条 | [跨端夜间入口](../../tests/e2e/nightly.ts)的 Firefox、WebKit 各 6 条双语入口与 Chromium 两项预算，核对项目名和逐例实跑结果 |

相机按取景、拍照扫描、会话、讲解、额度、结果、恢复、丢弃、卡片和地点拆分。共用[相机夹具](../../tests/fixtures/camera.ts)、[取景和待收藏操作](../../tests/helpers/camera.ts)及[地图检查](../../tests/helpers/map.ts)。[游客快照](../../tests/e2e/h5/capture.spec.ts-snapshots/)随拍摄用例移动，保留原图和容差。

除官网外，数据回归依次检查[队列](../../tests/migration/queue.sql)与切换、[空库和旧库升级](local-development.md#游客样例升级演练)、[游客 API](../../tests/migration/guest-api.ts)及 Node。升级包含旧任务、六张照片、一张插画、未决费用与重复切换。核对报告的 `migrations`，空库安装和旧库升级通过后分别记录 `clean-install`、`guest-upgrade`。浏览器另核对[双语截图与游客快照](#读取-ci-证据)。[证据脚本](../../ci/evidence.py)只接受对应端 e2e 目录下指定文件的证据，迁移游客基线时逐张核对内容。

安装依赖后可用 `python3 ci/discovery_test.py` 单跑夹具。用 `python3 ci/inventory.py --list` 核对五种浏览器范围、camera、player 及相机两组的并集，无需启动服务。全量应用检查包含这两步。列出用例不证明执行成功，各应用范围及[夜间检查](#夜间检查)还核对实际报告。原始报告只在临时目录使用，公开报告用 `missing` 标记清单不符，不上传用例标题或原始数据。

### Node 分片

[分片清单](../../ci/inventory.py)中的 `NODE_FILES` 把入鉴、丢弃、图鉴、成长、资料和发现地点的 6 个文件分给 node。data 运行其余文件。两片都递归发现文件，新文件默认进入 data。用例数按[逐例清单](../../ci/test-cases.json)核对，漏跑、重复、跳过或未登记都会导致验证失败。两片使用独立的数据库和对象存储。

全量和各分片均由[启动器](../../ci/node-tests.mjs)把共享扫描状态的文件交给[同一进程](../../ci/player-tests.mjs)顺序执行，避免并发改写扫描预算、暂停状态和目录。[玩家登录测试](../../tests/api/player/login.test.ts)会触发离线恢复，必须与[注销测试](../../tests/api/profile/deletion.test.ts)串行，避免提前领取同一批私有资源清理任务。玩家契约、游客和存储等独立文件仍可并行。[发现测试](../../ci/discovery_test.py)核对全量和 data 分片的实际进程分组。

[已入鉴夹具](../../tests/fixtures/collection.ts)在同一事务内准备合成记录并调用 `apply_collection`，供成长历史、资料和图鉴读取使用。它不创建图片。原照、头像、扫描次数、入鉴裁决和并发场景使用[玩家夹具](../../tests/fixtures/player.ts)执行上传和实际请求。

本地和夜间默认一次运行所有用例。需要复现 PR 的单片时，在隔离环境分别执行 `bash ci/application.sh application data` 和 `bash ci/application.sh application node`。单片结果不能替代全量。

### 并行准备与缓存

仅当 PR 选中 `www` 时，两个作业各自并行准备。build 先核对契约和设计，再并行运行 Lint 与类型检查，两项通过后才构建 Storybook 并检查示例。browser 同时构建官网和 H5，两端通过后才跑官网全部 11 条用例，核对双语跳转、语言共享和 6 张 W101 截图。任一准备步骤失败都阻止对应作业通过。合并前核对两份独立报告，保留原有检查范围。见[官网试验 #247](https://github.com/lovelybowen/DarwinDex/issues/247)。

PR 基线成功后，按范围在不同 Runner 调用[应用工作流](../../.github/workflows/application.yml)。build 运行契约、设计、Lint、类型和 Storybook，全量时另做 Vercel 构建。data 负责数据库和第一片 Node，全量时还核对发现夹具和浏览器清单。node 独立初始化服务并运行第二片 Node。各浏览器作业自行构建所需应用。需要数据库的作业分别初始化 Supabase 与 RustFS，不传递凭据或复用数据。本地和夜间沿用[应用脚本](../../ci/application.sh)的完整执行路径。

浏览器作业按[用例清单](../../ci/inventory.py)分配。每个作业使用一个 Worker。官网或后台单端 PR 仅用 browser 执行该端浏览器套件。H5 与全量 PR 按下表运行，逐例核对每片结果，缺失、重复、跳过和未登记均阻止合入。

| 作业 | 适用范围 | 浏览器用例与证据 |
| --- | --- | --- |
| browser | H5、全量 | player 含官网与 H5 语言联动、W101 和 H101 截图及四项游客快照。H5 构建等待隔离匿名密钥 |
| camera | H5、全量 | [相机场景](../../tests/e2e/h5/camera/)共 10 个文件、60 条。H5 单独运行 58 条模拟交互，H5 和 API 一起运行 2 条集成场景 |
| management | 全量 | 后台 9 条和 A101 截图，覆盖同邮箱撤权隔离及核权、退出重试，临时关闭注册仅影响本作业的数据库 |

用 `bash ci/application.sh application camera` 复现分组。隔离环境并行启动 Supabase 和 RustFS，二者成功后才初始化桶。预拉取只下载本机缺少的指定版本镜像，失败时由正常启动重试。不同作业不共享容器、数据库或凭据。

构建和 Chromium 就绪后，`camera-mock` 只启动 H5，运行标记为 `@mock` 的用例，可与服务准备重叠。模拟组与服务均成功后，`camera-live` 运行其余用例。未标记的新用例默认进入集成组。两组各自写入临时报告，校验分组标记、非空、执行状态和合计清单。缺失任一报告或任一阶段失败均阻止通过。对外沿用一个 camera 回执。本地和夜间全量仍在同一隔离库串行执行完整浏览器套件。

主干的根锁文件或[缓存工作流](../../.github/workflows/npm-cache.yml)变更时预热 npm 下载缓存。PR 按根锁文件恢复，始终执行 `npm ci --prefer-offline`。未命中时正常下载。缓存不包含 node_modules、测试数据或服务凭据。

## 夜间检查

[夜间工作流](../../.github/workflows/nightly.yml)仅在本仓库 master 执行。计划时间为每天 UTC 19:23（北京时间次日 03:23）。手动复验使用 `gh workflow run nightly.yml --ref master`，在 Actions 的 Nightly verification 里查看这次提交和分项结果。两项检查并行，均不等待生产资源或使用生产凭据。

- **regression**　对比上次成功的主干夜间提交，首次或无新提交时对比当前提交的第一父提交。每次跑基线和完整 application，不依赖 PR 裁剪，保留 7 天脱敏报告与截图。PR 的增量依赖审查与单独 CodeQL 扫描继续执行。
- **browsers**　独立构建三端，使用未登录响应。Firefox、WebKit 复验 W101、H101、A101 的双语布局。Chromium 以英文 390 × 884、减少动效、本机回环网络，在三个新会话中分别打开官网菜单或勾选登录协议。用 web-vitals 记录 LCP、INP 和 CLS，按各项中位数与[预算](darwindex-1.0-acceptance.md#verification)比较。缺值或超限失败。实测只覆盖这些交互，不能推断线上分位数、相机或真机表现。
- **track**　仅此作业可写 Issue。按失败任务建立一张机器人故障单，后续失败追加运行链接。该项恢复后先评论再关闭。取消不记为恢复，旧运行重试不覆盖更新的结果。检查异常先看对应提交的摘要和阶段日志，修复通过 PR 合入后在 master 手动重验。核心失败还影响[业务发布](production.md)。

本地重现扩展检查时，先按本地开发指南构建三端并释放服务端口。也可用下列命令独立复验。浏览器依赖安装可能需要主机管理员权限。

```bash
npm ci --prefer-offline
npm ci --prefix ci/metrics --ignore-scripts --no-audit --no-fund
node_modules/.bin/playwright install --with-deps --only-shell chromium firefox webkit
NEXT_PUBLIC_API_URL=http://127.0.0.1:56324 npm run build -w @darwindex/www -w @darwindex/h5 -w @darwindex/admin
bash ci/metrics/run.sh
```

## 读取 CI 证据

打开 PR checks 的 verification 摘要，先核对头提交、合并预览、范围和必需任务。基线报告脚本测试数。应用检查实际启动后，各分项摘要记录阶段耗时、退出码和测试统计。每个选中作业必须通过本地证据核验、交付独立产物，并向 verification 返回相同运行号、基准、头提交、合并预览和范围下对应分项的成功记录。正常完成或失败时从 Actions 下载 `evidence-分项-运行号-尝试次数`，保留 7 天。只改文档、启动前失败或取消时可能没有应用产物，须核对任务状态。

[报告生成器](../../ci/evidence.py)写入 `report.json`。其中 `passed` 仅针对本次应用范围及 `part` 分项（本地与夜间为 all），`exit_code` 是生成报告前的脚本退出码。核对 `missing`、`phases`、`node` 和 `browser`。未运行的套件记为 null。失败定位按阶段退出码、浏览器用例文件和行号查原任务。缺少要求的截图或回归记录会使应用检查失败。测试统计和工程截图可供填写[验收记录](../agents/issue-tracker.md#acceptance)，业务实得、自查和待验范围仍需逐项核实。

| 范围 | 双语工程截图 | 游客像素回归 |
| --- | --- | --- |
| www | W101 共 6 张 | 不运行 |
| admin | A101 共 4 张 | 不运行 |
| h5 | W101、H101 共 12 张 | 拍摄和卡片中英文各 1 张 |
| application | W101、H101、A101 共 16 张 | 拍摄和卡片中英文各 1 张 |

[入口检查](../../tests/helpers/entry.ts)使用全新会话、空表单和受控未登录响应。文件名依次记录页面编号、语言、视口和根字号百分比。W101、H101 覆盖 390 × 884、320 × 568、640 × 320，A101 覆盖 1440 × 960、800 × 420。每组首个视口为 100%，其余为 125%。检查关键文案、语言、页面宽度和主操作可见性。截图只作工程记录。已有四份游客样例沿用原比较容差，失败时附上 Playwright 实际生成的预期图、实得图和差异图。CI 不更新基线，新增基线遵循[人工确认流程](visual-verification.md#三图对照与自查)。

仅允许公开上述工程截图、受控样例差异和脱敏统计。不得上传整个测试目录、原始报告、Trace、请求响应、真实邮箱、签名地址、玩家素材或私有画布。调试步骤见[本地报告](local-development.md#本地报告)。

## 1.0 任务如何验收

- **物种目录**　按 [ADR 0009](../adr/0009-catalog-publication.md)，管理员通过后台和 API 维护数据库中的草稿与版本。随实现验证审核、发布、暂停和回滚，按 [UAT-52](../product/darwindex-1.0-prd.md#uat-52) 和 [UAT-53](../product/darwindex-1.0-prd.md#uat-53) 留证。
- **界面**　按[页面编号](../product/screens-1.0.md)查 [Stitch 私有画布](../product/screen-map.md#v1-canvas)，分别报告[原稿一致性检查](visual-verification.md#source-review)与工程还原结论。附上确认的修订和同步状态、逐状态三图、评分、视觉自查与对应 UAT 结论。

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

## 比较 PR 检查耗时

登录 gh 后执行 `python3 ci/timing.py --limit 15`，只读查询最近 15 次已结束的 PR 代码检查。也可以重复传入 `--run 50250910201` 等运行编号重现一组样本。输出 JSON，按基线日志中对应头提交的范围分为 docs、www、h5、admin、application。缺少唯一标记的记录归 unknown，不能用于证明全量提速。命令只在内存中读取基线日志，不输出日志原文。

- `attempts` 按运行列出每次尝试。首次耗时从创建到最后更新，包含首次排队。重跑从该次开始计时。首个 Job 启动前的间隔记为 queue_s。各 Job 的 setup_s 只统计初始化、检出、Node 设置和 npm 安装步骤，脚本内部准备时间查阶段报告。
- `critical_path` 按现有依赖图列出最后完成的上游及前后检查。Runner 分钟数按实际执行区间相加，含并行消耗，不含排队和计费取整。
- `total` 与 `scopes` 的中位数和 P90（最近秩）只统计首次成功运行。每次尝试均计入状态分布，失败率为失败次数除以成功与失败次数之和，取消另列。验收时另核对连续性、重跑、不同头提交和未分类记录。

## 交付时间线

分开记录交付等待与机器用量。`parallel/任务号-说明` 自动绑定任务号。其他分支在对应工作树设置 `DARWINDEX_ISSUE`。验证命令仍按[本地复验](#本地复验)选一次。以下用 #239 示意，自查和推送标记仅在专项诊断时使用。

```bash
export DARWINDEX_ISSUE=239
bash ci/local.sh --full
```

- 本地入口按 UTC 记录开始和完成、退出码、实际启动的全量应用检查、发生争用时的锁等待。单机耗时以单调时钟计毫秒。未取得编号时不记。记录失败不改变检查结论。
- 日常无需手写时间。GitHub 自动记录领取、PR 创建、检查、合入和关单。缺失的自查及推送时间留空。需要细分时，在自查起止分别用 `python3 ci/local_event.py review_start` 和 `python3 ci/local_event.py review_end`。实际推送成功后用 `python3 ci/local_event.py push`。事件只记录时间与提交，不能代替自查结论。
- 用 `git rev-parse --git-path "darwindex-$DARWINDEX_ISSUE.jsonl"` 定位本工作树的事件文件。保留到复盘完成。结束该任务后执行 `unset DARWINDEX_ISSUE`，避免下一个任务误记。跨工作树时只合并同一任务的原始记录，每个文件只读一次。

关单后用 [cycle.py](../../ci/cycle.py) 只读查询。历史任务缺少本地记录时省略 `--events`。下例回放 #210，当前票使用自己的编号、PR 和工作流运行号。

```bash
report=$(mktemp)
python3 ci/timing.py --run 50286948849 --artifacts > "$report"
python3 ci/cycle.py --issue 210 --pr 220 --timing "$report"
```

- 多 PR 重复传 `--pr`。本地事件通过 `--events 文件路径` 读取。首次 `local_start` 表示候选就绪，之后的失败或补交不重置。领取至关闭、首次就绪至关闭、最终提交至关闭各自取时间差。未关闭时另列在途秒数，不能把缺失时间算成零。
- `accepted_at` 只认能匹配所列 PR、合并提交和头提交的机器人记录。只读统计不替代[验收核验](../agents/issue-tracker.md#acceptance)。历史提交时间可能受变基影响，不能代替首次就绪或编码时长。
- 可选的 `--artifacts` 只读产物元数据。每次运行的 `run_artifact_bytes` 只在最后一次尝试记录一次。缺少可核对的清单时为 `null`。可见产物大小不等于网络流量或计费量。
- `observed_runner_min` 只统计输入报告能匹配的代码检查，含并行作业、重跑和取消。复盘时用 `--run` 列齐各 PR 所有版本的运行号。缺少运行或只传最终成功记录会低估成本。不要将代码检查时间再次加到 PR 等待时间中。统计查询不接入必需检查。

## 回放交付与发布保护

在仓库根目录运行下列离线检查。它们使用合成事件，不写 GitHub 或生产环境。

```bash
PYTHONPATH=ci python3 -B -m unittest test_acceptance test_stack_target test_delivery test_issue_queue test_release_check
```

混合交付场景让一个独立 PR 先合入，再核对真实依赖形态的两层提交。下层变化或检查失败时不得关单，任务暂停后应能读回所有层。模拟验收评论已写但确认超时时，重试只补关单。发布前另行检查两层的文件树、合并父链和每层的两项检查。

只读核验兼容 ADR 0020 前的独立评审记录。新 PR 使用开发者自查格式。核对本仓历史交付时，先从验收记录取得最终 PR 的头提交和实际合并提交，再用下列只读入口。对比验收评论、关单原因和官网来源，不能据此认定官网已部署。业务发布另查夜间核心结果。

```bash
python3 ci/issue_queue.py verify "$issue" "$pr" "$head_sha"
GITHUB_REPOSITORY=lovelybowen/DarwinDex GITHUB_SHA="$merged" python3 ci/release_check.py website
```

无法核对原生堆叠时，暂停受影响的自动合并并保留任务。按[多 PR 交付清单](../agents/issue-tracker.md#多-pr-交付清单)核对已合入部分，余下的改动依次基于最新主干提交、复验和自查。仅关闭本次任务中自己提交且确认废弃的未合入 PR 并更新同一份登记，已合入层须继续留证。不得以改投主干为由沿用旧提交的验证结果。
