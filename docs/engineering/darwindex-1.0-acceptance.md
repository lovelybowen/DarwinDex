# DarwinDex 1.0 验收追踪表

**2026-12-16 · 53 条均待执行**　以[产品规格第 12 节](../product/darwindex-1.0-prd.md#acceptance)中的完整步骤和预期结果为准。此表从[页面清单](../product/screens-1.0.md)末列反查 64 个在用编号。需求主题与建议测试层为工程归类，供后续规格和任务评审使用。2.0 和 3.0 的增量验收另行安排。

[工程技术方案](darwindex-1.0-architecture.md) · [六层测试与发布规则](architecture-review.md#round-10) · [画布索引](../product/screen-map.md#v1-canvas)

- L1 单元、L2 契约、L3 集成、L4 浏览器、L5 真实环境、L6 产品体验。一次自动化通过只能证明所执行的范围。真机、实际模型、真实费用和恢复演练分别出具证据。
- 建立任务时引用 UAT 编号并关联适用界面和预期结果。验收记录包含 Issue、PR、环境与运行提交、设备或服务版本、时间、预期与实得、结论、脱敏证据及未决风险。多人或多批交付时同一编号可对应多条记录。
- [UAT-01 的八组检查](../product/darwindex-1.0-prd.md#uat01-index)分别执行，汇入同一条结论。后台专项 UAT-39～53 已计入总数。准备两个独立玩家账号、同一账号的两台设备和两名管理员。
- UAT-04、13 工程附测沿用[实验中的易错场景](ai-photo-experiment.md#complex-inputs)。分别核对主体、学名、开放状态和双语输出。仅见局部时不得把补画内容写入讲解或特征。未获地区授权时请求中省略地区，授权后核对地区不会出现在绘图、卡面和分享中。
- UAT-15、17 按[第四轮确认](ai-photo-experiment.md#trait-design)核对详情与分享。H107 和 H119 显示雷达图，I101 及其等比预览显示六条属性条，逐项比对数值与顺序。分别测 1 个和 2 个可见特征，切换语言、查看原照和导出后仍对应同一个体。用实际识别输出另验标签，不能仅用人工样例通过验收。
- UAT-36 工程附测覆盖[识别配置切换](darwindex-1.0-architecture.md#cost)。用模拟适配器验证首发只调用 Flash-Lite 一次。旧任务受理后切换配置，再受理一个新任务，核对各自型号、输出上限、提示词、价格、费用预留及恢复记录。检查无效配置拒绝生效、回滚只影响新任务、已有卡片和绘图配置保持不变。实际供应商接入另验。

## 官网、登录、扫描与入鉴

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 |
| --- | --- | --- | --- | --- |
| UAT-01 | WEB-01 | [W101](../product/screens-1.0.md#w101)、[W103](../product/screens-1.0.md#w103)、[W105](../product/screens-1.0.md#w105)、[W106](../product/screens-1.0.md#w106)、[W107](../product/screens-1.0.md#w107)、[I101](../product/screens-1.0.md#i101) | L4/L5 | 桌面、手机和平板逐组验证入口、样例、FAQ 与政策返回 |
| UAT-02 | ACC-01 | [H101](../product/screens-1.0.md#h101)、[H102](../product/screens-1.0.md#h102)、[H126](../product/screens-1.0.md#h126)、[H135](../product/screens-1.0.md#h135) | L2/L3/L4/L5 | 邮箱验证、换号和跨设备隔离 |
| UAT-03 | CAP-01/LOC-01 | [H103](../product/screens-1.0.md#h103)、[H104](../product/screens-1.0.md#h104) | L4/L5 | 拒绝相机或定位，分开记录恢复与降级 |
| UAT-04 | CAP-01/ID-01 | [H103](../product/screens-1.0.md#h103)、[H105](../product/screens-1.0.md#h105)、[H107](../product/screens-1.0.md#h107)、[H121](../product/screens-1.0.md#h121) | L3/L4/L5/L6 | 一次识别、一次自动讲解，100% 时仍待收藏 |
| UAT-05 | CARD-01/GROW-01 | [H106](../product/screens-1.0.md#h106)、[H107](../product/screens-1.0.md#h107)、[H113](../product/screens-1.0.md#h113)、[A102](../product/screens-1.0.md#a102)、[A106](../product/screens-1.0.md#a106) | L1/L3/L4 | 重复保存或回执丢失时只结算一次 |
| UAT-06 | GROW-01 | [H113](../product/screens-1.0.md#h113)、[H129](../product/screens-1.0.md#h129) | L1/L3/L4 | 首次与升级合并反馈，同日同种不重奖 |
| UAT-07 | CARD-01 | [H106](../product/screens-1.0.md#h106)、[H107](../product/screens-1.0.md#h107)、[H114](../product/screens-1.0.md#h114)、[H115](../product/screens-1.0.md#h115) | L3/L4/L5 | 离页后满 30 分钟自动入鉴，回访不补播 |
| UAT-08 | GROW-01 | [H111](../product/screens-1.0.md#h111)、[H114](../product/screens-1.0.md#h114)、[H130](../product/screens-1.0.md#h130)、[A102](../product/screens-1.0.md#a102) | L1/L3/L5 | 午夜前扫描、次日入鉴，复核扣次日与探索日 |
| UAT-09 | FREE-01 | [H106](../product/screens-1.0.md#h106)、[H110](../product/screens-1.0.md#h110)、[H111](../product/screens-1.0.md#h111)、[A107](../product/screens-1.0.md#a107) | L1/L3 | 跨日失败重复回执只在确认日补发一次 |
| UAT-10 | ACC-01/FREE-01 | [H102](../product/screens-1.0.md#h102)、[H103](../product/screens-1.0.md#h103)、[H106](../product/screens-1.0.md#h106)、[H111](../product/screens-1.0.md#h111) | L3/L4/L5 | 双设备各自恢复，争用末次仅受理一笔 |
| UAT-11 | GROW-01 | [H113](../product/screens-1.0.md#h113)、[H114](../product/screens-1.0.md#h114) | L1/L3/L4 | 同种并行手动与自动入鉴，各留来源，奖励去重 |
| UAT-12 | CARD-01/DATA-01 | [H109](../product/screens-1.0.md#h109)、[H114](../product/screens-1.0.md#h114) | L3/L4 | 先丢弃、先到期与迟到回调分别核对 |
| UAT-13 | ID-01/FREE-01 | [H110](../product/screens-1.0.md#h110)、[A106](../product/screens-1.0.md#a106)、[A107](../product/screens-1.0.md#a107)、[A119](../product/screens-1.0.md#a119) | L1/L3/L5 | 核对六类识别分支与扣返，跟踪原照清理 |
| UAT-14 | ID-01/DATA-01 | [H105](../product/screens-1.0.md#h105)、[H106](../product/screens-1.0.md#h106)、[H107](../product/screens-1.0.md#h107)、[H110](../product/screens-1.0.md#h110)、[A107](../product/screens-1.0.md#a107) | L3/L4/L5 | 断网与未知结果不重复付费，保留原调用证据 |

## 收藏、账号、运营与分享

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 |
| --- | --- | --- | --- | --- |
| UAT-15 | DEX-01/CARD-01 | [H107](../product/screens-1.0.md#h107)、[H115](../product/screens-1.0.md#h115)、[H116](../product/screens-1.0.md#h116)、[H117](../product/screens-1.0.md#h117)、[H119](../product/screens-1.0.md#h119)、[H120](../product/screens-1.0.md#h120)、[H121](../product/screens-1.0.md#h121)、[H131](../product/screens-1.0.md#h131) | L3/L4/L6 | 同种归格、逐卡已读、详情与讲解随个体切换 |
| UAT-16 | BIO-01/LOC-01 | [H107](../product/screens-1.0.md#h107)、[H119](../product/screens-1.0.md#h119)、[H122](../product/screens-1.0.md#h122)、[I101](../product/screens-1.0.md#i101)、[A107](../product/screens-1.0.md#a107)、[A116](../product/screens-1.0.md#a116) | L2/L4/L5 | 四种图层组合，后台及分享无私人坐标 |
| UAT-17 | SHARE-01 | [W101](../product/screens-1.0.md#w101)、[H108](../product/screens-1.0.md#h108)、[H116](../product/screens-1.0.md#h116)、[H119](../product/screens-1.0.md#h119)、[H120](../product/screens-1.0.md#h120)、[H123](../product/screens-1.0.md#h123)、[I101](../product/screens-1.0.md#i101)、[H126](../product/screens-1.0.md#h126)、[H127](../product/screens-1.0.md#h127)、[H131](../product/screens-1.0.md#h131)、[H132](../product/screens-1.0.md#h132) | L4/L5/L6 | 五档双语 PNG 尺寸、星数、署名、取消及扫码去向 |
| UAT-18 | DEX-01/DATA-01 | [H115](../product/screens-1.0.md#h115)、[H118](../product/screens-1.0.md#h118)、[H119](../product/screens-1.0.md#h119)、[H120](../product/screens-1.0.md#h120)、[H124](../product/screens-1.0.md#h124)、[H125](../product/screens-1.0.md#h125)、[H126](../product/screens-1.0.md#h126)、[H128](../product/screens-1.0.md#h128) | L3/L4 | 头像副本、删除末张、重收和历史奖励 |
| UAT-19 | FB-01 | [H124](../product/screens-1.0.md#h124)、[H133](../product/screens-1.0.md#h133)、[H134](../product/screens-1.0.md#h134)、[A108](../product/screens-1.0.md#a108) | L2/L3/L4 | 文字及附件边界、断网重试、无坐标且不扣次 |
| UAT-20 | ADM-01/PRIV-01 | [A101](../product/screens-1.0.md#a101)、[A103](../product/screens-1.0.md#a103)、[A104](../product/screens-1.0.md#a104)、[A105](../product/screens-1.0.md#a105)、[A107](../product/screens-1.0.md#a107)、[A111](../product/screens-1.0.md#a111) | L2/L3/L5 | 管理访问留痕、当日补发、撤权及玩家越权拒绝 |
| UAT-21 | FREE-01 | [H111](../product/screens-1.0.md#h111)、[H112](../product/screens-1.0.md#h112)、[A102](../product/screens-1.0.md#a102)、[A109](../product/screens-1.0.md#a109)、[A110](../product/screens-1.0.md#a110) | L1/L3/L5 | 区分个人额度与预算，跨 UTC 日核对预警去重 |
| UAT-22 | CAT-01 | [H115](../product/screens-1.0.md#h115)、[H118](../product/screens-1.0.md#h118)、[H119](../product/screens-1.0.md#h119)、[H131](../product/screens-1.0.md#h131)、[A111](../product/screens-1.0.md#a111)、[A112](../product/screens-1.0.md#a112)、[A113](../product/screens-1.0.md#a113)、[A114](../product/screens-1.0.md#a114)、[A115](../product/screens-1.0.md#a115)、[A117](../product/screens-1.0.md#a117)、[A118](../product/screens-1.0.md#a118)、[A119](../product/screens-1.0.md#a119)、[A120](../product/screens-1.0.md#a120) | L3/L4/L5 | 批建、校验失败、发布、暂停、回滚与旧卡 |
| UAT-23 | ACC-01/DATA-01 | [H135](../product/screens-1.0.md#h135)、[H136](../product/screens-1.0.md#h136)、[H137](../product/screens-1.0.md#h137)、[A104](../product/screens-1.0.md#a104) | L3/L4/L5 | 取消删号保持会话，最终确认后跨端撤权及备份恢复 |
| UAT-24 | H5-01/SHARE-01 | [W101](../product/screens-1.0.md#w101)、[H104](../product/screens-1.0.md#h104)、[H123](../product/screens-1.0.md#h123)、[I101](../product/screens-1.0.md#i101) | L5/L6 | 两名玩家在两种手机系统与微信内互换角色 |
| UAT-25 | ADM-01 | [A102](../product/screens-1.0.md#a102)、[A106](../product/screens-1.0.md#a106) | L1/L3/L4 | 100 张同批卡分开复算手动、自动及当前持有 |
| UAT-26 | GROW-01 | [H113](../product/screens-1.0.md#h113)、[H126](../product/screens-1.0.md#h126)、[H129](../product/screens-1.0.md#h129)、[H130](../product/screens-1.0.md#h130) | L1/L3 | 固定注册时区，验证跨日、断日及最长连续纪录 |

## 恢复、跨日、隐私与适配

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 |
| --- | --- | --- | --- | --- |
| UAT-27 | ID-01/UX-01 | [H105](../product/screens-1.0.md#h105)、[H106](../product/screens-1.0.md#h106) | L3/L4/L5 | 59 秒与 60 秒分界，退出和返回延续原任务 |
| UAT-28 | FREE-01 | [H103](../product/screens-1.0.md#h103)、[H110](../product/screens-1.0.md#h110)、[H111](../product/screens-1.0.md#h111)、[H126](../product/screens-1.0.md#h126)、[A104](../product/screens-1.0.md#a104)、[A105](../product/screens-1.0.md#a105) | L1/L3/L4 | 先用基础额度，再用当日补发，换日重算 |
| UAT-29 | CARD-01/UX-01 | [H107](../product/screens-1.0.md#h107)、[H108](../product/screens-1.0.md#h108)、[H114](../product/screens-1.0.md#h114)、[H120](../product/screens-1.0.md#h120)、[H121](../product/screens-1.0.md#h121)、[H122](../product/screens-1.0.md#h122) | L3/L4/L5 | 预览与详情跨到期，保留阅读状态，旧操作失效 |
| UAT-30 | ACC-01/H5-01 | [H102](../product/screens-1.0.md#h102)、[H106](../product/screens-1.0.md#h106) | L3/L4/L5 | 同浏览器多标签互斥，清站点数据后不接管 |
| UAT-31 | PRIV-01/DATA-01 | [W105](../product/screens-1.0.md#w105)、[H109](../product/screens-1.0.md#h109)、[H125](../product/screens-1.0.md#h125)、[H134](../product/screens-1.0.md#h134)、[H137](../product/screens-1.0.md#h137)、[A107](../product/screens-1.0.md#a107)、[A108](../product/screens-1.0.md#a108)、[A111](../product/screens-1.0.md#a111) | L3/L5 | 丢弃、删号、附件清理和恢复均有带时间的证据 |
| UAT-32 | ACC-01/PRIV-01 | [W101](../product/screens-1.0.md#w101)、[W105](../product/screens-1.0.md#w105)、[W106](../product/screens-1.0.md#w106)、[H101](../product/screens-1.0.md#h101)、[H102](../product/screens-1.0.md#h102)、[H103](../product/screens-1.0.md#h103) | L4/L5 | 首发地区准入依据、声明、协议返回及拍摄告知 |
| UAT-33 | ACC-01/ADM-01 | [H101](../product/screens-1.0.md#h101)、[H135](../product/screens-1.0.md#h135)、[A101](../product/screens-1.0.md#a101)、[A103](../product/screens-1.0.md#a103)、[A104](../product/screens-1.0.md#a104)、[A105](../product/screens-1.0.md#a105) | L3/L4/L5 | 双端禁用，已接收任务继续，恢复后重新登录 |
| UAT-34 | FREE-01/GROW-01 | [H112](../product/screens-1.0.md#h112)、[H113](../product/screens-1.0.md#h113)、[H129](../product/screens-1.0.md#h129)、[A110](../product/screens-1.0.md#a110)、[A111](../product/screens-1.0.md#a111)、[A120](../product/screens-1.0.md#a120) | L1/L3/L4 | 配置即时、次日和新卡生效范围，等级不下降 |
| UAT-35 | ADM-01/FREE-01 | [A102](../product/screens-1.0.md#a102)、[A107](../product/screens-1.0.md#a107)、[A109](../product/screens-1.0.md#a109) | L1/L3/L5 | UTC 与游戏日复算，未知费用与零分母分开 |
| UAT-36 | BIO-01/CAT-01 | [W107](../product/screens-1.0.md#w107)、[H122](../product/screens-1.0.md#h122)、[H132](../product/screens-1.0.md#h132)、[H138](../product/screens-1.0.md#h138)、[A109](../product/screens-1.0.md#a109)、[A112](../product/screens-1.0.md#a112)、[A113](../product/screens-1.0.md#a113)、[A114](../product/screens-1.0.md#a114)、[A115](../product/screens-1.0.md#a115)、[A116](../product/screens-1.0.md#a116)、[A117](../product/screens-1.0.md#a117) | L5/L6 | 模型实测、来源、授权、字体、预设与费用证据 |
| UAT-37 | UX-01 | [H107](../product/screens-1.0.md#h107)、[H109](../product/screens-1.0.md#h109)、[H124](../product/screens-1.0.md#h124)、[H125](../product/screens-1.0.md#h125)、[H136](../product/screens-1.0.md#h136)、[H137](../product/screens-1.0.md#h137) | L3/L4/L5 | 危险操作连点、取消、重复和旧确认 |
| UAT-38 | UX-01/H5-01 | [H101](../product/screens-1.0.md#h101)、[H103](../product/screens-1.0.md#h103)、[H105](../product/screens-1.0.md#h105)、[H106](../product/screens-1.0.md#h106)、[H107](../product/screens-1.0.md#h107)、[H108](../product/screens-1.0.md#h108)、[H109](../product/screens-1.0.md#h109)、[H119](../product/screens-1.0.md#h119)、[H122](../product/screens-1.0.md#h122)、[H125](../product/screens-1.0.md#h125)、[H136](../product/screens-1.0.md#h136)、[H137](../product/screens-1.0.md#h137) | L4/L5 | 窄屏、横屏、键盘、125% 字号和触控热区 |

## 后台运营与权限

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 |
| --- | --- | --- | --- | --- |
| UAT-39 | ACC-01/ADM-01 | [A101](../product/screens-1.0.md#a101) | L2/L3/L4/L5 | 指定邮箱、注册开关、旧页撤权和后续拒绝 |
| UAT-40 | ADM-01/PRIV-01 | [A103](../product/screens-1.0.md#a103)、[A104](../product/screens-1.0.md#a104)、[A107](../product/screens-1.0.md#a107) | L2/L4 | 同名查询、只读图鉴、来源扫描和返回筛选 |
| UAT-41 | ADM-01/FREE-01 | [A104](../product/screens-1.0.md#a104)、[A105](../product/screens-1.0.md#a105)、[A111](../product/screens-1.0.md#a111) | L1/L3/L4 | 补发重放与独立补发，审计余额及失效时间 |
| UAT-42 | ADM-01/DATA-01 | [A106](../product/screens-1.0.md#a106)、[A107](../product/screens-1.0.md#a107) | L3/L4 | 扫描、扣返、入鉴来源和清理状态逐笔追溯 |
| UAT-43 | ADM-01/FB-01 | [A108](../product/screens-1.0.md#a108) | L2/L3/L5 | 反馈附件到期、撤权和删号后旧地址不可读 |
| UAT-44 | ADM-01 | [A102](../product/screens-1.0.md#a102)、[A109](../product/screens-1.0.md#a109) | L1/L3/L4 | 固定样本复算识别率、成卡率、生图率及趋势 |
| UAT-45 | ADM-01/FREE-01 | [A109](../product/screens-1.0.md#a109)、[A110](../product/screens-1.0.md#a110) | L3/L4/L5 | 双预算隔离、配置失败保留与已受理任务 |
| UAT-46 | ADM-01/PRIV-01 | [A105](../product/screens-1.0.md#a105)、[A107](../product/screens-1.0.md#a107)、[A110](../product/screens-1.0.md#a110)、[A111](../product/screens-1.0.md#a111)、[A119](../product/screens-1.0.md#a119) | L2/L3/L4 | 管理操作成功和失败均可追溯，检查脱敏 |

## 物种制作与发布

| 用例 | 需求主题 | 页面清单对应编号 | 建议层次 | 重点核对 |
| --- | --- | --- | --- | --- |
| UAT-47 | CAT-01/ID-01 | [A112](../product/screens-1.0.md#a112)、[A114](../product/screens-1.0.md#a114)、[A115](../product/screens-1.0.md#a115)、[A116](../product/screens-1.0.md#a116) | L3/L4/L5 | 身份匹配、同物异名、冲突和手工补录上下文 |
| UAT-48 | CAT-01 | [A109](../product/screens-1.0.md#a109)、[A115](../product/screens-1.0.md#a115)、[A116](../product/screens-1.0.md#a116) | L3/L4/L5 | 双语草稿及评分建议，只计制作费，无绘图或自动发布 |
| UAT-49 | CAT-01 | [A109](../product/screens-1.0.md#a109)、[A114](../product/screens-1.0.md#a114)、[A115](../product/screens-1.0.md#a115) | L3/L4 | 批建逐行恢复、去重与模块级重试 |
| UAT-50 | CAT-01 | [A115](../product/screens-1.0.md#a115) | L3/L4 | 两名管理员同时编辑保留冲突输入，重生成保护人工值 |
| UAT-51 | CAT-01/BIO-01 | [A109](../product/screens-1.0.md#a109)、[A115](../product/screens-1.0.md#a115)、[A116](../product/screens-1.0.md#a116)、[A117](../product/screens-1.0.md#a117)、[A118](../product/screens-1.0.md#a118) | L4/L5/L6 | 素材独立绘图、授权、相似种证据和缺地图降级 |
| UAT-52 | CAT-01 | [A111](../product/screens-1.0.md#a111)、[A117](../product/screens-1.0.md#a117)、[A118](../product/screens-1.0.md#a118)、[A119](../product/screens-1.0.md#a119) | L3/L4/L5 | 单选多选发布、结果未知、整版失败及差异回滚 |
| UAT-53 | CAT-01/RAR-01 | [A112](../product/screens-1.0.md#a112)、[A113](../product/screens-1.0.md#a113)、[A120](../product/screens-1.0.md#a120) | L1/L3/L4 | 分类停用、历史去重、调档发布与旧卡取得档 |
