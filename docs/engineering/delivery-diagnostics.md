# 交付耗时与故障回放

日常操作见[PR 验证与合并](pr-verification.md)。

## 比较 PR 检查耗时

登录 gh 后执行 `python3 ci/timing.py --limit 15`，只读查询最近 15 次已结束的 PR 代码检查。也可以重复传入 `--run 50250910201` 等运行编号重现一组样本。输出 JSON，按基线日志中对应头提交的范围分为 docs、www、h5、admin、application。缺少唯一标记的记录归 unknown，不能用于证明全量提速。命令只在内存中读取基线日志，不输出日志原文。

- `attempts` 按运行列出每次尝试。首次耗时从创建到最后更新，包含首次排队。重跑从该次开始计时。首个 Job 启动前的间隔记为 queue_s。各 Job 的 setup_s 只统计初始化、检出、Node 设置和 npm 安装步骤，脚本内部准备时间查阶段报告。
- `critical_path` 按现有依赖图列出最后完成的上游及前后检查。Runner 分钟数按实际执行区间相加，含并行消耗，不含排队和计费取整。
- `total` 与 `scopes` 的中位数和 P90（最近秩）只统计首次成功运行。每次尝试均计入状态分布，失败率为失败次数除以成功与失败次数之和，取消另列。验收时另核对连续性、重跑、不同头提交和未分类记录。

## 交付时间线

任务绑定见[开工步骤](pr-verification.md#交付时间线)。仅在诊断时补记自查和推送事件。

- 本地入口按 UTC 记录开始和完成、退出码、实际启动的全量应用检查、发生争用时的锁等待。单机耗时以单调时钟计毫秒。未取得编号时不记。记录失败不改变检查结论。
- 日常无需手写时间。GitHub 自动记录领取、PR 创建、检查、合入和关单。缺失的自查及推送时间留空。需要细分时，在自查起止分别用 `python3 ci/local_event.py review_start` 和 `python3 ci/local_event.py review_end`。实际推送成功后用 `python3 ci/local_event.py push`。事件只记录时间与提交，不能代替自查结论。
- 用 `git rev-parse --git-path "darwindex-$DARWINDEX_ISSUE.jsonl"` 定位本工作树的事件文件。保留到复盘完成。结束该任务后执行 `unset DARWINDEX_ISSUE`，避免下一个任务误记。跨工作树时只合并同一任务的原始记录，每个文件只读一次。

关单后用 [cycle.py](../../ci/cycle.py) 只读查询。历史任务缺少本地记录时省略 `--events`。下例回放 #210，当前票使用自己的编号、PR 和工作流运行号。

```bash
report=$(mktemp)
python3 ci/timing.py --run 50286948849 --artifacts > "$report"
python3 ci/cycle.py --issue 210 --pr 220 --timing "$report"
```

- 多 PR 重复传 `--pr`。本地事件通过 `--events 文件路径` 读取。首次 `local_start` 表示候选就绪，之后的失败或补交不重置。领取至关闭、首次就绪至关闭、最终提交至关闭各自取时间差。未关闭时另列在途秒数，不能把缺失时间算成零。
- `accepted_at` 只认能匹配所列 PR、合并提交和头提交的机器人记录。只读统计不替代[验收核验](../agents/issue-tracker.md#acceptance)。历史提交时间可能受变基影响，不能代替首次就绪或编码时长。
- 可选的 `--artifacts` 只读产物元数据。每次运行的 `run_artifact_bytes` 只在最后一次尝试记录一次。缺少可核对的清单时为 `null`。可见产物大小不等于网络流量或计费量。
- `observed_runner_min` 只统计输入报告能匹配的代码检查，含并行作业、重跑和取消。复盘时用 `--run` 列齐各 PR 所有版本的运行号。缺少运行或只传最终成功记录会低估成本。不要将代码检查时间再次加到 PR 等待时间中。统计查询不接入必需检查。

## 回放交付与发布保护

在仓库根目录运行下列离线检查。它们使用合成事件，不写 GitHub 或生产环境。

```bash
PYTHONPATH=ci python3 -B -m unittest test_acceptance test_stack_target test_delivery test_issue_queue test_release_check
```

混合交付场景让一个独立 PR 先合入，再核对真实依赖形态的两层提交。下层变化或检查失败时不得关单，任务暂停后应能读回所有层。模拟验收评论已写但确认超时时，重试只补关单。发布前另行检查两层的文件树、合并父链和每层的两项检查。

只读核验兼容 ADR 0020 前的独立评审记录。新 PR 使用开发者自查格式。核对本仓历史交付时，先从验收记录取得最终 PR 的头提交和实际合并提交，再用下列只读入口。对比验收评论、关单原因和官网来源，不能据此认定官网已部署。业务发布另查夜间核心结果。

```bash
python3 ci/issue_queue.py verify "$issue" "$pr" "$head_sha"
GITHUB_REPOSITORY=lovelybowen/DarwinDex GITHUB_SHA="$merged" python3 ci/release_check.py website
```

无法核对原生堆叠时，按[堆叠异常处理](pr-verification.md#原生堆叠的检查范围和发布来源)暂停合入并核对已交付部分。
