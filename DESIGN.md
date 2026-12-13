---
version: "alpha"
name: DarwinDex
description: 海外双语动物收藏图鉴，蓝灰复古掌机与个体像素插画。
colors:
  canvas: "#111827"
  surface: "#1f2937"
  raised: "#374151"
  edge: "#06090e"
  ink: "#ffffff"
  muted: "#c4cedb"
  info: "#86baff"
  gold: "#fbbf24"
  primary: "#28cc66"
  primary-top: "#62dc91"
  primary-bottom: "#22bf5c"
  on-primary: "#061e12"
  function-top: "#4186eb"
  function-bottom: "#2661c4"
  neutral-top: "#536071"
  neutral-bottom: "#404b5b"
  danger: "#ff8585"
  speech: "#fffbef"
  on-speech: "#172335"
  speaker: "#205cb4"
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
rounded:
  key: 9px
  panel: 13px
spacing:
  gap: 8px
  inset: 16px
  compact: 11px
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
  function-key-top:
    backgroundColor: "{colors.function-top}"
  function-key-bottom:
    backgroundColor: "{colors.function-bottom}"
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
---
# DarwinDex

## Overview

像打开一台随身电子图鉴。先让玩家认出自己拍到的动物，再读到名称和发现故事。沿用[已审原型](poc/card-detail/README.md)与[产品补充规格](docs/product/mvp-prototype-acceptance.md)。本文件采用 [Google Labs DESIGN.md 格式](https://github.com/google-labs-code/design.md)，作为 DarwinDex 的跨端视觉约定。

顶部 YAML 统一定义设计值，正文说明用法。H5、后台、分享 PNG 与后续官网共用。页面样式和导出程序从同一份数据生成各自需要的变量或常量。调整时先改此处，再核对所有使用端的效果。

## Colors

- 深蓝灰底 canvas，资料面板 surface，内嵌提示 raised。主文 ink，辅助文 muted。避免让插画和机身争夺注意力。
- 绿色只强调当前主行动。蓝色表示可操作功能或信息，金色标出特性、收集次数和焦点。灰色用于次要操作。危险动作使用红色、明确动词和影响说明。
- danger 是原型未覆盖的危险文字建议色，用在深色面板上，随首次删除界面复核。其余色值取自原型。状态同时有文字或图标。

## Typography

全局像素字。中文正文和标题用 FieldPixel，标题突出笔画。英文标题和短按键用 Press Start 2P，正文和学名用 VT323。两种语言都保留拉丁学名。长名称允许换行，保证信息完整。

原型中文字体仅覆盖样例。发布前检查界面及目录双语字形与字体许可，动态署名提供可读回退。PNG 等待字体加载并核对字形，避免方框、裁切或排版跳变。

## Layout

手机优先。H5 内容宽度上限 452px，常规内边距用 inset，宽度不超过 360px 时用 compact，中文主标题可缩至 1.5rem。保留系统安全区和操作区，正文能滚动到最后一行。

后台表格和官网可使用更宽布局。后台优先展示处理对象、状态和后果。官网用真实卡面展示产品，保持品牌字形、配色与插画风格，按内容安排版面。

## Elevation & Depth

面板和按键以 2px 深色轮廓分层。按键上沿亮、下沿暗，底部有短硬阴影。主键从 primary-top 经 primary（41%）到 primary-bottom（93%），功能键和普通键分别使用 function 和 neutral 的上下沿色。确认焦点在各背景上清晰可见。

## Shapes

沿用小圆角实体按键和圆角资料框。像素图标边缘清楚，插画使用方形视窗。轮廓、眼睛、花纹在图鉴缩略尺寸仍可辨认。

## Motion & Micro-interaction

按键按下用 90ms 位移 3px。林博士只在主动打开后逐字讲解，中文每字约 45ms，英文每字符约 20ms，逗号和句末分别停约 95ms 和 180ms。点对话区或「显示全文」立即完成。关闭、换页或切语言取消旧计时，重开从头播放。减少动态效果时直接显示全文。操作始终可用。

## Voice & Content Strategy

林博士用短句提示可观察的特征。只描述有依据的细节。示例「看看这只猫的额头，条纹在哪里分开？」不确定时直说「未确认」，给出下一步操作。处理中说明是否已保存以及可以在哪里找回。

## Components

- **D 版个体插画**　以原照为依据，16 位游戏风格的像素精灵有清晰暗轮廓，保留姿势、花纹和环境光线，背景柔和。文字和边框由界面合成。使用自有或获授权的参考素材。
- **个体卡**　常用名和学名并列呈现，突出插画、特性和「再拍一只」。介绍、小知识、署名及日期连续阅读，物种分布图放最后，可放大。稀有度注明未开放。
- **林博士**　深色面板内放暖白对话框，深字、蓝色角色名。可随时跳过或退出。
- **分享收藏卡**　沿用字体、插画和署名。仅展示产品规格允许的公开字段。导出与公开页分别检查。
- **后台和官网**　复用语义颜色与基础控件。涉及删除、撤回或重绘时写清对象和影响。官网示例只用获授权的公开内容。

## Do's and Don'ts

- 用同种不同花纹的两张卡对照检查个体特征。禁止把整张照片套像素滤镜或在生成插画中烘焙卡面文案。
- 详情不设资料与分布切换标签。分布图不标玩家位置。分享卡不含原照、私有日志、坐标、地图和个人收集次数。
- 不从竞品截图提取资产。新增视觉值先说明语义，避免在单个页面另建调色板。用窄屏、大字号、双语和导出图复核变更。
