# 旧 develop 环境清点

[ADR 0011](../adr/0011-master-and-releases.md) 确定只维护 Local 和 Production。旧分支已删除，旧部署工作流已停用。[原配置与验收记录](https://github.com/lovelybowen/DarwinDex/blob/85f3c3bf1ab73ea45726cfce530b44206a61db39/docs/engineering/develop-preview.md)仅供追溯。开发按[本地指南](local-development.md)启动，PR 使用[隔离验证](pr-verification.md)。

## 云资源退役前核对

工作流停用后，已部署的站点、数据和凭据仍需逐项清点。以下为待核对范围，未完成前不得宣称旧资源已删除。

1. **访问与调度**　确认旧 Vercel API、H5 项目及别名，核对旧测试入口、写入、自动任务和在途操作。停止旧受理后按原编号处理待办，保留异常证据。
2. **数据与备份**　按[游客样例升级演练](local-development.md#游客样例升级演练)核对旧 Supabase 身份、回执与私有 R2 对象，记录脱敏计数及备份恢复结果。归属不明、非样例数据或未知费用须单独处理。新建生产资源，不导入旧游客样例。
3. **凭据与资源**　核对 GitHub 的 develop 环境、部署策略、Vercel Preview 配置与各服务授权。确认无其他使用方及恢复依赖后，再撤销专用凭据、移除旧别名和云资源，最后核实旧地址不可访问。记录处置结果，不公开密钥、账号、照片和签名地址。

生产发布与回退另由 [#89](https://github.com/lovelybowen/DarwinDex/issues/89) 验证。
