import { test } from 'node:test'
import assert from 'node:assert/strict'
import { controlledIdentification } from '../../../packages/ai/controlled-identification.js'
import { identifyPhoto } from '../../../packages/jobs/identification.js'

test('identification requires one clear subject, evidence, one or two distinct aligned labels and both guides', async () => {
  const photo = Uint8Array.of(1)
  const cat = await controlledIdentification({ photo })
  const label = cat.traits![0]!
  const check = (override: object) => identifyPhoto('task', photo, async () => ({ ...cat, ...override }))
  assert.equal((await check({ traits: [label] })).clear, true)
  assert.equal((await check({})).clear, true)
  for (const traits of [
    [],
    [label, label],
    [label, ...cat.traits!],
    [{ zh: '' }],
    [{ ...label, en: '  ' }],
    [{ ...label, zh: label.en }],
    [{ ...label, en: 'a'.repeat(33) }],
  ]) {
    assert.deepEqual(await check({ traits }), { clear: false })
  }
  for (const bad of [
    { subject: 'multiple' },
    { evidence: [] },
    { evidence: [' '] },
    { guide: { zh: '只有中文' } },
    { clear: false },
    { region: 'unexpected' },
  ]) {
    assert.deepEqual(await check(bad), { clear: false })
  }
})
