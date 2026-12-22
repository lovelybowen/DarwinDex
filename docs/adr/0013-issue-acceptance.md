# 项目代理交付后自动记录验收并关闭任务

**后续决定**　[ADR 0020](0020-developer-self-check.md) 以开发者自查取代独立评审，交付步骤以[现行指南](../engineering/pr-verification.md#开发者自查)为准。

[ADR 0019](0019-parallel-review.md) 允许普通单 PR 在评审完成前提交。[ADR 0017](0017-small-pull-requests.md) 要求多 PR 任务统一验收。

**2026-12-17 UTC · 已确认**　[交付决定 #119](https://github.com/lovelybowen/DarwinDex/issues/119) 补充 [ADR 0012](0012-agent-auto-merge.md) 和 [工程规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42) 第 5 节。PR 合入后若任务仍开放，GitHub 的直接后继仍显示阻塞。单靠合并时关闭又会跳过验收留证。

## 决定

项目代理在填写验收记录前核对每条验收条件，将[脱敏结论](../agents/issue-tracker.md#acceptance)绑定到一个 Issue 和一个已评审提交。维护者可以单独暂缓合并或关单。[信息预检 #127](https://github.com/lovelybowen/DarwinDex/issues/127) 与代码验证独立执行。全部交付合入后，GitHub Actions 核验关联、提交与两项检查，写入评论并回读一致后才关单。普通引用不触发关单。

## 影响

工作流只在项目仓库运行，使用合并后的代码和仓库令牌。写权限限于 Issue，自动化不负责判定业务证据的真实性。证据缺失时任务保持开放，失败时需核对记录再重试。专项验收、视觉回归基线、发布与生产开放仍各自执行。
