# 各环境独立触发定时核对，恢复后先重放删除与撤权

> [ADR 0011](0011-master-and-releases.md) 已替代下文的双云环境安排。生产定时核对和恢复顺序继续有效。

[固定测试环境](../engineering/develop-preview.md)采用 Vercel Preview，[Vercel Cron](https://vercel.com/docs/cron-jobs) 的目标是生产部署。为让测试与正式环境都能演练无人访问时的恢复，两套云环境各用自己的 [Supabase Cron](https://supabase.com/docs/guides/cron) 定期触发同环境 API。API 执行核对，原有 Workflows 编排业务步骤，继续遵守 [ADR 0008](0008-scan-recovery-and-settlement.md) 的幂等、到期和计费规则。

数据库和对象存储分别备份。独立保存恢复所需的最小删除和撤权记录，避免恢复旧数据库时丢失之后发生的访问变更。恢复期间隔离对外访问与自动任务，重放删除、禁用和撤权后，核对图片与数据库引用、未完成任务和费用，再恢复调度和服务。演练需验证旧地址不可读、已删除内容不恢复、未知费用调用不重复发起。

这需要分别管理触发凭据、备份权限和恢复顺序。备份范围沿用 [ADR 0007](0007-collection-history-and-assets.md)，频率和恢复目标见[部署与恢复目标](../engineering/darwindex-1.0-architecture.md#ops)。
