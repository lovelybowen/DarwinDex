# 是否为按需验证自管 GitHub App

**2026-12-18，维护者决定暂不创建 GitHub App。** [#253](https://github.com/lovelybowen/DarwinDex/issues/253) 只评估方案。按需选测由[主干选择器](../../ci/verify.py)完成。独立应用要回答的另一个问题是，合并前如何证明候选没有替换负责验证自己的工作流。当前样本中受益范围小，新增检查会影响所有 PR。保留[本地分级](pr-verification.md#本地复验)和现行远端范围，[#242](https://github.com/lovelybowen/DarwinDex/issues/242) 继续只输出建议。

## 现有保护能证明什么

2026-12-18 在个人公开仓库主干 `bdc4936` 只读核对。运行 `gh api repos/lovelybowen/DarwinDex/rules/branches/master` 可复查当前规则。主干要求分支最新，`verification` 和 `pr-metadata` 都指定了 GitHub Actions 应用 15368。[验证入口](../../.github/workflows/verification.yml)从主干读取最低范围，能防止候选只改选择器就少跑检查。入口本身也在 PR 中，单看检查名和应用无法确认入口仍执行了这一步。

[PR #252 的基线](https://github.com/lovelybowen/DarwinDex/actions/runs/50343961778/job/155303578978)记录主干 `a319476`、头提交 `68aa9f0`、预览 `7957a84`，32 项离线测试各通过一次。检查记录显示[汇总](https://github.com/lovelybowen/DarwinDex/actions/runs/50343961778/job/155306599421)和[元数据](https://github.com/lovelybowen/DarwinDex/actions/runs/50343961709)均来自 15368。合并后读取运行详情时，关联 PR 中的主干 SHA 已取不到。独立核验需要在合并前保存身份，事后不能靠日志文本补全缺失的可信输入。

若已有组织级的[强制工作流](https://docs.github.com/en/enterprise-cloud@latest/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/troubleshooting-rules#troubleshooting-ruleset-workflows)，可以由组织在候选之外指定入口。当前个人仓库没有这项约束。另写一个仍由同一应用上报的工作流也无法独立绑定来源。按 [ADR 0018](../adr/0018-verification-strategy.md) 和[实施清单](verification-rollout.md)，暂不放宽要求。

## 最多能省多少

[固定 50 次主干回放](verification-rollout.md#v4-路径回放与历史基线)只有 3 次建议取消应用作业。下表取这三次成功运行的实际作业时间。按运行号执行 `gh api 'repos/lovelybowen/DarwinDex/actions/runs/运行号/jobs?per_page=100'`，核实作业齐全。用应用作业各自的结束减开始再求和。等待窗口从基线与依赖审查中较晚的完成时间算到汇总开始，包含排队。

| 历史运行 | 应用作业数 | 应用 Runner 秒 | 等待窗口秒 |
| --- | ---: | ---: | ---: |
| [#212](https://github.com/lovelybowen/DarwinDex/actions/runs/50263353087) | 1 | 449 | 455 |
| [#219](https://github.com/lovelybowen/DarwinDex/actions/runs/50283178699) | 6 | 1159 | 254 |
| [#220](https://github.com/lovelybowen/DarwinDex/actions/runs/50286948849) | 6 | 1012 | 236 |

假设每次提交对应一次运行，以上窗口全部消失，忽略抽样、其他并行工作和新服务开销，则 50 次最多减少 945 秒等待，摊到每次 18.9 秒。若独立服务每次额外串行等待 18.9 秒，就会抵消这批样本的全部估算收益。实际只算超出原有检查的净等待。历史作业划分不同，不能据此预测将来的中位数。[十份本地对照](https://github.com/lovelybowen/DarwinDex/issues/242#issuecomment-7848959914)也不能代替真实 PR。

应用作业共 2620 Runner 秒。按 [GitHub 计费规则](https://docs.github.com/en/billing/concepts/product-billing/github-actions)，公开仓库的标准托管 Runner 免费。节省这些分钟没有直接的账单收益。自管服务还要承担托管、密钥轮换、告警、恢复和规则维护。未选定运行环境，无法报价。本次无新增服务或付费资源。

## 何时值得重新考虑

只有当实际命中率和等待成本足以覆盖维护开销时，才值得重评。以下是重评时要验证的条件，当前不启动试验。

1. **安装前确认。** 先提交托管位置、费用、维护人、密钥保管和权限清单。仅限本仓库。拟读取[内容](https://docs.github.com/en/rest/git/trees#get-a-tree)、[PR](https://docs.github.com/en/rest/pulls/pulls#get-a-pull-request)和[运行作业](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run)，用 [Checks 写权限](https://docs.github.com/en/rest/checks/runs#create-a-check-run)报告独立结果。GitHub 的[指定来源说明](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-status-checks-to-pass-before-merging)还要求 `statuses:write`、近期检查记录及已有必需项关联。两种写权限都涉及对外报告状态，须分别核对授权范围及凭据泄露后的影响。不授予代码写入、合并、管理或部署权限。
2. **先做旁路试验。** 若安装获批，密钥留在受控服务，校验[事件签名和重复投递](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks)。服务只读候选数据，绝不执行候选代码。独立发布的规则核对仓库、PR、主干、头提交、预览父层、完整差异、工作流及调用链、计划版本、运行号和尝试次数。核对实际分项和用例。仅凭候选提供的成功文本或摘要不能放行。修改验证链时须由可信旧流程执行全量，来源不明则阻止合并。
3. **修改保护前另行确认。** 先证明同名替代、同头不同 PR、主干前进、漏项、重试错绑、事件丢失和服务中断均不能错误放行。实测[预览与头提交的检查优先级](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks#conflicts-between-head-commit-and-test-merge-commit)，不能用 `neutral` 或 `skipped` 表示拒绝。给出实际应用 ID、规则差异和回滚步骤。保留两项必需检查和严格同步，新增来源不得有接受任意应用的过渡窗口。无法安全绑定时停止。同步评估[关单](../../ci/acceptance.py)和[发布核验](../../ci/release_check.py)如何追溯第三项，目前两处仅验证原有两项。
4. **单独验收减量。** 独立来源生效且反例通过后，再按 #242 核对非抽样真实 PR 的零应用作业、保留检查、时长和成本。若服务失效，暂停合并，停用裁剪，核对在途旧成功结果能否失效。恢复后重新读取当前候选、补核遗漏事件、按原范围复验。不能证明旧结果已失效时继续阻止合并。移除必需项仍须维护者确认，不能自动绕过。
