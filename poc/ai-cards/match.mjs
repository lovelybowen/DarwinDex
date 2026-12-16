// Offline only. A card and its photo must have the same provenance before entering the blind deck.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fieldGuidePrompts, guide07 } from './field-guide.mjs'
import { individuals, sha, verifyIndividual } from './individual-trial.mjs'
import { lite, individualInputs } from './recognition-plan.mjs'

const root = new URL('./private/field-trial/', import.meta.url)
const groups = [
  ['家猫', 'Felis catus', ['02', '03', '47']],
  ['家犬', 'Canis familiaris', ['05', '06', '07']],
  ['树麻雀', 'Passer montanus', ['09', '11']],
]
const calls = new Set()
let cost = 0
function count(row) {
  assert(row.apiId && !calls.has(row.apiId))
  calls.add(row.apiId)
}
const deck = groups.flatMap(([group, species, ids]) =>
  ids.map((id) => {
    const load = (name) => readFileSync(new URL(id + '/' + name, root))
    const json = (name) => JSON.parse(load(name + '.json'))
    const ref = json('review')
    const photo = load('input.jpg')
    const hash = sha(photo)
    const partial = ['11', '47'].includes(id)
    const spec = json(partial ? 'reconstruction' : 'illustration')
    const key =
      id === '02' ? 'guide-07' : 'v07-nb3-1k' + (partial ? '-reconstruct' : id === '07' ? '-adjust' : '')
    const art = json(key)
    const prompt = id === '02' ? fieldGuidePrompts(spec)[key] : guide07(spec, id === '07')
    assert(ref.id === id && spec.species === species && [spec, ref, art].every((x) => x.sha256 === hash))
    assert(art.id === key && art.styleSha256 === null && art.promptSha256 === sha(prompt))
    assert(art.model === 'gemini-nano-banana-3' && art.size === '1K' && art.http === 200 && art.apiId)
    assert([key + '.jpg', key + '.png'].includes(art.filename))
    const image = load(art.filename)
    assert(sha(image) === art.outputSha256)
    const reused = !individuals.includes(id)
    if (!reused) {
      const record = json('v4-none-' + lite)
      verifyIndividual(id, hash, ref, spec, record)
      count(art)
      cost += art.cost
      if (individualInputs.includes(id)) {
        count(record)
        const u = record.usage
        cost +=
          (u.promptTokenCount * 0.3 + (u.candidatesTokenCount + (u.thoughtsTokenCount ?? 0)) * 2.5) / 1e6
      }
    }
    return {
      id,
      group,
      reused,
      artOnly: spec.artOnly === true,
      traits: ref.traits,
      limits: ref.unknowns,
      credit: [
        ref.author ?? { '02': '本机私人照片', '07': 'Akashpandey91', 11: 'lonelyshrimp' }[id],
        ref.license,
      ]
        .filter(Boolean)
        .join(' · '),
      photo: 'data:image/jpeg;base64,' + photo.toString('base64'),
      art:
        'data:image/' +
        (art.filename.endsWith('.png') ? 'png' : 'jpeg') +
        ';base64,' +
        image.toString('base64'),
    }
  }),
)
for (const key of ['photo', 'art']) assert.equal(new Set(deck.map((row) => row[key])).size, deck.length)
assert(calls.size === 8 && cost > 0)
const template = readFileSync(new URL('./match.html', import.meta.url), 'utf8')
const html = template.replace('/* DECK */ []', () => JSON.stringify(deck).replaceAll('<', '\\u003c'))
assert(html !== template)
writeFileSync(new URL('match.html', root), html, { mode: 0o600 })
console.log(deck.length, 'individuals,', calls.size, 'new calls, USD', cost.toFixed(8))
