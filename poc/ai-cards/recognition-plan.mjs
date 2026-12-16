import { createHash } from 'node:crypto'

const flash = 'gemini-3.6-flash'
export const lite = 'gemini-3.5-flash-lite'
export const individualInputs = ['05', '06', '09']
const limits = { [lite]: 2048, [flash]: 4096 }
const hash = (value) => createHash('sha256').update(value).digest('hex')

// Reproduce the original plan byte for byte when checking pre-increase results.
export function recognitionPlan({
  sample,
  photoHash,
  series,
  prompt,
  fields,
  baseline = false,
  previous,
  cardTrial = false,
}) {
  if (cardTrial && sample !== '09') throw Error('Only 09 belongs to the continuous card trial')
  const pair = Object.keys(limits)
  const liteOnly = individualInputs.includes(sample)
  if (liteOnly && (previous !== undefined || baseline || series !== 'v4-none' || !fields))
    throw Error('Individual trial requires a single V4 Lite request without location')
  const original = [sample, photoHash, series, pair, prompt, 2048]
  if (fields) original.push(fields)
  const originalHash = hash(JSON.stringify(original))
  if (previous !== undefined) {
    if (
      baseline ||
      !previous ||
      previous.plan !== originalHash ||
      previous.model !== flash ||
      previous.series !== series ||
      previous.sha256 !== photoHash ||
      previous.promptSha256 !== hash(prompt) ||
      previous.http !== 200 ||
      !previous.apiId ||
      previous.finishReason !== 'MAX_TOKENS' ||
      previous.reason !== 'AI_NoObjectGeneratedError' ||
      previous.result
    )
      throw Error('No matching truncated Flash result')
  }
  const models = liteOnly ? [lite] : previous ? [flash] : pair
  const budgets = models.map((model) => (baseline ? 2048 : limits[model]))
  const outputLimits = new Map(models.map((model, i) => [model, budgets[i]]))
  const group = cardTrial ? 'card-' + series : previous ? series + '-flash-' + limits[flash] : series
  const plan = baseline
    ? originalHash
    : hash(JSON.stringify([sample, photoHash, group, models, prompt, budgets, fields, previous?.apiId]))
  return { series: group, plan, models, outputLimits }
}
