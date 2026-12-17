# PR 验证与合并

每张 Issue 在一次开发会话中从最新 `origin/master` 新建独立分支。本地验证、评审通过后推送，向 `master` 创建一个 PR。禁止直接推送、强推或删除主干。[验证工作流](../../.github/workflows/verification.yml)在 PR 合并预览上运行，按目标分支和 PR 最新提交的完整差异选择检查。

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

根据 [scope 的输出](../../ci/verify.py)决定是否继续。

- `[]` 表示只跑基线，例如只改项目说明或 `poc/`。实验代码和实验文档不做语法、测试或链接检查。仓库统一的凭据扫描和敏感路径检查仍然生效。
- `["application"]` 表示还需在干净隔离环境按[隔离复验 PR](local-development.md#隔离复验-pr)执行 [ci/application.sh](../../ci/application.sh)，使用本次 PR 的 `BASE_SHA`。应用、共享包、迁移、测试、`DESIGN.md`、CI 脚本和未知路径都会触发此项。当前验证覆盖 API、H5、模拟邮件、受控家猫和迁移演练。临时服务与开发数据库隔离，PR 不使用云端部署凭据。

## 1.0 任务如何验收

- **物种目录**　按 [ADR 0009](../adr/0009-catalog-publication.md)，管理员通过后台和 API 维护数据库中的草稿与版本。随实现验证审核、发布、暂停和回滚，按 [UAT-52](../product/darwindex-1.0-prd.md#uat-52) 和 [UAT-53](../product/darwindex-1.0-prd.md#uat-53) 留证。
- **界面**　按[页面编号](../product/screens-1.0.md)查 [Stitch 私有画布](../product/screen-map.md#v1-canvas)，分别报告[原稿一致性检查](visual-verification.md#source-review)与工程还原结论。附上确认的修订和同步状态、逐状态三图、评分、独立视觉审查与对应 UAT 结论。

## 合并前后

核对 Checks 中最新提交的 SHA 和 `verification`。汇总检查要求所有必跑任务成功，只有范围外的任务可跳过。失败时从首个异常任务的日志排查。保持分支与主干同步，更新后重新核对最新提交。由维护者确认后仅用 Squash Merge，合并后自动删除远程工作分支。代理不得自行合并。

按[发布规则](darwindex-1.0-architecture.md#ops)分别核对官网变更和业务应用的正式 GitHub Release。部署需查实际运行版本，业务验收按[追踪表](darwindex-1.0-acceptance.md)留证。
