# DarwinDex 1.0 验收追踪表

按 [#42](https://github.com/lovelybowen/DarwinDex/issues/42) 的故事编号查表。01–53 对应同号 UAT，54–57 见[跨场景故事](#跨场景故事)。点 UAT 编号查操作和预期，点页面编号查[界面状态](../product/screens-1.0.md)，点 D 编号查负责该场景的子 Issue。任务关联只表示覆盖范围，执行结果和证据记录在对应 Issue。

[工程技术方案](darwindex-1.0-architecture.md) · [架构专项](#architecture) · [工程效率](#efficiency) · [设备和测量目标](#verification) · [发布规则](darwindex-1.0-architecture.md#release) · [画布索引](../product/screen-map.md#v1-canvas)

- L1 单元、L2 契约、L3 集成、L4 浏览器、L5 真实环境、L6 产品体验。一次自动化通过只能证明所执行的范围。真机、实际模型、真实费用和恢复演练分别出具证据。
- Local 和临时 CI 资源承担集成与兼容迁移验证。按[部署规则](darwindex-1.0-architecture.md#ops)在 Production 受控验证真实邮件、真机和调度，分别记录官网运行提交与业务 Release、各端运行提交。恢复演练使用隔离副本。
- [CI 双语入口检查](pr-verification.md#读取-ci-证据)为 W101、H101、A101 提供 UAT-01、02、38、39 的部分工程证据。完整视觉、真机和业务验收另行记录。
- 建立任务时引用 UAT 编号并关联适用界面和预期结果。验收记录包含 Issue、PR、环境与运行提交、设备或服务版本、时间、预期与实得、结论、脱敏证据及未决风险。多人或多批交付时同一编号可对应多条记录。
- [UAT-01 的八组检查](../product/darwindex-1.0-prd.md#uat01-index)分别执行，汇入同一条结论。后台专项 UAT-39～53 已计入总数。准备两个独立玩家账号、同一账号的两台设备和两名管理员。
- UAT-04、13 工程附测沿用[易错样本](player-models.md#validation)。分别核对主体、学名、开放状态和双语输出。仅见局部时不得把补画内容写入讲解或特征。仅获准保存发现地点时识别请求中省略地区，另获识别许可并通过核验后，核对地区不会出现在绘图、卡面和分享中。
- UAT-16、32、36 的[分桶权限附测 #151](https://github.com/lovelybowen/DarwinDex/issues/151)在本地 RustFS 验证私人对象读写、目录只读和双向跨桶拒绝。
- UAT-15、17 按[详情和分享规则](../product/darwindex-1.0-prd.md#share)逐项比对数值与顺序。分别测 1 个和 2 个可见特征，切换语言、查看原照和导出后仍对应同一个体。用实际识别输出另验标签，不能仅用人工样例通过验收。

<a id="model-config"></a>

**UAT-36 工程附测**　[D54] 覆盖[识别配置切换](darwindex-1.0-architecture.md#cost)。用模拟适配器验证首发只调用 Flash-Lite 一次。旧任务受理后切换配置，再受理一个新任务，核对各自型号、输出上限、提示词、价格、费用预留及恢复记录。检查无效配置拒绝生效、回滚只影响新任务、已有卡片和绘图配置保持不变。实际供应商接入另验。

## 官网、登录、扫描与入鉴

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 | 承接任务 |
| --- | --- | --- | --- | --- | --- |
| <a id="uat-01"></a>[UAT-01](../product/darwindex-1.0-prd.md#uat-01) | WEB-01 | [W101](../product/screens-1.0.md#w101)、[W103](../product/screens-1.0.md#w103)、[W105](../product/screens-1.0.md#w105)、[W106](../product/screens-1.0.md#w106)、[W107](../product/screens-1.0.md#w107)、[I101](../product/screens-1.0.md#i101) | L4/L5 | 桌面、手机和平板逐组验证入口、样例、FAQ 与政策返回 | [D01]、[D02]、[D03]、[D53]、[D56]、[D59] |
| <a id="uat-02"></a>[UAT-02](../product/darwindex-1.0-prd.md#uat-02) | ACC-01 | [H101](../product/screens-1.0.md#h101)、[H102](../product/screens-1.0.md#h102)、[H126](../product/screens-1.0.md#h126)、[H135](../product/screens-1.0.md#h135) | L2/L3/L4/L5 | 邮箱验证、换号和跨设备隔离 | [D04]、[D05]、[D06]、[D08]、[D11]、[D25]、[D36]、[D51]、[D53] |
| <a id="uat-03"></a>[UAT-03](../product/darwindex-1.0-prd.md#uat-03) | CAP-01/LOC-01 | [H103](../product/screens-1.0.md#h103)、[H104](../product/screens-1.0.md#h104) | L3/L4/L5 | 权限拒绝与降级，核验仅保存地点时的识别请求 | [D09]、[D10]、[D17]、[D56]、[D59] |
| <a id="uat-04"></a>[UAT-04](../product/darwindex-1.0-prd.md#uat-04) | CAP-01/ID-01 | [H103](../product/screens-1.0.md#h103)、[H105](../product/screens-1.0.md#h105)、[H107](../product/screens-1.0.md#h107)、[H121](../product/screens-1.0.md#h121) | L3/L4/L5/L6 | 一次识别，匹配开放物种才自动讲解，100% 时仍待收藏 | [D10]、[D12]、[D13]、[D15]、[D17]、[D23]、[D51]、[D54]、[D55]、[D56] |
| <a id="uat-05"></a>[UAT-05](../product/darwindex-1.0-prd.md#uat-05) | CARD-01/GROW-01 | [H106](../product/screens-1.0.md#h106)、[H107](../product/screens-1.0.md#h107)、[H113](../product/screens-1.0.md#h113)、[A102](../product/screens-1.0.md#a102)、[A106](../product/screens-1.0.md#a106) | L1/L3/L4 | 重复保存或回执丢失时只结算一次 | [D18]、[D51] |
| <a id="uat-06"></a>[UAT-06](../product/darwindex-1.0-prd.md#uat-06) | GROW-01 | [H113](../product/screens-1.0.md#h113)、[H129](../product/screens-1.0.md#h129) | L1/L3/L4 | 首次与升级合并反馈，同日同种不重奖 | [D18]、[D21] |
| <a id="uat-07"></a>[UAT-07](../product/darwindex-1.0-prd.md#uat-07) | CARD-01 | [H106](../product/screens-1.0.md#h106)、[H107](../product/screens-1.0.md#h107)、[H114](../product/screens-1.0.md#h114)、[H115](../product/screens-1.0.md#h115) | L3/L4/L5 | 离页后满 30 分钟自动入鉴，回访不补播 | [D15]、[D19]、[D22]、[D27]、[D56]、[D58] |
| <a id="uat-08"></a>[UAT-08](../product/darwindex-1.0-prd.md#uat-08) | GROW-01 | [H111](../product/screens-1.0.md#h111)、[H114](../product/screens-1.0.md#h114)、[H130](../product/screens-1.0.md#h130)、[A102](../product/screens-1.0.md#a102) | L1/L3/L5 | 午夜前扫描、次日入鉴，复核扣次日与探索日 | [D19]、[D21]、[D29]、[D58] |
| <a id="uat-09"></a>[UAT-09](../product/darwindex-1.0-prd.md#uat-09) | FREE-01 | [H106](../product/screens-1.0.md#h106)、[H110](../product/screens-1.0.md#h110)、[H111](../product/screens-1.0.md#h111)、[A107](../product/screens-1.0.md#a107) | L1/L3 | 跨日失败重复回执只在确认日补发一次 | [D11]、[D14]、[D16]、[D29] |
| <a id="uat-10"></a>[UAT-10](../product/darwindex-1.0-prd.md#uat-10) | ACC-01/FREE-01 | [H102](../product/screens-1.0.md#h102)、[H103](../product/screens-1.0.md#h103)、[H106](../product/screens-1.0.md#h106)、[H111](../product/screens-1.0.md#h111) | L3/L4/L5 | 双设备各自恢复，争用末次仅受理一笔 | [D10]、[D11]、[D15]、[D58] |
| <a id="uat-11"></a>[UAT-11](../product/darwindex-1.0-prd.md#uat-11) | GROW-01 | [H113](../product/screens-1.0.md#h113)、[H114](../product/screens-1.0.md#h114) | L1/L3/L4 | 同种并行手动与自动入鉴，各留来源，奖励去重 | [D18]、[D19]、[D21]、[D58] |
| <a id="uat-12"></a>[UAT-12](../product/darwindex-1.0-prd.md#uat-12) | CARD-01/DATA-01 | [H109](../product/screens-1.0.md#h109)、[H114](../product/screens-1.0.md#h114) | L3/L4 | 先丢弃、先到期与迟到回调分别核对 | [D20]、[D27]、[D28]、[D37] |
| <a id="uat-13"></a>[UAT-13](../product/darwindex-1.0-prd.md#uat-13) | ID-01/FREE-01 | [H110](../product/screens-1.0.md#h110)、[A106](../product/screens-1.0.md#a106)、[A107](../product/screens-1.0.md#a107)、[A119](../product/screens-1.0.md#a119) | L1/L3/L5 | 核对六类识别分支与扣返，跟踪原照清理 | [D12]、[D14]、[D16]、[D34]、[D47]、[D48]、[D54]、[D55] |
| <a id="uat-14"></a>[UAT-14](../product/darwindex-1.0-prd.md#uat-14) | ID-01/DATA-01 | [H105](../product/screens-1.0.md#h105)、[H106](../product/screens-1.0.md#h106)、[H107](../product/screens-1.0.md#h107)、[H110](../product/screens-1.0.md#h110)、[A107](../product/screens-1.0.md#a107) | L3/L4/L5 | 断网与未知结果不重复付费，保留原调用证据 | [D10]、[D15]、[D16]、[D34]、[D54]、[D57]、[D58] |

## 收藏、账号、运营与分享

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 | 承接任务 |
| --- | --- | --- | --- | --- | --- |
| <a id="uat-15"></a>[UAT-15](../product/darwindex-1.0-prd.md#uat-15) | DEX-01/CARD-01 | [H107](../product/screens-1.0.md#h107)、[H115](../product/screens-1.0.md#h115)、[H116](../product/screens-1.0.md#h116)、[H117](../product/screens-1.0.md#h117)、[H119](../product/screens-1.0.md#h119)、[H120](../product/screens-1.0.md#h120)、[H121](../product/screens-1.0.md#h121)、[H131](../product/screens-1.0.md#h131) | L3/L4/L6 | 同种归格、逐卡已读、详情与讲解随个体切换 | [D13]、[D18]、[D22]、[D23]、[D26]、[D47]、[D56]、[D59] |
| <a id="uat-16"></a>[UAT-16](../product/darwindex-1.0-prd.md#uat-16) | BIO-01/LOC-01 | [H107](../product/screens-1.0.md#h107)、[H119](../product/screens-1.0.md#h119)、[H122](../product/screens-1.0.md#h122)、[I101](../product/screens-1.0.md#i101)、[A107](../product/screens-1.0.md#a107)、[A116](../product/screens-1.0.md#a116) | L2/L4/L5 | 四种图层组合，后台及分享无私人坐标 | [D17]、[D24]、[D56] |
| <a id="uat-17"></a>[UAT-17](../product/darwindex-1.0-prd.md#uat-17) | SHARE-01 | [W101](../product/screens-1.0.md#w101)、[H108](../product/screens-1.0.md#h108)、[H116](../product/screens-1.0.md#h116)、[H119](../product/screens-1.0.md#h119)、[H120](../product/screens-1.0.md#h120)、[H123](../product/screens-1.0.md#h123)、[I101](../product/screens-1.0.md#i101)、[H126](../product/screens-1.0.md#h126)、[H127](../product/screens-1.0.md#h127)、[H131](../product/screens-1.0.md#h131)、[H132](../product/screens-1.0.md#h132) | L4/L5/L6 | 五档双语 PNG 尺寸、星数、署名、取消及扫码去向 | [D25]、[D26]、[D46]、[D56]、[D59] |
| <a id="uat-18"></a>[UAT-18](../product/darwindex-1.0-prd.md#uat-18) | DEX-01/DATA-01 | [H115](../product/screens-1.0.md#h115)、[H118](../product/screens-1.0.md#h118)、[H119](../product/screens-1.0.md#h119)、[H120](../product/screens-1.0.md#h120)、[H124](../product/screens-1.0.md#h124)、[H125](../product/screens-1.0.md#h125)、[H126](../product/screens-1.0.md#h126)、[H128](../product/screens-1.0.md#h128) | L3/L4 | 头像副本、删除末张、重收和历史奖励 | [D22]、[D25]、[D28]、[D49] |
| <a id="uat-19"></a>[UAT-19](../product/darwindex-1.0-prd.md#uat-19) | FB-01 | [H124](../product/screens-1.0.md#h124)、[H133](../product/screens-1.0.md#h133)、[H134](../product/screens-1.0.md#h134)、[A108](../product/screens-1.0.md#a108) | L2/L3/L4 | 文字及附件边界、断网重试、无坐标且不扣次 | [D30]、[D35]、[D59] |
| <a id="uat-20"></a>[UAT-20](../product/darwindex-1.0-prd.md#uat-20) | ADM-01/PRIV-01 | [A101](../product/screens-1.0.md#a101)、[A103](../product/screens-1.0.md#a103)、[A104](../product/screens-1.0.md#a104)、[A105](../product/screens-1.0.md#a105)、[A107](../product/screens-1.0.md#a107)、[A111](../product/screens-1.0.md#a111) | L2/L3/L5 | 管理访问留痕、当日补发、撤权及玩家越权拒绝 | [D07]、[D08]、[D31]、[D32]、[D33]、[D34]、[D50]、[D53] |
| <a id="uat-21"></a>[UAT-21](../product/darwindex-1.0-prd.md#uat-21) | FREE-01 | [H111](../product/screens-1.0.md#h111)、[H112](../product/screens-1.0.md#h112)、[A102](../product/screens-1.0.md#a102)、[A109](../product/screens-1.0.md#a109)、[A110](../product/screens-1.0.md#a110) | L1/L3/L5 | 区分个人额度与预算，跨 UTC 日核对预警去重 | [D10]、[D11]、[D29]、[D38]、[D39]、[D58] |
| <a id="uat-22"></a>[UAT-22](../product/darwindex-1.0-prd.md#uat-22) | CAT-01 | [H115](../product/screens-1.0.md#h115)、[H118](../product/screens-1.0.md#h118)、[H119](../product/screens-1.0.md#h119)、[H131](../product/screens-1.0.md#h131)、[A111](../product/screens-1.0.md#a111)、[A112](../product/screens-1.0.md#a112)、[A113](../product/screens-1.0.md#a113)、[A114](../product/screens-1.0.md#a114)、[A115](../product/screens-1.0.md#a115)、[A117](../product/screens-1.0.md#a117)、[A118](../product/screens-1.0.md#a118)、[A119](../product/screens-1.0.md#a119)、[A120](../product/screens-1.0.md#a120) | L3/L4/L5 | 批建、校验失败、发布、暂停、回滚与旧卡 | [D22]、[D41]、[D42]、[D44]、[D46]、[D47]、[D48]、[D49]、[D55] |
| <a id="uat-23"></a>[UAT-23](../product/darwindex-1.0-prd.md#uat-23) | ACC-01/DATA-01 | [H135](../product/screens-1.0.md#h135)、[H136](../product/screens-1.0.md#h136)、[H137](../product/screens-1.0.md#h137)、[A104](../product/screens-1.0.md#a104) | L3/L4/L5 | 取消删号保持会话，最终确认后跨端撤权及备份恢复 | [D36]、[D37]、[D53]、[D57] |
| <a id="uat-24"></a>[UAT-24](../product/darwindex-1.0-prd.md#uat-24) | H5-01/SHARE-01 | [W101](../product/screens-1.0.md#w101)、[H104](../product/screens-1.0.md#h104)、[H123](../product/screens-1.0.md#h123)、[I101](../product/screens-1.0.md#i101) | L5/L6 | 两名玩家在两种手机系统与微信内互换角色 | [D26]、[D56] |
| <a id="uat-25"></a>[UAT-25](../product/darwindex-1.0-prd.md#uat-25) | ADM-01 | [A102](../product/screens-1.0.md#a102)、[A106](../product/screens-1.0.md#a106) | L1/L3/L4 | 100 张同批卡分开复算手动、自动及当前持有 | [D40]、[D60] |
| <a id="uat-26"></a>[UAT-26](../product/darwindex-1.0-prd.md#uat-26) | GROW-01 | [H113](../product/screens-1.0.md#h113)、[H126](../product/screens-1.0.md#h126)、[H129](../product/screens-1.0.md#h129)、[H130](../product/screens-1.0.md#h130) | L1/L3 | 固定注册时区，验证跨日、断日及最长连续纪录 | [D21]、[D25]、[D29] |

## 恢复、跨日、隐私与适配

UAT-16、29、32 的[在途请求附测 #152](https://github.com/lovelybowen/DarwinDex/issues/152)使用[并发工具](../../tests/concurrency.ts)。串行 Node 用例用 `beforeReply` 在指定数据库响应返回前重放丢弃或撤销会话。浏览器用例用 `whileHeld` 暂停多个标签的响应，断言通知后的画面再退出回调。不要在回调内等待被暂停的请求完成。

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 | 承接任务 |
| --- | --- | --- | --- | --- | --- |
| <a id="uat-27"></a>[UAT-27](../product/darwindex-1.0-prd.md#uat-27) | ID-01/UX-01 | [H105](../product/screens-1.0.md#h105)、[H106](../product/screens-1.0.md#h106) | L3/L4/L5 | 59 秒与 60 秒分界，退出和返回延续原任务 | [D15]、[D56]、[D58] |
| <a id="uat-28"></a>[UAT-28](../product/darwindex-1.0-prd.md#uat-28) | FREE-01 | [H103](../product/screens-1.0.md#h103)、[H110](../product/screens-1.0.md#h110)、[H111](../product/screens-1.0.md#h111)、[H126](../product/screens-1.0.md#h126)、[A104](../product/screens-1.0.md#a104)、[A105](../product/screens-1.0.md#a105) | L1/L3/L4 | 先用基础额度，再用当日补发，换日重算 | [D11]、[D14]、[D29]、[D32]、[D59] |
| <a id="uat-29"></a>[UAT-29](../product/darwindex-1.0-prd.md#uat-29) | CARD-01/UX-01 | [H107](../product/screens-1.0.md#h107)、[H108](../product/screens-1.0.md#h108)、[H114](../product/screens-1.0.md#h114)、[H120](../product/screens-1.0.md#h120)、[H121](../product/screens-1.0.md#h121)、[H122](../product/screens-1.0.md#h122) | L3/L4/L5 | 预览与详情跨到期，保留阅读状态，旧操作失效 | [D13]、[D19]、[D20]、[D23]、[D24]、[D26]、[D27]、[D56]、[D59] |
| <a id="uat-30"></a>[UAT-30](../product/darwindex-1.0-prd.md#uat-30) | ACC-01/H5-01 | [H102](../product/screens-1.0.md#h102)、[H106](../product/screens-1.0.md#h106) | L3/L4/L5 | 同浏览器多标签互斥，清站点数据后不接管 | [D04]、[D06]、[D10]、[D11]、[D15]、[D51] |
| <a id="uat-31"></a>[UAT-31](../product/darwindex-1.0-prd.md#uat-31) | PRIV-01/DATA-01 | [W105](../product/screens-1.0.md#w105)、[H109](../product/screens-1.0.md#h109)、[H125](../product/screens-1.0.md#h125)、[H134](../product/screens-1.0.md#h134)、[H137](../product/screens-1.0.md#h137)、[A107](../product/screens-1.0.md#a107)、[A108](../product/screens-1.0.md#a108)、[A111](../product/screens-1.0.md#a111) | L3/L5 | 丢弃、删号、附件清理和恢复均有带时间的证据 | [D04]、[D28]、[D30]、[D35]、[D36]、[D37]、[D57]、[D60] |
| <a id="uat-32"></a>[UAT-32](../product/darwindex-1.0-prd.md#uat-32) | ACC-01/PRIV-01 | [W101](../product/screens-1.0.md#w101)、[W105](../product/screens-1.0.md#w105)、[W106](../product/screens-1.0.md#w106)、[H101](../product/screens-1.0.md#h101)、[H102](../product/screens-1.0.md#h102)、[H103](../product/screens-1.0.md#h103) | L4/L5 | 首发地区准入依据、声明、协议返回及拍摄告知 | [D01]、[D03]、[D05]、[D09]、[D17]、[D52]、[D53]、[D56]、[D59] |
| <a id="uat-33"></a>[UAT-33](../product/darwindex-1.0-prd.md#uat-33) | ACC-01/ADM-01 | [H101](../product/screens-1.0.md#h101)、[H135](../product/screens-1.0.md#h135)、[A101](../product/screens-1.0.md#a101)、[A103](../product/screens-1.0.md#a103)、[A104](../product/screens-1.0.md#a104)、[A105](../product/screens-1.0.md#a105) | L3/L4/L5 | 双端禁用，已接收任务继续，恢复后重新登录 | [D33]、[D38]、[D57] |
| <a id="uat-34"></a>[UAT-34](../product/darwindex-1.0-prd.md#uat-34) | FREE-01/GROW-01 | [H112](../product/screens-1.0.md#h112)、[H113](../product/screens-1.0.md#h113)、[H129](../product/screens-1.0.md#h129)、[A110](../product/screens-1.0.md#a110)、[A111](../product/screens-1.0.md#a111)、[A120](../product/screens-1.0.md#a120) | L1/L3/L4 | 配置即时、次日和新卡生效范围，等级不下降 | [D21]、[D38]、[D49] |
| <a id="uat-35"></a>[UAT-35](../product/darwindex-1.0-prd.md#uat-35) | ADM-01/FREE-01 | [A102](../product/screens-1.0.md#a102)、[A107](../product/screens-1.0.md#a107)、[A109](../product/screens-1.0.md#a109) | L1/L3/L5 | UTC 与游戏日复算，未知费用与零分母分开 | [D16]、[D34]、[D39]、[D40]、[D54]、[D58]、[D60] |
| <a id="uat-36"></a>[UAT-36](../product/darwindex-1.0-prd.md#uat-36) | BIO-01/CAT-01 | [W107](../product/screens-1.0.md#w107)、[H122](../product/screens-1.0.md#h122)、[H132](../product/screens-1.0.md#h132)、[H138](../product/screens-1.0.md#h138)、[A109](../product/screens-1.0.md#a109)、[A112](../product/screens-1.0.md#a112)、[A113](../product/screens-1.0.md#a113)、[A114](../product/screens-1.0.md#a114)、[A115](../product/screens-1.0.md#a115)、[A116](../product/screens-1.0.md#a116)、[A117](../product/screens-1.0.md#a117) | L3/L5/L6 | [模拟配置切换](#model-config)、模型实测、来源、授权、字体、预设与费用证据 | [D03]、[D12]、[D13]、[D17]、[D23]、[D24]、[D41]、[D43]、[D45]、[D46]、[D47]、[D52]、[D54]、[D55]、[D60] |
| <a id="uat-37"></a>[UAT-37](../product/darwindex-1.0-prd.md#uat-37) | UX-01 | [H107](../product/screens-1.0.md#h107)、[H109](../product/screens-1.0.md#h109)、[H124](../product/screens-1.0.md#h124)、[H125](../product/screens-1.0.md#h125)、[H136](../product/screens-1.0.md#h136)、[H137](../product/screens-1.0.md#h137) | L3/L4/L5 | 危险操作连点、取消、重复和旧确认 | [D20]、[D27]、[D28]、[D36]、[D59] |
| <a id="uat-38"></a>[UAT-38](../product/darwindex-1.0-prd.md#uat-38) | UX-01/H5-01 | [H101](../product/screens-1.0.md#h101)、[H103](../product/screens-1.0.md#h103)、[H105](../product/screens-1.0.md#h105)、[H106](../product/screens-1.0.md#h106)、[H107](../product/screens-1.0.md#h107)、[H108](../product/screens-1.0.md#h108)、[H109](../product/screens-1.0.md#h109)、[H119](../product/screens-1.0.md#h119)、[H122](../product/screens-1.0.md#h122)、[H125](../product/screens-1.0.md#h125)、[H136](../product/screens-1.0.md#h136)、[H137](../product/screens-1.0.md#h137) | L4/L5 | 窄屏、横屏、键盘、125% 字号和触控热区 | [D01]、[D02]、[D09]、[D26]、[D56]、[D59] |

## 后台运营与权限

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 | 承接任务 |
| --- | --- | --- | --- | --- | --- |
| <a id="uat-39"></a>[UAT-39](../product/darwindex-1.0-prd.md#uat-39) | ACC-01/ADM-01 | [A101](../product/screens-1.0.md#a101) | L2/L3/L4/L5 | 指定邮箱、注册开关、旧页撤权和后续拒绝 | [D07]、[D08]、[D36]、[D53]、[D57] |
| <a id="uat-40"></a>[UAT-40](../product/darwindex-1.0-prd.md#uat-40) | ADM-01/PRIV-01 | [A103](../product/screens-1.0.md#a103)、[A104](../product/screens-1.0.md#a104)、[A107](../product/screens-1.0.md#a107) | L2/L4 | 同名查询、只读图鉴、来源扫描和返回筛选 | [D31]、[D34] |
| <a id="uat-41"></a>[UAT-41](../product/darwindex-1.0-prd.md#uat-41) | ADM-01/FREE-01 | [A104](../product/screens-1.0.md#a104)、[A105](../product/screens-1.0.md#a105)、[A111](../product/screens-1.0.md#a111) | L1/L3/L4 | 补发重放与独立补发，审计余额及失效时间 | [D32]、[D50] |
| <a id="uat-42"></a>[UAT-42](../product/darwindex-1.0-prd.md#uat-42) | ADM-01/DATA-01 | [A106](../product/screens-1.0.md#a106)、[A107](../product/screens-1.0.md#a107) | L3/L4 | 扫描、扣返、入鉴来源和清理状态逐笔追溯 | [D31]、[D34]、[D50] |
| <a id="uat-43"></a>[UAT-43](../product/darwindex-1.0-prd.md#uat-43) | ADM-01/FB-01 | [A108](../product/screens-1.0.md#a108) | L2/L3/L5 | 反馈附件到期、撤权和删号后旧地址不可读 | [D35]、[D37]、[D57]、[D59] |
| <a id="uat-44"></a>[UAT-44](../product/darwindex-1.0-prd.md#uat-44) | ADM-01 | [A102](../product/screens-1.0.md#a102)、[A109](../product/screens-1.0.md#a109) | L1/L3/L4 | 固定样本复算识别率、成卡率、生图率及趋势 | [D40]、[D58]、[D59] |
| <a id="uat-45"></a>[UAT-45](../product/darwindex-1.0-prd.md#uat-45) | ADM-01/FREE-01 | [A109](../product/screens-1.0.md#a109)、[A110](../product/screens-1.0.md#a110) | L3/L4/L5 | 双预算隔离、配置失败保留与已受理任务 | [D38]、[D39]、[D43]、[D45]、[D54]、[D55] |
| <a id="uat-46"></a>[UAT-46](../product/darwindex-1.0-prd.md#uat-46) | ADM-01/PRIV-01 | [A105](../product/screens-1.0.md#a105)、[A107](../product/screens-1.0.md#a107)、[A110](../product/screens-1.0.md#a110)、[A111](../product/screens-1.0.md#a111)、[A119](../product/screens-1.0.md#a119) | L2/L3/L4 | 管理操作成功和失败均可追溯，检查脱敏 | [D32]、[D33]、[D34]、[D38]、[D39]、[D48]、[D50]、[D59] |

## 物种制作与发布

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 | 承接任务 |
| --- | --- | --- | --- | --- | --- |
| <a id="uat-47"></a>[UAT-47](../product/darwindex-1.0-prd.md#uat-47) | CAT-01/ID-01 | [A112](../product/screens-1.0.md#a112)、[A114](../product/screens-1.0.md#a114)、[A115](../product/screens-1.0.md#a115)、[A116](../product/screens-1.0.md#a116) | L3/L4/L5 | 身份匹配、同物异名、冲突和手工补录上下文 | [D41]、[D42]、[D55] |
| <a id="uat-48"></a>[UAT-48](../product/darwindex-1.0-prd.md#uat-48) | CAT-01 | [A109](../product/screens-1.0.md#a109)、[A115](../product/screens-1.0.md#a115)、[A116](../product/screens-1.0.md#a116) | L3/L4/L5 | 双语草稿及评分建议，只计制作费，无绘图或自动发布 | [D43]、[D55] |
| <a id="uat-49"></a>[UAT-49](../product/darwindex-1.0-prd.md#uat-49) | CAT-01 | [A109](../product/screens-1.0.md#a109)、[A114](../product/screens-1.0.md#a114)、[A115](../product/screens-1.0.md#a115) | L3/L4 | 批建逐行恢复、去重与模块级重试 | [D44]、[D55] |
| <a id="uat-50"></a>[UAT-50](../product/darwindex-1.0-prd.md#uat-50) | CAT-01 | [A115](../product/screens-1.0.md#a115) | L3/L4 | 两名管理员同时编辑保留冲突输入，重生成保护人工值 | [D42]、[D43]、[D55] |
| <a id="uat-51"></a>[UAT-51](../product/darwindex-1.0-prd.md#uat-51) | CAT-01/BIO-01 | [A109](../product/screens-1.0.md#a109)、[A115](../product/screens-1.0.md#a115)、[A116](../product/screens-1.0.md#a116)、[A117](../product/screens-1.0.md#a117)、[A118](../product/screens-1.0.md#a118) | L4/L5/L6 | 素材独立绘图、授权、相似种证据和缺地图降级 | [D45]、[D46]、[D55]、[D59] |
| <a id="uat-52"></a>[UAT-52](../product/darwindex-1.0-prd.md#uat-52) | CAT-01 | [A111](../product/screens-1.0.md#a111)、[A117](../product/screens-1.0.md#a117)、[A118](../product/screens-1.0.md#a118)、[A119](../product/screens-1.0.md#a119) | L3/L4/L5 | 单选多选发布、结果未知、整版失败及差异回滚 | [D47]、[D48]、[D50]、[D55] |
| <a id="uat-53"></a>[UAT-53](../product/darwindex-1.0-prd.md#uat-53) | CAT-01/RAR-01 | [A112](../product/screens-1.0.md#a112)、[A113](../product/screens-1.0.md#a113)、[A120](../product/screens-1.0.md#a120) | L1/L3/L4 | 分类停用、历史去重、调档发布与旧卡取得档 | [D42]、[D49]、[D55]、[D59] |

<a id="efficiency"></a>

## 工程效率专项

[单票交付 #257](https://github.com/lovelybowen/DarwinDex/issues/257) 对应故事 55 和 #42 第 5 节。按 [ADR 0019](../adr/0019-parallel-review.md) 核对本地分级、待审阻塞、用例删减与实际交付耗时。

[专项 #200](https://github.com/lovelybowen/DarwinDex/issues/200) 对应 #42 第 5 节。核对 [UAT-01](#uat-01)、[02](#uat-02)、[38](#uat-38)、[39](#uat-39) 的工程证据和完整回归清单。各任务记录运行编号、基准、评审提交与实测结果，业务与生产验收仍由原任务承接。

- CI 验证：[耗时统计 #201](https://github.com/lovelybowen/DarwinDex/issues/201)、[单端范围 #202](https://github.com/lovelybowen/DarwinDex/issues/202)、[并行证据 #203](https://github.com/lovelybowen/DarwinDex/issues/203)、[Node 分片 #204](https://github.com/lovelybowen/DarwinDex/issues/204)、[浏览器准备 #205](https://github.com/lovelybowen/DarwinDex/issues/205)。
- 交付规则：[决策 #206](https://github.com/lovelybowen/DarwinDex/issues/206)、[堆叠和发布 #207](https://github.com/lovelybowen/DarwinDex/issues/207)、[统一验收 #208](https://github.com/lovelybowen/DarwinDex/issues/208)、[兼容验证 #209](https://github.com/lovelybowen/DarwinDex/issues/209)。
- [最终验收 #210](https://github.com/lovelybowen/DarwinDex/issues/210) 按[补充决定](https://github.com/lovelybowen/DarwinDex/issues/210#issuecomment-7838546605)核对有效全量运行中位数、连续三次稳定、逐例覆盖、失败保护和夜间回归。持续跟踪最近五次全量中位数，目标不超过 300 秒。按[计时口径](pr-verification.md#比较-pr-检查耗时)保存前后对照。

[验证策略专项 #238](https://github.com/lovelybowen/DarwinDex/issues/238) 延续以上四组工程证据。按 [ADR 0018](../adr/0018-verification-strategy.md) 和[实施清单](verification-rollout.md)逐项验证，保留 #42 第 5 节的验收与发布保护。

| 任务 | 直接前置 | 验收重点 |
| --- | --- | --- |
| [V1 #239](https://github.com/lovelybowen/DarwinDex/issues/239) | 无 | 回放领取、验证、合并和关单，区分经过时间和 Runner 用量 |
| [V2 #240](https://github.com/lovelybowen/DarwinDex/issues/240) | 无 | 核对主干最低范围与候选计划，保留原检查 |
| [V3 #241](https://github.com/lovelybowen/DarwinDex/issues/241) | V1、V2 | 只取消已有等效证据的本地回归 |
| [V4 #242](https://github.com/lovelybowen/DarwinDex/issues/242) | V1、V2 | 已核对建议范围，未启用远端裁剪 |
| [V5 #247](https://github.com/lovelybowen/DarwinDex/issues/247) | V3、V4 | 官网两项作业内部并行，保留 H5 联动、6 条用例和 6 张 W101 图 |
| [V6 #248](https://github.com/lovelybowen/DarwinDex/issues/248) | V3 | 一次性试验结束，提前推送与复用默认关闭 |
| [V7 #243](https://github.com/lovelybowen/DarwinDex/issues/243) | V3、V4、V5 | [分组实测、停用与恢复](verification-rollout.md#v7)，未达预算，暂停扩围 |

[独立验证评估 #253](https://github.com/lovelybowen/DarwinDex/issues/253) · [自管 GitHub App 的收益与风险](independent-check-assessment.md)。仅评估 V4 的可信来源，保留现行检查。安装和修改保护须分别确认。

[官网误发布 #246](https://github.com/lovelybowen/DarwinDex/issues/246) · 故事 01、WEB-01、W101。[只读回放 #220](verification-rollout.md#v4-路径回放与历史基线) 确认两份队列说明不触发官网构建。未知文件和混入官网输入仍触发构建。远端必跑范围保持全量。UAT-01 真实访问另验。

[交付明细与 P90](https://github.com/lovelybowen/DarwinDex/issues/243#issuecomment-7857215515)按实际执行范围分组。功能与架构开发等待维护者恢复。

<a id="architecture"></a>

## 架构优化专项

阶段号保留原始追溯。按 [ADR 0019](../adr/0019-parallel-review.md) 提前 AR21，随后 AR15 与 AR22 可并行。AR08 等 AR22，AR23 汇总 AR13、AR14、AR20 和 AR22。

[专项 #161](https://github.com/lovelybowen/DarwinDex/issues/161) 关联 #42 第 5 节。[代码架构](codebase-architecture.md)规定迁移与检查方法。下表列出已交付行为的回归范围，编号链接到本页同号故事和 UAT。规范与工具任务用这些场景核对规则和测试覆盖。产品功能、生产和真机验收仍由原任务负责。进度与直接依赖以 GitHub 为准。

| 阶段 | 子任务 | 关联故事与 UAT |
| --- | --- | --- |
| 1 规范 | [AR01 · 确立四应用架构规范并建立重构验收追踪](https://github.com/lovelybowen/DarwinDex/issues/162) | [01](#uat-01)、[02](#uat-02)、[05](#uat-05)、[15](#uat-15)、[39](#uat-39) |
| 2 工程基础 | [AR02 · 拦截越界依赖与循环引用，报告代码规模](https://github.com/lovelybowen/DarwinDex/issues/163) | [01](#uat-01)、[02](#uat-02)、[39](#uat-39) |
| 2 工程基础 | [AR03 · 在移动文件前验证测试发现与截图证据](https://github.com/lovelybowen/DarwinDex/issues/164) | [01](#uat-01)、[02](#uat-02)、[38](#uat-38)、[39](#uat-39) |
| 3 共享能力 | [AR04 · 统一三端字体来源并校验静态字形](https://github.com/lovelybowen/DarwinDex/issues/165) | [01](#uat-01)、[02](#uat-02)、[36](#uat-36)、[39](#uat-39) |
| 3 共享能力 | [AR05 · 建立仅供开发的 Storybook 工作区和构建检查](https://github.com/lovelybowen/DarwinDex/issues/166) | [01](#uat-01)、[38](#uat-38)、[39](#uat-39) |
| 3 共享能力 | [AR06 · 用真实跨端操作验证共享 UI 包](https://github.com/lovelybowen/DarwinDex/issues/167) | [01](#uat-01)、[02](#uat-02)、[38](#uat-38)、[39](#uat-39) |
| 4 H5 | [AR07 · 让取景、图鉴和个人资料共用掌机导航](https://github.com/lovelybowen/DarwinDex/issues/168) | [03](#uat-03)、[15](#uat-15)、[26](#uat-26)、[38](#uat-38) |
| 4 H5 | [AR08 · 分离 H5 登录、会话与页面组装](https://github.com/lovelybowen/DarwinDex/issues/169) | [02](#uat-02)、[30](#uat-30)、[32](#uat-32)、[38](#uat-38) |
| 4 H5 | [AR09 · 归组个体卡详情、稀有度与私人缩略图](https://github.com/lovelybowen/DarwinDex/issues/170) | [15](#uat-15)、[16](#uat-16)、[18](#uat-18)、[29](#uat-29) |
| 4 H5 | [AR10 · 归组图鉴、个人资料和普通弹窗](https://github.com/lovelybowen/DarwinDex/issues/171) | [15](#uat-15)、[17](#uat-17)、[18](#uat-18)、[26](#uat-26)、[38](#uat-38) |
| 4 H5 | [AR11 · 把待收藏回执处理从扫描流程分离](https://github.com/lovelybowen/DarwinDex/issues/172) | [05](#uat-05)、[07](#uat-07)、[11](#uat-11)、[12](#uat-12)、[37](#uat-37) |
| 4 H5 | [AR12 · 归组取景、等待和本机扫描恢复](https://github.com/lovelybowen/DarwinDex/issues/173) | [03](#uat-03)、[04](#uat-04)、[10](#uat-10)、[14](#uat-14)、[27](#uat-27)、[30](#uat-30) |
| 5 官网与后台 | [AR13 · 归组官网导航与静态演示](https://github.com/lovelybowen/DarwinDex/issues/174) | [01](#uat-01)、[24](#uat-24)、[32](#uat-32) |
| 5 官网与后台 | [AR14 · 归组后台登录和独立会话](https://github.com/lovelybowen/DarwinDex/issues/175) | [02](#uat-02)、[33](#uat-33)、[39](#uat-39) |
| 6 后端 | [AR15 · 分离玩家、管理、内部任务与游客入口](https://github.com/lovelybowen/DarwinDex/issues/176) | [02](#uat-02)、[30](#uat-30)、[33](#uat-33)、[39](#uat-39) |
| 6 后端 | [AR16 · 按玩家资料拆出第一组后端路由](https://github.com/lovelybowen/DarwinDex/issues/177) | [02](#uat-02)、[15](#uat-15)、[17](#uat-17)、[18](#uat-18)、[26](#uat-26) |
| 6 后端 | [AR17 · 集中待收藏裁决与到期补结算的调用](https://github.com/lovelybowen/DarwinDex/issues/178) | [05](#uat-05)、[07](#uat-07)、[08](#uat-08)、[11](#uat-11)、[12](#uat-12) |
| 6 后端 | [AR18 · 迁移图鉴、成长与个体卡私有读取](https://github.com/lovelybowen/DarwinDex/issues/179) | [15](#uat-15)、[16](#uat-16)、[26](#uat-26)、[29](#uat-29) |
| 6 后端 | [AR19 · 归组扫描受理、次数与任务派发](https://github.com/lovelybowen/DarwinDex/issues/180) | [03](#uat-03)、[04](#uat-04)、[09](#uat-09)、[10](#uat-10)、[13](#uat-13)、[14](#uat-14)、[30](#uat-30) |
| 6 后端 | [AR20 · 分离任务编排、扫描恢复和费用核对](https://github.com/lovelybowen/DarwinDex/issues/181) | [04](#uat-04)、[07](#uat-07)、[09](#uat-09)、[14](#uat-14)、[35](#uat-35) |
| 7 测试与收尾 | [AR21 · 归组 Node 集成测试与迁移演练](https://github.com/lovelybowen/DarwinDex/issues/182) | [05](#uat-05)、[10](#uat-10)、[12](#uat-12)、[14](#uat-14)、[16](#uat-16)、[39](#uat-39) |
| 7 测试与收尾 | [AR22 · 归组浏览器测试并对照截图和夜间证据](https://github.com/lovelybowen/DarwinDex/issues/183) | [01](#uat-01)、[02](#uat-02)、[03](#uat-03)、[15](#uat-15)、[38](#uat-38)、[39](#uat-39) |
| 7 测试与收尾 | [AR23 · 清零迁移例外并完成四应用回归](https://github.com/lovelybowen/DarwinDex/issues/184) | [01](#uat-01)、[02](#uat-02)、[05](#uat-05)、[07](#uat-07)、[15](#uat-15)、[16](#uat-16)、[38](#uat-38)、[39](#uat-39) |

<a id="verification"></a>

## 设备和测量目标

- **首发**　至少两台真实手机，分别验证 iPhone Safari、Android Chrome 和两端微信内置浏览器。桌面覆盖 Windows Chrome、Edge 和 macOS Safari、Chrome。另测 iPad Safari、Android 平板、桌面 Firefox 和不同屏幕比例。
- **界面**　截图基线使用人工确认的工程渲染结果，按[页面走查](../product/screen-map.md)核对中英文。相机和系统分享另留真机证据。
- **负载**　用模拟模型按[容量档位](darwindex-1.0-architecture.md#cost)验证起步、集中扫描和扩容瓶颈。重复扣次、重复发卡、重复发奖、跨账号泄露均须为零。

| 测量对象 | 初始参考 | 记录要求 |
| --- | --- | --- |
| 官网和玩家主要页面 | LCP ≤ 2.5 秒、INP ≤ 200 毫秒、CLS ≤ 0.1 | 分页面、设备及网络条件记录，另验 320px、125% 字号、横屏、键盘和减少动效 |
| 常规 API | 查询 P95 ≤ 500 毫秒，写入 P95 ≤ 800 毫秒 | 排除模型、文件传输与外部服务等待，另报这些步骤和端到端耗时 |
| 模型流程 | 识别 P95 参考 8 秒，完整成卡 P95 参考 30 秒 | 同批样本记录完整接收到名称、名称到可读卡以及总耗时，另报失败与费用 |
| 自动入鉴 | 正常调度延迟目标 60 秒内 | 记录实际处理时间与到期时间之差。仍按成卡满 30 分钟时结算 |

[主干夜间检查](pr-verification.md#夜间检查)取 W101、H101 本机交互各三次的中位数检查网页指标，另用 Firefox 和 WebKit 走查双语入口。API、模型、容量、真实设备和全流程体验仍须专项测量。上述速度指标须经实测校准。UAT-27 的等待退出和 UAT-29 的到期行为依产品时间规则验收。

<a id="production"></a>

## 生产配置与后续验收

故事 55 的[串行调度附测 #154](https://github.com/lovelybowen/DarwinDex/issues/154)核验逐票分派、暂停、恢复和合并后交接。UAT-02、30、31 仍按专项验收。

[第五阶段记录 #113](https://github.com/lovelybowen/DarwinDex/issues/113)覆盖[基础资源配置](production.md#resources)。[首次部署 #122](https://github.com/lovelybowen/DarwinDex/issues/122)承接 UAT-01、02、04、20 的首批生产验证。官网与业务应用按 [ADR 0014](../adr/0014-shared-vercel-team.md) 共用团队并分别发布。配置记录不计入 UAT 通过数。

| 承接任务 | 已核对 | 仍需提交的证据 |
| --- | --- | --- |
| [D51] 升级与回退 | 四个项目、域名和发布开关 | 初始化、迁移与注册开关回读、运行提交、首卡和单端回退 |
| [D52] 外部条件 | 域名、服务商与配置区域 | 适用条款、数据处理范围、保留及删除证明 |
| [D53] 邮件与准入 | 发信域、SMTP 配置与 Auth 设置 | 双语实收、跨域会话、新旧玩家和管理员准入 |
| [D57] 备份恢复 | 私有分桶及应用凭据的签名 HEAD 结果 | 备份任务、隔离恢复、撤权重放、RPO 与 RTO 实测 |
| [D60] 开放评审 | 已决定正式域名直连，保留关闭注册要求 | 业务注册开关回读、运行版本、专项证据、剩余风险与 Sam 的开放决定 |

## 跨场景故事

故事 55 的[旧原型清理 #159](https://github.com/lovelybowen/DarwinDex/issues/159)核对验证范围、文档链接和官网构建判断，保留私有资料防护。

故事 55 的[本地验证复用 #153](https://github.com/lovelybowen/DarwinDex/issues/153)核对同一版本的全量结果、基准变化和失败重跑。UAT-02、30、31 的升级与回退证据仍按原场景提交。

按各任务承担的部分留证。D59 汇总界面核对结果，D60 汇总开放评审证据。仍需分别执行各项验收。

| 跨场景故事 | 关联验收 | 承接任务 |
| --- | --- | --- |
| 54 · 离线恢复与核账 | UAT-07、UAT-14、UAT-35 | [D16]、[D19]、[D54]、[D57]、[D58] |
| 55 · 兼容升级与回退 | UAT-02、UAT-30、UAT-31 | [D04]、[D51]、[D60]、[交付约定 #107](https://github.com/lovelybowen/DarwinDex/issues/107)、[隔离验证 #109](https://github.com/lovelybowen/DarwinDex/issues/109)、[生产发布流程 #111](https://github.com/lovelybowen/DarwinDex/issues/111)、[配置记录 #113](https://github.com/lovelybowen/DarwinDex/issues/113)、[代理自动合并 #117](https://github.com/lovelybowen/DarwinDex/issues/117)、[自动关单 #119](https://github.com/lovelybowen/DarwinDex/issues/119)、[首次部署 #122](https://github.com/lovelybowen/DarwinDex/issues/122)、[官网发布决定 #124](https://github.com/lovelybowen/DarwinDex/issues/124)、[契约、迁移和合入检查 #127](https://github.com/lovelybowen/DarwinDex/issues/127)、[并行与按范围验证 #129](https://github.com/lovelybowen/DarwinDex/issues/129)、[自动化证据 #131](https://github.com/lovelybowen/DarwinDex/issues/131)、[夜间回归和发布核验 #133](https://github.com/lovelybowen/DarwinDex/issues/133) |
| 56 · 删除、撤权和恢复 | UAT-23、UAT-31、UAT-33、UAT-39 | [D37]、[D57]、[D60] |
| 57 · 发布决策 | UAT-24、UAT-25、UAT-36、UAT-51 | [D52]、[D55]、[D56]、[D58]、[D59]、[D60] |

[D01]: https://github.com/lovelybowen/DarwinDex/issues/43
[D02]: https://github.com/lovelybowen/DarwinDex/issues/45
[D03]: https://github.com/lovelybowen/DarwinDex/issues/46
[D04]: https://github.com/lovelybowen/DarwinDex/issues/44
[D05]: https://github.com/lovelybowen/DarwinDex/issues/47
[D06]: https://github.com/lovelybowen/DarwinDex/issues/49
[D07]: https://github.com/lovelybowen/DarwinDex/issues/48
[D08]: https://github.com/lovelybowen/DarwinDex/issues/51
[D09]: https://github.com/lovelybowen/DarwinDex/issues/50
[D10]: https://github.com/lovelybowen/DarwinDex/issues/52
[D11]: https://github.com/lovelybowen/DarwinDex/issues/55
[D12]: https://github.com/lovelybowen/DarwinDex/issues/56
[D13]: https://github.com/lovelybowen/DarwinDex/issues/58
[D14]: https://github.com/lovelybowen/DarwinDex/issues/59
[D15]: https://github.com/lovelybowen/DarwinDex/issues/60
[D16]: https://github.com/lovelybowen/DarwinDex/issues/61
[D17]: https://github.com/lovelybowen/DarwinDex/issues/62
[D18]: https://github.com/lovelybowen/DarwinDex/issues/63
[D19]: https://github.com/lovelybowen/DarwinDex/issues/65
[D20]: https://github.com/lovelybowen/DarwinDex/issues/67
[D21]: https://github.com/lovelybowen/DarwinDex/issues/68
[D22]: https://github.com/lovelybowen/DarwinDex/issues/66
[D23]: https://github.com/lovelybowen/DarwinDex/issues/69
[D24]: https://github.com/lovelybowen/DarwinDex/issues/71
[D25]: https://github.com/lovelybowen/DarwinDex/issues/70
[D26]: https://github.com/lovelybowen/DarwinDex/issues/72
[D27]: https://github.com/lovelybowen/DarwinDex/issues/74
[D28]: https://github.com/lovelybowen/DarwinDex/issues/73
[D29]: https://github.com/lovelybowen/DarwinDex/issues/75
[D30]: https://github.com/lovelybowen/DarwinDex/issues/76
[D31]: https://github.com/lovelybowen/DarwinDex/issues/78
[D32]: https://github.com/lovelybowen/DarwinDex/issues/57
[D33]: https://github.com/lovelybowen/DarwinDex/issues/77
[D34]: https://github.com/lovelybowen/DarwinDex/issues/79
[D35]: https://github.com/lovelybowen/DarwinDex/issues/80
[D36]: https://github.com/lovelybowen/DarwinDex/issues/81
[D37]: https://github.com/lovelybowen/DarwinDex/issues/83
[D38]: https://github.com/lovelybowen/DarwinDex/issues/82
[D39]: https://github.com/lovelybowen/DarwinDex/issues/64
[D40]: https://github.com/lovelybowen/DarwinDex/issues/84
[D41]: https://github.com/lovelybowen/DarwinDex/issues/53
[D42]: https://github.com/lovelybowen/DarwinDex/issues/54
[D43]: https://github.com/lovelybowen/DarwinDex/issues/85
[D44]: https://github.com/lovelybowen/DarwinDex/issues/87
[D45]: https://github.com/lovelybowen/DarwinDex/issues/86
[D46]: https://github.com/lovelybowen/DarwinDex/issues/88
[D47]: https://github.com/lovelybowen/DarwinDex/issues/90
[D48]: https://github.com/lovelybowen/DarwinDex/issues/91
[D49]: https://github.com/lovelybowen/DarwinDex/issues/93
[D50]: https://github.com/lovelybowen/DarwinDex/issues/95
[D51]: https://github.com/lovelybowen/DarwinDex/issues/89
[D52]: https://github.com/lovelybowen/DarwinDex/issues/92
[D53]: https://github.com/lovelybowen/DarwinDex/issues/94
[D54]: https://github.com/lovelybowen/DarwinDex/issues/96
[D55]: https://github.com/lovelybowen/DarwinDex/issues/98
[D56]: https://github.com/lovelybowen/DarwinDex/issues/99
[D57]: https://github.com/lovelybowen/DarwinDex/issues/97
[D58]: https://github.com/lovelybowen/DarwinDex/issues/100
[D59]: https://github.com/lovelybowen/DarwinDex/issues/101
[D60]: https://github.com/lovelybowen/DarwinDex/issues/102
