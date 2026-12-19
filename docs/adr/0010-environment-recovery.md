# 生产定时核对，恢复后先重放删除与撤权

[ADR 0011](0011-master-and-releases.md) 取消固定测试环境，保留生产定时核对和恢复顺序。生产使用 [Supabase Cron](https://supabase.com/docs/guides/cron) 定期触发同环境 API，确保无人访问时也能恢复任务。Workflows 编排业务步骤，遵循 [ADR 0008](0008-scan-recovery-and-settlement.md) 的幂等、到期和计费规则。

数据库和对象存储分别备份。独立保存恢复所需的最小删除和撤权记录，避免恢复旧数据库时丢失之后发生的访问变更。恢复期间隔离对外访问与自动任务，重放删除、禁用和撤权后，核对图片与数据库引用、未完成任务和费用，再恢复调度和服务。演练需验证旧地址不可读、已删除内容不恢复、未知费用调用不重复发起。

这需要分别管理触发凭据、备份权限和恢复顺序。备份范围沿用 [ADR 0007](0007-collection-history-and-assets.md)，频率和恢复目标见[部署与恢复目标](../engineering/darwindex-1.0-architecture.md#ops)。
