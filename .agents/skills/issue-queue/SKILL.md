---
name: issue-queue
description: 查询 DarwinDex 接下来能做哪些 Issue，按依赖、优先级和改动冲突推荐并行组合。支持给 Grok Bot、Codex Cloud 和本地分工，生成可复制的单票任务说明。仅在明确要求执行时分派。
---

# 选择下一批 DarwinDex Issue

默认只读。问“先做什么”“哪些可以并行”“怎么分给两个机器人”或要求演练时，给出建议后停止。不认领、不写队列、不发消息、不启动任务。只有用户明确要求开发、派发、暂停或恢复时才读[执行约定](references/execution.md)。

## 查完整候选集

在仓库根目录读 [Issue 约定](../../../docs/agents/issue-tracker.md)和[分流标签](../../../docs/agents/triage-labels.md)。用 `gh repo view --json nameWithOwner` 确认 lovelybowen/DarwinDex。选用对应的[只读查询](../../../ci/issue_queue.py)。

```bash
python3 ci/issue_queue.py ready
python3 ci/issue_queue.py ready --parent 161
python3 ci/issue_queue.py ready --priority 51 53
```

- 默认覆盖 #42 下各级开放子任务。只问某个专项用 `--parent`。只问几张票就仅报告这些票及其范围外阻塞。`--priority` 提高指定票的顺序，仍须满足依赖。不要用执行队列的 `next` 查候选。
- 看完整的 `ready` 和 `excluded`，区分依赖未清、已认领、在途 PR、待分流和外部待验。没有候选时列出最接近解除的阻塞和所缺条件。查询失败说明缺失信息，不能报成零候选。
- 推荐前用 `gh issue view 编号 --json title,body,comments` 读任务和上级规格、补充决定，核对当前文档、相关源码、开放 PR、工作树和可见的在途任务。用 `gh api repos/lovelybowen/DarwinDex/issues/编号/dependencies/blocked_by --paginate` 复核原生前置，同时查正文 `Blocked by:`。未核实的条件单列。

## 按目标推荐一批

1. 先按用户目标和明确的项目优先级筛选。功能优先时单列可立即开发的功能，工程专项只阻塞有实际依赖或冲突的工作。指定专项时遵循其地图顺序。
2. 同等条件下优先解除关键阻塞。脚本按原生开放直接后继数 `blocking` 降序、编号升序初排。用 `dependencies/blocking` 核对后继还缺哪些前置，分清“影响几张”和“做完即可解锁几张”。没有明确业务优先级时，把排序理由写成建议。
3. 逐对核对预计改动的业务文件、公共入口、契约、迁移、锁文件、测试清单和 CI。能独立验收的任务可以并行。共享文件说明合入顺序与复核点。必须依赖对方未合入成果时改选另一张。无需凑满并发数。
4. 先给本轮首选、理由和冲突，再简列其他候选、关键阻塞和下一轮解锁条件。估时按剩余任务和最长依赖链分别计算，标明单票假设与未计成本。不要把后续轮次当作已可领取。

## 分给不同执行环境

用户指定 Grok Bot、Codex Cloud 或本地时，按实际可用环境分配，每张只给一个执行方。未指定时先推荐任务组合。核对 `gh` 权限、Docker、浏览器、私有 Stitch 原稿和独立评审条件。没有依据时标为待核实，不凭平台名称推断能力。独立云环境可同时验证。本机内存和共享端口只约束同机任务，错开重型检查。

要求分工时，为每个执行方分别给一段可直接复制的任务说明。填入实际编号、验收重点和冲突文件，避免依赖本对话或本机路径。仅问候选时省略长提示词。

> 在 lovelybowen/DarwinDex 只处理 [任务链接]。先读 AGENTS.md、[父规格链接]、任务评论和现行规格。用 gh 复核依赖、认领和在途 PR，避免重复领取。从最新 origin/master 建独立分支。交付 [目标与验收]，与 [并行任务] 的边界为 [文件与接口]。按仓库约定完成专项、本地验证、独立评审和一个 PR，遵守用户的合并限制。缺少权限、原稿或验证环境时报告具体缺口，保留待验项。返回分支、评审 SHA、PR 链接、验证证据与剩余阻塞。不要启动后继任务。
