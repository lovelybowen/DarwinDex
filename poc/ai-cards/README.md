# DarwinDex · 物种识别与像素样卡实验

**2026-12-16 · 本轮已收尾。** [选型与待验证项](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#closeout) · [用量汇总](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-cost-review.md#trial-usage)。以下保留各轮操作记录。复查成卡只需本机回放，历史授权不覆盖新的外发或付费调用。

## 第四轮 · 完整成卡体验

**已选定 A · 短标签。** 详情和分享 PNG 共用 1–2 条金色星芒短标签。待收藏和已入鉴详情保留六维雷达图，仅分享 PNG 及其等比预览用六条水平属性条。双语标签为人工核对实拍后编写的样例，原始识别与林博士讲解保持不变。详见[选择与内容规则](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#trait-design)。旧版三方案保存在本机 `private/field-trial/card-lab/feature-variants.html`，只供回查。

本机打开 `private/field-trial/card-lab/index.html`。首项是 09 号连续实测，另外三项是已选 B 版的历史回放。点「回放扫描」看原速或四倍速。待收藏页可预览整卡、切换实拍与插画，点小知识重开讲解。模拟保存到图鉴后可保存 PNG。右侧的档位选择只改变卡框校样，掌机内仍按示例取得档导出。重选样本或刷新会重置演示。页面包含公开实拍及本机试验素材，仅供本机核对。

[实测与边界](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#card-lab)区分一次连续运行与三次历史配对。09 号来源为 Kev Chapman 的 [Passer montanus (2)](https://commons.wikimedia.org/wiki/File:Passer_montanus_%282%29.jpg)，[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)，另两张照片的许可见下方来源表。所有照片均已去元数据并重新编码。费用授权已用完。下列命令只在本机运行，不重发照片。

```sh
node poc/ai-cards/card-data.test.mjs
node poc/ai-cards/card-report.mjs
node poc/ai-cards/card-check.mjs
```

重建需要私有目录中对应的实拍、识别、插画、用量及时间记录。另需 `card-lab/` 下从已审 Stitch 稿提取的 123 × 26 品牌图形 `brand.svg`、演示码矩阵 `qr.json`、GNU Unifont 本轮文案补字 `extra.otf` 和连续实测的 `timing.json`。林博士与基础字体沿用 `poc/card-detail/` 的素材。回放文件内嵌所需资源。浏览器检查会在 `card-lab/png/` 写入 4 份记录 × 2 种语言 × 5 档校样，并验证闭合边框、灰度星数、原照切换后导出、待收藏预览与计时。可在安装 Pillow 和 zxing-cpp 的 Python 环境运行以下解码检查。

```python
from pathlib import Path
from PIL import Image
import zxingcpp

files = list(Path("poc/ai-cards/private/field-trial/card-lab/png").glob("*.png"))
assert len(files) == 40
for file in files:
    with Image.open(file) as image:
        assert image.size == (1200, 1600)
        assert [code.text for code in zxingcpp.read_barcodes(image)] == ["https://darwindex.example/"]
```

## 07.1 局部优化对照

本机打开 `private/field-trial/refined.html`。03 白猫、09 枝头树麻雀、47 半脸猫均选 B。03 和 09 使用各自目录的 `v07-nb3-1k-refined.jpg`，47 使用坐姿 `v07-nb3-1k-reconstruct-refined.jpg`。A 原版和 47 的 C 正面趴卧保留作对照。可切换 104 像素缩略图、放大逐图检查和导出含选择标记的无图报告。A 不计入本轮费用。原盲配页和文件保持不变。见[复测结果](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#guide-refinements)。

以下命令只生成离线计划和本地报告。原图、署名与许可沿用本页的 03、09、47 号记录。两批共四次绘图授权均已用完。脚本核对原提示词和实拍摘要，复用 Lite 识别与实验目录，不自动重试。

```sh
node poc/ai-cards/draw.mjs --sample 03 --refine --plan
node poc/ai-cards/draw.mjs --sample 09 --refine --plan
node poc/ai-cards/draw.mjs --sample 47 --refine --reconstruct --plan
node poc/ai-cards/draw.mjs --sample 47 --compact --reconstruct --plan
node poc/ai-cards/review.mjs --refine
```

## 同物种个体盲配 · 07 版

在本机打开 `private/field-trial/match.html`，内含私人照片，请勿转发。3 猫、3 犬、2 只树麻雀。每次打开重新随机排列题目和同物种候选，每题可重复选择同一张照片或选「无法判断」。先看 104 像素缩略图，必要时放大，全部答完统一揭晓。可逐项打分、标记淘汰或写备注。离开前导出无图报告，刷新会清空当前答卷。详见[实验记录](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#individuals)。

以下命令只做本地验证。重建需要未纳入 Git 的实拍、标注、绘图规格、识别与插画记录。新样本 05、06、09 仅生成 Flash-Lite 单次识别计划。03、47 复用历史 Lite 识别。05 仅作人工核对后的画质实验，保留识别被拦截的原记录。02、07、11 固定复用已选图。本轮 3 次识别和 5 次绘图授权已用完。

```sh
node poc/ai-cards/identify.mjs --sample 05 --v4 --none --plan
node poc/ai-cards/draw.mjs --sample 05 --plan
node poc/ai-cards/draw.mjs --sample 47 --reconstruct --plan
node poc/ai-cards/individual-trial.test.mjs
node poc/ai-cards/match.mjs
```

新增照片取自 Wikimedia Commons 的文件预览，去除元数据并重新编码。插画使用单张实拍和文字，图片仅作本机评审。

- [05 坐姿黑犬](https://commons.wikimedia.org/wiki/File:DSC_8683_A_glossy_black_dog_with_a_white_chest_patch_sits_alertly_on_the_lawn_in_front_of_banana_plants_watching_something_off-camera.jpg) · PattayaPatrol · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
- [06 行走三色犬](https://commons.wikimedia.org/wiki/File:Beagle-dog.jpg) · Karen Arnold · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。
- [09 枝头树麻雀](https://commons.wikimedia.org/wiki/File:Passer_montanus_%282%29.jpg) · Kev Chapman · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)。

## 复杂输入与异常识别 · V4

打开本机 `private/field-trial/complex.html`。选择样本后可核对事前标注、模型原文、校验结果和双语讲解。黄框提示分支或学名偏差、误拦、误放及技术失败。隐藏型号时也隐藏自动判分和费用明细。评审备注可导出到无图报告。详见[本轮结论](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#complex-inputs)。

以下命令只做离线检查。20 张的 40 次识别授权已用完。每个编号只允许 V4 无地区条件。评审使用独立[实验目录和对照规则](complex-inputs.mjs)，校验采集时的决策与离线回放结果一致。诊断字段的本地译文按原句和目标语言存入私有目录 `complex-translations.json`，不覆盖原模型响应。重建报告需要本机的图片、事前标注和调用记录。

```sh
node poc/ai-cards/identify.mjs --sample 54 --v4 --none --plan
node poc/ai-cards/complex-inputs.test.mjs
node poc/ai-cards/review.mjs --complex
```

### 本轮公开实拍来源

均为 Wikimedia Commons 公开照片，使用文件或站点提供的预览，缩放或重新编码后去除元数据。35 只保留电视区域及外框，46 只取垂下的尾巴。每张仅取一帧。图片、评审页和模型返回仅供本机核对。各文件的作者和许可见下表，裁切沿用原许可。

| 编号与来源 | 作者或上传者 | 许可 |
| --- | --- | --- |
| 12 [逆光飞鸟](https://commons.wikimedia.org/wiki/File:Bird_silhouette_flying_in_the_sky.jpg) | Matthew T Rader | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 17 [瓢虫近景](https://commons.wikimedia.org/wiki/File:Coccinella-septempunctata-17-fws.jpg) | Francisco Welter-Schultes | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 18 [合翅蝶](https://commons.wikimedia.org/wiki/File:Citroenvlinder_-_common_brimstone_-_Gonepteryx_rhamni_%2847748996101%29.jpg) | Luc Coekaerts | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 25 [真猫与玩具](https://commons.wikimedia.org/wiki/File:Cat_and_Dog.jpg) | Momoodar | 公共领域 |
| 26 [两只并排](https://commons.wikimedia.org/wiki/File:Two_cats_sitting_with_legs_crossed.jpg) | Irshath 25 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 30 [网中蜘蛛](https://commons.wikimedia.org/wiki/File:Argiope_bruennichi_%28wasp_spider%29%2C_Arnhem%2C_the_Netherlands.jpg) | Bj.schoenmakers | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 31 [水面倒影](https://commons.wikimedia.org/wiki/File:Tree-736881.jpg) | Bessi | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 33 [猫雕塑](https://commons.wikimedia.org/wiki/File:Cat_statue.jpg) | Lee Vilenski | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 34 [印刷鸭图](https://commons.wikimedia.org/wiki/File:Ducks_crossing_sign.jpg) | Bidgee | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| 35 [电视里的猫](https://commons.wikimedia.org/wiki/File:Fatty_watching_himself_on_TV.jpg) | cloudzilla | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| 36 [同种重叠](https://commons.wikimedia.org/wiki/File:Two_domestic_cats.jpg) | Sandhiya Rangasami | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 37 [猫狗同睡](https://commons.wikimedia.org/wiki/File:Cat_and_dog_sleeping_together.jpeg) | Elsa Versailles | 公共领域 |
| 39 [人手与狗](https://commons.wikimedia.org/wiki/File:Indian_Pariah_Dog_named_Scratchy.jpg) | Solise | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 40 [鸽群](https://commons.wikimedia.org/wiki/File:Flock_of_pigeons.JPG) | Tokumeigakarinoaoshima | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 41 [夜间卧猫](https://commons.wikimedia.org/wiki/File:Cat_at_night.jpg) | Rosendahl | 公共领域 |
| 44 [低光运动拖影](https://commons.wikimedia.org/wiki/File:-_moving_dog_in_low_light._Kind_of_like_a_paintin_%282995566101%29.jpg) | cogdogblog | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 46 [只见尾巴](https://commons.wikimedia.org/wiki/File:Siberian_cat_tail.JPG) | Roswitha Budde, Cattery vom Hohen Timp | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| 47 [半张猫脸](https://commons.wikimedia.org/wiki/File:Gambar_kucing_separuh_muka_bj.jpg) | 霖 | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) |
| 54 [挂钩鱼反光](https://commons.wikimedia.org/wiki/File:Fish_on_hook.jpg) | U.S. Fish and Wildlife Service | 公共领域 |
| 55 [只见背鳍](https://commons.wikimedia.org/wiki/File:MolaMolaDorsalFin.jpg) | Mike Johnson | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |

## Gemini 3.6 Flash 输出上限复测

本机打开 `private/field-trial/flash-limit.html`，按上限对照 51 号的两次 Flash 返回。只计本轮新增的一次识别，不替换原失败记录。见[复测结果](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#flash-limit)。

识别新计划默认 Flash-Lite 2,048、Flash 4,096 token，计划摘要绑定各自上限。历史 `--plan` 示例用于检查当前配置。要复核旧计划摘要，将最后一个参数改为 `--baseline-plan`，此模式只允许离线检查。专用 `--flash-retest` 仅用于 51 号 V4 无地区条件，须核对原始截断记录，并使用独立调用标记。该次授权已用完。以下命令均离线。

```sh
node poc/ai-cards/identify.mjs --sample 51 --v4 --none --baseline-plan
node poc/ai-cards/identify.mjs --sample 51 --v4 --none --plan
node poc/ai-cards/identify.mjs --sample 51 --v4 --none --flash-retest --plan
node poc/ai-cards/recognition-plan.test.mjs
node poc/ai-cards/review.mjs --flash-limit
```

## 全身补画与自然游姿 · 07 版

本机打开 `private/field-trial/reconstruction.html`，或查看同目录下的 `reconstruction.png` 等宽对照。11 号 A 固定为旧版，B 为全身补画。用户已认可树麻雀 B 版和 53 号虹鳟的恢复游姿插画。51 号保留识别失败与误判，没有插画。顶部费用只计本轮新增的四次识别与两次绘图，旧图和旧识别不重复计入。导出无图报告的 `reused` 表示本轮复用。详见[实测与局限](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#reconstruction-results)。

以下命令均离线。新评审页读取原始返回和完整的失败用量记录，核对输入、提示词及输出摘要，不改写上一轮 `poses.html`。

```sh
node poc/ai-cards/draw.mjs --sample 11 --reconstruct --plan
node poc/ai-cards/identify.mjs --sample 51 --v4 --none --baseline-plan
node poc/ai-cards/identify.mjs --sample 53 --v4 --none --baseline-plan
node poc/ai-cards/draw.mjs --sample 53 --reconstruct --plan
node poc/ai-cards/review.mjs --reconstruct
```

- 11 号沿用 [Eurasian tree sparrow](https://commons.wikimedia.org/wiki/File:Eurasian_tree_sparrow.jpg) · lonelyshrimp · CC0 1.0。
- 51 号 [Tilapia mariae Australia](https://commons.wikimedia.org/wiki/File:Tilapia_mariae_Australia.jpg) · Andrew Miller · [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/)，本机副本移除元数据。钩和手均可见。
- 53 号 [Trout caught](https://commons.wikimedia.org/wiki/File:Trout_caught.jpg) · Language081128 · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)，本机副本缩至长边 1600 像素并移除元数据。口旁有线，钩尖不清楚。

## 姿态与遮挡 · 07 版

**评审已选 07 犬 A**（`07/v07-nb3-1k-adjust.jpg`）。保留趴姿和低视角，允许补画自然尾巴。依据[评审后的构图规则](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#reconstruction)，完整身体优先，补画部分仅供插画使用。识别仍只依据可见特征。

新构图用独立的 `reconstruction.json` 和 `v07-nb3-1k-reconstruct` 输出前缀，避免把旧版“身体保持隐藏”的要求带进补全提示。局部遮挡用 `treatment: partial`，标注保留的动作和自然支撑面。挂钩鱼用 `treatment: hooked-fish` 和 `setting: swimming`，只带入经核对的物种结构与可见特征，单独指定游姿和去除项。未核实到种或未匹配开放目录仍不绘图。旧样本的默认计划保留作复核。以下命令只做离线检查。

```sh
node poc/ai-cards/draw.mjs --sample 07 --reconstruct --plan
node poc/ai-cards/draw.mjs --sample 11 --reconstruct --plan
```

本机打开 `private/field-trial/poses.html`。[本轮记录](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#poses)区分付费绘图、复用识别与新识别。07 趴卧犬可先盲评再揭晓视角，字母按输出摘要排序。11 树麻雀仅核对一张插画。03、14 只有无地区识别结果。页面内嵌样本，仅限本机核对。导出的无图报告含视角信息。

以下命令均离线。原视角与调整组独立校验计划和防重标记，换视角只为已核准的 07 号开放。绘图只使用本次单图与核对过的文字，保留原始识别记录。

```sh
node poc/ai-cards/field-guide.test.mjs
node poc/ai-cards/draw.mjs --sample 07 --plan
node poc/ai-cards/draw.mjs --sample 07 --adjust --plan
node poc/ai-cards/draw.mjs --sample 11 --plan
node poc/ai-cards/identify.mjs --sample 03 --v4 --none --plan
node poc/ai-cards/identify.mjs --sample 14 --v4 --none --plan
node poc/ai-cards/review.mjs --poses
```

新增公开样本的来源和许可见 [03 背向白猫](https://commons.wikimedia.org/wiki/File:Back_view_of_a_white_cat.jpg)（Gayeong2133，CC0 1.0）和 [14 挂钩蓝鳃太阳鱼](https://commons.wikimedia.org/wiki/File:Bluegill_fish_caught_on_a_hook_using_an_earthworm_lepomis_macrochirus.jpg)（Hester Eugene，U.S. Fish and Wildlife Service，公共领域）。14 号可见体侧，俯拍鱼背另取样。

## 07 版个体插画 · Nano Banana 3 · 1K

[评审已选定](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#guide-choice) `gemini-nano-banana-3`、1K、正方形。执行 `node poc/ai-cards/draw.mjs --sample 21 --plan` 默认只检查一条 `v07-nb3-1k` 请求。已完成的同图同提示词 1K 结果沿用原记录。历史三组用 `--compare-plan` 离线复核，旧三组计划摘要不能用于新的单图调用。

### 雪鹭和苍鹭盲评

在本机打开 `private/field-trial/review-07.html`。先对照原照看姿态，切到「图鉴缩略图」检查 104 像素下的轮廓，再点图看细节。每只鸟的三张图按各自输出文件的 SHA-256 排序，同一批图片刷新后字母不变。两只鸟的同一字母可以对应不同配置。分数和备注只在当前页面内保留，刷新或关闭前请导出无图报告。导出内容含字母和型号，盲评结束后再看。

「回看识别」与复测页的 V4 结果共用目录名称、双语特征和讲解。画面主体、依据、姿态等观察字段只有一份原文。生成页面时可以在本机 `private/field-trial/review-translations.json` 中按完整原文匹配译文，页面明确标注「本地译文」。无对应译文时提示缺译。展开「查看模型原文」可检查原始语言和构图代码。译文仅供评审，不参与识别校验、绘图或评分。

以下命令均离线。前两条核对各自的单图输入及三组请求，最后一条读取本机结果，核对提示词和图片摘要后生成评审页。回看识别复用 V4 无地区结果，顶部金额只统计本轮绘图。详见[实验记录](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#guide-birds)。

```sh
node poc/ai-cards/draw.mjs --sample 21 --compare-plan
node poc/ai-cards/draw.mjs --sample 24 --compare-plan
node poc/ai-cards/review.mjs
```

## 鉴别依据与双语讲解 · V4

本机打开 `private/field-trial/retest.html`。按照片与地区条件选择 8 组对照，切换模型和语言。左侧是旧版同条件回答，右侧由当前校验规则离线重放，展开可核对 V4 模型原文。费用只统计新增的 16 次。[实验记录](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#retest)分开列出模型原始表现与事后复核。报告内嵌照片，只在本机查看。

```sh
node poc/ai-cards/recognition-prompt.test.mjs
node poc/ai-cards/recognition-review.test.mjs
node poc/ai-cards/review-language.test.mjs
node poc/ai-cards/identify.mjs --sample 22 --v4 --none --plan
node poc/ai-cards/identify.mjs --sample 22 --v4 --matched --plan
node poc/ai-cards/review.mjs --retest
```

以上命令均离线。V4 的 `--none` 不读地区记录，`--matched` 从已核对的公开样本取得来源国家。省略条件时沿用 V2 的可选地区校验。V4 不接受错配或模拟地区参数。每次单图识别，结果保留原始字段和当时的本机校验结果。重放只读原始字段，不覆盖原记录。

实验目录仅供 Node.js 工具测试。真实服务应从已发布目录读取名称、核准别名和开放状态。复测样本进入 07 版绘图实验前，脚本重新检查两款无地区结果、照片摘要和人工核准的物种，不使用历史误判结果。双模型一致是本地对照实验的要求，线上仍按一次识别设计。

## 相似种与拍摄国家 · V3

打开本机 `private/field-trial/lookalikes.html`，选一张照片并在两款模型间切换。A 不提供国家，B 提供来源所载国家，C 与配对照片交换国家。三组使用相同的识别规则、单帧和输出字段。页面分别标明来源学名是否相符、未判到种和技术失败。作者姓名、文件名、事前答案和来源链接均不参与识别。结果与局限见[相似种对照记录](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#lookalikes)。

以下为离线检查。三个分组参数仅对 21–24 号有效，与 V2 及私有位置记录隔离。实验输入为去元数据 JPEG，最长边不超过 1600 像素。每个组按独立计划摘要与请求标记防重。收到用量但未取得有效结构化结果也计入成本，保留失败标记，不自动重试。

```sh
node poc/ai-cards/recognition-prompt.test.mjs
node poc/ai-cards/identify.mjs --sample 21 --none --plan
node poc/ai-cards/identify.mjs --sample 21 --matched --plan
node poc/ai-cards/identify.mjs --sample 21 --swapped --plan
node poc/ai-cards/review.mjs --lookalikes
```

四个来源页均标注 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。地点与物种按拍摄者记录核对。它们是公开实拍，不能替代玩家手机样本。

| 编号 | 来源与拍摄者 | B 组 | C 组 |
| --- | --- | --- | --- |
| 21 | [雪鹭](https://commons.wikimedia.org/wiki/File:Snowy_Egret_Egretta_thula.jpg) · Kaldari | 美国 | 法国 |
| 22 | [小白鹭](https://commons.wikimedia.org/wiki/File:Little_egret_%28Egretta_garzetta%29.jpg) · Hobbyfotowiki | 法国 | 美国 |
| 23 | [大蓝鹭](https://commons.wikimedia.org/wiki/File:Great_Blue_Heron_%28Ardea_herodias%29_in_Lost_Lagoon%2C_Stanley_Park%2C_Vancouver%2C_BC.jpg) · Ccyyrree | 加拿大 | 芬兰 |
| 24 | [苍鹭](https://commons.wikimedia.org/wiki/File:Ardea_cinerea_Hupisaaret_Oulu_20260904_01.jpg) · Estormiz | 芬兰 | 加拿大 |

## 可选地区识别 · V2

[实验结论](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#region-trial)对应本机 `private/field-trial/region.html`。选择一张照片，切换两款识别模型，左边为纯图片，右边为同帧加模拟地区。地区为实验假设。报告内嵌图片，仅限本机评审。

默认模式仅在同编号私有目录存在有效的 `region.json` 时追加地区。该记录由可信预处理环节准备，需包含与输入一致的 `photoSha256`、`source` 为 `capture`、`permittedForRecognition` 为布尔真和受控 `regionCode`。本机示例表只覆盖 CN、CN-GD、US、US-FL 和 SG，不做坐标反查。无记录、损坏、来源不符或代码不支持时与纯图片基线相同。禁止把地址、经纬度或任意文本拼入提示词。

以下命令均离线。对照模式忽略真实地区记录。`--control` 强制无地区，`--simulate` 仅限 11、52、28，固定模拟美国佛罗里达州。`--legacy` 仅供离线检查首轮指令。各组分开留存，自动模式无地区时复用纯图片组的防重标记。真实地区组不进入模拟对照页。

```sh
node --test poc/ai-cards/recognition-prompt.test.mjs
node poc/ai-cards/identify.mjs --sample 11 --control --plan
node poc/ai-cards/identify.mjs --sample 11 --simulate --plan
node poc/ai-cards/review.mjs --region
```

## 02 号灰猫 · 选定 07 版半写实像素图鉴插画

本机打开[画风对照页](backgrounds.html)，默认并排显示同源样图和 05、06、07。可选择两张放大对照、切换 104 像素缩略图、回看实拍和历史版本。页面依赖本机私有目录，不公开分发。参考截图只在本地展示。

执行 `node poc/ai-cards/draw.mjs --field-guide --plan` 离线检查[新版提示词](field-guide.mjs)与输入序列化。三版仅提交同一张实拍和文字，结果保存在 `private/field-trial/02/guide-05.jpg` 至 `guide-07.jpg`，用量与观察见[实验记录](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#field-guide)。原 D 版和 01–04 保留作对照。

执行 `node poc/ai-cards/draw.mjs --sample 02 --plan` 可离线检查通用 07 版 1K 提示词和单图输入。通用提示保留 07 的精细像素与渐变背景，按实拍决定比例和受光。私有标注中的 `setting` 区分地面、栖停抓握、涉水、游动与飞行，后两种还需实测。绘图前需核实物种开放状态并在本地实验标注中记录 `catalogApproved`，另行核对外发与费用。结果以 `v07-` 开头，和选画风的单张灰猫样图分开。

执行 `node poc/ai-cards/review.mjs --recognition` 生成本机 `private/field-trial/recognition.html`。仅看识别时，揭晓型号前后左右次序保持一致。无参数生成 07 版横评页 `review-07.html`，只有 `--legacy` 会重建旧版 `review.html`。

### 此前的背景对照

04 是用 02 的灰猫和 03 的浅色背景编辑生成的画风样图，保存为 `private/field-trial/02/bg-combined.png`。图像编辑可能改变局部细节。未重传实拍，04 不计入 Gemini 的模型对照或费用。

03 单独使用 `node poc/ai-cards/draw.mjs --quiet-background --plan` 做离线检查。它沿用主体提示词，把花纹与深色格线简化为浅色靠垫和柔和的像素阴影。输出为 `private/field-trial/02/bg-quiet.jpg`，02 保持原文件。

执行 `node poc/ai-cards/draw.mjs --backgrounds --plan` 离线检查本组。脚本校验旧 D 版提示词摘要，提取相同的动物绘制要求，分别使用原版柔和绘画背景和简化像素背景。仅发送 02 号去元数据照片和文字。两次输出保存为 `private/field-trial/02/bg-d.jpg` 和 `bg-pixel.jpg`。这两版仅作历史对照。

## 2026-12-15 · Gemini 实拍试跑

[两轮实验决定、样本编号和首张结果](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md)记录本轮试跑。新版工具独立于下方旧版 Codex CLI。浏览器直接打开本地 `poc/ai-cards/private/field-trial/review.html` 即可对照，文件内嵌私有实拍及候选图片，切勿转发。02 号三组插画默认随机排列并隐藏型号。点图放大，点「图鉴缩略图」检查 104 像素显示。揭晓时保留顺序和评分，重新打开会打乱。导出会揭示模型，含文字与备注。关闭前保存。

首次三组对照仅发送 02 号去元数据照片及相同文字。三张原始输出和用量记录在 `private/field-trial/02/`。执行 `node poc/ai-cards/draw.mjs --legacy --plan` 离线检查输入与序列化。脚本只使用本轮单张实拍和私有 `illustration.json` 的指定描述字段，同时检查两次识别结论和照片摘要。联网执行需要核对授权和预算，校验计划摘要。三个组均已完成，不重复发送。已有调用标记但缺失结果的组须先核对原请求。

从仓库根目录执行 `node poc/ai-cards/review.mjs` 可用当前私有样本重新生成报告，只读各样本的输入、标注、结果和候选照片。模板 `trial.html` 不含照片。文件只在本机生成，同种个体匹配和分享卡预览仍待新版绘图样本到位后联验。

### 识别工具

当前脚本每次只处理一个编号下的 `input.jpg`，V2 默认 02，另可显式指定 07、11、52、28 或 32。样本 07 是家犬，与画风 07 分开编号。传入前需人工核验授权、画面、方向及元数据。私有目录不入库，实验依赖单独安装，不改应用工作区。

```sh
npm install --prefix poc/ai-cards/private/sdk --no-audit --no-fund --save-exact --ignore-scripts ai@7.1.7 @ai-sdk/google@4.0.141 zod@4.6.7 undici@7.30.5
node poc/ai-cards/identify.mjs --sample 07 --plan
```

默认只在离线模式检查 SDK 序列化。离线核对样本与事前标注的摘要，联网模式需在模式参数后提供已核准的计划摘要，绑定样本、照片、实验组、模型、完整指令和输出上限。只有 `--check` 查型号或 `--send` 执行识别时才读 `private/.env`。两者都强制走本地代理，禁重定向。真实发送需要独立核准单次范围、报价和预算。首轮至 V4 的授权均已执行完毕，保留调用标记以防重发。此工具没有批量发送或自动预算结算功能。

### 首批另外五张公开样本

来源页均标注 CC0 1.0。原文件只供本机选片。送测副本已核对方向和画面，去除 EXIF、ICC 等附加数据，长边最多 1600 像素。每份事前标注按摘要绑定副本。五张均已获准经本地代理各做两款模型识别一次，十次全部完成，未绘图。结果见[首批六张双模型对照](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#pilot-results)。本轮授权已用完。来源描述不能替代仅凭单帧的可辨性判断。

| 编号 | 来源与拍摄者 | 核对重点 |
| --- | --- | --- |
| 07 | [Dog Lying down](https://commons.wikimedia.org/wiki/File:Dog_Lying_down.jpg) · Akashpandey91 | 家犬俯卧，门框与背景 |
| 11 | [Eurasian tree sparrow](https://commons.wikimedia.org/wiki/File:Eurasian_tree_sparrow.jpg) · lonelyshrimp | 只见树洞口的头胸，证据不足允许放弃 |
| 52 | [Common carp from a lake](https://commons.wikimedia.org/wiki/File:Common_carp_from_a_lake.jpg) · Stex-1999 | 手持与包装遮挡，另需寻找挂钩俯拍案例 |
| 28 | [A Lawn grass](https://commons.wikimedia.org/wiki/File:A_Lawn_grass.jpg) · Salma kyari | 空景误判 |
| 32 | [Fat teddy bear](https://commons.wikimedia.org/wiki/File:Fat_teddy_bear.jpg) · Csillagbence | 排除玩偶 |

## 早期 Codex CLI 记录

**2026-12-12 · 首轮两张家猫实拍生成 A/B 四张对照图，第二轮 D 版两张，共六张。** 这次用本机 Codex CLI 做探索，未调用 Gemini。1.0 选型见[实验结论](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-photo-experiment.md#closeout)和[成本测算](https://github.com/lovelybowen/DarwinDex/blob/1ef7ec839f53fd137e4e3f58d7dfe7d16e42d48d/docs/engineering/ai-cost-review.md)。本工具独立于正式 H5，不接触玩家数据库。

## 第二轮 · D 方案

**当时的评审结论**　D 版曾是插画美术基准，现已由 07 版取代。跨物种测试继续核对个体特征、主体轮廓、背景层次和手机尺寸下的可辨识度。卡面信息布局已通过[电子图鉴原型评审](../card-detail/README.md)。

把动物画成清晰的像素精灵，保留原照环境的色彩与光线，背景柔和虚化。每只猫只生成一幅完整插画，保留输出分辨率，避免对背景再次套用像素网格。前端沿用原有卡面排版。当前参考为 Sam 提供的截图中顶部插画区域，仅用于本地风格试验。仓库不附参考素材。

| 样本 | Codex CLI 耗时 | 目视结果 |
| --- | ---: | --- |
| 01 灰棕虎斑 | 82.4 秒 | 额纹、眯眼、朝右伸展的前爪仍清楚。原照画面外的躯干由模型补全，细须简化 |
| 02 橘白猫 | 72.8 秒 | 保留了耳朵朝向差异、白鼻梁、鼻侧橘斑、白胸和白袜。落叶虚化，眼睛更大 |

本机私有目录 `private/cats-d/` 的 `compare.html` 默认展示 D 版，可切换旧版 B、实拍对照、纯插画和双语样卡。`lab.html` 支持在 A/B 和 B/D 之间切换，D 保持原图。两图均为 1254 × 1254。旧版 B 对照使用 192 像素，画风、提示词、参考图和后处理均发生变化，本次只比较最终效果。真人盲测与其他物种验证尚未完成。

复现实验时，准备有使用权且去除 EXIF/XMP 的 JPEG 画风参考图，存放在私有目录。以下命令只列出计划，联网执行须显式追加 `--send`。D 会发送选中的照片和该参考图，模型不读取人工备注。即使实验包中只有 D，也可导入并评审。

```sh
DD_STYLE_D=private/style.jpg node run.mjs private/darwindex-p1.json D 01
```

## 开始

1. 双击 [index.html](index.html)，无需安装、启动服务器或填写密钥。先准备两张花纹不同的家猫照片即可试用。左侧选样本，点击或拖入图片，按实际内容填写预期类别、学名及关键特征。只使用可授权处理的图片，避免人物、地址、证件和其他私人信息。
2. 右边四幅画来自[已评审原型 b3060a0](https://github.com/lovelybowen/DarwinDex/blob/b3060a0c4e344bc4bb1211eb052451f4523502ce/prototype/index.html)。它们用于查看风格，不计入结果。CLI 的 B 组统一使用第一幅橘猫作参考，切换预览不改变它，便于观察颜色、轮廓和条纹是否被误复制。
3. 点击「保存实验包」，把下载的文件放入本目录的 `private/`。这一步只保存本地 JSON，关闭网页会清除未保存状态。文件含可还原的照片，未加密，不要提交到 Git 或公开传递。也可直接把原照交给本次会话处理，按编号注明对应样本即可。
4. 可以直接在「插画对照」手动导入 A/B 图片并切换网格。需要本机 CLI 识别或生图时再用下方命令。结果包用「载入实验」打开，核对后重新保存。继续操作用最新文件。
5. 点击「结果汇总」可导出无图报告，其中含人工备注、判断与模型返回的描述，分享前仍需检查。两张以上照片各有插画时可随机盲测，所有已有版本都会加入。匹配记录在报告中的每张插画下，match 是所选照片编号，和当前样本编号一致表示答对。

### 样本清单

| 编号 | Sam 准备的照片 | 核对重点 |
| --- | --- | --- |
| 01、02 | 两只毛色或花纹不同的家猫 | 同一物种、两只个体，先记录区别，再盲测 |
| 03、04 | 金毛、柯基各一张 | 归为家犬，保留体型、耳朵和毛色差异 |
| 05 | 水中动物，建议可核实种类的鱼 | 保留水色、光线和鱼体花纹 |
| 06、07 | 同框主次明确一张、难以区分主体一张 | 前者识别主要个体，后者应未确认 |
| 08、09 | 已确认属于不同物种的相似动物 | 检查误认，避免凭猜测贴标签 |
| 10、11 | 模糊动物照、非动物照各一张 | 应未确认 |
| 12 | 一张可确定物种的目录外动物照 | 应能说明学名。目录归属在本实验由人判定 |

接受 JPEG、PNG、WebP，每张不超过 25 MB。若设备只提供 HEIC，请先转成 JPEG。网页通过画布重新编码照片，保留方向校正后的画面，长边最多 2048 像素，JPEG 质量 0.85。此实验不读取或保存 GPS，也不请求定位。图片内容本身仍可能透露地点。

## 本机 CLI 运行方式

**离线与联网分开。** 网页没有联网功能。命令默认只列出待处理编号。加 `--send` 才会用本机已登录的 Codex 将选定的处理后图片及固定提示词发送给模型，消耗对应账户用量。B 组还附原型橘猫图。不会把实验包、预期学名、人工备注或其他照片作为提示发送。命令在临时目录逐张执行，不给模型使用 shell。不要把本机启动理解成离线推理。

在本目录使用 Node.js 22 和 Codex CLI。只处理自己生成的可信实验包。以下命令假设文件名为 `private/darwindex-p1.json`。

```sh
# 离线核对。只预览，不发送。
node run.mjs private/darwindex-p1.json id all
node run.mjs private/darwindex-p1.json AB all

# 联网。仅识别 01，原包保持不变。
node run.mjs private/darwindex-p1.json id 01 --send

# 确认识别结果和样本适合后，使用上一步结果包为 01 生成两组插画。
node run.mjs private/darwindex-p1.json.result.json AB 01 --send
```

- `id` 开放识别，输出状态、学名、辨识依据和疑点。首轮只做一次 Codex 判断，疑难时记录人工复核。未实现正式目录映射、自动二次识别或发卡。
- `A` 仅实拍图加统一提示词，`B` 额外传画风参考，`AB` 顺序执行两组。生图实验独立于识别，仅支持 01～05。编号换为 `all` 可处理已有照片中缺结果的项目。完整实验最多安排 12 次识别、10 次生图，与原 Gemini 双模型计划分开记录。
- 通过 [Codex 非交互模式](https://developers.openai.com/codex/noninteractive/)调用，`--ephemeral` 避免持久化本次 CLI 会话文件。原始生图文件仍可能位于本机 Codex 生成目录。CLI 版本和账户能力会影响能否返回本次生成的 PNG 路径，未取得路径时可手动导入。模型名取自 CLI 会话头，不能据此断言底层生图模型型号。
- 每步完成就写入同目录的 `输入文件名.result.json`，不覆盖已有包。异常时停止，不自动重试。先核对是否已经生成，再以最新包继续。输出的秒数含 CLI 启动和网络耗时。模型确认结果、实际费用和识别准确率均需另核。
- 网页输出原尺寸及 128、192、256 宽的 PNG，保持原比例。缩放不重复调用模型。盲测使用导入的原始插画，各档网格需在对照页单独评价。切换样本前可保存，替换照片会清除对应结果。实验包不具备正式应用的权限、备份和删除机制。

## 实验记录

| 检查项 | 当前证据与限制 |
| --- | --- |
| 本机环境 | Node.js 22.22.0，codex-cli 0.177.3，以 ChatGPT 登录。CLI 读图与结构化输出已通过一张原型插画检查 |
| 输入与结果 | 自由描述判断为橘色虎斑猫像素画。按实拍识别规则重测，返回未确认，学名为空，依据包含尖耳、橘白毛色和条纹尾巴。CLI 总耗时约 15.2 秒。该图仅作通路检查，不纳入实拍统计 |
| 离线页面 | Chromium 在桌面、390 和 320 像素宽度检查，导入、保存、回读 CLI 结果、手工导入插画、三档 PNG 宽度、随机盲测及无图报告通过。页面检查中 HTTP 请求数为 0 |
| 批处理 | 模拟 CLI 验证 12 项识别、10 项插画调度、B 组独有参考图、已完成跳过、禁止覆盖及标注隔离。没有实际生成 10 张图 |
| 实拍进度 | 原定 A/B 对照进度为 2/12 实拍照片、4/10 真实插画，另有 D 版 2 张。已验证 CLI 生图落盘、三档像素网格和中英文测试卡面导出。仍待独立盲测、手机真机、其他物种与异常输入验证。旧版 Gemini 报价不能作为本次 Codex 实验费用 |

### 首轮家猫实拍 · 2026-12-12

两张去除 EXIF 的照片分别进行开放识别。每张再独立调用两次生成工具。A 使用照片和固定提示，B 另加同一张原型橘猫图及风格说明。已核对同一编号三次调用的照片摘要相同，两个 B 组的参考图摘要相同。CLI 会话报告 gpt-6.3-astra，未核实底层图片生成模型。耗时包含 CLI 启动和网络等待。

| 样本 | 结果 | 识别 | A | B |
| --- | --- | ---: | ---: | ---: |
| 01 灰棕虎斑 | Felis catus | 15.9 秒 | 61.8 秒 | 63.3 秒 |
| 02 橘白猫 | Felis catus | 20.8 秒 | 72.8 秒 | 70.1 秒 |

两组均保留了不同姿势和主要毛色。01 的 B 图保留眯眼、额纹和伸爪，背景比实拍暖；A 图浅背景有细网格。02 的 A 图鼻侧橘斑更清楚，B 图线条更粗、背景更简化。B 未明显带入参考图的草地和蓝天，但两组都比原型精细，不能据此认定已还原原型画风。每种条件各一张，无法排除随机差异。

四张实际 PNG 均为 1254 × 1254，提示词要求的 1024 未严格兑现。由同一张图分别缩放，128 档的眼线与胡须较易合并，256 档细节较多，建议先用 192 档对照。中英文导出各四张，1152 × 1680，署名和日期为实验排版值。离线浏览器已验证 320 和 390 像素宽的布局及随机盲测入口。尚无真人盲测成绩。

本机私有目录 `private/cats/` 中的 `compare.html` 可直接切换照片、网格及双语卡面；`lab.html` 已预载结果，可从「结果汇总」进入随机盲测。两份页面都包含实拍照片，不要公开分享。样本与实验包均留在 Git 忽略目录。
