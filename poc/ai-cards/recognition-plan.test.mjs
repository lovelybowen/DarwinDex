import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { recognitionPlan } from './recognition-plan.mjs'

const params = {
  sample: '51',
  series: 'v4-none',
  photoHash: 'b'.repeat(64),
  prompt: 'original prompt',
  fields: ['subject', 'status'],
}
const lite = 'gemini-3.5-flash-lite'
const flash = 'gemini-3.6-flash'
const digest = (v) => createHash('sha256').update(v).digest('hex')
const previous = {
  plan: digest(
    JSON.stringify([
      '51',
      params.photoHash,
      params.series,
      [lite, flash],
      params.prompt,
      2048,
      params.fields,
    ]),
  ),
  model: flash,
  sha256: params.photoHash,
  promptSha256: digest(params.prompt),
  series: params.series,
  apiId: 'old',
  http: 200,
  finishReason: 'MAX_TOKENS',
  reason: 'AI_NoObjectGeneratedError',
}
test('only Flash gets a larger limit and original plans remain reproducible', () => {
  const baseline = recognitionPlan({ ...params, baseline: true })
  const current = recognitionPlan(params)
  assert.equal(baseline.plan, previous.plan)
  assert.deepEqual([...baseline.outputLimits.values()], [2048, 2048])
  assert.deepEqual(
    [...current.outputLimits],
    [
      [lite, 2048],
      [flash, 4096],
    ],
  )
  assert.notEqual(current.plan, baseline.plan)
})
test('retest binds the prior call, changes the series and excludes Lite', () => {
  const repeat = recognitionPlan({ ...params, previous })
  assert.deepEqual(repeat.models, [flash])
  assert.deepEqual([...repeat.outputLimits], [[flash, 4096]])
  assert.notEqual(repeat.series, params.series)
  assert.notEqual(repeat.plan, recognitionPlan(params).plan)
  assert.notEqual(
    repeat.plan,
    recognitionPlan({ ...params, previous: { ...previous, apiId: 'other' } }).plan,
  )
  for (const change of [
    { model: lite },
    { finishReason: 'STOP' },
    { result: {} },
    { sha256: 'other' },
    { http: 500 },
    { apiId: '' },
    { promptSha256: '' },
  ])
    assert.throws(() => recognitionPlan({ ...params, previous: { ...previous, ...change } }))
  for (const change of [
    { sample: '53' },
    { prompt: 'other' },
    { fields: ['other'] },
    { baseline: true },
    { series: 'v4-region' },
  ])
    assert.throws(() => recognitionPlan({ ...params, previous, ...change }))
})
