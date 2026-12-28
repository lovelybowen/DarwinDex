# 1.0 模型选型与验证

玩家扫描分识别和绘图两步。先由服务端核对物种身份和开放状态，再交给绘图模型。后台物种制作有独立的渠道与[费用预算](darwindex-1.0-architecture.md#cost)。真实调用需单独授权。

| 用途 | 首发选择 | 输入与输出 |
| --- | --- | --- |
| 玩家识别 | Gemini 3.5 Flash-Lite（`gemini-3.5-flash-lite`），输出上限 2,048 token | 一次调用返回主体、物种判断、实拍证据、1–2 组中英对齐的可见特征短标签和双语讲解。证据不足时走[未成卡分支](../product/darwindex-1.0-prd.md#scan)，不自动送第二个模型复核 |
| 个体插画 | Nano Banana 3 · 1K（`gemini-nano-banana-3`），1024 × 1024 | 只传同一张去元数据的实拍和文字要求。每笔独立观察绘制一幅，恢复与分享复用。物种剪影、样卡和历史照片不进入请求 |
| 后台资料与素材 | DeepSeek Flash 仅为文本候选，绘图渠道单独核验 | 按[目录制作规则](../product/darwindex-1.0-prd.md#catalog-ai)分别发起资料与素材任务，逐项人工复核 |

<a id="region"></a>

## 识别输入与地区隔离

按[位置用途](../product/darwindex-1.0-prd.md#location)区分保存与识别。只有在告知用途、取得本次识别许可并通过外发核验后，才可在可信服务内转换出受控国家或省州名。边界不清时降低精度，无法确定则省略。拒绝、缺失、超时均不等待，不从 IP、EXIF 或历史记录推断。

地区仅供比较已有外形依据的野生候选。宠物、圈养、运输、手持和包装动物忽略地区推断。请求不含坐标、地址、地标或自由文本位置。地区不得进入讲解、标签、绘图、分享、管理响应或普通日志。地区不能覆盖清晰的外形证据或决定目录开放状态。服务端分别校验主体、鉴别证据、学名、[目录映射](darwindex-1.0-architecture.md#catalog)和双语输出。

## 插画与可见证据

沿用 [07 版半写实像素画风](../../DESIGN.md#个体插画与讲解)。只对确认开放的物种绘图，按下表从上到下选第一条适用规则。补出的部分只用于构图，不回填识别依据、特征标签和讲解。

| 场景 | 绘图要求 | 复核重点 |
| --- | --- | --- |
| 挂钩、钓线牵引的鱼，含被手或水花局部遮挡 | 移除鱼钩、线、拟饵、饵料、手、网具与包装。还原自然口形、完整躯干、胸鳍、背鳍与尾鳍，改为水下自然游动。即使识别给出 `preserve` 也要解除悬吊 | 鱼饵不能画成口须，鱼线不能画成鳍条。保留实拍的体高、体色、背部和体侧可见斑纹。体侧可见时保留该侧，主要见背时用斜侧面同时展示头、体侧与尾鳍。自然游动的鱼不套用去钩规则 |
| 局部遮挡或裁切使动物残缺 | 移除遮挡，依据已确认物种的正常结构和个体可见比例补齐全身，延续毛色、羽片或鳞片纹理。保留原动作，必要时微调角度 | 趴卧犬仍贴地，树麻雀仍向右探头，可改为立在洞沿并补出折翼、脚和尾羽。允许合理的肢体重叠，避免断肢、重复肢体以及凭空新增独特斑纹、伤痕或饰物 |
| 轮廓完整、自然可读 | 沿用原姿态和视角 | 背向白猫保留背影和可见尾巴，无需编造正脸。涉水鸟可保留合理的水面遮挡 |

**07.1 局部处理**　按毛色和光线调整浅色动物身后的明度，保持耳尖、背线和尾端可辨。实拍可见握枝时保留同一段短枝的角度和趾爪支撑。只见局部猫脸且无法判断姿态时用自然坐姿补全，补画区域避免新增独特花纹。能判断原动作时保留。缩至 104 像素核对轮廓，再放大检查自然连接与同种个体差异。

<a id="validation"></a>

## 选型证据和未验证项

2026-12-16 的本机实验覆盖 37 张独立实拍，其中 33 张做过 V4 识别、11 张做过绘图。以下记录用于选择方案，真实服务与产品体验仍需独立验收。

| 已做的验证 | 后续复验 |
| --- | --- |
| [20 张复杂输入][complex]中，原始判断命中 16 张。校验拦住全部 13 张应停样本，但 7 张应通过样本中只通过 2 张 | 复查 25、39、41 号的相似种证据和 36、37 号的主体判断。分别记录误放、误拒和原因，修正后换独立样本逐种验证 |
| [地区对照][regions]覆盖模拟地区、来源国家及交换国家 | 另验实际位置转换、仅授权保存时的请求、边界不明和输出隔离 |
| [构图复测][art]验证过移除鱼线、网具和恢复游姿。[局部盲配][details]覆盖白猫、树麻雀和半脸猫 | 清楚可见的钩尖、仅见鱼背和自动选择补画条件仍待验。手工核对不代表模型能自动选对条件 |
| [09 号连续实测][card]从本机开始识别至卡片可读为 18.795 秒，估算 0.0492274 美元。另三条是回放，特征短标签为人工样例 | 另验自动生成双语标签、提示组合、设备取景、网络与队列、[详情和分享](../product/darwindex-1.0-prd.md#share)。单次耗时不代表线上 P95 |

按 [#96](https://github.com/lovelybowen/DarwinDex/issues/96) 先模拟配置切换与异常恢复，再核实真实渠道的结果查询、超时和账单。按 [#98](https://github.com/lovelybowen/DarwinDex/issues/98) 单独核实制作渠道、来源许可与上架质量。

<a id="cost"></a>

## 用量与成本

以下美元金额按实验期间的返回用量和当时单价估算，含思考 token，未核对账单。多轮尝试和对照都计入调用次数。离线回放和 PNG 导出不产生新调用。

| 用途 | 模型 | 调用次数 | 估算费用（美元） |
| --- | --- | ---: | ---: |
| 识别 | Gemini 3.5 Flash-Lite | 60 | 0.06073790 |
| 识别对照 | Gemini 3.6 Flash | 57 | 0.34766175 |
| 绘图 | Nano Banana 3 · 1K | 24 | 1.19688450 |
| 绘图对照 | Nano Banana 3 · 2K | 3 | 0.19432950 |
| 绘图对照 | Nano Banana 2 Lite · 1K | 3 | 0.10403150 |
| **合计** | | **147** | **1.90364515** |

起步按 100 日活、每天每人 3 次、30 天共 9,000 次扫描估算。假设 80% 进入绘图，无额外重试或付费失败。取 V4 的 36 次 Flash-Lite 识别和 07、07.1 的 18 次 1K 绘图，均价分别约 0.00101521 和 0.05036425 美元。用未舍入均价计算，模型费用约 **371.76 美元/月**，日均 12.39 美元。80% 是规划假设，样本包含重复调试。

| 规划项 | 估算依据 |
| --- | --- |
| 固定投入 | 按[规划时的套餐][infra]，Vercel Pro 一个开发席位 20、Supabase Pro 同组织两个 Micro 项目 25 + 10、Resend Pro 20，合计约 75 美元/月 |
| 玩家扫描与固定投入 | 起步约 446.76 美元/月，不含物种制作、R2、超额资源、域名和税费。按相同假设扩至 1,000 日活时，扫描日均约 123.92 美元，须先复核预算 |
| 物种制作 | [原测算][costs]按 200 份双语草稿、400 张独立生成的标准图和剪影估算约 16.17–16.50 美元。该历史估算不适用于单剪影流程。未含人工、授权、检索、试错与玩家样本验证 |
| 存储 | 假设每月 7,200 张卡全部入鉴，无删除。原照 1 MB、插画 0.3 MB，另存一份去重备份，每月约新增 18.72 GB，12 个月约 224.64 GB。实际计费量另核 |

复算时记录模型、配置版本、实际渠道、输入输出用量、调用编号、失败和未结费用。按[报表口径](../product/darwindex-1.0-prd.md#admin)区分扫描、成功成卡及手动入鉴的分母。旧的固定 token 假设、备选型号与价格对照留在[原测算][costs]。

[complex]: https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#complex-inputs
[regions]: https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#lookalikes
[art]: https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#reconstruction-results
[details]: https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#guide-refinements
[card]: https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#card-lab
[infra]: https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/architecture-review.md#round-9
[costs]: https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-cost-review.md
