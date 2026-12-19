# 项目代理的 PR 在独立评审和验证后自动合并

[ADR 0019](0019-parallel-review.md) 更新普通单 PR 的验证和评审时机、测试取舍与迁移顺序。

**后续决定**　[ADR 0017](0017-small-pull-requests.md) 在 CI-06 #210 验收通过后补充真实依赖链整组就绪后仅在顶层启用自动合并的规则。

**补充**　[ADR 0015](0015-nightly-verification.md) 细化推送前本地验证范围、主干夜间检查和发布前置条件。

**补充**　[工程检查 #127](https://github.com/lovelybowen/DarwinDex/issues/127) 将验收信息预检从代码验证中分开。合入须同时通过 [verification 和 pr-metadata](../engineering/pr-verification.md#合入前的两项检查)，合入后复核两项结果。

**补充**　[ADR 0013](0013-issue-acceptance.md) 规定项目代理 PR 合并后的验收和关单流程。

**2026-12-17 UTC · 已确认**　[交付决定 #117](https://github.com/lovelybowen/DarwinDex/issues/117) 更新 [ADR 0011](0011-master-and-releases.md) 和 [工程规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42) 第 5 节中逐张确认 PR 的要求。并行开发时，维护者无需等每轮 CI 结束后再操作合并。

## 决定

本项目代理只为自己交付的 PR [启用 GitHub 自动合并](../engineering/pr-verification.md#auto-merge)。先完成本地验证和独立评审，分支跟上最新 `master` 且必需的 `verification` 通过后自动 Squash 合入。维护者可要求暂缓。其他 PR 仍由维护者确认。

## 影响

仓库开关只允许逐张启用。代理和人工提交可能共用 GitHub 账号，不能用作者名批量开启。独立评审由代理在启用前落实，GitHub 规则负责检查分支状态和 CI。并行 PR 发生冲突时，后合入的一方负责同步、复核和重验。

[视觉回归基线](../engineering/visual-verification.md)仍需人工确认。Issue 验收、官网发布开关、业务正式 Release 和生产开放决定保持独立。
