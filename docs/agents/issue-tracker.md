# GitHub Issues

在 `lovelybowen/DarwinDex` 按版本关联里程碑与工程父规格。当前范围见[开发 1.0](../README.md#开发-10)。任务状态、负责人和直接依赖以 GitHub 为准。

- **领取**　用 `gh issue view <编号> --comments` 读目标、验收和讨论。再查父规格的补充决定与[当前版本文档](../README.md#按版本查规格)。用 `gh api repos/lovelybowen/DarwinDex/issues/<编号>/dependencies/blocked_by --paginate` 核对前置任务状态。
- **拆分**　引用同一版本的父规格故事、产品需求、界面及验收编号，写出可复验的预期结果。关联子 Issue 和直接阻塞项，在该版验收追踪表中更新对应关系。发布时分别标明现行文档入口和依据快照。
- **验收**　按该版父规格的交付条件记录环境、运行版本、预期、实得与脱敏证据。未验证的范围注明承接任务。

<a id="acceptance"></a>

## 验收与自动关单

[并行评审](../engineering/pr-verification.md#并行评审)分支在评审完成前保持信息预检阻塞。评审通过后绑定当前提交，暂缓关单时只用该节的评审标记。其他普通分支仍可省略记录。

项目代理负责核对业务事实。按目标 Issue 的每条验收条件对照运行版本、独立评审和测试证据。只有本项全部满足时，才在 PR 标题中单独标出一个本仓库任务号（例如 `交付验收 (#119)`），并从正文第一行开始放一份以下格式的验收记录，其他说明写在记录之后。不要带代码围栏。提交号取自已评审的 `git rev-parse HEAD`，与远端一致。替换示例内容，每个字段占一行。不要使用 GitHub 自动关单关键词，以免早于验收评论关闭。

```md
<!-- darwindex-accept #119 0123456789abcdef0123456789abcdef01234567 -->
- 环境与输入：日期、设备或服务版本、脱敏样本与场景
- 预期与实得：逐项列出需求或 UAT、本次预期及实测结果
- 本地验证：通过，列出范围、命令和结果
- 独立评审：通过，列出规范、业务和适用的视觉结论
- 待验范围：列出本项之外的风险与承接任务，没有则写无
<!-- /darwindex-accept -->
```

- **保留开放**　人工 PR、未完成独立评审、交付证据不足、明确暂缓关闭时省略整段。尚未执行的本项条件不能移到后续专项。仅当实际部署和真机验证已明确另有承接任务时，才可按本地交付范围验收。私有图、凭据和签名地址不得写入。
- **合入前**　[pr-metadata](../../.github/workflows/pr-metadata.yml) 仅读取验收记录和关联任务。选用自动关单时，标题、唯一任务、五项证据、头提交和任务可验收状态必须通过预检。检查格式与关联不能证明业务事实，仍需独立评审。
- **更新**　变更提交前按[自动合并约定](../engineering/pr-verification.md#auto-merge)先暂停自动合并。复核后刷新记录和提交号，再启用。仅暂缓关单时，在合并前移除整段并核对。禁止根据 PR 作者、其他引用或分支名批量关闭。
- **合入后**　[Issue acceptance](../../.github/workflows/acceptance.yml) 对照合并事件与现行 PR，核验同仓库、`master`、唯一目标、头提交、该 PR 的必需检查、原生阻塞和正文中的 `Blocked by: #编号`。只将验收段及 PR、合并提交、检查链接写入目标 Issue。回读评论一致后以 `completed` 关闭，核实结果并列出直接后继的剩余阻塞数。解除阻塞不自动启动任务。
- **异常与重试**　核对工作流日志、Issue 评论和状态。评论未确认时不关单。临时失败可用 `gh run rerun "$run"` 重跑该次验收，复用已写入的同一条机器人评论。已关闭的任务不重复写入，保留本次验收评论时重试会复查关闭原因和后继关系，人工重开、父任务、仍有前置阻塞或分流待处理时交由维护者核实。合并事件中的证据缺失或有误时，重新核验后按下文手动补记并关闭。

### 多 PR 交付清单

按 [ADR 0017](../adr/0017-small-pull-requests.md)，[CI-06 #210](https://github.com/lovelybowen/DarwinDex/issues/210) 合入后，所有新任务适用。单 PR 保留原格式。以下以任务 #119、独立 PR #120 和最终 PR #121 为例，编号及提交均为示例。

1. 在同一开发会话中记录每项变更、直接依赖、分支与评审提交。先创建各 PR 取得编号，暂不启用自动合并。标题都只关联任务 `(#119)`，不用自动关单关键词。
2. 仓库所有者、成员或协作者在任务下用 `gh issue comment 119 --body-file <文件>` 登记唯一一条两行评论。列出所有 PR 及各自已评审的 40 位头提交，父层在前，最终验收 PR 排在末尾。保留原任务正文。

```md
<!-- darwindex-delivery #119 -->
- 交付清单：#120@aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa #121@bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
```

3. 中间 PR 正文第一行写 `<!-- darwindex-part #119 aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa -->`，下方记录该层验证和评审证据，不附关单验收段。预检校验清单中的编号和提交。独立 PR 可各自合入。
4. 其余独立交付均合入后，最终 PR 在原五项验收段的「待验范围」与结束标记之间原样加入清单第二行，首行使用最终 PR 的评审提交。尚未合入的前置层必须属于已核实的同仓原生依赖链，按 GitHub 的原生层序对照清单，直接父层与评审提交相符，各层均须属于本任务。底层和中间层不能单独关单。整组就绪后仅顶层启用自动 Squash。无法核实堆叠时依次改投主干并重新验证。
5. 头提交变化时先暂停受影响的自动合并，复验和评审后编辑原评论并更新有关 PR，重新触发预检。不要新增第二份清单，也不要通过删项或退回单 PR 格式关单。任务先于 PR 建立。预检及关单前从最新 PR 查到任务创建时刻，核对同仓仍开放或已合并的中间 PR，防止两份清单同时漏项。已关闭且未合并的废弃 PR 不计入。合入后按[发布来源规则](../engineering/pr-verification.md#原生堆叠的检查范围和发布来源)复核每组在主干上的连续 Squash 和评审文件树，逐项核对合并提交和两项必需检查，汇总为一条验收评论，回读一致后关单。缺项、记录冲突或验证失败时保留开放。

暂停时保留当前任务、完整 PR 清单及原开发线程。登记清单后，`python3 ci/issue_queue.py resume 119` 只读列出评审提交、当前提交、分支、合入状态和未登记层。独立 PR 待合入、提交变化、关闭未合并或缺少最终验收段时仍列出待核对项。回到原线程核实，不重新领取。关单后用 `python3 ci/issue_queue.py verify 119 121 <最终评审SHA>` 复核整组证据。

## 查询候选与调度

显式调用 [`$issue-queue`](../../.agents/skills/issue-queue/SKILL.md) 默认只读查询 #42 下各级可做任务，按依赖和优先级推荐并行组合。可直接运行 `python3 ci/issue_queue.py ready`，加 `--parent 161` 限定架构专项，加 `--priority 51 53` 指定优先顺序。无指定顺序时，脚本按开放的原生直接后继数降序、编号升序列出。后继可能仍有其他前置。

用户指定 Grok Bot 和 Codex Cloud 分工时，分别给出可复制的单票任务说明。明确要求开发后才分派，每票独立会话。支持授权并行、指定截止时间、停止票和恢复已有队列。

## 日常操作

- 发布前用 `gh repo view --json nameWithOwner` 核对目标仓库。
- 用 `gh issue create` 发布规格或任务，用 `gh issue list` 查找任务。
- 用 `gh issue comment` 记录进展，创建 Issue 或评论时用 `--body-file` 提交多行正文。
- 用 `gh issue edit` 增减[分流标签](triage-labels.md)。关闭任务前在评论中记录结论，再运行 `gh issue close`。
- 使用 GitHub 子 Issue 将任务关联到父规格，使用原生阻塞关系记录依赖。原生关联不可用时，在子任务正文中用 `Part of #<父任务编号>` 或 `Blocked by: #<阻塞项编号>` 链接对应 Issue。

## Wayfinder

主 Issue 使用 `wayfinder:map` 标签，记录目标与已作决策。每个子 Issue 解决一个问题，按类型使用 `wayfinder:research`、`wayfinder:prototype`、`wayfinder:grilling` 或 `wayfinder:task`。

从开放、尚无人认领且所有阻塞项均已关闭的子 Issue 中按地图顺序选择，先指派给负责人。解决后在子 Issue 记录答案并关闭，将结论摘要和链接写回主 Issue。

## Pull requests as a triage surface

**PRs as a request surface: no.**
