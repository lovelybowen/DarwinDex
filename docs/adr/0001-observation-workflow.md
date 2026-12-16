# 由数据库记录观察，工作流负责调度

> 2026-12-15 · 保留业务状态与工作流调度分离的决定。旧版放弃与审核重绘流程已取消。新版受理和到期裁决见 [ADR 0008](0008-scan-recovery-and-settlement.md)，周期核对见 [ADR 0010](0010-environment-recovery.md)。

玩家离页时生成仍要继续，刷新、放弃与重复通知也必须指向同一条观察。采用 Vercel Workflows 编排各步骤，PostgreSQL 保存观察归属、处理结果、有效个体卡和计费记录，网页轮询读取进度。这样可以在工作流中断后依据已保存的业务状态恢复，同时需要独立核对结果未知的付费请求，防止重复调用。

## 2026-12-12 · 任务执行与调度分离（已确认）

MVP 只接入 Vercel Workflows。API 保存观察时在同一事务写入待启动任务，提交后触发工作流。启动失败或结果不明时按原任务标识核对并补派。工作流只传标识，负责任务顺序、等待和恢复。独立任务模块读取当前业务状态，执行识别、复核、绘图和成卡。审核授权重绘复用同一套绘图规则。

任务模块不依赖 Hono 请求上下文或工作流 SDK。重复投递、进程中断或恢复后都要重新核对观察、授权、已有结果及调用记录。外部调用结果未知时先核对，禁止自动再次付费。

保留 Graphile Worker 作为未来替代方案。等有可用常驻环境、单步时限影响任务或实测成本需要优化时，再用同一批任务比较。若迁移，先核对在途任务与预留费用，确保每项任务只由一个调度器接管。MVP 不部署第二套调度器。

见[第七轮决策](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/mvp-review-decisions.md)和[技术方案第 9 节](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/mvp-technical-review.md)。
