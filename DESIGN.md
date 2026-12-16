---
version: "alpha"
name: DarwinDex
description: 双语动物收藏图鉴。官网、玩家 H5、分享 PNG 和管理后台共用的视觉与交互规范。
colors:
  canvas: "#111827"
  surface: "#1f2937"
  raised: "#374151"
  edge: "#06090e"
  ink: "#ffffff"
  muted: "#c4cedb"
  info: "#86baff"
  gold: "#fbbf24"
  violet: "#c6a1ff"
  frame-uncommon: "#49e797"
  frame-rare: "#4eb6ff"
  frame-epic: "#bd85ff"
  frame-legendary: "#ffbf27"
  primary: "#28cc66"
  primary-top: "#62dc91"
  primary-bottom: "#22bf5c"
  on-primary: "#061e12"
  function-top: "#4186eb"
  function-bottom: "#2661c4"
  neutral-top: "#536071"
  neutral-bottom: "#404b5b"
  danger: "#ff8585"
  danger-key: "#ff5959"
  danger-key-bottom: "#ef4444"
  speech: "#fffbef"
  on-speech: "#172335"
  speaker: "#205cb4"
  brand-outline: "#070d1d"
  brand-mint: "#49e797"
  brand-teal: "#3ce1ce"
  brand-sky: "#50baff"
  brand-violet: "#bf91ff"
  brand-gold: "#ffc439"
  brand-orange: "#ff9942"
typography:
  heading-zh:
    fontFamily: FieldPixel
    fontSize: 2rem
    lineHeight: 1.12
  body-zh:
    fontFamily: FieldPixel
    fontSize: 1rem
    lineHeight: 1.5
  heading-en:
    fontFamily: "Press Start 2P"
    fontSize: 1rem
    lineHeight: 1.6
  body-en:
    fontFamily: VT323
    fontSize: 1.375rem
    lineHeight: 1.08
  action-en:
    fontFamily: "Press Start 2P"
    fontSize: 0.8rem
    lineHeight: 1.5
  action-zh:
    fontFamily: FieldPixel
    fontSize: 1.25rem
    lineHeight: 1.3
rounded:
  key: 9px
  panel: 13px
spacing:
  gap: 8px
  inset: 16px
  compact: 11px
  micro: 4px
  section: 24px
  tap-min: 44px
  action-min: 56px
components:
  screen:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
  key-outline:
    backgroundColor: "{colors.edge}"
    height: 2px
  note:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.muted}"
  info-label:
    textColor: "{colors.info}"
  trait-label:
    textColor: "{colors.gold}"
  destructive-label:
    textColor: "{colors.danger}"
  destructive-key:
    backgroundColor: "{colors.danger-key}"
    textColor: "{colors.edge}"
    rounded: "{rounded.key}"
  destructive-key-top:
    backgroundColor: "{colors.danger}"
  destructive-key-bottom:
    backgroundColor: "{colors.danger-key-bottom}"
  speaker-label:
    textColor: "{colors.speaker}"
  primary-key:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.key}"
  primary-key-top:
    backgroundColor: "{colors.primary-top}"
  primary-key-bottom:
    backgroundColor: "{colors.primary-bottom}"
  function-key:
    backgroundColor: "{colors.function-bottom}"
    textColor: "{colors.ink}"
    rounded: "{rounded.key}"
  function-key-top:
    backgroundColor: "{colors.function-top}"
  function-key-bottom:
    backgroundColor: "{colors.function-bottom}"
  neutral-key:
    backgroundColor: "{colors.neutral-top}"
    textColor: "{colors.ink}"
    rounded: "{rounded.key}"
  neutral-key-top:
    backgroundColor: "{colors.neutral-top}"
  neutral-key-bottom:
    backgroundColor: "{colors.neutral-bottom}"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
  guide-speech:
    backgroundColor: "{colors.speech}"
    textColor: "{colors.on-speech}"
    rounded: "{rounded.key}"
  disabled-key:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.muted}"
    rounded: "{rounded.key}"
  status-display:
    backgroundColor: "{colors.edge}"
    textColor: "{colors.gold}"
    rounded: "{rounded.key}"
  viewfinder-label:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
  rarity-common:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.edge}"
  rarity-uncommon:
    backgroundColor: "{colors.primary-top}"
    textColor: "{colors.edge}"
  rarity-rare:
    backgroundColor: "{colors.info}"
    textColor: "{colors.edge}"
  rarity-epic:
    backgroundColor: "{colors.violet}"
    textColor: "{colors.edge}"
  rarity-legendary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.edge}"
  share-frame-common:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.edge}"
  share-frame-uncommon:
    backgroundColor: "{colors.frame-uncommon}"
    textColor: "{colors.edge}"
  share-frame-rare:
    backgroundColor: "{colors.frame-rare}"
    textColor: "{colors.edge}"
  share-frame-epic:
    backgroundColor: "{colors.frame-epic}"
    textColor: "{colors.edge}"
  share-frame-legendary:
    backgroundColor: "{colors.frame-legendary}"
    textColor: "{colors.edge}"
  brand-paw:
    backgroundColor: "{colors.brand-gold}"
  brand-paw-outline:
    backgroundColor: "{colors.brand-outline}"
  brand-wordmark-da:
    textColor: "{colors.brand-mint}"
  brand-wordmark-r:
    textColor: "{colors.brand-teal}"
  brand-wordmark-wi:
    textColor: "{colors.brand-sky}"
  brand-wordmark-n:
    textColor: "{colors.brand-violet}"
  brand-wordmark-de:
    textColor: "{colors.brand-gold}"
  brand-wordmark-x:
    textColor: "{colors.brand-orange}"
  admin-workspace:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
  admin-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "{spacing.inset}"
  admin-divider:
    backgroundColor: "{colors.raised}"
  admin-action:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
  admin-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
  admin-confirmed:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary-top}"
---
# DarwinDex

## Overview

**1.0–3.0 统一设计规范 · 2026-12-15 · 评审稿**

玩家举起手机时，画面中心是动物。扫描后，原照留在取景框里。确认物种后，林博士介绍这只动物和它的可见特征。卡片揭晓时，玩家能从姿势、花纹和光线认出刚才拍到的那一只。这是官网演示、H5 扫描、个体卡和分享图共同讲述的故事。

