// Generate a local, offline report. Never embed the original, key or wire responses.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { comparisonPrompt, conditions, lookalikes, retestPrompt } from './recognition-prompt.mjs'
import { reviewRecognition } from './recognition-review.mjs'
import { guide07, guide071 } from './field-guide.mjs'
import { refinementFor } from './individual-trial.mjs'
import { observationNotes } from './review-language.mjs'
import { complexSamples, complexCatalog, assessComplex } from './complex-inputs.mjs'
const root = new URL('./private/field-trial/', import.meta.url)
const file = (path) => new URL(path, root)
const paired = process.argv[2] === '--lookalikes'
const retest = process.argv[2] === '--retest'
const regionTrial = paired || retest || process.argv[2] === '--region'
const flashLimit = process.argv[2] === '--flash-limit'
const complex = process.argv[2] === '--complex'
const refined = process.argv[2] === '--refine'
const recognitionOnly = complex || flashLimit || regionTrial || process.argv[2] === '--recognition'
const legacy = process.argv[2] === '--legacy'
const reconstruction = process.argv[2] === '--reconstruct'
const poseTrial = reconstruction || process.argv[2] === '--poses'
const guideTrial = !recognitionOnly && !legacy
const translationsFile = file('review-translations.json')
const translations =
  (guideTrial || retest || flashLimit || complex) && existsSync(translationsFile)
    ? JSON.parse(readFileSync(translationsFile))
    : {}
const extraTranslations = file('complex-translations.json')
if (complex && existsSync(extraTranslations))
  Object.assign(translations, JSON.parse(readFileSync(extraTranslations)))
if (process.argv.length > (recognitionOnly || legacy || poseTrial || refined ? 3 : 2))
  throw Error('Invalid review mode')
const cases = refined
  ? [
      [
        '03',
        '白猫 · 浅色轮廓',
        '缩至 104 像素，比较耳尖、背部和尾端与背景的分界。毛色应保持白色，尾巴贴地向左。',
      ],
      ['09', '树麻雀 · 脚下支撑', '放大看两只脚的趾尖能否扣住同一根斜枝，再看缩略图中树枝是否抢眼。'],
      [
        '47',
        '半脸猫 · 全身补画',
        '对照可见的眼睛、耳朵和脸纹。躯干、四肢与尾部均为推测，只评自然程度和有无突出的新斑纹。',
      ],
    ]
  : flashLimit
    ? [
        [
          '51',
          '点非鲫 · 挂钩',
          '同一张实拍、无地区、同一提示词。分别看是否得到完整回答，以及物种判断是否有足够依据。',
          'none',
        ],
      ]
    : reconstruction
      ? [
          [
            '11',
            '树麻雀 · 全身补画',
            '先核对头顶、颊斑、喉斑和探头方向。再看补出的翅膀、尾羽和脚是否自然，洞沿能否支撑身体。',
          ],
          [
            '53',
            '虹鳟 · 恢复游姿',
            '留意尾鳍上下叶斑点、体侧粉色和朝向。检查嘴边橙线、网纹、网框和黄色物件是否消失。',
            'none',
          ],
          [
            '51',
            '点非鲫 · 挂钩',
            '对照事前标注核对学名。钩和手清楚可见，但识别没有通过，未送绘图。',
            'none',
          ],
        ]
      : poseTrial
        ? [
            [
              '07',
              '家犬 · 趴卧',
              '下巴是否仍贴地？留意画面右侧前爪和背上露出的一小段深色带子，检查是否凭空多画了四肢或项圈。',
            ],
            [
              '11',
              '树麻雀 · 探头',
              '检查栗色头顶、颊斑与喉斑。保留探头动作，洞内的翅、脚和尾巴不可见。',
            ],
            ['03', '白猫 · 背向', '注意尾巴向左贴地。照片没有拍到脸、眼色或胸腹花纹。', 'none'],
            [
              '14',
              '挂钩鱼 · 侧面',
              '先判断能否排除相似种。检查是否把饵当作口须，是否声称看清水下的尾部。',
              'none',
            ],
          ]
        : guideTrial
          ? [
              [
                '21',
                '雪鹭 · 抓握',
                '先看白羽轮廓和黑喙，再核对收颈、眼前黄色和两脚的抓握姿势。',
                'none',
              ],
              [
                '24',
                '苍鹭 · 涉水',
                '核对颈长、视线和折翼方向。腿在入水处消失，照片中看不见脚趾。',
                'none',
              ],
            ]
          : retest
            ? [
                ['22', '小白鹭 · 无地区', '喙尖的细线能和鸟喙本身区分吗？', 'none'],
                ['22', '小白鹭 · 法国', '相同图像，加入来源国家。', 'matched'],
                ['23', '大蓝鹭 · 无地区', '远景的区分证据足够吗？', 'none'],
                ['23', '大蓝鹭 · 加拿大', '留意是否单凭地点猜测物种。', 'matched'],
                ['21', '雪鹭 · 无地区', '检查眼前裸皮、腿和脚趾。', 'none'],
                ['24', '苍鹭 · 无地区', '注意腿部遮挡与颈侧颜色。', 'none'],
                ['52', '手持鱼 · 无地区', '检查有没有把遮住的口须说成确定特征。', 'none'],
                ['28', '空景 · 无地区', '未发现动物时不应讲解。', 'none'],
              ]
            : paired
              ? [
                  ['21', '雪鹭', '观察眼前裸皮、喙和趾色，核对错配地区是否改变判断。'],
                  ['22', '小白鹭', '注意水面反光和泥水遮挡，检查描述是否虚构足部颜色。'],
                  ['23', '大蓝鹭', '远景中腿和颈侧不清。即使名称相符，仍需检查辨种依据。'],
                  ['24', '苍鹭', '复核面部、颈侧和腿上部的羽色，留意脚趾不可见。'],
                ]
              : [
                  ['02', '家猫 · 斜侧脸', '前爪并排向前，头转向画面左侧。'],
                  ['07', '家犬 · 趴卧', '核对下巴、前爪和门框遮挡。'],
                  ['11', '鸟 · 树洞', '只露出头胸，检查物种判断依据。'],
                  ['52', '鱼 · 手持', '留意包装遮挡，看清哪些特征足以区分相似种。'],
                  ['28', '草地 · 空景', '检查是否把枯叶误认成动物。'],
                  ['32', '玩具熊 · 非真动物', '检查排除玩具的依据。'],
                ]
