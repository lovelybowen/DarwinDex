# 游客确认照片与私有日志

[#2](https://github.com/lovelybowen/DarwinDex/issues/2) 对应 [工程规格](mvp-engineering-spec.md) S02、S14 的首段。确认后才按需建立匿名身份。私有日志显示观察编号、首次接收时间和排队状态。T01 的交付终点是 PostgreSQL 的待启动任务。后续 [T02](#t02-家猫首卡) 在此基础上接入受控识别、绘图和发卡。

## 本机复验

使用 Linux x64、Node.js 22.22+、npm 和 Docker。预留 3000、56320 至 56324 及本机 Supabase 辅助服务端口。在干净的测试环境从仓库根目录执行。

```bash
npm ci
node_modules/.bin/playwright install --with-deps chromium
BASE_SHA=$(git rev-parse origin/develop) bash ci/application.sh
```

脚本启动本地 Supabase 和临时 RustFS，检查迁移、生成文件、设计值、依赖方向、类型、接口、两端构建及 Chromium 操作。测试只使用合成 JPEG。隔离测试进程在匿名注册成功、返回 H5 前为指定游客写入资格。正式客户端只有匿名公钥，不能授予资格。新环境首次下载镜像需要联网。

保持服务运行时用以下命令复跑。测试脚本拒绝远程地址。

```bash
source tests/local.sh
npm test
npm run e2e
```

手动走查时在两个 Bash 终端分别执行 `source tests/local.sh`，一个运行 `npm run start -w @darwindex/api`，另一个运行 `npm run start -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000`。用 http://127.0.0.1:3000 打开 H5。普通新浏览器首次确认会提示需要邀请资格。只在隔离测试库中，将该游客在本地 Auth 的 UUID 写入 `public.eligible_guests(owner_id)` 后再次确认。刷新后点「私有日志」核对编号和时间。

结束后用 `docker stop darwindex-t01-storage` 释放临时桶，用 `node_modules/.bin/supabase stop` 停止本地项目。需要空库重建时仅对可丢弃的测试项目使用 `stop --no-backup`。

## 实现与边界

- [玩家契约](../../packages/contracts/observations.ts) 定义签名、接收和本人日志。修改后运行 `npm run generate`，一并提交 OpenAPI、玩家端类型和设计变量。CI 与目标分支已有契约比较。第一版没有旧客户端或历史业务迁移。
- [H5](../../apps/h5/app/observations.ts) 使用 NEXT_PUBLIC_API_URL、NEXT_PUBLIC_SUPABASE_URL、NEXT_PUBLIC_SUPABASE_ANON_KEY。预览在浏览器里按方向重绘为 JPEG，最长边暂定 2560 像素、质量 0.9，上限 8 MiB。确认前不上传。截图基准为首版拍摄入口，覆盖 320px、125% 字号、中英文和减少动态效果。
- [API](../../apps/api/src/app.ts) 读取 H5_ORIGIN、SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY、R2_BUCKET_URL（含私有桶名，无结尾斜杠）、R2_ACCESS_KEY_ID 和 R2_SECRET_ACCESS_KEY。仅 H5 来源可跨域。桶禁止公开访问，只对 H5 来源开放 PUT 和 Content-Type。浏览器使用五分钟签名直传 incoming 前缀，服务端核对归属、长度、摘要、完整解码，再去掉元数据保存到独立 photos 前缀。重放不会改写已接收记录。
- [迁移](../../supabase/migrations/20261212000100_observation_queue.sql) 在同一事务复核资格，建立观察和唯一待启动任务。对象存储独立于数据库事务。临时对象过期及数据库失败后的无主对象清理由 [T04](https://github.com/lovelybowen/DarwinDex/issues/5) 接续，隔离桶用完即销毁。不得把本地测试凭据、身份或样本带到正式环境。
- 本机自动验证不覆盖真实 R2、云端 Supabase、部署、手机系统相机或微信。真实照片压缩效果和保留期仍按父规格另验。

## T01 本地验收记录

2026-12-12 在 Linux x64、Node.js 22.22.0、Playwright 1.64.1 的 Chromium 中复验。服务为本机 Supabase 和 RustFS，模型调用为零。可用当前分支的提交号与 CI 运行记录关联。两段识别、绘图耗时不适用于入队验收。

| 样本与身份 | 操作与实测结果 |
| --- | --- |
| A · 有资格游客 | 先预览 48×32 合成图再重拍 64×40 含 EXIF 的图。确认前没有注册或上传，确认后只上传第二张，EXIF 已移除。刷新后本人日志中的编号、排队状态和接收时间一致 |
| B · 第二位游客、无资格游客 | 不能使用 A 的上传引用，私有日志不显示 A 的记录。直接写资格、读他人观察或调用数据库接收函数均被拒绝 |
| C · 同笔并发与回执丢失 | 三次请求得到同一回执。浏览器丢失成功回执后显示「保存待确认」，手动重试仍是同一个编号，日志只含一条观察 |
| D · 无效输入与故障 | 缺图、错误摘要、无效 JPEG、截断图片未记成功。模拟任务写入失败后无孤立观察。大写提交 UUID 曾导致按数据库键读图返回 404，现已统一格式并复测通过 |
| E · 双语布局 | 首版无历史基准。审查后将装饰绿色改为信息蓝，英文标题改用像素标题字体。对照 [中文](../../tests/capture.spec.ts-snapshots/capture-zh-linux.png) 与 [英文](../../tests/capture.spec.ts-snapshots/capture-en-linux.png) 基准，窄屏放大字号且减少动态效果时未横向溢出 |

## T02 家猫首卡

[#3](https://github.com/lovelybowen/DarwinDex/issues/3) 对应父规格 S07、S10、S14。按上方步骤在隔离环境验证。启动时 [测试脚本](../../tests/bucket.ts) 将[家猫测试目录](../../tests/cat.json)写入本地数据库，并把 [D 版样图](../../poc/card-detail/art/01D.png) 写入临时私有桶。目录和图像不随应用打包。仅测试环境设置 `CONTROLLED_SPECIES` 为识别回复，`CONTROLLED_DRAW_MS` 为模拟绘图耗时。Vercel 正式环境禁用该适配器。

- 原提交和日志接口保留 T01 的排队回执。当前 H5 使用 [OpenAPI](../../packages/contracts/player.json) 中的 `GET /v1/discoveries` 获取本人的日志和图鉴数据，只轮询 `GET /v1/discoveries/{id}` 查看当前观察。卡面通过本人鉴权的 `GET /v1/cards/{id}/illustration` 读取，离页释放临时图像地址。另有未完成观察时，每 5 秒刷新日志，回到前台立即刷新。新卡提示只出现在日志入口，会话内记录已读状态。
- [工作流](../../apps/api/workflows/discovery.ts) 随 Hono 经 Nitro 构建。任务主键沿用观察编号，步骤只传这一个编号。[独立任务](../../packages/jobs/discovery.ts) 按阶段领取，从私有桶取已去定位的照片。识别按学名匹配开放物种，发卡事务再次核对开放状态，观察唯一约束防止重发。启动失败后按原编号核对并补派一次。两次均失败时保留任务，重放提交可以补派，进度查询只读。原照读取在领取模型调用之前，临时故障允许工作流重试。绘图回复不确定时保留学名并进入待核对。
- 本地验证使用 Node.js 22.22.0、Linux x64、Playwright Chromium、Workflow SDK 本地执行环境和生产构建。浏览器用例记录确认至学名、学名至卡面两段耗时，模拟绘图设为 2200 毫秒。快速结果首次展示时为名称保留至少 1400 毫秒。耗时仅用于复查交互。
- [接口与任务测试](../../tests/discoveries.test.ts) 覆盖跨游客访问、并发投递、重复通知、旧回执、启动失败、未知结果和非法插画引用。[浏览器测试](../../tests/capture.spec.ts) 验证自动开卡、刷新找回、再拍时旧卡不抢占预览。相对 T01，拍摄页新增图鉴入口，[中文](../../tests/capture.spec.ts-snapshots/capture-zh-linux.png)和[英文](../../tests/capture.spec.ts-snapshots/capture-en-linux.png)均更新基准。新增[中文卡面](../../tests/capture.spec.ts-snapshots/card-zh-linux.png)和[英文卡面](../../tests/capture.spec.ts-snapshots/card-en-linux.png)基准，截图日期固定，320px、125% 字号、减少动态效果。
- 仅验证家猫样卡流程。断点恢复和放弃见 T06，多卡切换和完整物种资料见 T07，计费及模型切换见 T18、T19。未验证云端部署、真实模型效果、真机或受邀体验。
