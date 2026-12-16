import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { lite } from './recognition-plan.mjs'
import { evidencePrompt } from './recognition-prompt.mjs'
import { reviewRecognition } from './recognition-review.mjs'
import { verifyIndividual, refinementFor, sha } from './individual-trial.mjs'
import { guide071 } from './field-guide.mjs'

export const root = new URL('./private/field-trial/', import.meta.url)
export const lab = new URL('card-lab/', root)
export const input09 = 'c4a34ada193a2d5f8bfa5a240fbee671abc765f5e464d6e48dae4efb0bb36068'
export function verifyCardTrial(record, hash, species) {
  assert(hash === input09 && record.sha256 === hash && species === 'Passer montanus')
  assert(record.series === 'card-v4-none' && record.model === lite && record.maxOutputTokens === 2048)
  assert(
    record.http === 200 &&
      record.apiId &&
      record.finishReason === 'STOP' &&
      record.promptSha256 === sha(evidencePrompt(hash).prompt),
  )
  const decision = reviewRecognition(record.result)
  assert.deepEqual(record.decision, decision)
  assert(
    decision.display?.scientificName === species && decision.reason === 'ok',
    'Species or bilingual checks failed',
  )
}

// Human-reviewed bilingual examples for this replay. Do not split archived V4 strings.
const reviewedTags = {
  '03': [
    ['白色被毛', 'White coat'],
    ['长尾贴地', 'Low, outstretched tail'],
  ],
  '09': [
    ['栗色头顶', 'Chestnut crown'],
    ['双爪握枝', 'Feet gripping a twig'],
  ],
  47: [
    ['绿色眼睛', 'Green eye'],
    ['眼周深纹', 'Dark eye markings'],
  ],
}

export function cardData(id, live = false) {
  assert(['03', '09', '47'].includes(id) && (!live || id === '09'))
  const file = (name) => new URL(id + '/' + name, root)
  const read = (name) => JSON.parse(readFileSync(file(name + '.json')))
  const photo = readFileSync(file('input.jpg')),
    hash = sha(photo)
  const ref = read('review'),
    spec = read(id === '47' ? 'reconstruction' : 'illustration')
  const r = read((live ? 'card-' : '') + 'v4-none-' + lite)
  if (live) verifyCardTrial(r, hash, spec.species)
  else verifyIndividual(id, hash, ref, spec, r)
  const key = live
    ? 'v07-nb3-1k-card'
    : id === '47'
      ? 'v07-nb3-1k-reconstruct-refined'
      : 'v07-nb3-1k-refined'
  const a = read(key)
  assert(
    a.sha256 === hash &&
      a.id === key &&
      a.http === 200 &&
      a.apiId &&
      a.apiId !== r.apiId &&
      a.styleSha256 === null,
  )
  assert(
    a.size === '1K' &&
      a.model === 'gemini-nano-banana-3' &&
      a.promptSha256 === sha(guide071(spec, refinementFor(id))),
  )
  assert([key + '.jpg', key + '.png'].includes(a.filename))
  if (live) assert(a.recognitionId === r.apiId && Date.parse(a.started) >= Date.parse(r.started) + r.ms)
  const bytes = readFileSync(file(a.filename))
  assert(sha(bytes) === a.outputSha256)
  const u = r.usage
  const recognitionCost =
    (u.promptTokenCount * 0.3 + ((u.thoughtsTokenCount ?? 0) + u.candidatesTokenCount) * 2.5) / 1e6
  const timingFile = new URL('timing.json', lab)
  const timing = live && existsSync(timingFile) ? JSON.parse(readFileSync(timingFile)) : null
  if (timing) assert(timing.image === a.outputSha256)
  return {
    id,
    live,
    display: r.decision.display,
    tags: reviewedTags[id],
    reason: r.decision.reason,
    recognitionCost,
    artCost: a.cost,
    identify: r.ms,
    draw: a.ms,
    elapsed: timing?.elapsed,
    guideAt: timing?.guideAt,
    photo: 'data:image/jpeg;base64,' + photo.toString('base64'),
    art:
      'data:image/' +
      (a.filename.endsWith('jpg') ? 'jpeg' : 'png') +
      ';base64,' +
      bytes.toString('base64'),
  }
}
