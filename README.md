# DarwinDex · 达尔文图鉴

拍下一只动物，把这次相遇收进像素图鉴。拍到两只不同的猫，图鉴里只点亮一个家猫格子，打开后却能看到两张卡，各自保留那只猫的花纹、姿势和原照。

[体验路线](docs/product/screen-map.md#first-card) · [文档索引](docs/README.md) · [1.0 开发任务](https://github.com/lovelybowen/DarwinDex/milestone/1)

## 现在能运行什么

H5 首页提供双语邮箱登录。本地使用模拟邮件与受控准入结果，验证后可查看默认头像、昵称和固定游戏时区。用后置相机取景，点一次 SCAN 即可[提交照片并取得观察回执](docs/engineering/local-development.md#走查玩家扫描受理)。当前玩家流程停在排队阶段，识别和绘图另行接入。

本地保留早期游客样例 `/guest`。有资格的游客确认上传后会自动得到预设的家猫卡。换一张照片也会得到家猫，因此这条路径只能验证提交、处理和找回卡片。

[1.0 发现与收藏](docs/product/darwindex-1.0-prd.md#scope)的目标是让玩家用邮箱登录，实时拍摄，确认收藏后点亮图鉴，再把分享图片发给朋友。官网、管理后台和真实模型接入都属于[待实现或验证的范围](docs/engineering/darwindex-1.0-architecture.md#current)。

## 本地开始

在仓库根目录用 Bash 和 Node.js 22.22+ 安装依赖，先检查代码和类型。

```bash
npm ci
npm run lint
npm run typecheck
```

要运行应用，按[本地开发指南](docs/engineering/local-development.md)准备 Docker、Supabase 和测试桶，分别启动 API 和 H5。指南也说明如何用 Chromium 自动走完家猫样例。

## 参与开发

从[工程规格 #42](https://github.com/lovelybowen/DarwinDex/issues/42)下的子任务开始。按[可独立验证的变更](docs/adr/0017-small-pull-requests.md)提交 PR。独立改动从最新 `origin/master` 建分支，同一任务内有真实代码依赖时才堆叠。合入主干与业务发版的关系见[环境与发布](docs/engineering/darwindex-1.0-architecture.md#ops)。按任务里的 UAT 编号查[验收追踪表](docs/engineering/darwindex-1.0-acceptance.md)，提交 PR 前按[验证指南](docs/engineering/pr-verification.md)检查受影响的范围。
