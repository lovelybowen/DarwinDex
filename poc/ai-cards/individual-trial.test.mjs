import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lite, individualInputs, recognitionPlan } from './recognition-plan.mjs'
import { evidencePrompt } from './recognition-prompt.mjs'
import { reviewRecognition } from './recognition-review.mjs'
import { sha, verifyIndividual } from './individual-trial.mjs'

const hash = sha('test')
const { prompt } = evidencePrompt(hash)
test('new individual inputs plan one Lite call with no regional or historical mode', () => {
  assert.deepEqual(individualInputs, ['05', '06', '09'])
  for (const sample of individualInputs) {
    const base = { sample, photoHash: hash, prompt, series: 'v4-none', fields: ['status'] }
    const plan = recognitionPlan(base)
    assert.deepEqual(plan.models, [lite])
    assert.deepEqual([...plan.outputLimits], [[lite, 2048]])
    for (const change of [
      { baseline: true },
      { previous: {} },
      { series: 'v4-region' },
      { fields: undefined },
    ]) {
      assert.throws(() => recognitionPlan({ ...base, ...change }))
    }
  }
})
const label = { id: '05', sha256: hash, status: 'identified', scientificName: 'Canis familiaris' }
const spec = {
  species: label.scientificName,
  sha256: hash,
  styleSha256: null,
  recognitionId: 'id',
  catalogApproved: true,
  evidenceReviewed: true,
  artOnly: true,
}
const result = {
  status: 'identified',
  scientificName: 'Canis lupus familiaris',
  visibility: 'clear',
  alternative: '无',
  evidence: '黑色短毛',
}
const record = {
  model: lite,
  series: 'v4-none',
  sha256: hash,
  http: 200,
  apiId: 'id',
  promptSha256: sha(prompt),
  finishReason: 'STOP',
  result,
  decision: reviewRecognition(result),
}
test('art-only review preserves rejection and cannot authorize another photo or wrong species', () => {
  verifyIndividual('05', hash, label, spec, record)
  assert.equal(record.decision.status, 'insufficient_evidence')
  for (const change of [
    { evidenceReviewed: false },
    { artOnly: false },
    { recognitionId: 'other' },
    { styleSha256: 'other' },
  ]) {
    assert.throws(() => verifyIndividual('05', hash, label, { ...spec, ...change }, record))
  }
  for (const change of [
    { sha256: 'other' },
    { promptSha256: 'other' },
    { model: 'gemini-3.6-flash' },
    { result: { ...result, scientificName: 'Felis catus' } },
    { result: { ...result, visibility: 'hidden' } },
  ]) {
    assert.throws(() => verifyIndividual('05', hash, label, spec, { ...record, ...change }))
  }
  assert.throws(() => verifyIndividual('06', hash, { ...label, id: '06' }, spec, record))
})
