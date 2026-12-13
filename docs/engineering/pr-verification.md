# PR 验证与合并

目标见 [#4](https://github.com/lovelybowen/DarwinDex/issues/4) 和[工程规格第 4.9 节](mvp-engineering-spec.md)。开发分支向 develop 提交 PR，发布时由 develop 向 master 提交 PR。两条目标分支只要求一个汇总检查 `verification`，来源为 GitHub Actions。仓库的保护规则需要在 GitHub 单独生效。提交工作流文件本身不会开启分支保护。

## 核对本次提交

打开 PR 的 Checks，对照最新提交、目标分支和运行摘要中的 SHA。草稿、创建、追加提交、重开和转为可审阅均触发。验证对合并预览执行，按 PR 的完整差异选择任务。只授予读取内容权限，检出后不保留凭据。验证不接入正式资源、Secrets 或付费模型。

- 每次都检查 Git 差异的空白格式、提交中的凭据、敏感路径、工作流语法、设计规范、Markdown 的仓库内相对路径和验证脚本测试。外部链接、页内锚点不做连通性检查。
- 改动 Catalog 时解析全部目录 JSON。改动原型时检查 JS、内联脚本与 Python 语法。混合变更取并集。改动锁文件、共享配置、设计源、CI 或遇到未知范围时运行全部现有检查。无法可靠读取差异时按全量选择，比较或扫描失败仍阻止通过。
- 只允许跳过范围外的任务。汇总检查核对必跑结果和任务集合。缺项、失败、取消或意外跳过时查首个异常任务的日志，修复后核对最新提交。等待批准或有冲突时先解决对应问题。
- 变更应用、共享包、迁移、应用测试或 H5 复用的原型字体或首卡测试样图时，运行 [application](guest-observation.md) 检查。覆盖游客拍摄、入队、识别和自动开卡，使用本地 Supabase、临时 S3 兼容桶、合成照片及受控模型。
- 新功能的契约、构建、权限、迁移、视觉和目录发布验证随相应任务提交。新增检查要同步修改范围判断、汇总依赖和测试。当前 JSON 语法检查无法证明物种资料合格。

## 本地复验

在干净的 Linux x64 检出中使用 Git、Bash、Python 3.12 及以上、pip、Node.js 22、curl 和 tar。基础检查会下载固定校验值的工具，需联网。先更新目标分支引用。以下命令以 develop 为目标，验证当前已提交的改动。

```bash
export BASE_SHA=$(git rev-parse origin/develop)
export HEAD_SHA=$(git rev-parse HEAD)
git diff --no-renames --name-only -z "$BASE_SHA...$HEAD_SHA" | python3 ci/verify.py scope
bash ci/baseline.sh
python3 ci/repository.py catalog
python3 ci/repository.py prototype
```

## 保护规则复验

核对仓库 Settings → Rules 中的实际生效分支、PR 要求、必需检查来源和绕过名单。用独立验收分支构造失败输入，记录 PR、提交、运行地址和 GitHub 的合并状态。确认最新提交修复后重新运行。验收分支不合入目标分支。只有 PR 的检查及保护状态均通过才能判断合并限制已生效。
