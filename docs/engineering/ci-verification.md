# CI 检查范围与证据

推送前按[本地复验](pr-verification.md#本地复验)选择命令。查运行结果先读[CI 证据](#读取-ci-证据)。核对发布前提时查[夜间检查](#夜间检查)。

## 按差异选取应用检查

[范围优化 #261](https://github.com/lovelybowen/DarwinDex/issues/261) 在 `Full verification triggers` 按原因列出全量触发路径数量和每组最多三个示例。逐文件列表只显示前 80 项，触发原因统计覆盖完整差异。遇到跨端改动、强制全量或停用分组时先核对这些提示。

PR 摘要列出必跑范围 `Required` 和建议范围 `shadow only`。作业只用必跑范围。建议、抽样标记和夜间对照均不减免检查。[本地入口](pr-verification.md#本地复验)独立选取推送前的验证，不能用本地结果缩小 PR 范围。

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
| `["admin"]` | `admin` | API 和管理端，运行[后台浏览器套件](../../tests/e2e/admin/) | 完整 |
| `["application"]` | 不传参数 | 四端、全部浏览器用例、Vercel API 构建 | 完整 |

[契约检查](../../ci/application.sh)先生成并核对工作树，再从 `BASE_SHA` 分别读取玩家和管理端基线。整份契约逐字节一致时直接判等。文件有变化时，按 [#101](https://github.com/lovelybowen/DarwinDex/issues/101) 补充决定先[逐路径核对](../../ci/contract_paths.py)，再执行 `openapi-diff`。

- 只对静态路径判等。要求全局元数据、授权等非模型组件一致，路径下的全部操作、参数、响应和直接或间接引用的本地模型均一致。两边只移除通过核对的同名路径，保留组件定义。可在日志中查看判等范围。
- 新增、删除、变化、带路径参数或无法证明相同的接口交给 `openapi-diff`。不支持的引用形式或文档结构回到原文件比较。生成、读取、判等或兼容检查报错，以及超时均阻止通过。操作日志等含多种响应的接口自身变更时，语义比较仍可能耗时较长。
- 在仓库根目录运行 `PYTHONPATH=ci python3 -m unittest test_contract_paths test_local.ApplicationChecks`，核对引用变化、删除、异常输入和失败传播。

非空范围都要求 build 与 browser 成功，除官网外还要求 data 和 node 成功。H5 和全量还要通过 camera，全量另需 management。各范围在 Lint 和类型检查后执行[独立 Storybook 构建与示例验证](local-development.md#本地-storybook)，报告中须有 `Storybook build` 和 `Storybook examples` 两项。示例不计入下表的应用回归用例。如需在本地复现对应范围，按[隔离复验 PR](local-development.md#隔离复验-pr)传入表中参数，保留两套契约生成及兼容检查、设计校验、ESLint、[依赖检查与规模预警](codebase-architecture.md#检查与预警)和类型检查。完整数据与接口检查使用临时 Supabase、RustFS、模拟邮件和受控家猫，覆盖数据库类型、迁移、队列、游客升级及全部 Node 测试。新增跨端依赖或浏览器测试时，同步核对[用例和服务选择](../../playwright.config.ts)及[范围测试](../../ci/test_verify.py)。

## 离线工具对照

下表的离线工具仅给出选测建议，实际仍跑全量。摘要的 `Expected in baseline` 列出要核对的模块。混改时合并模块，保留受影响端的检查。跨端、未登记脚本、验证规则、验收写入或发布保护仍建议全量。

| 精确路径 | 基线内证据 | 单独变更时的建议 |
| --- | --- | --- |
| `ci/timing.py` | 只读统计运行与重试，`test_timing` 及其调用方测试 `test_cycle` | `offline` |
| `ci/issue_queue.py` | 只读查询任务和交付记录，`test_issue_queue`、`test_delivery` 核对阻塞、暂停与恢复 | `offline` |
| `ci/test_timing.py`、`ci/test_issue_queue.py`、`ci/test_delivery.py` | 相应模块用固定输入或模拟接口执行，含交付、关单和发布拒绝场景 | `offline` |

[基线](../../ci/baseline_tests.py)只发现和运行一次 Python 测试。对上述四个测试模块，按候选源码的类名和方法名逐例核对开始和成功记录。未发现、重复、跳过或失败均不通过。基线对比基准提交，将移除或改名的用例列在日志与摘要中。方法名无法证明断言等价。删改测试时，自查须逐项核对主干原断言和候选断言。未确认时暂停合并。

验证计划不能授权或跳过[官网发布](production.md#website-inputs)。满足 [ADR 0018 的启用条件](../adr/0018-verification-strategy.md#缩小远端范围的条件)前保持原范围。

## 测试发现与迁移核对

[逐例清单](../../ci/test-cases.json)从 #164 开始记录相对路径和断言场景。对照基准为 [dec9f0b 的 tests](https://github.com/lovelybowen/DarwinDex/tree/dec9f0b3a3d30a72226fb4cf0de2201bcedfda10/tests)。该次迁移前后沿用相同文件和用例，跳过项为零。后续增删、改名或拆分时，逐项更新清单，在 PR 说明原场景和新断言的对应关系。不要按最新输出批量覆盖清单。

| 范围 | 基准文件和用例 | 发现与核对 |
| --- | --- | --- |
| Node | 19 个文件，103 条 | [npm test](../../ci/node-tests.mjs) 递归选取 tests、apps、packages 下的 `*.test.ts`，排除隐藏目录、node_modules 和 dist。核对仓库相对路径、名称、次数和 TAP 统计 |
| 官网 | 1 个文件，11 条 | [官网场景](../../tests/e2e/www/website.spec.ts)，保留官网与 H5 语言联动，核对 FAQ、文档与来源返回 |
| H5 | 按清单合计 | 官网 11 条及 H5 用例，排除后台 |
| 后台 | 2 个文件，8 条 | [后台场景](../../tests/e2e/admin/)只启动 API 和后台。当前数量用 `DARWINDEX_E2E=admin npx playwright test --list` 查看 |
| 全量浏览器 | 按清单合计 | 相对 tests 目录按路径、分组、用例标题和出现次数核对，嵌套同名文件按所在端区分 |
| 夜间 | 1 个文件，14 条 | [跨端夜间入口](../../tests/e2e/nightly.ts)的 Firefox、WebKit 各 6 条双语入口与 Chromium 两项预算，核对项目名和逐例实跑结果 |

相机按取景、拍照扫描、会话、讲解、额度、结果、恢复、丢弃、卡片和地点拆分。共用[相机夹具](../../tests/fixtures/camera.ts)、[取景和待收藏操作](../../tests/helpers/camera.ts)及[地图检查](../../tests/helpers/map.ts)。[游客快照](../../tests/e2e/h5/capture.spec.ts-snapshots/)随拍摄用例移动，保留原图和容差。

除官网外，数据回归依次检查[队列](../../tests/migration/queue.sql)与切换、[空库建表和样例隔离](local-development.md#验证空库建表与游客样例隔离)、[游客 API](../../tests/migration/guest-api.ts)及 Node。升级包含旧任务、六张照片、一张插画、未决费用与重复切换。核对报告的 `migrations`，空库安装和旧库升级通过后分别记录 `clean-install`、`guest-upgrade`。浏览器另核对[双语截图与游客快照](#读取-ci-证据)。[证据脚本](../../ci/evidence.py)只接受对应端 e2e 目录下指定文件的证据，迁移游客基线时逐张核对内容。

安装依赖后可用 `python3 ci/discovery_test.py` 单跑夹具。用 `python3 ci/inventory.py --list` 核对五种浏览器范围、camera、player 及相机两组的并集，无需启动服务。全量应用检查包含这两步。列出用例不证明执行成功，各应用范围及[夜间检查](#夜间检查)还核对实际报告。原始报告只在临时目录使用，公开报告用 `missing` 标记清单不符，不上传用例标题或原始数据。

## Node 分片

[分片清单](../../ci/inventory.py)中的 `NODE_FILES` 把入鉴、丢弃、图鉴、成长、资料和发现地点的 6 个文件分给 node。data 运行其余文件。两片都递归发现文件，新文件默认进入 data。用例数按[逐例清单](../../ci/test-cases.json)核对，漏跑、重复、跳过或未登记都会导致验证失败。两片使用独立的数据库和对象存储。

全量和各分片均由[启动器](../../ci/node-tests.mjs)把共享扫描状态的文件交给[同一进程](../../ci/player-tests.mjs)顺序执行，避免并发改写扫描预算、暂停状态和目录。[玩家登录测试](../../tests/api/player/login.test.ts)会触发离线恢复，必须与[注销测试](../../tests/api/profile/deletion.test.ts)串行，避免提前领取同一批私有资源清理任务。玩家契约、游客和存储等独立文件仍可并行。[发现测试](../../ci/discovery_test.py)核对全量和 data 分片的实际进程分组。

[已入鉴夹具](../../tests/fixtures/collection.ts)在同一事务内准备合成记录并调用 `apply_collection`，供成长历史、资料和图鉴读取使用。它不创建图片。原照、头像、扫描次数、入鉴裁决和并发场景使用[玩家夹具](../../tests/fixtures/player.ts)执行上传和实际请求。

本地和夜间默认一次运行所有用例。需要复现 PR 的单片时，在隔离环境分别执行 `bash ci/application.sh application data` 和 `bash ci/application.sh application node`。单片结果不能替代全量。

## 并行准备与缓存

仅当 PR 选中 `www` 时，两个作业各自并行准备。build 先核对契约和设计，再并行运行 Lint 与类型检查，两项通过后才构建 Storybook 并检查示例。browser 同时构建官网和 H5，两端通过后才跑官网全部 11 条用例，核对双语跳转、语言共享和 6 张 W101 截图。任一准备步骤失败都阻止对应作业通过。合并前核对两份独立报告，保留原有检查范围。见[官网试验 #247](https://github.com/lovelybowen/DarwinDex/issues/247)。

PR 基线成功后，按范围在不同 Runner 调用[应用工作流](../../.github/workflows/application.yml)。build 运行契约、设计、Lint、类型和 Storybook，全量时另做 Vercel 构建。data 负责数据库和第一片 Node，全量时还核对发现夹具和浏览器清单。node 独立初始化服务并运行第二片 Node。各浏览器作业自行构建所需应用。需要数据库的作业分别初始化 Supabase 与 RustFS，不传递凭据或复用数据。本地和夜间沿用[应用脚本](../../ci/application.sh)的完整执行路径。

浏览器作业按[用例清单](../../ci/inventory.py)分配。每个作业使用一个 Worker。官网或后台单端 PR 仅用 browser 执行该端浏览器套件。H5 与全量 PR 按下表运行，逐例核对每片结果，缺失、重复、跳过和未登记均阻止合入。

| 作业 | 适用范围 | 浏览器用例与证据 |
| --- | --- | --- |
| browser | H5、全量 | player 含官网与 H5 语言联动、W101 和 H101 截图及四项游客快照。H5 构建等待隔离匿名密钥 |
| camera | H5、全量 | [相机场景](../../tests/e2e/h5/camera/)共 10 个文件、60 条。H5 单独运行 58 条模拟交互，H5 和 API 一起运行 2 条集成场景 |
| management | 全量 | 后台套件和 A101 截图，覆盖授权与会话、概览与报表、列表与详情、设置、物种制作与审核。临时关闭注册仅影响本作业的数据库 |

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
