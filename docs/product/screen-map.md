# DarwinDex 三版页面关系与评审路线

**评审稿 · 2026-12-15**　依据 [统一设计规范](../../DESIGN.md#overview)及三版 v0.2 产品规格整理。[1.0 完整画布](#v1-canvas)已写入 Stitch，App、Admin、官网桌面端与自适应界面评审已通过。2.0 和 3.0 仍为设计计划。

**第一次看，先走一条路。** 从[橘猫的首张卡](screens-1.0.md#h103)开始。点 SCAN 后等卡片出现，点 SAVE TO DEX，庆祝结束回到取景。再从左侧 DEX 打开那只猫，点 SHARE。收到图片的人扫码进入官网，看到的是自己的起点。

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
  Check -->|正在处理| Wait[定格照片，识别成功后讲解一次]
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

假设这只鸟符合本周主题和两场 Safari 的目标，玩家已参榜、已开启动态，提交时好友关系和参赛资格均有效。对照[完整跨版本规则](darwindex-3.0-prd.md#design)。

| 事件 | 本人图鉴与成长 | 好友、排行榜和 Safari |
| --- | --- | --- |
| 进度 100% | 仅可预览、保存或丢弃，30 分钟开始计时 | 尚未发布、计榜或点亮活动目标 |
| 手动入鉴 | 更新持有量、符合条件的任务、套装和有地点的地图。奖励合并反馈 | 当天此种首张合格手动卡可发动态。更新三榜，两场各记一次 |
| 改走自动入鉴 | 按实际入鉴日同样结算，静默更新 | 不发布，仍可计榜、揭晓、计入两场 |
| 改走确认丢弃 | 整组删除，不退次，无奖励 | 无动态、排行或活动成绩 |
| 成卡后暂停再入鉴 | 旧卡可保存，暂停种单列。可计每日和套装，不能推进周挑战 | 仍计持有量，合格的暂停前已成卡观察仍可按时计入活动 |
| 入鉴后删掉唯一鸟卡 | 图鉴熄灭、地图移除，日周和套装重算。已获 XP、徽章、装扮保留 | 来源动态下线，三榜重算，已计入的 Safari 成绩保留 |

**跨周复查**　两场均在周一零点截止。周日 23:58 完整接收，周一 00:02 成卡，00:32 自动入鉴。扣周日一次，任务按周一新一期判断。两场都在 [24 小时结算期](screens-3.0.md#h330)内各计一次。自动入鉴不增加周一主动访问。

<a id="admin"></a>

## 后台与玩家端对照

管理员从[独立登录](screens-1.0.md#a101)进入。后台查询和修改都要重新核验权限。下表的玩家端用于换身份复查，后台没有跳到私人地图或代玩家操作的入口。

| 运营目的 | 后台走法 | 换到玩家端复查 |
| --- | --- | --- |
| 1.0 · 次数和费用 | [概览](screens-1.0.md#a102) → [扫描明细](screens-1.0.md#a107) → [用量预算](screens-1.0.md#a109)或[玩家补发](screens-1.0.md#a105) → 日志 | 区分超时自动入鉴、系统返还、人工补发。扫描与物种制作预算互不占用，停扫不显示个人用尽 |
| 1.0 · 上架新动物 | [物种](screens-1.0.md#a112) → [学名检索与资料起草](#admin-r13) → 人工核准与独立备图 → 预览 → [发布与回滚](screens-1.0.md#a118) | 刷新看新目录。失败仍用完整旧版。暂停后可找旧卡，取得档保留 |
| 2.0 · 运营活动 | [主题库](screens-2.0.md#a201) → 排期 → 锁定或异常停止。另看[套装与成就发布](screens-2.0.md#a204) | 对照生效主题、当前进度、已发奖励、补授与佩戴。停止周挑战不停止每日任务 |
| 2.0 · 排查异常 | [地区版本](screens-2.0.md#a208)或[奖励记录](screens-2.0.md#a104) → [统计](screens-2.0.md#a102)与日志 | 地区失败可换区，个人标记不变。进度回退与漏奖分开，后台不能手工改分 |
| 3.0 · 处理反馈 | [核实反馈对象](screens-3.0.md#a108) → [按对象处置](screens-3.0.md#a301) → 操作日志 | 重名不误伤。单条隐藏不删卡，暂停参榜不能靠重新开启绕过 |
| 3.0 · 核对活动 | [场次](screens-3.0.md#a302) → 成员 → [取消个人资格](screens-3.0.md#a304)或[终止整场](screens-3.0.md#a305) → [统计](screens-3.0.md#a102) | 个人资格与整场取消分开显示。创建者删号停止招募，既有成员仍可完成 |

<a id="v1-canvas"></a>

## 1.0 完整画布 · 2026-12-15

**已出稿，App、Admin、官网桌面端与自适应界面评审已通过。** [1.0 页面清单](screens-1.0.md)的 64 个编号均有英文稿。Stitch 画布共 150 张业务稿，另有两项规范资料和两张品牌对照稿。按画布标签查找，选中编号可回查入口、去向和对应验收场景。

[App 与分享核心稿](#core) · [全部区域与行号](#canvas-rows) · [App 操作与布局](#app-r10) · [Admin](#admin-r14) · [官网桌面](#web-desktop) · [官网自适应](#web-responsive) · [编号统计](#coverage)

| 画布区域 | 评审内容 | 编号数 | 画板数 |
| --- | --- | ---: | ---: |
| 左侧第 1–5 行 | [取景、入鉴、详情与分享](#core) | 12 | 25 |
| 左侧第 6–16 行 | 登录、恢复、图鉴分支、Profile 与账号 | 27 个新编号及已有编号的补充状态 | 51 |
| 右上区域 | 官网桌面 5 张、手机 5 张 | 5 | 10 |
| 右侧官网下方 8 行 | Admin 日常运营和目录管理 | 20 | 64 |

<a id="web-desktop"></a>

### 官网 1.0 · 桌面端四组界面评审已通过

2026-12-15 确认。桌面基线为 W101、W105–W107 的 r18 和 W103 的 r16。下表按评审顺序列出五张画板。[自适应专项](#web-responsive)单独记录，政策正文仍为评审稿。

<a id="web-r15"></a>

**官网 1.0 · r15 · 第 1 组桌面首屏已通过（2026-12-15）**　按[官网规格](darwindex-1.0-prd.md#entry)和[首屏设计规范](../../DESIGN.md#官网--从实拍到图鉴点亮)走查。手机首屏见[自适应专项](#web-responsive)。W102 交互试玩、W104 扫码弹窗已隐藏，不计入现行画板。

| Web 评审顺序 | 范围 | 核对重点 |
| --- | --- | --- |
| 1 首屏与进入 App | W101 | 完整标志、口号、自动演示、常驻二维码与手机、平板单入口。1280 × 720 和 1366 × 768 下完整显示三步与入口 |
| 2 [精选与产品特色](#web-collection) | W101、W103 | 精选放大、收藏成长、林博士 |
| 3 [FAQ 与页尾](#web-faq) | W101 | 成年受众、登录与设备、次数与照片用途、重复入口 |
| 4 [政策与署名](#web-documents) | W105–W107 | 独立长文、来源与返回路径 |

<a id="web-collection"></a>

**官网 1.0 · r16 · 第 2 组桌面设计已通过（2026-12-15）**　[W101 桌面长页](screens-1.0.md#w101)保留 r15 首屏，下方是 Collection。右侧 [W103 桌面浮层](screens-1.0.md#w103)展示第一只橘猫，手机全屏详情见[自适应第 2 组](#responsive-collection)。按[精选区验收步骤](darwindex-1.0-prd.md#uat01-collection)走查。

1. 三只家猫先对照个体，再看五档示例。绿头鸭、穴兔、普通翠鸟、赤狐分别示范前四档，传说档保持剪影与问号。档位与数值仅为评审样例。
2. 两组样例分别在组内切换。核对讲解、返回原位、焦点与传说档信息遮蔽。
3. 核对同日三张家猫卡、一格、60 XP、连续第 1 天，以及林博士的三个可切换剪影提示。

<a id="web-faq"></a>

**官网 1.0 · r17 · 第 3 组 FAQ 与页尾桌面设计已通过（2026-12-15）**　从 [W101](screens-1.0.md#w101) 的 FAQ 定位到常见问题。对照[官网与账号](darwindex-1.0-prd.md#entry)、[取景](darwindex-1.0-prd.md#scan)、[次数与换日](darwindex-1.0-prd.md#quota)及第 8.3 节核对文案。按[FAQ 专项步骤](darwindex-1.0-prd.md#uat01-faq)核对十问单项展开、右侧常驻码、版权、联系与返回顶部，以及居中的 [W105](screens-1.0.md#w105) 至 [W107](screens-1.0.md#w107) 的入口与返回。联系邮箱和 H5 码均为示例。三份独立长文见下方第 4 组。

<a id="web-documents"></a>

**官网 1.0 · r18 · 第 4 组桌面设计已通过（2026-12-15）**　从 W101 桌面长页右侧依次看 [W105 隐私政策](screens-1.0.md#w105)、[W106 用户协议](screens-1.0.md#w106)、[W107 来源署名](screens-1.0.md#w107)。W103 在三页下方。W101 页脚已接入三份桌面评审稿，手机长文见[自适应第 4 组](#responsive-documents)。对照[内容边界](darwindex-1.0-prd.md#web-documents)及[专项步骤](darwindex-1.0-prd.md#uat01-documents)走查。

1. 从页脚进入，点左侧目录定位，切换文档后返回，核对 FAQ 展开项、焦点和滚动位置。
2. 比对照片与地点、准入与自动入鉴，确认草稿标记和待核定事项。核对家猫资料出处、分布图加工说明和三份可展开的字体许可。
3. 桌面交互稿只验证官网入口。App 登录、设置、About 返回及双语适配待实际验收。正式政策、联络邮箱和素材许可另核。

<a id="web-responsive"></a>

### 官网 1.0 · 自适应四组界面评审已通过

2026-12-15 确认。手机画布基线为 W101、W105–W107 的 r22 和 W103 的 r20。按 [UAT-01 八组检查表](darwindex-1.0-prd.md#uat01-index)分别核对桌面和移动设备。模拟视口与交互稿的走查记录不能替代真机、正式地址及实际业务验收。

**官网自适应专项 · r19 · 第 1 组首屏与导航已通过（2026-12-15）**　[W101 手机英文稿](screens-1.0.md#w101)按 390 × 884 展示。保留桌面 r18。核对[入口规则](darwindex-1.0-prd.md#web-responsive-entry)与[专项检查](darwindex-1.0-prd.md#uat01-responsive)。手机固定小标志、独立语言切换和折叠菜单，竖屏主按钮在演示前，短屏可精简，横屏左右分栏。手机和平板本机直达，桌面常驻码。入口只放在首屏和页尾。

本轮覆盖导航与首屏。中英文字形和 125% 字号在本地浏览器模拟检查，App 演示素材沿用英文。320 × 568 大字号优先保留主按钮，允许下滚查看三步说明。真机相机、设备分流和正式 H5 链接待工程验收。第 2–4 组单独评审。

| 顺序 | 评审范围 | 重点 |
| --- | --- | --- |
| 1 | 首屏、导航与进入 App | 390 × 884、320 × 568、手机横屏、平板横竖屏。检查旋转后能否在本机开始，导航与语言能否触达，放大字号和减少动效时按钮是否可见 |
| 2 | [精选、成长与林博士](#responsive-collection) | 卡片放大、组内切换、线索、焦点及返回位置 |
| 3 | [FAQ 与页尾](#responsive-faq) | 折叠、移动设备直达入口、链接换行和返回顶部 |
| 4 | [政策与署名](#responsive-documents) | 目录定位、许可全文、长链接和返回来源 |

<a id="responsive-collection"></a>

**官网自适应专项 · r20 · 第 2 组精选与成长（2026-12-15）**　从 [W101 手机长页](screens-1.0.md#w101) 的 Collection 进入 [W103 全屏详情](screens-1.0.md#w103)。对照[第 2 组交互](darwindex-1.0-prd.md#web-responsive-collection)和[验收步骤](darwindex-1.0-prd.md#uat01-responsive-collection)。

1. 从三只家猫的横滑精选进入，检查序号与原卡返回。五档手机竖屏 2＋2＋1，平板 3＋2，末行居中。
2. 详情顶部固定序号和关闭，底部固定切换与返回。竖屏上卡下讲解，横屏左卡右讲解。旋转不换卡，传说档不揭晓。
3. 核对图鉴三列两行、等级经验和连续探索，再点选对话框下的三个剪影，核对绿色边框、勾选标记及线索。
4. 本轮卡面保留英文示例。模拟视口用于核对布局与交互，真机安全区、手势及中英文卡面另验。第 3、4 组见下方记录。

<a id="responsive-faq"></a>

**官网自适应专项 · r21 · 第 3 组 FAQ 与页尾已通过（2026-12-15）**　从 [W101 手机长页](screens-1.0.md#w101) 的折叠菜单点 FAQ，或直接看长页底部。对照[十条常见问题](darwindex-1.0-prd.md#web-faq)、[移动端布局](darwindex-1.0-prd.md#web-responsive-faq)和[专项验收](darwindex-1.0-prd.md#uat01-responsive-faq)。

1. 先看默认展开的免费次数问题，再切换到识别失败和照片用途。核对长问题换行、展开后的阅读位置、切换语言和全部收起。
2. 手机竖屏问答下方看森林插画和本机按钮，手机横屏及平板竖屏看横向卡，平板宽横屏看右侧入口。核对三项政策与署名链接居中、联系与返回顶部、版权置底及大字号分行。
3. 经三份文档直接或交叉返回，检查原问题、阅读位置与焦点。联系邮箱和 H5 地址仍是示例，独立文档的移动端设计见[第 4 组](#responsive-documents)。

<a id="responsive-documents"></a>

**官网自适应专项 · r22 · 第 4 组政策与来源署名已通过（2026-12-15）**　从 W101 手机页脚分别进入 [W105 隐私政策](screens-1.0.md#w105)、[W106 用户协议](screens-1.0.md#w106)、[W107 来源与署名](screens-1.0.md#w107)。三份手机长页放在 W103 手机稿右侧，按[长文规则](darwindex-1.0-prd.md#web-responsive-documents)和[专项验收步骤](darwindex-1.0-prd.md#uat01-responsive-documents)走查。

1. 对照手机双层导航、吸顶章节栏和底部目录。查看短横屏和宽屏平板布局，核对章节标题不被遮挡。
2. 切换中英文和 125% 字号，检查正文、来源链接、许可原文和收起后的焦点。切换文档再回官网，核对 FAQ 展开项与原链接。
3. 手机交互稿覆盖官网来源。登录页、设置和 About 的返回状态，真机安全区和正式文本仍待独立核验。

**上线前另核**　正式政策文本、服务商数据处理与清理能力、素材授权、联系邮箱及 H5 地址按 [PRD 第 13 节](darwindex-1.0-prd.md#open)和[官网验收步骤](darwindex-1.0-prd.md#uat01-documents)核验。

**App 复查路径**　从 [H103 取景](screens-1.0.md#h103)和 [H105 扫描中](screens-1.0.md#h105)开始，依次看定格、识别中和确认物种后的讲解，再对照待收藏与已入鉴的同一个体。

<a id="admin-r14"></a>

### Admin 1.0 · 界面评审已通过

**r14**　依据[九项已确认业务规则](product-planning.md#admin-1-rules)修订 32 张，新增 21 张。保留原有八行，补充状态接在各行右侧。按画布标签查找，底层标题可能仍是旧名。操作示例在对应画板的 HTML 预览里查看。

| 位置 | 新增画板 | 评审动作 |
| --- | --- | --- |
| 第 1 行 | A101 Expired Code · A102 Trends and Top 10 | 查看验证码失效提示。切换 7 天和 30 天，核对新增用户、扫描量、费用、热门前十及各成功率分母 |
| 第 2 行 | A104 Player Dex · A105 Repeat Grant | 查看 Sam 的只读图鉴。对照 DD-4821 的两次补发，先从 4 次到 6 次，再填新原因到 8 次，查 A111 的首笔 GR-241 |
| 第 3 行 | A107 Automatic Save · Discarded | SC-1082 从成卡到自动入鉴满 30 分钟。SC-1080 在玩家禁用前接收并丢弃，原照不可读 |
| 第 4 行 | A108 Attachment Expired · A109 Scan Limit · A110 Save Failed | 区分关联卡删除和附件到期。对照玩家停扫与目录独立预算，检查设置校验、失败保留和重试 |
| 第 5 行 | A113 Category in Use · New Category | 选图标、填写双语名称。尝试停用仍有 46 个已上架物种的分类，检查阻止原因与迁移提示 |
| 第 6 行 | A114 Batch History · A115 Facts and Clues · Edit Conflict · Artwork Review | 检查重复跳过、缺来源补录、按模块重试与保留人工修改。已有物种点 New AI draft，原版继续在线。比较并发修改，检查独立制作的插画和小尺寸剪影 |
| 第 7 行 | A117 Dex Tile · Share PNG · A118 Select Drafts · Published | 在 A117 对照图鉴、个体卡与分享图，检查翻译入口。A118 分别选择一项和多项，核对发布前清单与成功结果 |
| 第 8 行 | A119 Version Details · A120 Tier Draft | 核对回滚新增、移除、资料差异及历史。按账号历史首次有效入鉴去重，删卡重收不增加人数。调档先形成草稿，发布后保留旧卡取得档和奖励 |

**验证边界**　预算金额、模型标识、物种数据和管理员记录为演示样例。英文稿展示语言入口和内容编辑，完整双语排版另验。并发写入、重复提交、预算隔离、模型任务与真实发布须在工程环境复验。规则已回填至[后台运营](darwindex-1.0-prd.md#admin)和[目录制作](darwindex-1.0-prd.md#catalog)，另见[后台专项验收 UAT-39–53](darwindex-1.0-prd.md#admin-acceptance)。

<a id="admin-r13"></a>

**Admin 1.0 · r13 记录**　更新 9 张，新增 6 张。第 6 行从 [A115 New Species](screens-1.0.md#a115) 开始。画板内仅演示局部操作，数据、预设版本、费用与审批状态均为样例。

1. 选择 Try sample，按家猫首次入库走 Confirm Species → Generating Draft → Review AI Draft → Compare Suggestions。Check Match 另示已有 SP-001 时如何避免重复建档。
2. 核对 [A116](screens-1.0.md#a116) 的分类、科普和预测分布来源。在审核页重试发现线索、比较介绍并保留人工修改。Generate with AI 只生成资料和评分建议。标准图与剪影从 Manage artwork 单独处理。
3. 对照 [A114](screens-1.0.md#a114) 的逐项结果、[A117](screens-1.0.md#a117) 的人工复核示例和第 4 行 A109 Catalog Costs。用实际调用与费用记录另验[物种制作规则](darwindex-1.0-prd.md#catalog-ai)。

<a id="admin-r11"></a>

**Admin 1.0 · r11 / r12 记录**　右侧官网下方仍为八行。r11 原位修订 23 张，补充 13 张状态。r12 更新 A112 的三张稿，并在第 6 行补充 [A115 New Species](screens-1.0.md#a115)。先看第 5 行的 [A112](screens-1.0.md#a112)，对照第 6 行的新建与编辑，最后看第 2、4、7、8 行。画布按英文标签查找。r11 的补充弹窗有独立画板，r13 的单项重试和素材操作在审核页内打开。

- 第 5 行从 Species 对照 Finders Tip、No Results。目录取消 Excel 导出，保留单建和批建草稿。悬停或聚焦 Finders 可读去重说明。
- 第 2 行从 User Actions 对照原因缺失、补发成功、禁用与恢复。第 4 行看反馈附件放大和保存设置前的生效时间。
- 第 7 行先对照 A117 与 H119 的个体卡样例，再区分发布前校验被阻止、提交结果未知与发布失败。第 8 行逐项核对暂停、恢复和回滚的影响。
- 确认框打开时背景不可操作，焦点先到取消或关闭。最终危险操作用实心红键，取消保留原状态。稿件用于检查展示与局部交互，实际写入、权限与日志另验。

<a id="app-r10"></a>

### App 1.0 · 界面评审已通过

**App 1.0 · r10**　原位修订 21 张玩家稿与 DESIGN.md。按[验收场景](darwindex-1.0-prd.md#acceptance)中的 UAT-37、38 复核操作热区和布局。Stitch 画布预览保留 390 × 884，横屏查对应画板的响应式 HTML。

- H101 Email Sign-in 默认未勾选，复核发送按钮和协议返回。H103 先看首次拍摄告知，再对照后续简短提示。H105 和 H106 也要横屏看进度、讲解和等待操作。
- H107、H119 核对地图来源。H122 三种地图稿默认示意待收藏，放大仍显示署名与日期。已入鉴时另有同种有效卡数。没有地图时仍保留署名。
- H108 先看整卡再放大还原。H109、H125 和 H137 在短屏滚动查看后果和两项操作，分别从 H107、H124、H136 原位连点检查误触。

**App 1.0 · r9**　H109、H125 两种确认及 H137 将保留或返回设为绿色主键，危险操作使用下方红色文字按钮。H136 同步调整验证与取消顺序。按[防误触规则](../../DESIGN.md#玩家-app-10--操作层级与防误触)检查窄屏、放大字号和原位连点。

**App 1.0 · r8**　登录页与注册暂停页的协议链接居中，首次照片告知移至 Scanner。普通提示去框，表单错误用红字，重要风险用均匀细边框。保留灯泡知识框。

**App 1.0 · r7**　原位更新 17 张 App 稿及画布上的 DESIGN.md。验收依据见[扫描](darwindex-1.0-prd.md#scan)、[待收藏](darwindex-1.0-prd.md#save)与[个体卡](darwindex-1.0-prd.md#dex)。

- H105 38% 只显示定格照片、扫描线和进度。78% 示意识别成功后的唯一一次自动讲解。H106 Guide Closed 示意关闭后可主动重开。
- H107 与 H119 的四种状态共用连续详情。H119 Single Card 展示下滑后的地图与署名，Without Map 展示无分布、无发现点时的署名位置。两张画板的滚动位置用于走查。
- H109、H121、H123 两种状态、H124、H125 两种状态、H133 Card Feedback 和 Feedback Failed 同步底层卡片，保留弹窗操作。

**App 1.0 · r6**　已在原位更新 19 张玩家稿、6 张分享卡和画布上的 DESIGN.md。按[操作层级](../../DESIGN.md#玩家-app-10--操作层级与防误触)与[卡框规则](../../DESIGN.md#稀有度与卡框)核对。此次确认限于这两项设计，未变动的状态保留原修订号。

- H105 38% 和 78%、H117、H121 统一林博士对话框的文字按钮热区。H106 Long Wait、H116 Filter & Sort、H123 两种状态、H127、H133 的 Feedback、Card Feedback 和 Feedback Failed 降低辅助操作的视觉分量。
- H107 与 H109、H124 与 H125 的两种确认、H137 统一危险入口和最终确认的层级。分别从 H107、H124、H136 进入，检查原位连点不会误触危险操作。
- H108 与 I101 六张卡使用闭合像素边框，顶边内侧按取得档显示一至五颗四芒星。两只猫的 Common 卡均为一星。

**品牌已确认**　采用 `Brand · Pixel Paws · en · r5` 的 A 版 First Discovery。金色四趾脚印带掌心星芒，搭配多彩 DarwinDex 像素字。小尺寸看 `Brand · Pixel Paws Sizes · en · r5` 的 A 列。r5 阶段已为 39 张业务稿同步标志，当时仅确认品牌，页面评审状态见各轮记录。

- 对照 W101 桌面和手机。多彩字标、口号、桌面常驻码与手机主按钮应清晰，背景中能看见森林、河谷与狐狸。
- 对照 A102 概览、A112 物种列表、A115 编辑表单和 A105 补发弹窗。64 张后台稿统一采用 App 深蓝灰主题、像素字和操作色。核对数字、邮箱、禁用和危险确认。
- 从 H138 About 对照官网与后台，再从 H108 预览对照 I101 六张输出。品牌形状和配色固定，只有卡框与档名随稀有度变化。玩家页头继续只显示页面或阶段。

<a id="canvas-rows"></a>

### 画布分区与行号

[玩家第 1–5 行与分享图](#core)单独列出。从右上 W101 进入左侧 H101。登录后接回第一行 H103。随后从第四行 H119 Second Cat 移到左侧第 11 行 H121，查看林博士讲解。最后从右侧后台第三行 A107 看同一笔收藏在后台的记录。表中同一行含并列结果，不要求玩家依次经过所有状态。

| 区域与行号 | 从左至右的画布标签 | 核对要点 |
| --- | --- | --- |
| 官网桌面 | [W101 Home Desktop](screens-1.0.md#w101) · [W105 Privacy Policy](screens-1.0.md#w105) · [W106 Terms of Use](screens-1.0.md#w106) · [W107 Credits & Attribution](screens-1.0.md#w107) · 下方 [W103 Featured Card Desktop](screens-1.0.md#w103) | 桌面常驻 H5 码。下滚看三只家猫、五档样卡、成长与线索、FAQ 及页尾。样卡不带分享二维码。 |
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
| 后台 6 · [第 6 行补充稿](#admin-r14) | [A114 Batch Drafts](screens-1.0.md#a114) · [A115 Species Editor](screens-1.0.md#a115) · [A116 Sources & Range](screens-1.0.md#a116) · [A115 New Species](screens-1.0.md#a115) · A115 Confirm Species · Check Match · Generating Draft · Review AI Draft · Compare Suggestions | [单建、批建与审核](#admin-r13)，核对重复物种、来源、人工修改保护与独立备图。 |
| 后台 7 · [第 7 行补充稿](#admin-r14) | [A117 Species Preview](screens-1.0.md#a117) · [A118 Publish Catalog](screens-1.0.md#a118) · [A118 Publication Blocked](screens-1.0.md#a118) · A118 Checking Publication · Publication Failed | 整批发布和校验失败对照，失败沿用完整旧版。 |
| 后台 8 · [第 8 行补充稿](#admin-r14) | [A119 Versions & Availability](screens-1.0.md#a119) · [A120 Rarity Review](screens-1.0.md#a120) · A119 Pause Collection · Resume Collection · Roll Back Catalog | 暂停或恢复、版本回滚和人工核定稀有度。 |

**首轮复查**　按仓库 [DESIGN.md](../../DESIGN.md#overview) 与 DarwinDex r2 检查原 25 张。H105 三个时刻和 H108 预览在 320px 宽时有横向溢出，修订为 r3 后复查通过。其余 21 张保持原稿。新稿 82 张沿用 r2。手机评审尺寸 390 × 884，桌面 1440 × 960，图片原图 1200 × 1600。画布回读已核对编号、文件、尺寸与位置。

**评审边界**　以上是设计覆盖。原生权限和分享面板由设备提供。静态稿不证明实际跳转、提交、计费、权限或数据清理已实现。部分状态在同一画板内表达。官网和分享码分别使用示例主机 `app.darwindex.example` 和 `darwindex.example`，政策、署名、授权及上线地址待外部核验。双语产品、真实设备和服务仍按 [1.0 验收用例](darwindex-1.0-prd.md#acceptance)验证。

<a id="core"></a>

## 1.0 核心稿 · 左侧前五行

**画布左上方**　`DESIGN.md · 1.0–3.0 · r22` 是出稿时的[仓库设计规范](../../DESIGN.md#overview)副本。`DarwinDex r5 · Design System` 是 r5 阶段生成的样式资产。两项参考资料独立于下方的 25 张界面稿，整理旧页面时保留。

**继续出稿**　从画布上可见的 `DarwinDex r5 · Design System` 读取所引用的资产，生成时显式传入该资产的 `designSystem` 标识。系统列表存在同名项，不能仅按名称选择。品牌固定用 Pixel Paws 的 A 版，森林背景参照 W101。项目默认主题仍可能包含旧规则。用对应版本的页面清单和已审画板说明状态与操作，逐项对照仓库规范。尤其注意仅显示 ANALYZING、识别成功后 Dr. Lin 只自动讲解一次、灯泡框内的文字入口和五档星数。不要用一次批量套用样式改写已有评审稿。

核心稿按三组、五行排列，均从左向右阅读。先看第一行，再从第二行的 Ready to Collect 分别走各条分支。第三组用后三行对照单卡、多卡与导出。共 25 张英文静态稿，覆盖 12 个编号。下表中的状态名与画布标签对应。

| 行 | 画布顺序 | 要检查的关系 |
| --- | --- | --- |
| 1 · 拍摄与等待 | H103 Scanner → H105 Analyzing 12%、38%、78% | 一次分析的三个时刻。上传、排队和识别中只显示定格画面、扫描线和进度。识别成功后林博士给出学名与可见特征。顶部和灰色禁用主键始终显示 ANALYZING |
| 2 · 待收藏与入鉴 | H107 Ready to Collect · H108 Card Preview · H109 Discard · H113 New Discovery · H114 Auto-saved | 预览可以返回。丢弃、手动保存和到期自动入鉴互斥。手动首次收藏展示 +60 XP，自动入鉴回到取景时仅 Dex 红点提示 |
| 3 · 单卡与分享 | H115 Dex → H119 Single Card → H120 Pixel Art、Original · H123 Save Image、Export Failed | 首张卡占一格。插画与原照可以对照。系统分享由设备提供，末两张分别展示无法直接分享图片和图片生成失败的处理 |
| 4 · 同种切换 | H115 Two Cats → H119 Second Cat → H120 Second Cat · Original → I101 Second Cat · Common → H119 Card Detail | 第二次收集仍为 1/200，格子显示 ×2。对照戴项圈的猫、其原照和导出图，再切回白胸橘猫。H119 直接展示介绍与雷达图，小知识框内点 Ask Dr. Lin。下滚看同卡地图、署名和日期 |
| 5 · 图片输出 | I101 Common、Uncommon、Rare、Epic、Legendary | 同一只猫对照银灰一星、翠绿二星、亮蓝三星、紫色四星、金色五星。用于比较卡框，不改变家猫的实际取得档。图片无原照、坐标或应用按钮 |

**交付核对**　19 张 H5 画布为 390 × 884 CSS px，截图为两倍尺寸。6 张竖版 PNG 原图为 1200 × 1600，画布按 420 × 560 等比展示。逐张回读了画布标签、坐标、HTML 标题和截图。预览与分享图中的 DEMO QR 解码为 `https://darwindex.example/`，正式官网地址确定后再替换并验收落地页。测试日期、地图标记、档位和数值均为示例。

**旧稿处理**　核心稿由 28 张精简为 25 张。重复排队、两个独立的 Field Notes 和更早的废弃稿、重复候选画板已改用于 1.0 新稿。历史已审的 9 张 v2 稿和旧参考素材仍隐藏。Stitch 底层标题可能仍沿用旧名，评审按画布标签查找。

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
- 首位数字表示首次引入的产品版本。新版沿用同一编号并标出调整或复用，未列出的内容继承前版。建议稿名如 `H105 · Analyzing 38% · en · 1.0 · r2`，同一次分析的各时刻沿用 H105。历史 [H01 等旧稿](stitch-index.md)仅供追溯，不沿用原评审结论。
- **出稿**仅英文。手机 H5 和手机官网按 390 × 884 CSS px，官网另看桌面，Admin 独立桌面，I101 按 1200 × 1600 核对五档。产品实际验中英文、320px 宽、125% 字号、键盘、安全区、减少动效和长文本。App 丢弃、删卡或删号时优先保留，下方用红字确认危险操作。处理中禁用重复操作。
- **通用分支**　列表分别检查无记录、无匹配、读取失败和恢复。编辑失败保留输入，结果未知先核对。关闭浮层回原对象与滚动位置，原对象已失效则回有权访问的上级。旧页、旧提示和旧码都按最新权限判断。
- **留证边界**　用例编号标出要从哪里检查。真机相机、扫码和系统分享、模型效果与费用、资料许可、时间边界、并发、撤权、数据清理和备份恢复另需实际证据。详见 [1.0](darwindex-1.0-prd.md#open)、[2.0](darwindex-2.0-prd.md#open)、[3.0](darwindex-3.0-prd.md#open) 的外部核验。公开仓库仅保留索引和验收要点，稿件留在 Stitch。
