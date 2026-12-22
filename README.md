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

## 许可证

DarwinDex 的项目代码采用 [Apache License 2.0](LICENSE)（SPDX 标识符 `Apache-2.0`）。再分发时，请随附许可证副本，在修改过的文件中显著标明变更，并按第 4 条保留适用的版权、专利、商标和署名声明。

复用代码以外的内容时，请分别核对授权范围。

- **字体**　FieldPixel、Press Start 2P 和 VT323 采用 SIL OFL 1.1。分发字体时请保留[对应的版权和许可声明](packages/design/fonts/)。FieldPixel 的官网版和业务版各有一份声明。
- **地图**　概览底图取自 Natural Earth 的公有领域数据。[来源与加工说明](apps/h5/public/map-sources.txt)列出了数据版本和简化方式。
- **图文与品牌**　物种资料、示例图片和品牌素材的授权仍在逐项核验。复用前请查阅[素材来源与待确认事项](docs/engineering/external-conditions.md#资料图片与字体)，不能仅凭代码许可证认定已获授权。