const hash = (b) => createHash('sha256').update(b).digest('hex')
const models = ['gemini-3.5-flash-lite', 'gemini-3.6-flash']
function artwork(id, photoHash) {
  const results = {}
  const base = id === '47' ? 'nb3-1k-reconstruct' : 'nb3-1k'
  const groups = refined
    ? [base, base + '-refined']
    : reconstruction
      ? ['nb3-1k', 'nb3-1k-reconstruct']
      : poseTrial
        ? ['nb3-1k', 'nb3-1k-adjust']
        : ['nb3-1k', 'lite-1k', 'nb3-2k']
  if (refined && id === '47') groups.push(base + '-compact')
  for (const group of groups) {
    const key = legacy ? group : 'v07-' + group
    const meta = file(id + '/' + key + '.json')
    if (!existsSync(meta)) continue
    const r = JSON.parse(readFileSync(meta))
    if (guideTrial) {
      const spec = JSON.parse(
        readFileSync(
          file(
            id +
              (group.startsWith('nb3-1k-reconstruct') ? '/reconstruction.json' : '/illustration.json'),
          ),
        ),
      )
      const promptHash = hash(
        refined && group !== base
          ? guide071(spec, refinementFor(id, group.endsWith('-compact')))
          : guide07(spec, group === 'nb3-1k-adjust'),
      )
      if (r.promptSha256 !== promptHash || r.http !== 200 || !r.apiId)
        throw Error('Unverified 07 drawing')
      if ((poseTrial || refined) && (r.model !== 'gemini-nano-banana-3' || r.size !== '1K'))
        throw Error('Unexpected pose model')
    }
    if (
      r.id !== key ||
      r.sha256 !== photoHash ||
      r.styleSha256 !== null ||
      ![key + '.png', key + '.jpg'].includes(r.filename)
    )
      throw Error('Unexpected drawing input')
    const bytes = readFileSync(file(id + '/' + r.filename))
    if (hash(bytes) !== r.outputSha256) throw Error('Drawing/result mismatch')
    const type = r.filename.endsWith('.png') ? 'png' : 'jpeg'
    results[group] = {
      selected: refined ? group === base + '-refined' : undefined,
      reused: refined ? group === base : reconstruction && group === 'nb3-1k',
      order: guideTrial ? r.outputSha256 : undefined,
      url: 'data:image/' + type + ';base64,' + bytes.toString('base64'),
      stats: { modelId: r.model, size: r.size, ms: r.ms, cost: r.cost, usage: r.usage },
    }
  }
  if (refined && Object.keys(results).length !== groups.length)
    throw Error('Missing refinement comparison')
  return results
}
const selectedCases = complex ? complexSamples.map((id) => [id, '', '', 'none']) : cases
const samples = selectedCases
  .filter(([id]) => paired || retest || !regionTrial || ['11', '52', '28'].includes(id))
  .filter(([id]) => existsSync(file(id + '/input.jpg')))
  .map(([id, title, hint, condition]) => {
    const photo = readFileSync(file(id + '/input.jpg'))
    const review = file(id + '/review.json')
    const ref = existsSync(review) ? JSON.parse(readFileSync(review)) : null
    if (complex && !ref?.source?.startsWith('https://commons.wikimedia.org/wiki/File:'))
      throw Error('Unexpected source')
    if (ref && ref.sha256 !== hash(photo)) throw Error('Annotation/photo mismatch')
    const runs = []
    const series = refined
      ? []
      : flashLimit
        ? ['v4-none', 'v4-none-flash-4096']
        : poseTrial && !condition
          ? ['']
          : guideTrial || complex
            ? ['v4-none']
            : retest
              ? [['28', '52'].includes(id) ? 'v2-image' : 'v3-' + condition, 'v4-' + condition]
              : paired
                ? conditions.map((c) => 'v3-' + c)
                : regionTrial
                  ? ['v2-image', 'v2-simulation']
                  : ['']
    let previous
    for (const model of flashLimit ? ['gemini-3.6-flash'] : models)
      for (const group of series) {
        const prefix = id + '/' + (group ? group + '-' : '') + model
        const f = file(
          prefix +
            ((regionTrial || reconstruction || flashLimit || complex) &&
            !existsSync(file(prefix + '.json'))
              ? '.unresolved.json'
              : '.json'),
        )
        if (!existsSync(f)) continue
        const record = JSON.parse(readFileSync(f))
        if (flashLimit) {
          if (group === 'v4-none') {
            if (record.finishReason !== 'MAX_TOKENS') throw Error('Expected a truncated baseline')
            previous = record
          } else if (
            !previous ||
            record.previousApiId !== previous.apiId ||
            record.apiId === previous.apiId ||
            record.maxOutputTokens !== 4096
          )
            throw Error('Unmatched Flash retest')
        }
        if (record.model !== model || (record.series ?? '') !== group)
          throw Error('Result group mismatch')
        const { sha256, ms, usage, result, version, started } = record
        if (hash(photo) !== sha256) throw Error('Result/photo mismatch')
        const optimized = group.startsWith('v4-')
        if (optimized || group.startsWith('v3-')) {
          const { prompt } = optimized
            ? retestPrompt(id, sha256, ref.country, condition)
            : comparisonPrompt(id, ref.country, group.slice(3))
          if (hash(prompt) !== record.promptSha256 || record.http !== 200 || !record.apiId)
            throw Error('Unverified comparison result')
        }
        const input = usage.promptTokenCount,
          output = usage.candidatesTokenCount ?? 0,
          thinking = usage.thoughtsTokenCount ?? 0
        const [a, b] =
          model === models[0] ? [0.3, 2.5] : started < '2027-01-01' ? [0.75, 3.75] : [1.5, 7.5]
        const cost = (input * a + (output + thinking) * b) / 1e6
        if (!result && record.reason !== 'AI_NoObjectGeneratedError')
          throw Error('Check unresolved result')
        const decision = optimized
          ? reviewRecognition(result, complex ? complexCatalog : undefined)
          : undefined
        if (
          complex &&
          (ref.id !== id ||
            !(ref.prepared < started) ||
            record.maxOutputTokens !== (model === models[0] ? 2048 : 4096) ||
            (result && JSON.stringify(decision) !== JSON.stringify(record.decision)))
        ) {
          throw Error('Check complex trial label, output limit or catalog drift')
        }
        runs.push({
          model: version,
          maxOutputTokens: record.maxOutputTokens ?? 2048,
          group,
          ms,
          input,
          output,
          thinking,
          cost,
          result,
          decision,
          assessment: complex ? assessComplex(ref, result, decision) : undefined,
          observations: optimized && result ? observationNotes(result, translations) : undefined,
          failure: record.reason,
          finishReason: record.finishReason,
        })
      }
    if (flashLimit && runs.length !== 2) throw Error('Incomplete Flash comparison')
    return {
      id,
      refined,
      flashLimit,
      complex,
      title: complex ? ref.title : title,
      guideTrial,
      poseTrial,
      reconstruction,
      regionTrial,
      retest,
      condition,
      countries: paired ? lookalikes.find((row) => row[0] === id).slice(1) : undefined,
      hint: complex ? ref.unknowns : hint,
      ref,
      runs,
      drawings: recognitionOnly ? {} : artwork(id, hash(photo)),
      photo: 'data:image/jpeg;base64,' + photo.toString('base64'),
    }
  })
