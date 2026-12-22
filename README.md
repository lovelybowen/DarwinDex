# DarwinDex · 达尔文图鉴

拍下一只动物，把这次相遇收进像素图鉴。拍到两只不同的猫，图鉴里只点亮一个家猫格子。打开格子能看到两张卡，各自保留那只猫的花纹、姿势和原照。

[从拍摄到分享的体验路线](docs/product/screen-map.md#first-card) · [文档索引](docs/README.md) · [1.0 开发进度](https://github.com/lovelybowen/DarwinDex/milestone/1)

<a id="现在能运行什么"></a>

## 仓库与运行环境

1.0 仍在开发。仓库包含官网、玩家 H5、管理后台和业务 API。产品目标见[发现与收藏](docs/product/darwindex-1.0-prd.md#scope)。

本地用模拟邮件、合成账号和受控模型走查[登录](docs/engineering/local-walkthroughs.md#走查邮箱登录)、[扫描成卡](docs/engineering/local-walkthroughs.md#走查玩家扫描受理)和[管理员授权](docs/engineering/local-walkthroughs.md#走查管理员登录与撤权)。真实模型、费用、真机体验和生产运行情况分别查[核验记录](docs/engineering/external-conditions.md)和[验收任务](docs/engineering/darwindex-1.0-acceptance.md#production)。

## 本地开始

按[首次准备](docs/engineering/local-development.md#首次准备)核对环境。在仓库根目录安装依赖，检查代码和类型。

```bash
npm ci
npm run lint
npm run typecheck
```

运行应用时，按同一指南准备本地服务和测试桶，再[启动 API 和 H5](docs/engineering/local-development.md#启动两端)。

## 参与开发

[按版本查规格](docs/README.md#按版本查规格) · [开发 1.0](docs/README.md#开发-10) · [任务与交付](docs/README.md#任务与交付)
