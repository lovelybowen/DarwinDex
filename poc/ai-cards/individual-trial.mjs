import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { lite, individualInputs } from './recognition-plan.mjs'
import { evidencePrompt } from './recognition-prompt.mjs'
import { matchesOpenSpecies, reviewRecognition } from './recognition-review.mjs'

export const individuals = ['03', '47', ...individualInputs]
const refinements = { '03': { pale: true }, '09': { twig: true }, 47: { faceOnly: true } }
// Only this frame supports these face details. Never use them as species defaults.
const face47 = {
  traits:
    'Use the photograph for the face. Preserve the single visible greenish eye with dark rim, the shape and inner pink of the upright ear, the dark lines around the eye, pale muzzle and white whiskers. Match the expression. Balance the unseen half of the face naturally.',
  exclude:
    'Below the chin, show a small area of understated warm taupe fur, soft and low in contrast. Shape its volume with light and shadow. No fabric, collar, side view, extended legs, exposed tail or accessories.',
}

export function refinementFor(sample, compact = false) {
  assert(Object.hasOwn(refinements, sample) && (!compact || sample === '47'))
  return compact ? { ...refinements[sample], compact: face47 } : refinements[sample]
}
export const sha = (data) => createHash('sha256').update(data).digest('hex')

// Local illustration experiment only. Never change a failed recognition into an accepted scan.
export function verifyIndividual(sample, hash, ref, spec, record) {
  assert(individuals.includes(sample) && ref.id === sample && ref.status === 'identified')
  assert(spec.catalogApproved && spec.evidenceReviewed === true && spec.species === ref.scientificName)
  assert([ref, spec, record].every((row) => row.sha256 === hash))
  assert(spec.treatment === (sample === '47' ? 'partial' : undefined))
  assert(spec.styleSha256 === null && spec.recognitionId === record.apiId && record.apiId)
  assert(
    record.model === lite &&
      record.series === 'v4-none' &&
      record.http === 200 &&
      record.finishReason === 'STOP',
  )
  assert(record.promptSha256 === sha(evidencePrompt(hash).prompt))
  assert(
    record.result.status === 'identified' &&
      matchesOpenSpecies(record.result.scientificName, spec.species),
  )
  const decision = reviewRecognition(record.result)
  assert.deepEqual(decision, record.decision)
  if (sample === '05') {
    assert(
      spec.artOnly === true &&
        decision.reason === 'missing_distinction' &&
        record.result.visibility === 'clear' &&
        record.result.alternative === '无',
    )
  } else {
    assert(!spec.artOnly && decision.display?.scientificName === spec.species)
  }
}
