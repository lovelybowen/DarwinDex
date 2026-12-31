# 本地开发

在仓库根目录使用 Bash、Linux x64、Node.js 22.22+ 和 Docker。所有 npm 工作区共用根目录的锁文件。预留 3000、3043、3048、56320 至 56326 和 [Supabase 辅助端口](../../supabase/config.toml)。

[首次准备](#首次准备) · [启动应用](#启动两端) · [启动管理端](local-walkthroughs.md#走查管理员登录与撤权) · [玩家与后台走查](local-walkthroughs.md) · [修改与复验](#修改与复验) · [停止服务](#停止服务)

## 首次准备

移动代码或测试前，先查[模块归属](codebase-architecture.md)和[测试发现与证据路径](codebase-architecture.md#测试如何迁移)。单独调试组件见[本地 Storybook](#本地-storybook)。

首次安装依赖和下载镜像需要联网。只使用合成数据、本地凭据、邮件捕获和受控模型。

```bash
npm ci
bash tests/local.sh --start
```

[启动脚本](../../tests/local.sh)启动本地 Supabase、Mailpit 与 RustFS，准备[测试桶和家猫样例](../../tests/fixtures/bucket.ts)。每次启动一套服务只执行一次。开发期间可保留服务，直接在终端加载环境。已有数据库需要应用新迁移时见[修改与复验](#修改与复验)。

RustFS 初始化身份负责建桶、分配策略和写入目录样例。应用分别取得 observations 对象读写删除、catalog 对象只读和 catalog 对象仅写三套独立凭据。升级前已在运行的旧容器需先按下文停止本地存储，再重新执行 `bash tests/local.sh --start` 和 `source tests/local.sh`。用 `node --import tsx --test tests/api/storage/storage.test.ts` 复验权限。

## 启动两端

保留本地依赖服务，开两个 Bash 终端。每个终端都要加载[本地环境](../../tests/local.sh)。

**终端一 · API**

```bash
source tests/local.sh
npm run dev -w @darwindex/api
```

只走查管理端时，启动 API 后在另一个终端按[管理员登录](local-walkthroughs.md#走查管理员登录与撤权)启动后台，无需启动 H5。

**终端二 · H5**

```bash
source tests/local.sh
npm run dev -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000
```

打开 [本地 H5](http://127.0.0.1:3000)。显式指定 3000，避免继承 API 的 `PORT=56324`。Next.js 启动时可能在应用目录生成 `AGENTS.md`，项目约定维护在[根目录](../../AGENTS.md)。

<a id="走查邮箱登录"></a>[走查邮箱登录](local-walkthroughs.md#走查邮箱登录)

<a id="走查玩家扫描受理"></a>[走查玩家扫描受理](local-walkthroughs.md#走查玩家扫描受理)

<a id="离线恢复与核账"></a>[离线恢复与核账](local-walkthroughs.md#离线恢复与核账)

<a id="核查私有资产清理"></a>[核查私有资产清理](local-walkthroughs.md#核查私有资产清理)

<a id="走查管理员登录与撤权"></a>[走查管理员登录与撤权](local-walkthroughs.md#走查管理员登录与撤权)

<a id="走查后台设置和物种制作"></a>[走查后台设置和物种制作](local-walkthroughs.md#走查后台设置和物种制作)

## 修改与复验

界面工作从[原稿定位与视觉验收](visual-verification.md)开始。保留未通过状态的对照，等待人工确认后再更新截图基线。

- **契约和设计**　修改[玩家或管理契约](../../packages/contracts/)或 [DESIGN.md](../../DESIGN.md) 后执行 `npm run generate` 和 `node ci/design.mjs`，核对并提交 OpenAPI、两端类型与 CSS 变量的变化。[生成器](../../packages/design/generate.ts)读取文件开头的 YAML，转换颜色、间距、圆角和字体，组件组合不单独生成变量。格式见 [Google Labs 规范](https://github.com/google-labs-code/design.md/blob/main/docs/spec.md)。
- **官网图片**　更新森林、玩法演示、背景或卡片的 WebP 原图后，在仓库根目录执行 `node apps/www/prepare-art.mjs`，核对并一并提交 `apps/www/app/_art/` 中的压缩图。森林图集保持原始坐标，卡片放大仍使用原图。运行 `bash ci/application.sh www` 检查首屏加载、回退和动物交互。
- **数据库**　迁移放入 [supabase/migrations](../../supabase/migrations/)。本地库启动后执行 `node_modules/.bin/supabase migration up --local`，用 `node_modules/.bin/supabase gen types typescript --local --schema public | node_modules/.bin/prettier --no-config --parser typescript > apps/api/src/database.types.ts` 更新并提交 [database.types.ts](../../apps/api/src/database.types.ts)。

如需快速复验，先安装 Chromium，保留依赖服务并停止 API、H5、官网和 Admin 开发进程。以下测试会写入当前开发库，完整 PR 检查请用[隔离复验](#隔离复验-pr)。Playwright 会自行启动构建产物。

```bash
source tests/local.sh
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
```

## 停止服务

```bash
docker stop darwindex-t01-storage
node_modules/.bin/supabase stop
```

RustFS 容器停止后自动移除。下次启动时重新准备测试桶和样图。

## 本地 Storybook

从根目录运行。只看示例无需 Docker、应用服务、环境变量或登录。使用根锁文件，先执行一次 `npm ci --prefer-offline`。

```bash
npm run storybook
# 在 http://127.0.0.1:6006/ 查看，按 Ctrl+C 退出。
npm run build:storybook
# 首次运行浏览器检查时按下节安装 Chromium。
npm run test:storybook
```

[配置](../../tools/storybook/.storybook/main.ts)只收录 [stories](../../tools/storybook/stories) 下的 `*.stories.tsx`。静态产物在 `tools/storybook/storybook-static/`，每次检查前重新构建。工具栏可切换 100% 和 125% 根字号。用 320 × 568 视口、减少动效和键盘复查下表，[Chromium 检查](../../tools/storybook/check.ts)自动验证全部示例。新增示例时同步补检查，脚本会对照构建目录的 `index.json` 核对实跑集合。

| 分组 | 调用处和检查点 |
| --- | --- |
| Shared UI / Design tokens | 三端布局引用的 [设计包](../../packages/design/tokens.css)，核对双语标题和正文。共享组件通过包的公开导出接入示例 |
| Shared UI / Primary action | [共享样式](../../packages/ui/action.module.css)用于[官网](../../apps/www/app/[lang]/page.tsx)直达链接。后台主操作使用[管理端 Button](../../apps/admin/app/_ui/base/button.tsx)。[调用示例](../../tools/storybook/stories/action.stories.tsx)演示双语链接、提交和等待，核对键盘焦点、触控、按压与减少动效 |
| Website / W101 Demo | [官网入口](../../apps/www/app/[lang]/page.tsx)使用的静态演示。切换 English、Chinese，核对图像及三步文案 |
| H5 / H101 Handheld | [玩家登录](../../apps/h5/app/_features/auth/sign-in.tsx)使用的掌机、邮件图标和协议。发送键禁用，状态灯仍可用。用 Enter 打开隐私政策，Esc 返回原链接 |
| H5 / Dex | [图鉴示例](../../tools/storybook/stories/dex.stories.tsx)用[筛选弹窗](../../apps/h5/app/_features/dex/dex-filters.tsx)和[读取反馈](../../apps/h5/app/_ui/read-feedback.tsx)演示双语重试、空结果与加载。Esc 取消草稿并恢复入口焦点，清空名称后应用进入加载态 |
| H5 / Cards | [卡片示例](../../tools/storybook/stories/cards.stories.tsx)复用[个体卡与图鉴的展示逻辑](../../apps/h5/app/_features/cards/index.ts)。核对五档双语标签、英文筛选大小写、林博士讲解与开关焦点。只加载展示代码 |
| Admin / A101 Sign in | [管理入口](../../apps/admin/app/page.tsx)空表单禁用发送。Unavailable 切到中文并提交合成邮箱，显示可重试错误。[本地替身](../../tools/storybook/.storybook/admin-session.ts)不读写会话、不发邮件 |

按[示例约定](ui-development.md#storybook-工作区)只使用公开素材、合成数据和本地响应。按[应用布局](ui-development.md#字体加载与静态检查)选择字体，默认加载 H5 与后台玩家预览共用的 FieldPixel，后台工作区正文使用系统字体，官网通过 `parameters.fieldPixel` 指定官网子集。全局 CSS 用 `?inline` 传给当前示例的 `parameters.appCss`，避免切换应用后残留样式。不要加载会话、后端、模型或生产服务。示例不作为页面视觉基线。

根目录 `npm run typecheck` 和 `npm run lint` 检查隐藏配置目录、示例与共享 TSX。每个非空 [PR 范围](ci-verification.md#按差异选取应用检查)都单独构建示例及其依赖，再运行浏览器检查。可临时在示例中添加 `import './missing.css'`，确认 `npm run build:storybook` 失败，移除后重新构建。根 `npm run build` 仍只构建四个应用。[发布归档](../../ci/production.py)不含 tools，示例不部署。

## 隔离复验 PR

只复验 PR 时，在干净检出安装依赖后直接执行以下命令，无需先启动开发服务。

```bash
node_modules/.bin/playwright install --with-deps chromium
BASE_SHA="${BASE_SHA:-$(git rev-parse origin/master)}" bash ci/application.sh
```

`npm test` 在 Node 测试子进程中将模拟绘图等待固定为 1 毫秒。直接用 `node --import tsx --test tests/api/scans/recovery.test.ts` 可复现默认等待，浏览器独立使用 2200 毫秒。

这里的 `ci/application.sh` 用于主动复现隔离套件，默认执行全量。日常推送前用[本地验证入口](pr-verification.md#本地复验)，不要再追加一轮相同的隔离套件。若[验证范围](ci-verification.md#按差异选取应用检查)为单个前端，在命令末尾加对应参数，例如 `BASE_SHA=$(git rev-parse origin/master) bash ci/application.sh www`。官网范围只运行本地官网和 H5，不启动数据库。

其他范围的[应用检查](../../ci/application.sh)为本次验证创建临时 Supabase 项目、邮件服务和 RustFS 容器，预留 56420 至 56426。验证退出时清理本次服务和临时数据库。开发用的 Supabase 和 RustFS 可以保留。API、H5、官网和 Admin 分别使用 56324、3000、3043 和 3048，请先停止这四个应用的开发进程，同一台机器一次执行一组完整检查。本地 `ci/application.sh` 使用 `flock` 在 Git 共用目录加锁，同一仓库的多个工作树自动排队。锁覆盖清理和本地报告发布。通过 `ci/local.sh` 进入时，等待中的候选若已变更会停止，运行中的旧候选清理后不得发布有效报告。独立克隆之间仍需手动错开。写代码、基线检查和远端 CI 不占用这把锁。

检查包括数据库兼容性、相对 BASE_SHA 的玩家和管理端 OpenAPI 兼容性、两套契约和生成文件、登录邮件、受控家猫、构建和浏览器回归。真实邮件、真机及生产部署另行验收。详见[验证指南](pr-verification.md)。

### 本地报告

在已完成安装的干净检出中，将 `EVIDENCE_DIR` 指向新的空路径。脚本会创建该目录，避免混入旧结果。以下命令执行全量，也可按[检查范围](ci-verification.md#按差异选取应用检查)追加单端参数。

```bash
export HEAD_SHA=$(git rev-parse HEAD)
export BASE_SHA=$(git rev-parse origin/master)
export EVIDENCE_DIR="$(mktemp -d)/evidence"
bash ci/application.sh
cat "$EVIDENCE_DIR/report.json"
```

需要查看交互细节时，在已准备好本地服务和构建的[快速复验环境](#修改与复验)中，用 `npm run e2e -- --trace retain-on-failure` 重现。仅在本机用 `node_modules/.bin/playwright show-trace` 打开失败用例的 trace.zip。Trace 可能含会话和请求数据，禁止上传或提交。

## 走查游客样例

打开 [本地游客回归入口](http://127.0.0.1:3000/guest)。玩家首页不提供游客入口。

[初始化脚本](../../tests/fixtures/bucket.ts)把[家猫测试资料](../../tests/fixtures/cat.json)写入本地数据库，把[固定样图](../../tests/fixtures/01D.png)写入测试桶。1.0 的物种草稿、审核和整版发布由[管理后台与 API](../adr/0009-catalog-publication.md)负责，测试资料只用于复验游客样例。

使用合成 JPEG。新浏览器首次确认时创建匿名身份，提示需要邀请资格。只在隔离测试库中，将该游客在本地 Auth 的 UUID 写入 `public.eligible_guests(owner_id)` 后重试。确认后看学名和预设家猫卡，刷新后在私有日志核对同一编号与接收时间。自动化用例自行准备资格。

[浏览器用例](../../tests/e2e/h5/capture.spec.ts)和[接口用例](../../tests/api/guest/discoveries.test.ts)使用受控模型。它们覆盖现有流程，真实服务、手机相机和新版入鉴另按[验收追踪表](darwindex-1.0-acceptance.md)验证。样例隔离依据见[#44](https://github.com/lovelybowen/DarwinDex/issues/44)。

<a id="游客样例升级演练"></a>

## 验证空库建表与游客样例隔离

修改数据库脚本或检查旧开发资源时使用。1.0 尚在开发，没有旧业务系统或存量玩家数据迁入计划。这里的旧库指含早期开发样例的测试库。

[样例隔离 SQL](../../supabase/migrations/20261216000100_guest_isolation.sql)保留旧回执，按 `guest-v0` 区分来源。旧观察、待办和卡片通过原外键关联，整组仅供游客工作流使用。玩家身份、扫描调度、入鉴、成长、费用和运营统计均不得从这些表推导。该脚本保留旧客户端兼容期，停止受理是单独的操作。

[应用检查](../../ci/application.sh)已包含以下演练。在本地依赖服务和测试桶已就绪时，可从仓库根目录单独复验。

```bash
source tests/local.sh
bash tests/migration/upgrade.sh
```

[演练脚本](../../tests/migration/upgrade.sh)只连接本地测试容器，用独立 schema 分别验证空库和旧库，事务最后回滚。两条路径按文件名顺序执行目录内全部 SQL，再核对管理员授权与会话隔离。旧库在前两份迁移之后分别插入回执和任务样本，改变这两个版本时须同步核对插入位置。旧库使用六张合成照片、一张受控插画和四笔结果未明的调用。脚本核对升级前后的文件内容、回执、任务与卡片，演练异常阻断、重复切换以及旧客户端重放。只清理本次生成的随机对象。完整应用检查还会在可丢弃的本地库中[模拟关闭受理](../../tests/migration/guest-api.ts)，核对停签、新提交被拒和旧回执重放。此项串行执行，只还原本次写入的测试时间。

<a id="在隔离副本中核对切换条件"></a>

### 清点早期开发资源并验证停写

1. 按环境分别备份数据库和私有对象。在隔离副本中应用样例隔离 SQL，暂停自动派发。由数据库维护者运行 `select guest_upgrade.inventory('{}');`。报告只含计数和异常分类。首次清点时，所有未核准回执都列入 `unverified_sample`。照片和插画数量按引用计，文件可读性另验。
2. 将旧提交、归属、原照及插画与独立的测试记录逐项比对。只有确认是样例且所需文件可读，才从 `guest_upgrade.samples` 取对应的观察编号和指纹，组成以编号为键、指纹为值的 JSON 对象。指纹绑定回执、任务和卡片，核准后任一内容变化都需复核。不得用全表编号、匿名身份或邀请资格代替该清单。编号、私有路径和备份留在隔离环境内。用 `guest_upgrade.unresolved_calls` 按原调用编号核查识别、绘图和待复核任务。旧库未记录独立账单，未知结果不重发、不补记零费用。
3. 兼容 API 和工作流就绪后，在隔离副本中将核准清单作为 `jsonb` 参数传给 `guest_upgrade.close_intake`。该函数会短暂锁定旧表并复查。若 `issues` 非空，停止切换，用同一清单查询 `guest_upgrade.problems` 定位异常编号，保留证据待处置。通过时检查 `guest_intake.closed_at`，重跑不得改变首次关闭时间。兼容 API 停签新上传，数据库拒绝新回执，原回执仍能重放，原任务继续按原编号核对。回退应用不重开受理。

真实环境的应用切换与回退由 [#89](https://github.com/lovelybowen/DarwinDex/issues/89) 验证，备份恢复与撤权由 [#97](https://github.com/lovelybowen/DarwinDex/issues/97) 验证。