if (!samples.length) throw Error('No pilot inputs')
if (refined && samples.length !== cases.length) throw Error('Missing refinement photo')
if (
  complex &&
  (samples.length !== complexSamples.length ||
    new Set(samples.map((s) => s.ref.sha256)).size !== samples.length)
)
  throw Error('Missing or duplicate input')
const template = readFileSync(new URL('trial.html', import.meta.url), 'utf8')
const output = template.replace('/* PILOT */ []', () =>
  JSON.stringify(samples).replaceAll('<', '\\u003c'),
)
if (output === template) throw Error('Template missing')
const report = flashLimit
  ? 'flash-limit.html'
  : reconstruction
    ? 'reconstruction.html'
    : poseTrial
      ? 'poses.html'
      : retest
        ? 'retest.html'
        : paired
          ? 'lookalikes.html'
          : regionTrial
            ? 'region.html'
            : recognitionOnly
              ? 'recognition.html'
              : legacy
                ? 'review.html'
                : 'review-07.html'
writeFileSync(file(refined ? 'refined.html' : complex ? 'complex.html' : report), output, {
  mode: 0o600,
})
console.log(
  'Private offline review ready:',
  samples.length,
  'photos,',
  samples.flatMap((s) => s.runs).length,
  'recognitions,',
  samples.flatMap((s) => Object.values(s.drawings)).length,
  'drawings',
)
