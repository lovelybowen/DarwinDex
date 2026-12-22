# 按风险分配本地、PR 和夜间验证

**后续决定**　[ADR 0020](0020-developer-self-check.md) 以开发者自查取代独立评审，交付步骤以[现行指南](../engineering/pr-verification.md#开发者自查)为准。

[ADR 0019](0019-parallel-review.md) 更新普通单 PR 的验证和评审时机、测试取舍与迁移顺序。

**后续决定**　[ADR 0017](0017-small-pull-requests.md) 在 CI-06 #210 验收通过后补充堆叠时每层相对最终主干选取检查范围的规则。

**2026-12-17 UTC**　[交付任务 #133](https://github.com/lovelybowen/DarwinDex/issues/133) 补充 [ADR 0011](0011-master-and-releases.md)、[ADR 0012](0012-agent-auto-merge.md) 和工程规格 [#42 第 5 节](https://github.com/lovelybowen/DarwinDex/issues/42)。普通前端改动重复执行同一组本地集成与 PR 检查会延长交付，按路径选取又有遗漏跨端影响的风险。

**后续决定**　[ADR 0018](0018-verification-strategy.md) 将本地检查与 PR 选取分开。已识别的普通改动可交由 CI 执行等价集成回归。保留本地基线、专项、独立评审和高风险保护。

## 决定

- 推送前按[本地分级](../engineering/pr-verification.md#本地复验)完成基线和专项，评审时机按 [ADR 0019](0019-parallel-review.md) 执行。独立前端的普通修改保留静态检查和走查，等价集成回归交由 PR 执行。
- PR 仍强制分支最新、verification 和 pr-metadata 通过。项目代理记录实际验证的范围，不能把尚未执行的 CI、人工视觉确认或业务验收写成本地已通过。
- [主干夜间检查](../engineering/ci-verification.md#夜间检查)定期执行全量回归、跨浏览器检查和实验室性能预算。失败与恢复由工作流记录。两条发布通道核验合并提交的 PR 证据，正式业务发布还要求最近一次已完成的主干夜间核心回归成功。
- 保留原有发布开关、标签、生产权限隔离、迁移、实际版本核对和回退约定。正式业务发布仍需单独发布 Release。

## 代价

单端改动可能要等到 PR 才发现集成问题。夜间任务可检出范围误判，但无法保证提交当天就发现所有问题。没有可验证的合入记录或核心回归失败时，发布将停止。扩展浏览器与性能失败单独追踪，真实设备、外网、生产容量及模型费用由专项验收负责。
