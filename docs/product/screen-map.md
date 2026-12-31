# DarwinDex 三版页面关系与评审路线

**评审稿 · 2026-12-15**　依据 [统一设计规范](../../DESIGN.md#overview)及三版 v0.2 产品规格整理。[1.0 完整画布](#v1-canvas)已写入 Stitch，App、Admin、官网桌面端与自适应界面评审已通过。后台 r14 仅保留历史定位，当前页面以[管理端工作区](../engineering/visual-verification.md#管理端工作区)为准。2.0 和 3.0 仍为设计计划。

<a id="first-card"></a>

以下路线用于走查设计。实际操作条件和验收预期按[对应版本的页面清单和产品规格](../README.md#按版本查规格)核对。工程取证见[视觉验收](../engineering/visual-verification.md)。

**拍到第一张卡。** 在[官网](screens-1.0.md#w101)点 Start Exploring，邮箱验证后进入[取景页](screens-1.0.md#h103)。点 SCAN 后等卡片出现，点 SAVE TO DEX，庆祝结束回到取景。再从左侧 DEX 打开刚拍到的橘猫，点 SHARE。收到图片的人扫码进入官网，看到的是自己的起点。

| 想先看什么 | 入口 | 看完应该能回答 |
| --- | --- | --- |
| [1.0 发现与收藏](screens-1.0.md) | [官网](screens-1.0.md#website) · [扫描](screens-1.0.md#access) · [图鉴与分享](screens-1.0.md#save) · [个人资料](screens-1.0.md#profile) | 看到卡片后，什么时候才算入鉴？怎么再找到原照？ |
| [2.0 探索与成长](screens-2.0.md) | [找动物与地图](screens-2.0.md#explore) · [日周任务](screens-2.0.md#quests) · [套装、徽章与装扮](screens-2.0.md#rewards) | 同一张卡推进了哪些目标？删掉之后还剩什么？ |
| [3.0 社交与冒险](screens-3.0.md) | [好友](screens-3.0.md#friends) · [动态](screens-3.0.md#feed) · [排行](screens-3.0.md#rank) · [创建](screens-3.0.md#create) · [加入](screens-3.0.md#join) · [结算](screens-3.0.md#history) | 朋友看得到什么？同场各自怎么完成？ |
| [后台与玩家端对照](#admin) | [基础运营](screens-1.0.md#ops) · [目录](screens-1.0.md#catalog) · [活动](screens-2.0.md#ops) · [统计](screens-2.0.md#metrics) · [治理](screens-3.0.md#admin) | 谁能操作？操作后玩家下次打开会看到什么？ |

## 一张图看懂三个主入口

官网可跳过。已登录且没有本机待处理事项、还有次数的玩家直接取景。图中箭头既包含按钮，也包含处理完成后的自动切换。详细返回条件见下表。

```mermaid
flowchart TD
  Web[官网] -->|桌面扫码或手机开始探索| App[进入 H5]
  App -->|未登录| Login[成人准入与邮箱验证]
  App -->|已登录| Check{本账号在本浏览器的状态}
  Login -->|通过| Check
  Check -->|可拍摄| Scan[Scanner 取景]
  Check -->|相机不可用或平台停扫| Limit[权限指引或暂停说明]
  Check -->|正在处理| Wait[定格照片，确认开放物种后讲解一次]
  Check -->|成卡未入鉴| Ready[待收藏]
  Check -->|次数用尽| Today[今日总结]
  Scan -->|SCAN| Wait
  Wait -->|成卡可读| Ready
  Ready -->|手动保存成功| Saved[入鉴反馈]
  Saved -->|继续| Check
  Ready -->|30 分钟到期| Auto[静默入鉴]
  Auto -.更新未读.-> Dex[Dex 图鉴]
  Scan -->|左键| Dex
  Scan -->|右键| Me[Profile 个人中心]
  Limit --> Dex
  Limit --> Me
  Today --> Dex
  Today --> Me
  Dex -->|已点亮| Card[个体卡]
  Card -->|分享或保存| PNG[分享 PNG]
  PNG -->|收图人扫码| Web
  Dex --> Explore[2.0 附近图鉴、个人地图、套装]
  Me --> Grow[2.0 任务、徽章、装扮]
  Me --> Social[3.0 好友、排行、Safari]
```

从 Dex、Profile、个体卡、线索或 Safari 点拍摄，都先检查本机原任务、次数和可用条件。回到取景后再点 SCAN 才会拍下一张。

### 再走一遍，这次中途离开

| 在哪一步离开 | 回来时看什么 | 还能做什么 |
| --- | --- | --- |
| [上传或识别](screens-1.0.md#h105)时断网 | [核对原笔](screens-1.0.md#h106)，保留原进度并提示正在核对，预计百分比停止增长 | 满 60 秒可去 Dex 或 Profile。回取景仍查这一笔，不能另起一笔 |
| 已成卡，第 29 分钟再打开 | [待收藏](screens-1.0.md#h107)，沿用剩余时间 | [预览](screens-1.0.md#h108)、[丢弃确认](screens-1.0.md#h109)、原照、地图与讲解均不暂停计时。先自动入鉴时，旧确认失效 |
| 到期时正在别处浏览 | 保持当前页。正常入鉴后 [Dex](screens-1.0.md#h115) 出现红点和 NEW | 打开具体卡时只清除该卡的未读标记。仍停在待收藏页则原位换成已入鉴操作 |
| 最后一次用完，或本次未成卡 | 先看本次卡片或[失败原因与扣返](screens-1.0.md#h110)，再按余额回取景或[今日总结](screens-1.0.md#h111) | [平台暂停](screens-1.0.md#h112)单独说明。个人没次数仍可看图鉴与资料 |
| 换标签、浏览器或账号 | 同账号同浏览器的标签共享在途任务。另一浏览器不接管，已入鉴收藏按账号同步 | 退出、换号、撤权后清掉旧私有画面。好友码和活动码在[登录后重新校验](screens-3.0.md#h102) |

<a id="routes"></a>

## 按玩家目的分组看稿

每行可以独立评审。先顺着中间一列走完，再返回分叉处看右侧。箭头跨越不同玩家时会标明操作者。

| 顺序与目的 | 正常走法 | 再看一条分支 |
| --- | --- | --- |
| 1.0 · 从官网开始 | [官网首屏](screens-1.0.md#w101)自动演示发现、扫描、收藏。可随时进入 App | 桌面首屏和页尾直接扫 H5 码，手机和平板点 Start Exploring。演示无需登录或权限 |
| 1.0 · 收第一张卡 | [登录](screens-1.0.md#h101) → [取景](screens-1.0.md#h103) → [扫描](screens-1.0.md#h105) → [待收藏](screens-1.0.md#h107) → [首次发现](screens-1.0.md#h113) → 取景 | 再拍一只不同花纹的猫，得到两张卡、一格图鉴。重复收藏只有升级时全屏 |
| 1.0 · 看原照和分享 | [图鉴](screens-1.0.md#h115) → [个体详情](screens-1.0.md#h119) → 左右切换 → [实拍对照](screens-1.0.md#h120) → 返回 → [分享图片](screens-1.0.md#h123) | 取消分享仍在同一个体。不支持图片分享时存图。收图人扫[图片码](screens-1.0.md#i101)只能到官网 |
| 1.0 · 管理个人数据 | [Profile](screens-1.0.md#h126) → [设置头像](screens-1.0.md#h128) → 从卡片更多[提交反馈](screens-1.0.md#h133)或[删卡](screens-1.0.md#h125) | 头像副本保留。删号另经[邮箱验证](screens-1.0.md#h136)和[最终确认](screens-1.0.md#h137)，只验证可返回 |
| 2.0 · 下一只拍什么 | [小旗看任务](screens-2.0.md#h205) → 返回取景 → Dex → [Nearby](screens-2.0.md#h201) → [剪影线索](screens-2.0.md#h117) → Scan | 拒绝定位仍可手选城市。无地区资料可回 All。选区不会写到拍摄地点 |
| 2.0 · 找回上次拍的猫 | Dex → [My Map](screens-2.0.md#h203) → [同地缩略图](screens-2.0.md#h204) → 点旧猫卡 → 原照 → 原卡 → 地图 | 同种新卡不抢占。最后一个标记删除后为空，无位置的收藏仍在 All |
| 2.0 · 拿到头像框 | Dex → All → [Sets](screens-2.0.md#h206) → 缺失线索 → 拍摄入鉴 → [合并反馈](screens-2.0.md#h113) → 查徽章 → Profile → [装扮保存](screens-2.0.md#h128) | 自动入鉴不弹屏，可稍后在[徽章墙](screens-2.0.md#h208)查看。解锁不自动佩戴，个人框不进入 PNG |
| 3.0 · 加好友 | Sam 出示[好友码](screens-3.0.md#h302) → Lily [预览](screens-3.0.md#h304)并申请 → Sam 在 [Received](screens-3.0.md#h306) 接受 → [好友资料](screens-3.0.md#h308) | 重置旧码不撤回已送达申请。解除好友或屏蔽后，旧页不可继续访问 |
| 3.0 · 揭晓好友的发现 | Sam [开启展示](screens-3.0.md#h310)后扫描并手动入鉴 → Lily 在 [Feed](screens-3.0.md#h311) 看剪影、送爪印 → 自己入鉴后回原条目 | 同来源头像也要防剧透。Lily 自动入鉴可揭晓，自己不发动态 |
| 3.0 · 只看排行 | Profile → [好友物种榜](screens-3.0.md#h314) → 切换全球和指标 → 查看[参榜范围](screens-3.0.md#h315) | 默认关闭仍能查看。切榜不改变参与范围，屏蔽隐藏整行后名次可跳号 |
| 3.0 · 一起出发 | Sam [选目标](screens-3.0.md#h317) → 设标题时长和范围 → 发布并邀请。Lily 从[邀请或活动码](screens-3.0.md#join)确认 → 各自拍摄入鉴 → [History](screens-3.0.md#h331) | 有旧卡仍从零开始。比对[主动退出、移除和撤权](screens-3.0.md#history)。同场成员只看昵称和完成数 |

## 同一张卡，哪些页面要一起变

以一张同时符合周挑战和两场 Safari 目标的鸟卡走查。按[跨版本规则和跨周示例](darwindex-3.0-prd.md#design)核对手动入鉴、自动入鉴、丢弃、物种暂停和删除最后一张卡的结果。

- 先看[个人图鉴](screens-1.0.md#save)，再对照[地图](screens-2.0.md#explore)、[日周任务](screens-2.0.md#quests)和[套装](screens-2.0.md#rewards)。
- 用好友账号看[动态](screens-3.0.md#feed)，回本人账号核对[排行榜](screens-3.0.md#rank)和两场 Safari 的[结算状态](screens-3.0.md#h330)。

<a id="admin"></a>

## 后台与玩家端对照

管理员从[独立登录](screens-1.0.md#a101)进入。后台查询和修改都要重新核验权限。下表的玩家端用于换身份复查，后台没有跳到私人地图或代玩家操作的入口。

| 运营目的 | 后台走法 | 换到玩家端复查 |
| --- | --- | --- |
| 1.0 · 次数和费用 | 从[扫描列表](screens-1.0.md#a106)打开[扫描明细](screens-1.0.md#a107)，在[用量与预算](screens-1.0.md#a109)核账。需补发时从[用户详情](screens-1.0.md#a104)进入[补发确认](screens-1.0.md#a105)，再查[操作日志](screens-1.0.md#a111) | 区分超时自动入鉴、系统返还、人工补发。扫描与物种制作预算互不占用，停扫不显示个人用尽 |
| 1.0 · 上架新动物 | [物种库](screens-1.0.md#a112) → [新建物种](screens-1.0.md#a114) → [核对草稿](screens-1.0.md#a115)，按需[预览](screens-1.0.md#a117) → 在物种库勾选并[发布](screens-1.0.md#a118) | 刷新看新目录。失败仍用完整旧版。暂停后可找旧卡，取得档保留 |
| 2.0 · 运营活动 | [主题库](screens-2.0.md#a201) → 排期 → 锁定或异常停止。另看[套装与成就发布](screens-2.0.md#a204) | 对照生效主题、当前进度、已发奖励、补授与佩戴。停止周挑战不停止每日任务 |
| 2.0 · 排查异常 | [地区版本](screens-2.0.md#a208)或[奖励记录](screens-2.0.md#a104) → [统计](screens-2.0.md#a102)与日志 | 地区失败可换区，个人标记不变。进度回退与漏奖分开，后台不能手工改分 |
| 3.0 · 处理反馈 | [核实反馈对象](screens-3.0.md#a108) → [按对象处置](screens-3.0.md#a301) → 操作日志 | 重名不误伤。单条隐藏不删卡，暂停参榜不能靠重新开启绕过 |
| 3.0 · 核对活动 | [场次](screens-3.0.md#a302) → 成员 → [取消个人资格](screens-3.0.md#a304)或[终止整场](screens-3.0.md#a305) → [统计](screens-3.0.md#a102) | 个人资格与整场取消分开显示。创建者删号停止招募，既有成员仍可完成 |

<a id="v1-canvas"></a>

## 1.0 完整画布 · 2026-12-15

**已出稿，App、Admin、官网桌面端与自适应界面评审已通过。** [1.0 页面清单](screens-1.0.md)的 64 个编号均有英文稿。Stitch 画布共 150 张业务稿，另有两项规范资料和两张品牌对照稿。按[画布实例定位方法](../engineering/visual-verification.md)核对源文件和截图，选中编号可回查入口、去向和对应验收场景。

[App 与分享核心稿](#core) · [全部区域与行号](#canvas-rows) · [App 操作与布局](#app-r10) · [Admin](#admin-r14) · [官网桌面](#web-desktop) · [官网自适应](#web-responsive) · [编号统计](#coverage)

| 画布区域 | 评审内容 | 编号数 | 画板数 |
| --- | --- | ---: | ---: |
| 左侧第 1–5 行 | [取景、入鉴、详情与分享](#core) | 12 | 25 |
| 左侧第 6–16 行 | 登录、恢复、图鉴分支、Profile 与账号 | 27 个新编号及已有编号的补充状态 | 51 |
| 右上区域 | 官网桌面 5 张、手机 5 张 | 5 | 10 |
| 右侧官网下方 8 行 | Admin 日常运营和目录管理 | 20 | 64 |

<a id="web-desktop"></a>

### 官网桌面

W101、W105–W107 对照 r18，W103 对照 r16。按 [UAT-01 桌面首屏](darwindex-1.0-prd.md#uat01-desktop)、[精选](darwindex-1.0-prd.md#uat01-collection)、[FAQ](darwindex-1.0-prd.md#uat01-faq) 和[长文](darwindex-1.0-prd.md#uat01-documents)走查。

<a id="web-documents"></a>

W105–W107 在 W101 右侧，分别对应隐私、协议与署名。政策稿待核定，见[发布前核验](darwindex-1.0-prd.md#open)。

<a id="web-responsive"></a>

### 官网手机与平板

W101、W105–W107 对照 r22，W103 对照 r20。按 [UAT-01 自适应首屏](darwindex-1.0-prd.md#uat01-responsive)、[精选](darwindex-1.0-prd.md#uat01-responsive-collection)、[FAQ](darwindex-1.0-prd.md#uat01-responsive-faq) 和[长文](darwindex-1.0-prd.md#uat01-responsive-documents)走查。

<a id="responsive-documents"></a>

W105–W107 在 W103 手机稿右侧。分别检查官网、登录、设置和 About 的返回路径。

<a id="admin-r14"></a>

### 管理后台

当前入口见[运营页面](screens-1.0.md#ops)与[目录页面](screens-1.0.md#catalog)。按 [ADR 0021](../adr/0021-admin-ui.md)，以下后台原型仅供历史追溯，不再作为实现或验收依据。八行基本稿见[画布分区](#canvas-rows)，下表列出每行右侧的 r14 补充稿。按英文标签查找，底层标题可能仍沿用旧名。

| 位置 | 新增画板 | 评审动作 |
| --- | --- | --- |
| 第 1 行 | A101 Expired Code · A102 Trends and Top 10 | 查看验证码失效提示。A102 的 r14 趋势稿保留作历史对照。首页、四项报表与交互按 [#101 增长与使用确认方案](darwindex-1.0-prd.md#dashboard)走查 |
| 第 2 行 | A104 Player Dex · A105 Repeat Grant | 查看 Sam 的只读图鉴。对照 DD-4821 的两次补发，先从 4 次到 6 次，再填新原因到 8 次，查 A111 的首笔 GR-241 |
| 第 3 行 | A107 Automatic Save · Discarded | SC-1082 从成卡到自动入鉴满 30 分钟。SC-1080 在玩家禁用前接收并丢弃，原照不可读 |
| 第 4 行 | A108 Attachment Expired · A109 Scan Limit · A110 Save Failed | 区分关联卡删除和附件到期。对照玩家停扫与目录独立预算，检查设置校验、失败保留和重试 |
| 第 5 行 | A113 Category in Use · New Category | 选图标、填写双语名称。尝试停用仍有 46 个已上架物种的分类，检查阻止原因与迁移提示 |
| 第 6 行 | A114 Batch History · A115 Facts and Clues · Edit Conflict · Artwork Review | 检查重复跳过、缺来源补录、按模块重试与保留人工修改。已有物种点 New AI draft，原版继续在线。比较并发修改，检查独立制作的插画和小尺寸剪影 |
| 第 7 行 | A117 Dex Tile · Share PNG · A118 Select Drafts · Published | 在 A117 对照图鉴、个体卡与分享图，检查翻译入口。A118 分别选择一项和多项，核对发布前清单与成功结果 |
| 第 8 行 | A119 Version Details · A120 Tier Draft | 核对回滚新增、移除、资料差异及历史。按账号历史首次有效入鉴去重，删卡重收不增加人数。调档先形成草稿，发布后保留旧卡取得档和奖励 |

**验证边界**　预算金额、模型标识、物种数据和管理员记录为演示样例。英文稿展示语言入口和内容编辑，完整双语排版另验。并发写入、重复提交、预算隔离、模型任务与真实发布须在工程环境复验。规则已回填至[后台运营](darwindex-1.0-prd.md#admin)和[目录制作](darwindex-1.0-prd.md#catalog)，另见[后台专项验收 UAT-39–53](darwindex-1.0-prd.md#admin-acceptance)。

<a id="admin-dialogs"></a>

**提示与弹窗**　当前界面核对 A105 补发、A108 附件、A110 设置确认、A111 日志详情、A112 发现人数说明、A118 发布和 A119 暂停或恢复。旧稿中的回滚画板仅供追溯，版本回滚按 [UAT-52](darwindex-1.0-prd.md#uat-52) 通过后台恢复接口核对。

<a id="app-r10"></a>

### 玩家端与分享图

按[登录和取景](screens-1.0.md#access)、[入鉴与图鉴](screens-1.0.md#save)、[个人中心](screens-1.0.md#profile)查状态。手机稿 390 × 884，横屏、字号与防误触分别按 [UAT-37](darwindex-1.0-prd.md#uat-37)、[UAT-38](darwindex-1.0-prd.md#uat-38) 验证。

画布中的 DESIGN.md 是出稿快照，样式查[当前规范](../../DESIGN.md)。品牌对照 `Brand · Pixel Paws · en · r5` 的 A 版和 `Brand · Pixel Paws Sizes · en · r5` 的 A 列。复查样式资产、生成方式或历次改动时查[原画布记录](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/product/screen-map.md#core)。

<a id="canvas-rows"></a>

### 画布分区与行号

[玩家第 1–5 行与分享图](#core)单独列出。从右上 W101 进入左侧 H101。登录后接回第一行 H103。随后从第四行 H119 Second Cat 移到左侧第 11 行 H121，查看林博士讲解。最后从右侧后台第三行 A107 看同一笔收藏在后台的记录。表中同一行含并列结果，不要求玩家依次经过所有状态。

| 区域与行号 | 从左至右的画布标签 | 核对要点 |
| --- | --- | --- |
| 官网桌面 | [W101 Home Desktop](screens-1.0.md#w101) · [W105 Privacy Policy](screens-1.0.md#w105) · [W106 Terms of Use](screens-1.0.md#w106) · [W107 Credits & Attribution](screens-1.0.md#w107) · 下方 [W103 Featured Card Desktop](screens-1.0.md#w103) | 桌面常驻 H5 码。下滚看五档样卡、林博士讲解、FAQ 及页尾。样卡不带分享二维码。 |
| 官网手机 | [W101 Home Phone](screens-1.0.md#w101) · [W103 Featured Card](screens-1.0.md#w103) · [W105 Privacy Policy](screens-1.0.md#w105) · [W106 Terms of Use](screens-1.0.md#w106) · [W107 Credits & Attribution](screens-1.0.md#w107) | W101 和 W105–W107 为 r22，W103 为 r20。检查页脚进入、三份文档切换及返回。 |
| 玩家 6 | [H101 Email Sign-in](screens-1.0.md#h101) · [H101 Registration Closed](screens-1.0.md#h101) · [H101 Account Disabled](screens-1.0.md#h101) · [H102 Verify Email](screens-1.0.md#h102) · [H102 Code Expired](screens-1.0.md#h102) | 确认成年人说明和首次提交前的照片告知，再看验证码过期与禁用。 |
| 玩家 7 | [H104 Camera Access](screens-1.0.md#h104) · [H104 Unsupported Browser](screens-1.0.md#h104) · [H106 Long Wait](screens-1.0.md#h106) · [H106 Connection Lost](screens-1.0.md#h106) · [H106 Guide Closed](screens-1.0.md#h106) | 拒绝相机仍可进 Dex 和 Profile。核对等待满 60 秒与断网停止增长。 |
| 玩家 8 | [H110 No Animal](screens-1.0.md#h110) · [H110 Unclear Subject](screens-1.0.md#h110) · [H110 Outside Catalog](screens-1.0.md#h110) · [H110 Species Paused](screens-1.0.md#h110) · [H110 Final Failure](screens-1.0.md#h110) | 前三项扣次，后两项返还。SCAN AGAIN 只回取景。 |
| 玩家 9 | [H111 Daily Limit](screens-1.0.md#h111) · [H111 Today’s Scans](screens-1.0.md#h111) · [H112 Platform Paused](screens-1.0.md#h112) · [H112 Platform Budget](screens-1.0.md#h112) · [H113 Repeat Collection](screens-1.0.md#h113) · [H113 Level Up](screens-1.0.md#h113) | 个人用尽与平台限制分开。重复收藏仅升级时全屏。 |
| 玩家 10 | [H115 Empty Collection](screens-1.0.md#h115) · [H116 Filter & Sort](screens-1.0.md#h116) · [H116 No Matches](screens-1.0.md#h116) · [H117 Discovery Clue](screens-1.0.md#h117) · [H118 Paused Species](screens-1.0.md#h118) | 未知格不泄名，筛选无结果可清空条件，暂停旧卡仍可查看。 |
| 玩家 11 | [H121 Ask Dr. Lin](screens-1.0.md#h121) · [H122 Range & Discovery](screens-1.0.md#h122) · [H122 Range Only](screens-1.0.md#h122) · [H122 Discovery Only](screens-1.0.md#h122) · [H119 Without Map](screens-1.0.md#h119) | 从 Second Cat 点讲解，核对白爪与项圈。随后对照两种地理信息的四种组合。 |
| 玩家 12 | [H124 Card Actions](screens-1.0.md#h124) · [H125 Delete Card](screens-1.0.md#h125) · [H125 Delete Last Card](screens-1.0.md#h125) | 比较同种还有一张和删除最后一张的不同后果。 |
| 玩家 13 | [H126 Profile](screens-1.0.md#h126) · [H127 Edit Nickname](screens-1.0.md#h127) · [H128 Choose Avatar](screens-1.0.md#h128) · [H129 Level & XP](screens-1.0.md#h129) · [H130 Streak](screens-1.0.md#h130) | 昵称、独立头像、经验和最近七天的连续探索。 |
| 玩家 14 | [H131 Rare Cards](screens-1.0.md#h131) · [H131 No Rare Cards](screens-1.0.md#h131) · [H132 Language](screens-1.0.md#h132) | 按取得档找卡。语言只在个人设置切换。 |
| 玩家 15 | [H133 Feedback](screens-1.0.md#h133) · [H133 Card Feedback](screens-1.0.md#h133) · [H133 Feedback Failed](screens-1.0.md#h133) · [H133 Feedback Sent](screens-1.0.md#h133) · [H134 Attachment Preview](screens-1.0.md#h134) | 比较一般反馈和卡片反馈。检查五图上限、失败保留和成功关闭。 |
| 玩家 16 | [H135 Account](screens-1.0.md#h135) · [H136 Verify Account Deletion](screens-1.0.md#h136) · [H137 Delete Account](screens-1.0.md#h137) · [H138 About DarwinDex](screens-1.0.md#h138) | 验证码与最终删除文字按钮错位。About 打开署名。 |
| 后台 1 · [第 1 行补充稿](#admin-r14) | [A101 Admin Sign-in](screens-1.0.md#a101) · [A101 Access Revoked](screens-1.0.md#a101) · [A102 Dashboard](screens-1.0.md#a102) | 独立授权。撤权后不显示工作区内容。 |
| 后台 2 · [第 2 行补充稿](#admin-r14) | [A103 Users](screens-1.0.md#a103) · [A104 User Detail](screens-1.0.md#a104) · [A105 User Actions](screens-1.0.md#a105) · A105 Reason Required · Scans Granted · Disable Account · Restore Account | 重名按账号区分。当日补发须填原因。 |
| 后台 3 · [第 3 行补充稿](#admin-r14) | [A106 Scans](screens-1.0.md#a106) · [A107 Scan Detail](screens-1.0.md#a107) · [A107 Original Cleared](screens-1.0.md#a107) | 分别看手动、自动和原照清理后的记录，核对费用与返还。 |
| 后台 4 · [第 4 行补充稿](#admin-r14) | [A108 Feedback](screens-1.0.md#a108) · [A109 Usage & Budget](screens-1.0.md#a109) · [A110 Settings](screens-1.0.md#a110) · A108 Attachment Preview · A110 Confirm Settings · [A109 Catalog Costs](screens-1.0.md#a109) | 反馈附件、已用与预留费用、全局和个人配置生效时间。 |
| 后台 5 · [第 5 行补充稿](#admin-r14) | [A111 Activity Logs](screens-1.0.md#a111) · [A112 Species](screens-1.0.md#a112) · [A113 Categories](screens-1.0.md#a113) · A112 Finders Tip · No Results | 敏感操作留痕。核对独立发现人数与卡数，清除筛选。 |
| 后台 6 · [第 6 行补充稿](#admin-r14) | [A114 Batch Drafts](screens-1.0.md#a114) · [A115 Species Editor](screens-1.0.md#a115) · [A116 Sources & Range](screens-1.0.md#a116) · [A115 New Species](screens-1.0.md#a115) · A115 Confirm Species · Check Match · Generating Draft · Review AI Draft · Compare Suggestions | [单建、批建与审核](screens-1.0.md#a115)，核对重复物种、来源、人工修改保护与独立备图。 |
| 后台 7 · [第 7 行补充稿](#admin-r14) | [A117 Species Preview](screens-1.0.md#a117) · [A118 Publish Catalog](screens-1.0.md#a118) · [A118 Publication Blocked](screens-1.0.md#a118) · A118 Checking Publication · Publication Failed | 整批发布和校验失败对照，失败沿用完整旧版。 |
| 后台 8 · [第 8 行补充稿](#admin-r14) | [A119 Versions & Availability](screens-1.0.md#a119) · [A120 Rarity Review](screens-1.0.md#a120) · A119 Pause Collection · Resume Collection · Roll Back Catalog | 暂停或恢复、版本回滚和人工核定稀有度。 |

**评审边界**　以上是设计覆盖。原生权限和分享面板由设备提供。静态稿不证明实际跳转、提交、计费、权限或数据清理已实现。部分状态在同一画板内表达。官网和分享码分别使用示例主机 `app.darwindex.example` 和 `darwindex.example`，政策、署名、授权及上线地址待外部核验。双语产品、真实设备和服务仍按 [1.0 验收用例](darwindex-1.0-prd.md#acceptance)验证。

<a id="core"></a>

## 1.0 核心稿 · 左侧前五行

| 行 | 画布顺序 | 要检查的关系 |
| --- | --- | --- |
| 1 · 拍摄与等待 | H103 Scanner → H105 Analyzing 12%、38%、78% | 一次分析的三个时刻。上传、排队和识别中只显示定格画面、扫描线和进度。确认匹配开放物种后林博士给出学名与可见特征。顶部和灰色禁用主键始终显示 ANALYZING |
| 2 · 待收藏与入鉴 | H107 Ready to Collect · H108 Card Preview · H109 Discard · H113 New Discovery · H114 Auto-saved | 预览可以返回。丢弃、手动保存和到期自动入鉴互斥。手动首次收藏展示 +60 XP，自动入鉴回到取景时仅 Dex 红点提示 |
| 3 · 单卡与分享 | H115 Dex → H119 Single Card → H120 Pixel Art、Original · H123 Save Image、Export Failed | 首张卡占一格。插画与原照可以对照。系统分享由设备提供，末两张分别展示无法直接分享图片和图片生成失败的处理 |
| 4 · 同种切换 | H115 Two Cats → H119 Second Cat → H120 Second Cat · Original → I101 Second Cat · Common → H119 Card Detail | 第二次收集仍为 1/200，格子显示 ×2。对照戴项圈的猫、其原照和导出图，再切回白胸橘猫。H119 直接展示介绍与雷达图，小知识框内点 Ask Dr. Lin。下滚看同卡地图、署名和日期 |
| 5 · 图片输出 | I101 Common、Uncommon、Rare、Epic、Legendary | 同一只猫对照银灰一星、翠绿二星、亮蓝三星、紫色四星、金色五星。用于比较卡框，不改变家猫的实际取得档。图片无原照、坐标或应用按钮 |

**交付核对**　19 张 H5 画布为 390 × 884 CSS px，截图为两倍尺寸。6 张竖版 PNG 原图为 1200 × 1600，画布按 420 × 560 等比展示。逐张回读了画布标签、坐标、HTML 标题和截图。预览与分享图中的 DEMO QR 解码为 `https://darwindex.example/`，正式官网地址确定后再替换并验收落地页。测试日期、地图标记、档位和数值均为示例。

### 三组走查要点

1. **拍摄前后**　[取景](screens-1.0.md#h103)与[扫描中](screens-1.0.md#h105)并排。正常等待统一显示 ANALYZING，进度数字只作示例。核对原图定格、林博士、学名出现时机、预计百分比和灰色禁用主键。
2. **从成卡到入鉴**　[待收藏](screens-1.0.md#h107)、[预览](screens-1.0.md#h108)、[丢弃确认](screens-1.0.md#h109)与[手动庆祝](screens-1.0.md#h113)并排。再对照[自动入鉴](screens-1.0.md#h114)，检查 100%、倒计时与丢弃文字按钮，不让玩家误以为成卡就已收藏。
3. **再次找到同一只猫**　[Dex](screens-1.0.md#h115)、[个体卡](screens-1.0.md#h119)、[原照](screens-1.0.md#h120)和[导出图](screens-1.0.md#i101)并排。换到另一只猫再查花纹、署名、发现日期与分享对象。导出图上不出现实拍和地点。

<a id="coverage"></a>

## 编号和交付范围

| 版本 | 新增官网 W | 新增玩家 H | 新增图片 I | 新增后台 A | 已有编号调整 / 复用复查 | 关联用例 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [1.0](screens-1.0.md) | 5 | 38 | 1 | 20 | 0 / 0 | [53](darwindex-1.0-prd.md#acceptance) |
| [2.0](screens-2.0.md) | 0 | 9 | 0 | 9 | 13 / 3 | [50](darwindex-2.0-prd.md#acceptance) |
| [3.0](screens-3.0.md) | 0 | 32 | 0 | 5 | 11 / 2 | [64](darwindex-3.0-prd.md#acceptance) |
| 去重合计 | 5 | 79 | 1 | 34 | 同一编号可多次复查 | 167 |

- **119 个编号**覆盖 40 个页面、32 个页内视图、17 个浮层、11 组状态、18 组确认和 1 个图片模板。分组与英文稿名为评审建议。一个编号可以有多张对照稿，多个编号也可以在同一画面出现。浏览器授权和系统分享由设备呈现，只设计调用前后的应用状态。
- 首位数字表示首次引入的产品版本。新版沿用同一编号，点「调整」或「复用」回看前版，按[版本规则](../README.md#按版本查规格)核对继承范围。各版清单末列用两位数标注本版验收用例，点行内编号查看说明。建议稿名如 `H105 · Analyzing 38% · en · 1.0 · r2`，同一次分析的各时刻沿用 H105。历史 [H01 等旧稿](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/product/stitch-index.md)仅供追溯，不沿用原评审结论。
- **出稿**仅英文。手机 H5 和手机官网按 390 × 884 CSS px，官网另看桌面，Admin 独立桌面，I101 按 1200 × 1600 核对五档。按[跨端验收](darwindex-1.0-prd.md#design)和[视觉复验](../engineering/visual-verification.md#三图对照与自查)检查双语、窄屏、大字号、键盘、安全区、减少动效和长文本。App 丢弃、删卡或删号时优先保留，下方用红字确认危险操作。处理中禁用重复操作。
- **通用分支**　列表分别检查无记录、无匹配、读取失败和恢复。编辑失败保留输入，结果未知先核对。关闭浮层回原对象与滚动位置，原对象已失效则回有权访问的上级。旧页、旧提示和旧码都按最新权限判断。
- **留证边界**　用例编号标出要从哪里检查。真机相机、扫码和系统分享、模型效果与费用、资料许可、时间边界、并发、撤权、数据清理和备份恢复另需实际证据。详见 [1.0](darwindex-1.0-prd.md#open)、[2.0](darwindex-2.0-prd.md#open)、[3.0](darwindex-3.0-prd.md#open) 的外部核验。公开仓库仅保留索引和验收要点，稿件留在 Stitch。
