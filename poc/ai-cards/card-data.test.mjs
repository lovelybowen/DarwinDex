import assert from 'node:assert/strict'
import { test } from 'node:test'
import { input09, verifyCardTrial } from './card-data.mjs'
import { sha } from './individual-trial.mjs'
import { evidencePrompt } from './recognition-prompt.mjs'
import { reviewRecognition } from './recognition-review.mjs'
import { recognitionPlan, lite } from './recognition-plan.mjs'

const species = 'Passer montanus'
const { prompt } = evidencePrompt(input09)
const result = {
  status: 'identified',
  scientificName: species,
  visibility: 'clear',
  composition: 'preserve',
  evidence: '白颊黑斑',
  alternative: 'Passer domesticus',
  distinction: '白色颊部有黑色斑块',
  featuresZh: '栗色头顶',
  featuresEn: 'chestnut crown',
  guideZh: '它的头顶呈栗色。',
  guideEn: 'It has a chestnut crown.',
}
const record = {
  sha256: input09,
  series: 'card-v4-none',
  model: lite,
  maxOutputTokens: 2048,
  http: 200,
  apiId: 'dummy',
  finishReason: 'STOP',
  promptSha256: sha(prompt),
}
function check(overrides = {}, fields = {}) {
  const response = { ...result, ...fields }
  verifyCardTrial(
    { ...record, result: response, decision: reviewRecognition(response), ...overrides },
    input09,
    species,
  )
}
test('continuous drawing requires a verified fresh Lite series and bilingual accepted result', () => {
  check()
  for (const overrides of [
    { model: 'other' },
    { sha256: 'other' },
    { series: 'v4-none' },
    { apiId: '' },
    { finishReason: 'MAX_TOKENS' },
    { decision: {} },
  ])
    assert.throws(() => check(overrides))
  for (const fields of [
    { scientificName: 'Felis catus' },
    { guideZh: 'It flies.' },
    { alternative: '' },
    { status: 'insufficient_evidence' },
    { featuresEn: '中文' },
  ])
    assert.throws(() => check({}, fields))
})
test('continuous series is scoped to the approved sample and distinct from previous calls', () => {
  const base = { sample: '09', series: 'v4-none', photoHash: input09, prompt, fields: ['status'] }
  const trial = recognitionPlan({ ...base, cardTrial: true })
  assert.deepEqual(trial.models, [lite])
  assert.equal(trial.series, 'card-v4-none')
  assert.notEqual(trial.plan, recognitionPlan(base).plan)
  for (const change of [{ sample: '05' }, { sample: '03' }, { series: 'v4-region' }, { baseline: true }])
    assert.throws(() => recognitionPlan({ ...base, ...change, cardTrial: true }))
})
