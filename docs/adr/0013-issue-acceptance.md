# 项目代理交付后自动记录验收并关闭任务

[ADR 0019](0019-parallel-review.md) 更新普通单 PR 的验证和评审时机、测试取舍与迁移顺序。

**后续决定**　[ADR 0017](0017-small-pull-requests.md) 在 CI-06 #210 验收通过后补充多 PR 交付的统一验收与关单规则。

**补充**　[工程检查 #127](https://github.com/lovelybowen/DarwinDex/issues/127) 将验收信息预检从代码验证中分开。合入须同时通过 [verification 和 pr-metadata](../engineering/pr-verification.md#合入前的两项检查)，合入后复核两项结果。

**2026-12-17 UTC · 已确认**　[交付决定 #119](https://github.com/lovelybowen/DarwinDex/issues/119) 补充 [ADR 0012](0012-agent-auto-merge.md) 和 [工程规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42) 第 5 节。PR 合入后若任务仍开放，GitHub 的直接后继仍显示阻塞。单靠合并时关闭又会跳过验收留证。

## 决定

项目代理在提交 PR 前核对每条验收条件，将[脱敏结论](../agents/issue-tracker.md#acceptance)绑定到一个 Issue 和一个已评审提交。维护者可以单独暂缓合并或关单。合入后，GitHub Actions 负责核验关联、提交与检查状态，先评论再关闭。普通引用不触发关单。

## 影响

工作流只在项目仓库运行，使用合并后的代码和仓库令牌。写权限限于 Issue，自动化不负责判定业务证据的真实性。证据缺失时任务保持开放，失败时需核对记录再重试。专项验收、视觉回归基线、发布与生产开放仍各自执行。
