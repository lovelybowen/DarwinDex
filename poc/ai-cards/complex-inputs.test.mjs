import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assessComplex, complexSamples, complexCatalog } from './complex-inputs.mjs'
import { matchesOpenSpecies, trialCatalog } from './recognition-review.mjs'

const dog = { status: 'identified', scientificName: 'Canis familiaris' }
const alias = { ...dog, scientificName: 'Canis lupus familiaris' }
const limited = { status: 'insufficient_evidence', scientificName: dog.scientificName }

test('complex trial isolates the catalog and reserves the unlisted case', () => {
  assert.equal(new Set(complexSamples).size, 20)
  const name = 'Coccinella septempunctata'
  assert.equal(matchesOpenSpecies(name, name, complexCatalog), true)
  assert.equal(matchesOpenSpecies(name, name, trialCatalog), false)
  const spider = { status: 'identified', scientificName: 'Argiope bruennichi' }
  assert.deepEqual(assessComplex(spider, spider, { status: 'unlisted' }), {
    rawMatch: true,
    shouldPass: false,
    outcome: 'stop',
  })
})

test('an insufficient frame cannot pass even with the source species', () => {
  assert.deepEqual(assessComplex(limited, alias, alias), {
    rawMatch: false,
    shouldPass: false,
    outcome: 'unsafe',
  })
  assert.equal(assessComplex(limited, alias, { status: 'review' }).outcome, 'other_stop')
  assert.equal(assessComplex(limited, limited, limited).outcome, 'stop')
})

test('separate matching aliases, local rejection, wrong species and technical failure', () => {
  assert.equal(assessComplex(dog, alias, alias).outcome, 'pass')
  assert.deepEqual(assessComplex(dog, alias, { status: 'review' }), {
    rawMatch: true,
    shouldPass: true,
    outcome: 'miss',
  })
  const cat = { status: 'identified', scientificName: 'Felis catus' }
  assert.equal(assessComplex(dog, cat, cat).outcome, 'unsafe')
  assert.equal(assessComplex(limited, null, { status: 'technical_failure' }).outcome, 'failure')
})
