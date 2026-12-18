# PR 验证与合并

每张 Issue 在一次开发会话中从最新 `origin/master` 新建独立分支。本地验证、评审通过后推送，向 `master` 创建一个 PR。禁止直接推送、强推或删除主干。[验证工作流](../../.github/workflows/verification.yml)在 PR 合并预览上运行，按目标分支和 PR 最新提交的完整差异选择检查。

## 合入前的两项检查

- **verification** 汇总代码检查。基线和 GitHub Dependency Review 并行，每次代码验证都必须成功。依赖图发现新增高危或严重漏洞时阻止合入，覆盖运行、开发和未知范围。存量风险在 Dependabot 告警中跟踪。应用检查按完整差异选取。在 Actions 的 application 摘要查看各阶段的秒数和退出码。部分阶段同时执行，耗时不能相加。评估合入等待时用整个 PR checks 从创建到完成的时长，另记排队和 npm 安装时间。
- **[pr-metadata](../../.github/workflows/pr-metadata.yml)** 只读核对[可选验收记录](../agents/issue-tracker.md#acceptance)。只有信息预检监听编辑事件。只改标题或正文时，正在运行或已完成的 verification 保持有效。若从其他目标分支改投 master，预检会提示关闭再重新打开该 PR，或推送新提交，以触发针对 master 的代码验证。验收信息错误只需更正描述，代码检查失败仍须修复代码或排查原运行。
- **仓库设置**　master 规则集要求分支最新，以上两项均由 GitHub Actions 提供。保持依赖图和 Dependabot 告警开启。[CodeQL](../../.github/workflows/codeql.yml) 在主干更新和每周一 UTC 05:17 扫描 Actions、JavaScript/TypeScript 和 Python，也可手动运行。在 Security 查看结果，扫描不占用 PR 必需检查时间。

## 本地复验

在干净的 Linux x64 检出中准备 Git、Bash、Python 3.12+、pip、Node.js 22.22+、curl 和 tar。检查已提交的改动。应用检查先按[本地开发](local-development.md#隔离复验-pr)安装依赖，全量检查还需 Docker、Chromium 和空闲端口。

```bash
git fetch origin master
bash ci/local.sh  # 高风险或不明范围改用 bash ci/local.sh --full
```

[本地脚本](../../ci/local.sh)按完整差异判断范围。两条命令选一条，自动命中 application 已覆盖全量。每次始终执行[基线](../../ci/baseline.sh)。基线在本地按 SHA-256 缓存三个工具的压缩包，每次重新校验后解压。缓存缺失或校验不符时重新下载。GitHub Actions 直接下载并校验。基线检查差异格式、敏感信息、工作流、设计规范、文档相对路径和 CI 脚本。页内锚点和外部链接需另行核对。

复查前重新获取主干。相同工作树、HEAD 和 origin/master 且验证环境未变时，可在所选命令后加 `--reuse`。全量阶段会核对上次本地成功报告的摘要、两个提交和检查结果，命中时输出报告路径。缺失、损坏、上次全量失败或版本变化时重新执行。报告仅在本工作树 Git 目录保留最新一份。依赖、环境或测试配置改变时省略该选项。指定 [EVIDENCE_DIR](local-development.md#本地报告) 始终新跑并生成完整产物。复用仅限本地全量阶段，专项、独立评审和远端检查照常执行。

| 风险与范围 | 推送前本地检查 | PR |
| --- | --- | --- |
| 文档或项目说明 | 基线，核对变更条款和引用 | 基线、增量依赖和信息预检 |
| 普通单端 `www`、`h5`、`admin` | 基线、设计、Lint、类型，另行验证受影响入口和异常路径，界面变更保留完整视觉评审 | 按下表执行完整适用套件 |
| `application`、未知范围 | 自动执行基线和隔离全量，再做专项 | 全量 |
| 权限、身份、隐私、费用、数据写入等高风险语义 | 即使只改单端文件也用 `bash ci/local.sh --full` 并复验专项 | 仍按完整差异选取 |

[ADR 0015](../adr/0015-nightly-verification.md) 要求独立评审复核风险分级。路径不能判定全部业务风险。PR 正文分别记录实际本地命令、专项结论和 CI 负责的范围。检查报错时先读摘要、失败阶段和单个用例，保留需要复现的上下文。未涉及的成功步骤无需代理逐行复述。

### 按差异选取应用检查

以 [scope](../../ci/verify.py) 的输出为准。仅当应用改动全部是同一前端 `app/` 或 `public/` 下已识别的源码、样式、字体或静态资源时才缩小范围。测试文件、未识别的扩展名和管理端共用的 H5 字体回退全量。重命名按删除和新增两个路径核对。文档和项目说明可随同前端改动。跨应用变更、API、迁移、共享包、测试、CI、前端配置、应用锁文件、未知路径或无法取得完整差异时执行全量。

| scope | 隔离复验参数 | 构建和浏览器范围 | 数据与接口 |
| --- | --- | --- | --- |
| `[]` | 不执行应用检查 | 仅文档或项目说明 | 无 |
| `["www"]` | `www` | 官网和 H5，跑官网用例，含跨站语言共享 | 拦截玩家请求，无需数据库 |
| `["h5"]` | `h5` | API、H5 和官网，跑管理端以外的用例 | 完整 |
| `["admin"]` | `admin` | API 和管理端，跑管理端授权及会话用例 | 完整 |
| `["application"]` | 不传参数 | 四端、全部浏览器用例、Vercel API 构建 | 完整 |

非空范围都要求远端 application 成功。如需在本地复现对应范围，按[隔离复验 PR](local-development.md#隔离复验-pr)传入表中参数，保留两套契约生成及兼容检查、设计校验、ESLint、[依赖检查与规模预警](codebase-architecture.md#检查与预警)和类型检查。完整数据与接口检查使用临时 Supabase、RustFS、模拟邮件和受控家猫，覆盖数据库类型、迁移、队列、游客升级及全部 Node 测试。新增跨端依赖或浏览器测试时，同步核对[用例和服务选择](../../playwright.config.ts)及[范围测试](../../ci/test_verify.py)。

### 测试发现与迁移核对

[逐例清单](../../ci/test-cases.json)从 #164 开始记录相对路径和断言场景。对照基准为 [dec9f0b 的 tests](https://github.com/lovelybowen/DarwinDex/tree/dec9f0b3a3d30a72226fb4cf0de2201bcedfda10/tests)。该次迁移前后沿用相同文件和用例，跳过项为零。后续增删、改名或拆分时，逐项更新清单，在 PR 说明原场景和新断言的对应关系。不要按最新输出批量覆盖清单。

| 范围 | 基准文件和用例 | 发现与核对 |
| --- | --- | --- |
| Node | 11 个文件，99 条 | [npm test](../../ci/node-tests.mjs) 递归选取 tests、apps、packages 下的 `*.test.ts`，排除隐藏目录、node_modules 和 dist。核对仓库相对路径、名称、次数和 TAP 统计 |
| 官网 | 1 个文件，6 条 | 根目录 website.spec.ts 和 e2e/www，保留官网与 H5 语言联动 |
| H5 | 9 个文件，114 条 | 官网 6 条及 H5 108 条，排除后台 |
| 后台 | 2 个文件，8 条 | 根目录 admin.spec.ts、admin-session.spec.ts 和 e2e/admin |
| 全量浏览器 | 11 个文件，122 条 | 相对 tests 目录按路径、分组、用例标题和出现次数核对，嵌套同名文件按所在端区分 |
| 夜间 | 1 个文件，14 条 | nightly.ts 的 Firefox、WebKit 各 6 条双语入口与 Chromium 两项预算，核对项目名和逐例实跑结果 |

除官网外，应用回归依次检查[队列](../../tests/queue.sql)与切换、[空库和旧库升级](local-development.md#游客样例升级演练)、[游客 API](../../tests/guest-api.ts)、Node 和浏览器。升级包含旧任务、六张照片、一张插画、未决费用与重复切换。核对报告的 `migrations`，空库安装和旧库升级通过后分别记录 `clean-install`、`guest-upgrade`。浏览器另核对[双语截图与游客快照](#读取-ci-证据)。[证据脚本](../../ci/evidence.py)仅接受指定旧路径及对应端 e2e 目录下的明确路径，迁移游客基线时逐张核对内容。

安装依赖后可用 `python3 ci/discovery_test.py` 单跑夹具。在已加载 `source tests/local.sh` 的本地环境用 `python3 ci/inventory.py --list` 核对五种浏览器范围。全量应用检查包含这两步。列出用例不证明执行成功，各应用范围及[夜间检查](#夜间检查)还核对实际报告。原始报告只在临时目录使用，公开报告用 `missing` 标记清单不符，不上传用例标题或原始数据。

### 并行准备与缓存

[应用脚本](../../ci/application.sh)在安装 Chromium 的同时检查契约，随后让隔离环境启动与静态检查、独立构建并行。H5 游客回归需等隔离匿名密钥就绪。管理端测试会临时关闭玩家注册，共用数据库的浏览器用例保持串行。镜像预拉取可回退到正常启动，服务启动和所选检查失败仍阻止合入。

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

<a id="parallel"></a>

## 并行开发与合入顺序

同一协调会话分派的并行任务共用一个合入顺序。各票可以同时编码、提交到本地、运行专项和预审。**每次只通知一票进入最终验证、独立评审、推送和自动合并**。这样后面的分支可以一次同步前面几票的结果。单票沿用下方流程。

1. **排顺序**　按用户指定的顺序和已确认的依赖执行。依赖未合入的接口或迁移时，等前置验收通过再分派。有共享改动但能独立交付时，优先合入公共契约、数据库基础变更或公共模块，记录后续要复验的调用方。其余优先选已准备好的一票。遇阻可调整无依赖任务的顺序，先确认原会话已停在推送前或已取消自动合并，遵守指定顺序和暂停条件。
2. **交接**　协调会话回查各票最新提交、在途 PR 和自动合并状态，按下文检查改动。记录当前 Issue、任务 SHA 和主干 SHA，通知原开发会话。其他票留在本地，不因每次主干更新而逐票重跑。若已有多张 PR，先协调原会话暂停本批尚未轮到的自动合并并回读状态。外部 PR 不在调度范围内。
3. **同步与复验**　当前开发会话重新获取主干。主干或任务提交变化时重新核对顺序和差异。已有自动合并先按下文取消并核实。未推送的独立分支可用 `git rebase origin/master`，已推送的分支可用 `git merge origin/master` 保留远端历史。逐处核对两票的验收条件，保留双方行为，生成文件从源文件重新生成。需求互斥时暂停该票，列出冲突条款请维护者决定。
4. **交叉场景**　即使 Git 能直接合并，也要核对接口调用、迁移顺序、状态和测试清单。例如前票支持换号，后票展示识别结果，就要验证换号后旧请求返回时不会展示上一账号的结果。将场景和实测写进 PR。按最新完整差异执行本地验证、专项和独立评审，刷新验收记录中的头提交，再按下文启用自动合并。等待中若主干再次前进，只让当前票重新同步和复验。
5. **移交下一票**　确认实际合入，按[验收约定](../agents/issue-tracker.md#acceptance)核实验收和阻塞状态。记录结果，移除已合入的提交，重新获取主干并检查剩余任务。待验或状态不明时保留该票记录，先核实再恢复，不能据此启动后继。

### 只读检查已提交的改动

在协调工作树执行。按拟合入顺序传入本地已有的完整提交号，以下以两票为例。

```bash
git fetch origin master
python3 ci/issue_queue.py integration "$first_sha" "$second_sha"
```

- 对照输出 `master` 和 `queue` 中的 `head` 核对本轮快照。首票 `sync` 表示落后主干，先同步再复查，`review` 表示已跟上主干，可开始最终复验。其他票均为 `wait`。`behind` 表示分支是否缺少主干提交。
- `master_overlap` 列出从共同祖先起双方都改过的路径，`shared_paths` 列出多票共同改动的路径和提交。重命名按删除和新增两端比较。路径重叠只提示复核，无法判定文本冲突或跨文件业务冲突。
- 命令仅检查本地提交，不读取未提交改动，也不授予合并权限。获取失败、提交缺失或检查非零退出时先查明原因。尚未提交的任务按预计改动评估。

<a id="multi-host"></a>

### 多台主机如何交接

独立克隆、远程主机和云端任务无法依赖同一份 Git 对象、本地记录或文件锁。**同批跨主机执行时，使用 [#42](https://github.com/lovelybowen/DarwinDex/issues/42) 下唯一一条有效的协调评论**。各主机分别从最新主干运行 `integration` 检查本票，回报主干 SHA、分支、头 SHA 和 `git diff --no-renames --name-only origin/master...HEAD` 的改动路径。协调会话按同一基准比对。路径涉及私有信息时仅在获准渠道核对。各机的本地检查锁只负责本机资源。

1. **登记**　分派前用 `gh api repos/lovelybowen/DarwinDex/issues/42/comments --paginate` 查现有记录。已有协调会话时先与其对接。约定一个协调会话用仓库所有者账号维护一条评论，其他执行方只读。新建用 `gh issue comment 42 --body-file "$file"`，更新用 `gh api --method PATCH "repos/lovelybowen/DarwinDex/issues/comments/$comment" -F "body=@$file"`。回读后把评论数字 ID、版本和本票编号交给对应会话。评论全文按下例填写，替换示例值。只读推荐和演练不写评论。

```text
<!-- darwindex-integration -->
{"revision":1,"order":[49,56],"current":{"issue":49,"branch":"issue-49","head":"完整任务提交号","master":"完整主干提交号"}}
```

2. **核对**　`order` 是未完成的合入顺序，`current` 只能指定首票，等待或暂停时填 `null`。每次编辑递增 `revision`，禁止复用。原开发会话在同步前、最终验证前、推送前和启用自动合并前分别执行以下命令。使用本次交接收到的编号和版本，不自行换用新值。

   ```bash
   git fetch origin master &&
   python3 ci/issue_queue.py turn "$issue" "$comment" "$revision"
   ```

   `sync` 仅可同步本票。同步、解冲突或修复后提交号变化，回报新提交，由协调会话刷新记录并重新交接。`review` 才能继续当前步骤，仍需遵守验证、独立评审和远端头提交核对要求。命令失败、主干变化、记录重复或失联时停在当前步骤，不依据缓存继续。

3. **换序与接手**　评论提供共享快照，不能原子锁定 GitHub 合并。换序前先置空 `current`，确认原会话停止且原 PR 未启用自动合并或已合入并核验。失联时保留暂停，不能按超时抢占。换机接手先核对原协调会话已停止、评论、各票负责人、原开发会话回执和 PR 实况，再恢复私有记录。完成本批后移除评论首行标记并保留结论。无共享读写权限时保留分工建议，说明无法确认交接。

<a id="auto-merge"></a>

## 项目代理自动合并

按 [ADR 0012](../adr/0012-agent-auto-merge.md)，提交 PR 的项目代理负责启用自动合并。[并行任务](#parallel)仅当前轮到的票可启用。维护者已授权协调会话接手时，沿用同一 PR 和验证要求。其他 PR 仍由维护者确认。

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
