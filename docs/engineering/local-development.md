# 本地开发

在仓库根目录使用 Bash、Linux x64、Node.js 22.22+ 和 Docker。所有 npm 工作区共用根目录的锁文件。预留 3000、56320 至 56324 和 [Supabase 辅助端口](../../supabase/config.toml)。

## 首次准备

在可丢弃的本地环境执行。首次安装 Chromium 系统依赖和下载镜像需要联网。已有根目录依赖时可省略第一行。复验 PR 时沿用[目标分支基线](pr-verification.md#本地复验)，未指定时默认对照 `origin/develop`。

```bash
npm ci
node_modules/.bin/playwright install --with-deps chromium
BASE_SHA="${BASE_SHA:-$(git rev-parse origin/develop)}" bash ci/application.sh
```

[应用检查](../../ci/application.sh)会启动本地 Supabase 和 RustFS，初始化[家猫样例](../../tests/bucket.ts)，检查迁移、契约和生成文件，执行测试、构建和浏览器用例。完成后保留本地依赖服务。若只想复验 PR，到这里即可按下文停止服务。

## 启动两端

保留本地依赖服务，开两个 Bash 终端。每个终端都要加载[本地环境](../../tests/local.sh)。

**终端一 · API**

```bash
source tests/local.sh
npm run dev -w @darwindex/api
```

**终端二 · H5**

```bash
source tests/local.sh
npm run dev -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000
```

打开 [本地 H5](http://127.0.0.1:3000)。显式指定 3000，避免继承 API 的 `PORT=56324`。Next.js 启动时可能在应用目录生成 `AGENTS.md`，项目约定维护在[根目录](../../AGENTS.md)。

## 走查游客样例

[初始化脚本](../../tests/bucket.ts)把[家猫测试资料](../../tests/cat.json)写入本地数据库，把[固定样图](../../tests/fixtures/01D.png)写入测试桶。1.0 的物种草稿、审核和整版发布由[管理后台与 API](../adr/0009-catalog-publication.md)负责，测试资料只用于复验游客样例。

使用合成 JPEG。新浏览器首次确认时创建匿名身份，提示需要邀请资格。只在隔离测试库中，将该游客在本地 Auth 的 UUID 写入 `public.eligible_guests(owner_id)` 后重试。确认后看学名和预设家猫卡，刷新后在私有日志核对同一编号与接收时间。自动化用例自行准备资格。

[浏览器用例](../../tests/capture.spec.ts)和[接口用例](../../tests/discoveries.test.ts)使用受控模型。它们覆盖现有流程，真实服务、手机相机和新版入鉴另按[验收追踪表](darwindex-1.0-acceptance.md)验证。改造旧数据前查[兼容升级 #44](https://github.com/lovelybowen/DarwinDex/issues/44)。

## 修改与复验

- **契约和设计**　修改[玩家契约](../../packages/contracts/)或 [DESIGN.md](../../DESIGN.md) 后执行 `npm run generate` 和 `node ci/design.mjs`，核对并提交 OpenAPI、玩家类型与 CSS 变量的变化。[生成器](../../packages/design/generate.ts)读取文件开头的 YAML，转换颜色、间距、圆角和字体，组件组合不单独生成变量。格式见 [Google Labs 规范](https://github.com/google-labs-code/design.md/blob/main/docs/spec.md)。
- **数据库**　迁移放入 [supabase/migrations](../../supabase/migrations/)。本地库启动后执行 `node_modules/.bin/supabase migration up --local`，按[应用检查中的生成命令](../../ci/application.sh)单独更新并提交 [database.types.ts](../../apps/api/src/database.types.ts)。

保留依赖服务，停止 API 和 H5 开发进程后执行以下命令。Playwright 会自行启动构建产物。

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

## 游客样例升级演练

[兼容迁移](../../supabase/migrations/20261216000100_guest_isolation.sql)保留旧回执，按 `guest-v0` 区分来源。旧观察、待办和卡片通过原外键关联，整组仅供游客工作流使用。玩家身份、扫描调度、入鉴、成长、费用和运营统计均不得从这些表推导。迁移本身保留旧客户端兼容期，停止受理是单独的操作。

[应用检查](../../ci/application.sh)已包含以下演练。在本地依赖服务和测试桶已就绪时，可从仓库根目录单独复验。

```bash
source tests/local.sh
bash tests/upgrade.sh
```

[演练脚本](../../tests/upgrade.sh)只连接本地测试容器，用独立 schema 分别验证空库和旧库，事务最后回滚。旧库使用六张合成照片、一张受控插画和四笔结果未明的调用。脚本核对升级前后的文件内容、回执、任务与卡片，演练异常阻断、重复切换以及旧客户端重放。只清理本次生成的随机对象。完整应用检查还会在可丢弃的本地库中[模拟关闭受理](../../tests/guest-api.ts)，核对停签、新提交被拒和旧回执重放。此项串行执行，只还原本次写入的测试时间。

### 在隔离副本中核对切换条件

1. 按环境分别备份数据库和私有对象。在隔离副本中应用兼容迁移，暂停自动派发。由数据库维护者运行 `select guest_upgrade.inventory('{}');`。报告只含计数和异常分类。首次清点时，所有未核准回执都列入 `unverified_sample`。照片和插画数量按引用计，文件可读性另验。
2. 将旧提交、归属、原照及插画与独立的测试记录逐项比对。只有确认是样例且所需文件可读，才从 `guest_upgrade.samples` 取对应的观察编号和指纹，组成以编号为键、指纹为值的 JSON 对象。指纹绑定回执、任务和卡片，核准后任一内容变化都需复核。不得用全表编号、匿名身份或邀请资格代替该清单。编号、私有路径和备份留在隔离环境内。用 `guest_upgrade.unresolved_calls` 按原调用编号核查识别、绘图和待复核任务。旧库未记录独立账单，未知结果不重发、不补记零费用。
3. 兼容 API 和工作流就绪后，在隔离副本中将核准清单作为 `jsonb` 参数传给 `guest_upgrade.close_intake`。该函数会短暂锁定旧表并复查。若 `issues` 非空，停止切换，用同一清单查询 `guest_upgrade.problems` 定位异常编号，保留证据待处置。通过时检查 `guest_intake.closed_at`，重跑不得改变首次关闭时间。兼容 API 停签新上传，数据库拒绝新回执，原回执仍能重放，原任务继续按原编号核对。回退应用不重开受理。

真实环境的应用切换与回退由 [#89](https://github.com/lovelybowen/DarwinDex/issues/89) 验证，备份恢复与撤权由 [#97](https://github.com/lovelybowen/DarwinDex/issues/97) 验证。