| 使用场景 | 画面重心 | 设计依据 |
| --- | --- | --- |
| 官网 Website | 沉浸式像素自然场景，同一只动物的实拍与像素插画对照，首屏可直接开始 | [官网与账号](docs/product/darwindex-1.0-prd.md#entry) |
| 玩家 App | 蓝灰复古掌机，视窗留给动物，操作固定在拇指可及处 | [1.0 发现与收藏](docs/product/darwindex-1.0-prd.md#design) · [2.0 探索与成长](docs/product/darwindex-2.0-prd.md#design) · [3.0 社交与冒险](docs/product/darwindex-3.0-prd.md#design) |
| 分享 PNG | 一张能独立阅读的竖版收藏卡，取得档卡框、个体插画、玩家署名和官网二维码 | [卡片与导出](docs/product/darwindex-1.0-prd.md#dex) |
| 管理后台 Admin | 与 App 同款深蓝灰机身、像素字体和功能色，桌面分栏，先辨认对象和当前状态，再判断操作后果 | [基础管理](docs/product/darwindex-1.0-prd.md#admin) · [活动运营](docs/product/darwindex-2.0-prd.md#admin) · [社区治理](docs/product/darwindex-3.0-prd.md#admin) |

本文件维护共享视觉值及其使用方法。产品流程、权限和数据以对应版本 v0.2 规格为准，后续版本只叠加已确认的变化。[已审个体卡原型](poc/card-detail/README.md)用于对照掌机材质和林博士，原 D 版插画保留作历史对照。个体插画采用[07 版半写实像素图鉴画风](docs/engineering/ai-photo-experiment.md#field-guide)。[旧版 Stitch 索引](docs/product/stitch-index.md)仅用于追溯。[1.0 画布](docs/product/screen-map.md#v1-canvas)已通过界面评审，2.0 和 3.0 的增量设计待随各版样稿评审。

顶部 YAML 沿用 [DESIGN.md 格式](https://github.com/google-labs-code/design.md)。“alpha”表示文件格式。修改共享值后运行 `npm run generate` 与 `node ci/design.mjs`。[生成器](packages/design/generate.ts)将颜色、间距、圆角和字体写入 [tokens.css](packages/design/tokens.css)。例如 `colors.primary` 对应 `--primary`，`components` 说明组合方式，组件名不会单独生成 CSS 变量。

## Colors

### 深色掌机与主行动

| 角色 | 取值 | 使用方法 |
| --- | --- | --- |
| 机身与视窗 | `canvas`、`surface`、`raised`、`edge` | 机身深蓝灰，资料用面板色，局部提示抬亮一级。近黑色用于轮廓与内嵌状态屏 |
| 阅读 | `ink`、`muted`、`info` | 白色标题与正文，浅灰辅助信息，浅蓝链接和学名。实拍上的字放在不透明深色托底内 |
| 当前主操作 | `primary-key` | 绿色实心键配 `on-primary` 深字。同一操作区只有一个主行动，只有当前可执行时才亮起 |
| 功能与返回 | `function-key`、`neutral-key` | 蓝色用于 Dex、Profile、Card、Share 等功能。返回、取消默认用灰色立体键和白字，玩家 App 按下文操作层级区分 |
| 等待与禁用 | `disabled-key` | 灰底浅灰字，无凸起、按压或点击响应。保留原因或当前阶段，不能只降低整块透明度 |
| 重点与提示 | `gold`、`danger` | 金色标出数值、个体特征和本人发现点。提示点配未读语义，不能把未读当作错误 |
| 危险操作 | `destructive-label`、`destructive-key` | 深色入口在 `canvas` 或 `surface` 上用红字。玩家 App 1.0 的丢弃、删卡、删号按下文使用红色文字按钮。后台最终危险确认仍用实心红底、`edge` 深字并保留取消 |

普通字号的文字与实际承载它的底色建议至少达到 4.5:1。渐变键检查文字覆盖区域最浅和最深处。不要把红字放在较亮的 `raised` 上，也不要在亮蓝高光上排白字。

后台复用 App 色板。侧栏、工作区、输入框用 `canvas`，表格与表单面板用 `surface`，分隔线和表头用 `raised`，辅助信息用 `muted`，链接用 `info`。选中项用绿色指示条和实底，成功、警告、错误分别用 `primary-top`、`gold`、`danger` 并配文字。主操作、返回、禁用和最终危险确认沿用掌机按键。

### 玩家 App 1.0 · 操作层级与防误触

按当前任务分配视觉分量。一个操作区最多突出一个主动作。弹窗打开后，背景控件不可点击或聚焦。只有选项的菜单可以没有主键。

| 层级 | 表现与使用场景 |
| --- | --- |
| 主操作 | 推进任务用绿色立体键，如 SCAN、SAVE TO DEX、Apply。只有返回一条出路时可保留灰色立体键，如 H108 返回待收藏卡 |
| 常用功能 | 底部固定的 Dex、Profile、Card、Share 用蓝色侧键。H106 继续等待可用蓝键，临时提供的 Dex、Profile 用文字操作 |
| 辅助操作 | 与主操作同组的取消、返回、重置和对话框中的关闭、显示全文用带下划线的文字按钮，无立体阴影。深底用 `info` 或 `ink`，林博士浅色对话框用 `speaker`。H124 的并列入口用整行可点的菜单项 |
| 危险操作 | 入口用红字，点击后展示后果。上方绿色主键优先保留，丢弃待收藏卡用 BACK TO CARD，删除已入鉴卡用 KEEP CARD，删除账号用 KEEP MY ACCOUNT。下方依次对应 Discard card、Delete card、Delete account，使用带下划线的红色文字按钮。仅明确点选该文字按钮才执行危险操作 |

- 文字按钮保留按钮语义、按下反馈和可见焦点。触控区至少 44 × 44px，主键至少高 56px。相邻热区不重叠，至少留一个 `gap`。短屏或字号放大时整张确认弹窗可以滚动。后果说明不能被操作区挤没，保留与删除操作均须可达。
- 确认页优先聚焦保留操作。BACK TO CARD 仅返回原卡，继续倒计时。邮箱验证页先放 VERIFY CODE，下面放 Cancel。检查 H107 到 H109、H124 到 H125、H136 到 H137，前一步入口与最终危险文字按钮的热区要错开。窄屏和字号放大后在入口原位连点，第二次点击不得触发丢弃、删除或注销。

普通说明采用无框浅灰文字，表单错误紧邻输入项用红字，重要风险可用均匀细边框。App 提示不加粗左侧色条，个体卡的灯泡知识框保留。

### 品牌标志 · 已确认 A 版 First Discovery

- 以 Stitch `Brand · Pixel Paws · en · r5` 的 A 版为准。金色四趾兽脚印的两枚中趾略高，两枚外趾向外展开，掌心镂出深色四芒星。保留顶部高光、橙色下沿和深色像素轮廓。统计与好友回应继续用各自的功能爪印。
- 横排组合标志使用 123 × 26 网格，左侧脚印，右侧是手绘像素字 **DarwinDex**。两个 D 大写，其余小写，连排。按 `Da / r / wi / n / De / x` 分别用薄荷绿、青绿、天蓝、紫、金、橙，色值见 `brand-wordmark-da` 至 `brand-wordmark-x`。整组等比缩放，保留阶梯边缘、硬阴影和字距，禁止用普通字体重新排字。图形提供 DarwinDex 可访问名称。
- 官网、后台、About、卡片预览和分享 PNG 共用该标志。官网首屏放大组合标志，紧接发现口号。App 顶部继续只显示当前页面或阶段。卡片稀有度不改变品牌色。
- 对照 `Brand · Pixel Paws Sizes · en · r5` 的 A 列检查深浅底。单独图标使用 26 × 26 网格，16px 用单独绘制的简化图形。横排在 123、246、369px 宽度核对拼写和星芒。

### 稀有度与卡框

五档从 1.0 起生效。图鉴格用物种**当前档**，个体卡、分享 PNG 和 Rare 统计用该卡**取得档**。标签始终有档名，缩略图也可从卡框纹样分辨。颜色只点缀边框与标签，动物不染色。

| 档位 | 标签组件与底色 | 卡框识别点 |
| --- | --- | --- |
| Common 普通 | `rarity-common` · `muted` | 银灰 · 1 颗四芒星（muted） |
| Uncommon 不常见 | `rarity-uncommon` · `primary-top` | 翠绿 · 2 颗四芒星（frame-uncommon） |
| Rare 稀有 | `rarity-rare` · `info` | 亮蓝 · 3 颗四芒星（frame-rare） |
| Epic 史诗 | `rarity-epic` · `violet` | 紫色 · 4 颗四芒星（frame-epic） |
| Legendary 传说 | `rarity-legendary` · `gold` | 金色 · 5 颗四芒星（frame-legendary） |

分享图使用上表第三列的卡框色，档名底色与外框同色。四角沿用相同的阶梯纹样，顶边内侧居中排列 1 至 5 颗同形像素四芒星。星数只表示该卡取得档，与 OVR、收藏次数和玩家等级无关。H108 预览和 I101 导出都要完整显示四边和四角，外框连续闭合，纹样放在框线内侧，不能遮断外框或侵入品牌、档名、署名和二维码。预览按整张卡片等比缩放。缩至约 220px 宽时再用灰度检查五档能否区分。

标签用 `edge` 深字。档位标签扁平、无按压阴影。个人头像框只装饰头像，徽章只表示成就，均不能替换动物卡框。

## Typography

| 内容 | 英文 | 简体中文 |
| --- | --- | --- |
| 页面标题、物种名、关键数字 | `heading-en` · Press Start 2P | `heading-zh` · FieldPixel，标题加粗 |
| 短操作键 | `action-en` · Press Start 2P | `action-zh` · FieldPixel |
| 介绍、线索、小知识 | `body-en` · VT323 | `body-zh` · FieldPixel |
| 拉丁学名 | 两种语言均沿用 VT323，保留大小写 | 常用名随界面翻译，学名不翻译 |

- 像素标题只用于短文本。长昵称、地区、称号、学名和活动标题允许换行，优先留足行高。数值和单位放在一起，阶段变化不挤动侧键。图鉴小格可精简次要信息，详情须可读全名。
- 除手绘品牌字标外，官网、演示、分享图和 Admin 沿用 App 字体。后台英文标题、关键数字和短操作用 Press Start 2P，导航、表头、日志与数据用 VT323，正文建议 20–22px，辅助信息至少 18px，中文用 FieldPixel。用行距、列宽和换行保证邮箱、编号与数字可辨。官网政策长文可用系统正文。
- 样例 FieldPixel 字库不能证明全目录覆盖。动态文本提供可读字形回退。PNG 按输出像素独立排版，导出前等字体就绪，检查长词、缺字、截断和署名。

## Layout

### H5 与手机稿

- 英文 Stitch 手机评审视口为 **390 × 884 CSS px**，包括官网手机版。App 实际内容最大宽度 452px，随可见高度适配。常规边距 `inset`，宽度不超过 360px 改用 `compact`，中文主标题可缩至 1.5rem。
- 上方仅放当前页面或阶段，应用名与语言切换不常驻。中间为取景、插画或一条连续滚动的内容区。底部操作区避开安全区，左右放当前功能，中央只显示当前状态，下方放主键。列表末行、地图缩略图与键盘上方的确认键均须可达。
- 用 `micro` 分隔图标与短标签，`gap` 分隔同组控件，`inset` 作内容边距，`section` 区分段落。手机触控区建议至少 `tap-min`，主键至少 `action-min`。字号放大时允许控件增高。
- 官网桌面、后台和 PNG 分别排版。手机稿尺寸不用于限制桌面表格或裁剪长内容。App 在 Profile 切换语言，官网有自己的语言入口并共用偏好，Admin 独立支持双语。

### Scanner 与底部操作区

[扫描与恢复](docs/product/darwindex-1.0-prd.md#scan)从账号状态开始。未登录先展示成人准入说明、邮箱与验证码。成年声明和协议确认默认未勾选，发送验证码按钮禁用。表单下方居中排列 Privacy Policy 与 Terms of Use，分别打开，不联动勾选。返回保留输入和勾选状态。已登录时自动恢复本账号在本浏览器的未完成扫描或待收藏卡，否则按余额进入实时取景或今日总结。不加欢迎页、教程或手动找回入口。

| 状态 | 画面与中央状态屏 | 侧键和主键 |
| --- | --- | --- |
| 空闲取景 | 后置实景、绿色四角、中心十字。普通余额如 5/5，有补发时如 8 SCANS | 左 DEX，右 PROFILE，绿色 SCAN。2.0 起小旗另放在不遮挡主体的位置 |
| 分析中 · 尚未确认物种 | 原位定格、扫描线和预计百分比。上传、排队、识别中共用此画面，林博士不出现 | 顶部 ANALYZING，灰色禁用 ANALYZING… |
| 分析中 · 识别成功后 | 绘图期间继续显示进度。林博士只自动出现一次，介绍常用名、学名和可见特征 | 沿用 ANALYZING 与禁用主键，保留讲解操作 |
| 卡片可读，待收藏 | 完整个体卡、100%、距自动入鉴剩余时间 | 左 CARD 仅预览，右 DISCARD 红字入口，绿色 SAVE TO DEX。不得分享或提前庆祝 |
| 最终未成卡 | 说明无动物、模糊、未收录、暂停或失败，标明次数处理 | SCAN AGAIN 只回取景或今日总结，不直接拍下一张 |
| 已入鉴详情 | 中央为同种个体位置，如 2/5。单张隐藏切换提示 | DEX、SHARE 和绿色 SCAN AGAIN。右上更多收纳 Feedback 与 Delete Card |
| Dex / Profile | Dex 显示已点亮开放物种数 / 开放物种总数，Profile 显示等级 | 保留回取景的主操作，突出当前所在页 |
| 次数用尽 | 关闭取景，展示今日总结与恢复时间。平台暂停单独解释 | 仍可进 Dex 与 Profile。不可用的拍摄动作不显示为可点 |

首次正式扫描前在取景画面告知照片用途、原照保留方式与授权管理员访问范围，后续保留拍摄和提交一张照片的短提示。短屏横向取景时把操作和进度移至侧边，避免挡住主体。点一次即定格并提交，不加预览确认。按设备能力显示对焦、倍率和闪光灯。拒绝相机时提供授权说明与重试，仍能看图鉴和资料，不兼容时引导系统浏览器。动物扫描不提供相册、前摄切换或系统相机降级。最后一次扫描的等待、结果和庆祝优先于次数用尽页。

## Elevation & Depth

- 机身、视窗、资料面板采用 2px 深色轮廓。立体键有上沿高光和底部 4px 硬阴影。状态屏、稀有度标签与禁用键平放或内嵌，避免误判为按钮。
- 主键从 `primary-top` 经 `primary`（41%）到 `primary-bottom`（93%）。蓝键在 `function-bottom` 上排白字，较亮的 `function-top` 只做上沿高光。普通键从 `neutral-top` 到 `neutral-bottom`。使用实心危险键的场景（如后台）从 `danger` 经 `danger-key` 到 `danger-key-bottom`，全程不透明。
- 相机与插画背景明暗不可控，准星与图标加暗边，文字放入实底。深色焦点环用金色，浅色焦点环用深蓝，键盘焦点不被固定区裁切。Admin 表格靠行列对齐和分隔线组织，同页仅浮层使用明显投影。

## Shapes

按键和小视窗用 `rounded.key`，主要面板用 `rounded.panel`。像素动物保留清晰轮廓与阶梯边缘。个体插画用正方形视窗，地图按地理比例缩放，实拍原图放大时可完整查看。相邻图标保持相同像素网格、描边和视觉重量。转向、危险、锁定等含义配文字或可访问名称。

## Motion & Micro-interaction

- 实体键按下时在 90ms 内下移 3px，松开复位。提交中禁用重复操作，失败后恢复可用操作。取消返回先前上下文，不能误执行主动作。
- 点 SCAN 后先显示照片和分析进度。物种确认成功后才触发本次唯一的自动讲解。38% 和 78% 分别示意识别中和绘图中，数字不触发讲解。暖白 `speech` 对话框、`on-speech` 正文、`speaker` 角色名贴近画面下边缘，不盖住动物面部、进度和按键。中文每字约 45ms，英文每字符约 20ms，逗号和句末分别停约 95ms、180ms。点对话或 Show all 显示全文。关闭后同笔不再自动弹出，主动重开复用本次识别返回的讲解。切页、切语言停止旧计时。
- 正常等待仅保留讲解操作。尚未确认物种或已关闭讲解时，耗时提示用普通文字。15 秒提示进一步分析，30 秒提示耗时较长，满 60 秒可退出等待或继续。退出后仍处理原任务，返回时恢复最新状态。估算值标 EST. PROGRESS，连接中断或结果未知时停止增长，卡片可读才到 100%。不把计时当作真实进度。
- 成卡后 30 分钟的待收藏期限在刷新、查看、弹出丢弃确认时继续。若确认期间已经入鉴，收起过期确认并显示真实结果。超时自动入鉴仅更新 Dex 红点、NEW 和相关数值，不打断当前操作，不补播庆祝。
- 手动首次发现时全屏显示动物、取得档、XP 与图鉴进度，升级同屏展示。重复收藏且升级可单独庆祝升级，其他重复收藏轻量反馈。2.0 的任务、徽章和 3.0 的多场 Safari 完成提示并入现有反馈，不逐项弹窗。奖励自动发放。
- 减少动态效果时取消按键位移、扫描线移动、逐字播放和庆祝动画，保留全文、数字、静态结果与可操作按钮。官网演示可静态读完三步。任何动画都不能推迟可用操作。

## Voice & Content Strategy

- 林博士用短句指出可见特征。未确认前说「我在看它尾巴上的花纹」，确认后再给学名。剪影线索只给观察方向。样例文案须与图中的动物一致。
- 把结果与下一步写在一起。例如「这次没看清。靠近一点，试着只拍一只。」区分正在核对、已接收、已成卡、已入鉴。暂时不可用不写成个人额度已耗尽，返还以确认结果为准。
- 危险确认写清对象、后果和保留项。丢弃说明会删除本次观察、照片、已存地点和卡片，次数不退。删除已入鉴卡时说明是否保留独立头像。重置好友码保留已送达申请，重置活动码保留已加入成员。最终按钮写具体动词，避免只写 OK。验证码验证与最终删除分步呈现。

## Components

### 个体插画、图鉴与地图 · 1.0 起

**半写实像素图鉴插画**　实拍决定物种、个体外观、姿势、视线和光线。保持自然头身比与眼睛大小。细小的像素阶梯勾出轮廓，描边随局部颜色和受光变化，在亮面自然断开。用多层明暗与小色块表现体积，沿身体结构绘制短毛、羽片、鳞片或半透明的鳍。避免统一粗黑边、夸张头眼和大块平涂。藏在画面外的尾巴和未拍到的花纹不能照搬样例。

**构图与背景 · 07 版**　方形满幅，主体长边约占画幅四分之三，朝视线方向留空间。把最清楚的轮廓和最高的对比留给脸部与关键识别特征。背景只提炼现场光色，用低对比度的柔和渐变衬托动物。灰猫样图从杏黄、奶油色过渡到薄荷绿，脚下有边缘渐隐的椭圆光斑与细像素接触阴影。省去家具、写实景观、地平线和硬边底座。禁止套用照片滤镜。

**局部遮挡与全身构图**　优先让动物完整入画。保留实拍能看清的动作、朝向、体态和个体特征。门框、洞口或画幅裁切使身体残缺时，按已确认物种的正常结构补齐身体、肢体、尾部和表面纹理，必要时略调视角。趴卧犬可补出自然放松的尾巴，探头的鸟可移到洞沿，补出折翼和尾羽。保留肢体自然重叠，不强求四肢同时露出。未拍到的部位不新增独特斑纹、伤痕或饰物。

**挂钩鱼**　移除鱼钩、鱼线、拟饵、钓饵、手和网具，恢复自然口形、鳍位和水中游姿。用现场光色表现水下环境。体侧清楚时沿用可见一侧，近乎只见背部时先确认物种，再转到能同时看见头、体侧和尾鳍的斜侧面。保留背部斑纹、鳍形和体色，补全躯干和尾鳍，避免竖直悬吊或强行正面朝向镜头。

**跨物种验证**　地面动物按姿态安排投影。水中或飞行的动物先试用水色、透光或空气色表现空间，不加落地光斑。颜色和投影随实际受光调整。抽象背景不能用来推断拍摄地点。

**07.1 局部调整 · 已选定**　[盲配复测](docs/engineering/ai-photo-experiment.md#guide-refinements)三组均选 B，沿用 07 版画风。浅色动物身后用更低明度的柔和色面，耳尖、背线和尾端按需补细冷灰边，保持原毛色。实拍可见脚爪握枝时，保留同时穿过两处抓握点的一小段实心枝条，依照原斜度和趾爪方向画出接触阴影。仅见局部猫脸、无法判断原姿态时，按 47 号 B 版补成自然坐姿，保持完整剪影。把最清晰的花纹留在可见脸部，补画区域以基础毛色和柔和明暗为主。能看清原姿态时继续保留。补出的姿势与纹理均不可当作个体事实。

**验收**　缩至 104 像素时先看清动物的轮廓与可见面部，再检查同种不同个体的区别。放大时对照实拍核对可见花纹、朝向和动作，检查补画部位的比例、连接和纹理。补画内容不进入识别依据、个体标签或林博士讲解。文字、徽章、数值和卡框独立合成。图鉴标准图、未发现剪影与玩家个体插画各有来源，不能互相冒充。

**Dex**　固定三列，每个开放物种一格。未知格显示剪影、???、当前档名，点开由林博士给一条预设线索。名称搜索仅匹配已收集物种。已点亮格显示最新收藏的个体插画和右上角 ×n。数量角标与 NEW 分开。进网格不消除未读，打开哪张只清除哪张。暂停物种的旧卡单列。

**个体卡**　H107 待收藏和 H119 已入鉴共用一张连续滚动的详情卡。底部操作区固定，随收藏状态变化。翻到同种另一张卡时，插画、实拍、特征、日期、地图标记和分享对象同时切换。

1. 方形个体插画。点图查看 Pixel Art，图下「点击查看原画」直达同一查看器的 Original。两个视图可切换对照，详情不重复铺开原照。
2. 卡头左侧为常用名和浅灰斜体学名，右侧为取得档标签。资料区左栏在双名称下方、物种介绍上方展示[已选定的 A 版短标签](docs/engineering/ai-photo-experiment.md#trait-design)。每条用金色星芒和文字标出一项实拍可见特征，共 1–2 条，空间不足时自然换行。优先一项外观和一项可见动作。只确认一项就只写一项，禁止用补画细节凑数。特征和 OVR 均无底色及边框。
3. 详情右栏的 OVR 居中对齐下方六维雷达图。按 HP、PWR、DEF、MOB、INT、STL 排列，固定 1–100 标度，保留轴名与可读数值。OVR 为六项平均后四舍五入的整数。五档稀有度仍由档名、卡框和星数表示。
4. 雷达图和物种介绍下方横跨整行放金色像素灯泡和小知识。在正文末尾接浅蓝下划线 Ask Dr. Lin，允许自然换行。整框是一个文字按钮，保留可访问名称与焦点。头像仅在打开讲解后出现。分享 PNG 仅保留灯泡和知识正文。
5. 小知识下方直接接可放大的物种分布图，省去独立外框和重复标题。区域着色配 Species range，金色定位图标配 Your discovery。标明范围来源与精度。只有范围时不补点，只有发现点时不画推测区域，两者都缺时省略地图。
6. 署名与地图共用资料卡外框。地图下用细线分隔 Found by、当前昵称与发现日期。放大地图继承来源卡片的发现者、日期和入鉴状态，仅入鉴后显示同种有效收集次数。没有地图时署名接在小知识后。详情不另设资料与分布标签页。

**个人资料与反馈**　等级进度、Species、Rare、Cards、Streak 与 Today's Scans 各有清楚的单位和详情去向。今日总结区分实际使用、返还和恢复时间。Feedback 共用表单，必填文字 1–500 字符，附图 0–5 张，展示已选数量、预览和移除。失败保留输入，成功致谢后关闭。相册只用于反馈附件。3.0 社交入口关联当前对象，不自动带入私人内容。

### 探索与成长 · 2.0 增量

| 区域 | 沿用 | 新增或变化 |
| --- | --- | --- |
| 取景和任务 | 底部余额与主键 | 空闲小旗、Profile 和今日总结指向一致进度。日任务 2 种，周挑战 1 / 2 / 3 种分档。当前进度与已得奖励分行，删卡后允许显示 1/2 与 Reward earned |
| Dex | 默认 All、三列物种格 | 并列 Nearby 和 My Map。Sets 位于 All 内。Nearby 显示城市、换区与历史观测说明，未收集在前。无资料时可换区或返回 All |
| My Map | 仅本人已入鉴且有拍摄地点的卡 | 动物标记与可缩放聚合数量。点聚合从底部展开按拍摄时间倒序的缩略图。点旧卡直接看该个体。无标记、加载失败与缺少地区资料分别表达 |
| Sets / Badges | 保持剪影和线索 | 套装按当前持有量，徽章按历史成果。区分未完成、暂时无法集齐、曾完成、已集齐。成就墙显示最高档，详情可看历次档位、下一目标与解锁奖励 |
| Customize Profile | 从 Profile 点头像 | Avatar、Frame、Title 共用实时预览，锁定项可查条件，框和称号可分别取消，一次 Save。解锁不自动佩戴 |

### 社交与冒险 · 3.0 增量

Profile 增加 Friends、Leaderboard 和 Safari。维持 Scanner、个人资料和图片导出的既有操作。只读、未加入、已加入、已失去资格的状态要有不同说明，旧入口不能显示已撤权的私人内容。

| 场景 | 必须看得出的区别 |
| --- | --- |
| Friends | 默认 Feed，申请提示直达 Received。好友码只预览昵称与头像，主动申请并获同意才成为好友。好友可看装扮、等级、物种数、卡数与徽章墙，不进入私人图鉴 |
| Feed | 未发现只看剪影和通用提示。若头像来自该卡，此处暂用默认头像。揭晓后显示允许的个体插画与名称。爪印用空心与实心区分自己的选择，另列当前有效总数。过期或隐藏的条目不可重开 |
| Leaderboard | 默认 Friends + Species。三个指标为 Species、Rare、Cards。范围切换与参榜设置分开。Off、Friends Only、Friends & Global 明示可见范围。全球行显示名次、头像与装扮、昵称、等级和本榜成绩。并列同名次，屏蔽隐藏整行，榜外本人位置也可见 |
| Safari 创建与加入 | 选 1–5 个目标、设双语预设标题与时长及范围、发布邀请。加入前先说明截止时间和可见字段。好友码、活动码与动物扫描的标题、说明和确认动词分别标明用途 |
| Safari 进度 | 认识目标不等于本场命中。剪影、已认识、已完成、暂停分开。其他成员只显示昵称和完成数。区分正常截止后 24 小时结算期、提前取消、个人资格已取消。每场完成记录在 History，不增发徽章 |

### 官网 · 从实拍到图鉴点亮

桌面固定深蓝灰导航高约 64–72px，完整小标志回页首，右侧为 How It Works、Collection、FAQ 和语言入口。首屏随可见高度布局，宽屏限制内容宽度。以 1440 × 960 为基准，另看 1280 × 720 和 1366 × 768。底部用像素箭头提示继续浏览。

- 背景铺满独立的像素森林图，露出天空、夕阳、河谷、狐狸与其他野生动物。只在文字侧局部压暗。环境动效轻于产品演示，不用放大样卡或全幅重遮罩替代背景。
- 左侧依次是放大组合标志、两行口号、玩法介绍和扫码入口。右侧以 App 手机界面为中心，左后方放实拍，右前方放同一个体的完整收藏卡，保留四角、星数与真实花纹。展示卡避免出现第二个可扫码入口。三步文字紧邻演示，当前阶段高亮并能从画面辨认。
- 桌面在首屏和页尾直接展示 **160–180px** 黑白 H5 二维码，四边留白，紧邻扫码提示。手机和平板在本机直接进入 H5。入口仅在首屏与页尾各出现一次，位置不随演示移动，不设悬浮按钮、交互试玩或弹窗前置步骤。
- [双语口号与产品介绍](docs/product/darwindex-1.0-prd.md#entry)突出同种动物也能有不同的个人收藏。首屏与页脚不放成年提示，FAQ、用户协议及注册保留成年受众说明。

| 内容 | English | 简体中文 |
| --- | --- | --- |
| 主口号 | Real animals. One-of-a-kind cards. | 真实的动物，独一无二的收藏卡。 |
| 三步演示 | Discover. Scan. Collect. | 发现、扫描、收藏 |
| 桌面入口 | Scan to start exploring | 扫码开始探索 |
| 手机与平板入口 | Start Exploring | 开始探索 |
| 入口说明 | Free to play · No download required | 免费体验 · 无需下载 |

每轮约 7 秒，依次展示实拍取景、扫描成卡、保存后图鉴点亮。换动物和扫描线都是过渡。减动时可静态读完三步。仅用预制素材，不调用相机、定位、登录或模型。

#### 官网自适应 · 首屏与导航

- **导航**　手机固定栏保留完整小标志、独立语言按钮和折叠菜单。菜单依次提供 How It Works、Collection、FAQ，选择后收起并定位，目标避开固定栏。语言与导航菜单互斥，点外部或按 Esc 可关闭。平板空间充足时平铺导航，宽度不足时折叠。
- **手机竖屏**　森林背景单独取景。大标志、两行口号、介绍、绿色主按钮、免费免下载说明、实拍与手机及收藏卡、三步提示依次居中。按钮高至少 56px，入口无需等待演示。空间允许时保留底部向下提示。
- **横屏与平板**　手机横屏左侧放口号、短介绍和主按钮，右侧放演示。极短横屏仅保留导航栏标志，可再省略介绍。平板依可用空间选择纵向或双栏。旋转不改变设备的进入方式，不能仅因宽度增长就要求扫码。
- **短屏和大字号**　沿用完整口号，优先缩减装饰和留白，介绍可缩为 “Turn the animals you meet into collectible pixel cards.” 或「将你遇见的动物变成像素收藏卡。」先保证主按钮可见可点，允许下方演示随页面滚动。检查安全区、320px 宽、125% 字号和减少动效。
- **评审范围**　Stitch 以 390 × 884 英文手机稿为基准。中英切换另核首屏换行和字形。官网入口依[产品规则](docs/product/darwindex-1.0-prd.md#web-responsive-entry)区分桌面与移动设备，平板进入 H5 后按实际相机能力处理。

#### 官网精选卡与产品特色

- **精选区 W101**　Collection 定位到同一物种的三个个体。桌面横排大幅插画、特征短标题、同档标签和放大图标。整张可点，悬停、键盘焦点和减动状态均可辨认。标题与林博士的话要能在插画中找到依据。
- **稀有度**　按 Common 到 Legendary 排列五张不同物种的样卡，沿用[五档卡框](#稀有度与卡框)，保留四角、星数和档名。说明档位表示游戏收集难度，与保护等级无关。传说档仅展示金色五星框、剪影和问号，放大、切换、讲解和辅助文本都不揭晓物种。
- **放大浮层 W103**　桌面左侧展示完整样卡，右侧标注官方样例、常用名、学名与林博士的个体讲解。用样例标识替代玩家署名与分享码。上下张、组内序号、关闭和返回可见。左右键切换，Esc 关闭，焦点和滚动位置回到打开浮层的卡片。
- **收藏与成长**　同种三张卡对应一个点亮的图鉴格，显示最新个体与 ×3。并列展示等级、XP 进度、首次奖励和连续探索，数值遵循[成长规则](docs/product/darwindex-1.0-prd.md#growth)。
- **林博士**　头像、米白对话框和可选剪影同屏。选中项与提示同步更新，保留 ???。只给观察方向，避免提前报出答案。选择线索不触发扫描或模型调用。

#### 官网自适应 · 精选、成长与林博士

- **精选 W101**　手机竖屏居中展示一张大图，露出相邻卡边缘。左右横滑后吸附，保留放大图标、上下张按钮与当前位置。整张可点，关闭动效仍能切换。平板宽度允许时并排展示三只家猫。
- **五档样卡**　保持从普通到传说的阅读顺序。手机竖屏按 2＋2＋1 排列，金色五星剪影居中。平板按 3＋2 排列，末行居中。桌面五张同排。保留完整边框、星数和档位文本，不以颜色代替档名。
- **查看 W103**　手机全屏。顶部固定官方样例、组内序号与关闭键，底部固定上一张、返回样例和下一张。竖屏先看完整卡面，再看物种双名称与讲解。横屏左卡右讲解。长内容在中间滚动，操作区避开安全区，触控目标至少 44px。左右滑动卡面或点按切换，保留键盘操作。旋转保持当前卡，关闭回到原触发卡。
- **收藏与成长**　手机按玩法说明、三列两行图鉴、等级与 XP、连续探索排列。家猫格显示最新个体与 ×3，其他格保持剪影。平板空间充足可将图鉴与说明并排。
- **林博士**　手机上方是带头像的米白对话框，下方三个剪影同排。以绿色边框和勾选标记共同指示选择。切换只更新线索和选中态，不揭晓答案。对照[移动端验收步骤](docs/product/darwindex-1.0-prd.md#uat01-responsive-collection)。

#### 官网 FAQ 与页尾

- 桌面由顶部 FAQ 定位到 Before you explore。左侧[十条常见问题](docs/product/darwindex-1.0-prd.md#web-faq)默认展开第一条，至多展开一条，可全部收起。整行可点，支持键盘和可见焦点。收起用加号，展开用减号及绿色标题。
- 右侧沿用首屏森林插画和 H5 码。扫码卡在 FAQ 范围内随滚动保持可见，避开固定导航及页脚。
- 页脚不重复完整 Logo 或 For adults。桌面左侧为版权声明，Privacy Policy、Terms of Use、Credits & Attribution 作为一组相对整页居中，右侧是带信封的 Contact Us 和 Back to top。窄幅时允许分行，保留中间组的对齐。政策及署名页返回时恢复原问题的展开状态、滚动位置与触发链接焦点。

#### 官网自适应 · FAQ 与页尾

- **问答**　沿用十条问题与单项展开规则。标题整行可点，至少 44px 高。长问题自然换行，右侧加减号不挤压文字。展开时若答案超出可见范围，适量滚动以露出标题及答案开头，避开固定栏。切换语言保留展开项。
- **本机入口**　手机竖屏在问答之后显示森林插画，下方是绿色 Start Exploring 和免费免下载说明。手机横屏、平板竖屏将该卡改为左图右按钮。平板横屏空间充足时问答在左，入口卡在右并仅随问答区滚动。手机和平板均不显示二维码或额外悬浮按钮。
- **页脚**　手机居中分组。隐私政策和用户协议同排，来源与署名单独居中。下方并排放联系我们和返回顶部，版权置底。极窄屏及放大字号允许逐项换行。平板宽度足够时三项政策链接可居中同排，横屏沿用桌面三栏。
- **返回**　阅读或切换文档后返回，恢复展开项、阅读位置及原触发链接焦点。旋转导致重新排版时优先让原链接可见。详见[自适应页尾验收](docs/product/darwindex-1.0-prd.md#uat01-responsive-faq)。

2.0 加入个人地图、周挑战和徽章示例，3.0 加入朋友共同探索示例。只使用官方演示资料，不展示真实玩家、实时榜单或有效活动码。提供隐私政策、用户协议和来源署名入口。

#### 官网政策与署名长文

- [W105–W107](docs/product/darwindex-1.0-prd.md#web-documents) 各自独立可访问。桌面共用深蓝灰页眉，左侧完整品牌标志，中间三页互链，用绿色文字和下划线标明当前页，右侧返回来源。页尾重复返回入口，另设回到本文顶部。
- 标题区延续官网像素森林，只在文字侧压暗。评审稿明确显示 DRAFT FOR REVIEW 和待核定事项，评审日期不能当作生效日期。标题用像素字，长文用可读的系统正文，桌面建议 18px、1.6 倍行高，正文栏最大约 745px。
- 桌面左侧为跟随滚动的章节目录，右侧为连续正文。当前章同时显示色条和底色。选择目录后移至章节标题，焦点可见，标题不被固定页眉遮挡。在页底相邻章节都可见时，保留主动点选的章节。
- 来源页区分资料出处、加工范围和待核验项。外链标记另开，三份字体声明与许可可分别展开、收起，长词换行。正文不展示玩家样本、下载推广或扫码卡片。

#### 官网自适应 · 政策与来源署名

- **双层导航**　手机第一行固定返回、完整小标志和语言切换。第二行平铺 Privacy、Terms、Credits（隐私、协议、署名），当前项用绿色文字与下划线，随正文滚出。窄屏使用短标签，文档标题保留全称。极短横屏精简森林标题区，只让章节栏吸顶。
- **章节定位**　手机和平板竖屏单栏。标题区下方吸顶栏显示当前序号、总章数、章节名称与目录图标。整栏可点，底部弹出可滚动目录。当前章同时有绿色标记、底色和勾选。选择后收起并聚焦正文标题，避开固定栏。关闭或 Esc 保留原阅读位置。宽屏平板可用左目录、右正文。
- **阅读**　标题保留像素字体。手机正文用系统字体，建议 17px、1.65 倍行高。窄屏及放大字号时标题、邮箱、链接和许可文字均可换行。保留草稿标识和待核定说明，语言切换时保持当前文档与阅读段落。
- **字体许可**　W107 的三项许可默认收起，可独立展开并同时阅读。中英文界面均保留版权声明和英文许可原文。点末尾收起后回到对应字体标题，更新当前章节。外链标明另开。
- **返回**　文末保留返回来源与回到本文顶部。切换文档不丢失首次入口，官网、登录、设置和 About 的返回状态见[移动端长文验收](docs/product/darwindex-1.0-prd.md#uat01-responsive-documents)。

### 分享 PNG · 1200 × 1600 px

按 3:4 竖版独立构图。外沿是取得档卡框，内层以上方名称和插画为视觉中心。复用同一个体的插画，不截取 H5 屏幕。建议按以下顺序排版，优先保住动物主体、双名称、署名和二维码。

| 区域 | 应包含 |
| --- | --- |
| 卡头 | DarwinDex 品牌、当前语言常用名、固定学名、取得档与 OVR |
| 主图 | 方形个体像素插画，上方复用详情中的 1–2 个金色星芒短标签，语言与顺序一致 |
| 资料 | 仅分享图及其等比预览使用六条蓝色水平属性条，逐项标明简称和整数值，等长底槽按数值占 100 的比例填充。附一条小知识，文字与插画分层 |
| 页脚 | 当前昵称、发现日期、官网地址和指向官网的二维码。码面高对比、四周留白，不被卡框或纹饰侵入 |

在待收藏页，CARD 仅打开全屏预览。默认显示完整卡框，点按放大后可平移、还原。短屏横向布局收起掌机大底栏，倒计时和返回放在侧边。查看预览、插画、原照、地图和讲解均不暂停计时，自动入鉴不打断查看，返回时按最新状态更新操作。入鉴后 Share 调用系统图片分享，不支持则保存图片。切换到 Original 再返回也只导出像素插画。排版超长先调留白与换行，不能遮住二维码。两种语言、五个档位分别核对预览、保存图与实际扫码去向。排除原照、位置与地图、完整介绍、个人收集次数、经验、等级、装扮、徽章、邮箱、内部编号和应用控件。

### Admin · 桌面工作区

- 左侧深色导航固定当前模块，右侧深蓝灰工作区依次是页面标题与主操作、筛选与统计范围、表格或表单。对象名称和状态靠左，金额、计数和比例按列右对齐，时间标明 UTC。未结算、无数据和实际零值分开表达。长表保留列头与对象标识。
- 详情把身份、来源、状态和后果放在操作之前。变更提交前可核对影响范围与生效时间。展示草稿、已发布和暂停的区别，失败保留输入与原有效版本。撤权后收起受限信息。原照只在授权场景查看，不展示私人发现坐标。
- 1.0 对照手动与自动入鉴、物种资料与来源、额度与费用。2.0 增加排期锁定、备用主题、奖励预览、地区版本和只读漏奖核对。3.0 增加社交反馈对象、Safari 场次和个人资格处置。取消整场与取消个人资格用不同文案，确认前写清影响对象与原因。有效活动码不出现在管理页。

### 空态、失败与确认

| 情况 | 首要信息 | 下一步 |
| --- | --- | --- |
| 首次访问、尚无内容 | 这个区域将出现什么，保留必要入口 | 无收藏可回取景，无好友可展示好友码 |
| 无筛选结果或资料不足 | 写出当前筛选或地区，保留原内容范围 | 清除筛选、换区或回到 All |
| 连接中断或提交结果未知 | 原动作与核对状态，保留输入，停止虚假进度 | 等待原结果，避免重发扫描、邀请或奖励 |
| 无资格、权限撤销或旧码失效 | 说明当前不可访问，不带出对象私有内容 | 返回仍有权访问的页面，失效码可重新输入 |
| 不可逆操作 | 清楚区分丢弃待收藏、删除已入鉴卡、移除单个成员和终止整场活动 | 取消保持原状态，明确确认后才能执行，成功后更新受影响的视图 |

## Do's and Don'ts

- **用同一只动物串联画面。** 取景、定格、讲解、插画、原照、分享保持个体一致。再用同种第二只动物验切换。只使用原创或获授权素材，不提取竞品资产，不把整张照片套滤镜当作个体插画。
- **核对四种码。** 桌面官网码进入 H5，分享图码进入官网，好友码预览账号，活动码确认加入。后两种均可手动输入，扫码不消耗动物扫描次数。
- **每组稿都看边界。** 检查空态、无权限、处理中、失败、恢复、成功与最终危险确认。关闭动效或移除颜色后仍能判断状态。手动入鉴与自动入鉴要分开走查。
- **不要带回历史流程。** 新稿不提供游客合并、私有日志、单独删除原照或地点、私人卡公开链接、审核重绘或领取奖励按钮。旧图存在某个入口不代表当前版本支持。
- **交付范围。** Stitch 只做英文稿，按版本区分增量。实际产品、官网、后台与图片导出各验中英文。公开仓库只保存规范、页面索引和验收要点，私有设计稿保留在 Stitch。评审按[三版走查入口](docs/README.md#三个版本)进行。
