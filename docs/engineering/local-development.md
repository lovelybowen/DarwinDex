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
