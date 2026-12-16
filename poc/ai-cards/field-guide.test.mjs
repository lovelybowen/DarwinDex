import assert from 'node:assert/strict'
import { test } from 'node:test'
import { refinementFor } from './individual-trial.mjs'
import { guide07, guide071 } from './field-guide.mjs'
import { matchesOpenSpecies, trialCatalog } from './recognition-review.mjs'

const input = {
  species: 'Canis familiaris',
  setting: 'ground',
  anatomy: 'Drooping ears.',
  traits: 'Golden fur.',
  pose: 'Chin on floor.',
  exclude: 'No visible tail.',
  angle: 'Move the camera towards the visible paw.',
}

test('angle comparison changes only perspective and the reviewed camera instruction', () => {
  const original = guide07(input)
  const adjusted = guide07(input, true)
  assert(!original.includes(input.angle))
  assert.equal(adjusted.replace(input.angle + '\n', ''), original.replace('perspective, ', ''))
  assert.throws(() => guide07({ ...input, angle: '' }, true))
  assert.match(guide07({ ...input, setting: 'peeking' }), /hollow/)
})

test('prior results require an unambiguous, open catalog name or exact alias', () => {
  const dog = 'Canis lupus familiaris'
  assert(matchesOpenSpecies(dog, input.species))
  assert(matchesOpenSpecies('Passer montanus', 'Passer montanus'))
  assert(!matchesOpenSpecies('Canis lupus', input.species))
  assert(!matchesOpenSpecies(dog, 'Canis lupus'))
  assert(!matchesOpenSpecies(dog, input.species, [...trialCatalog, ...trialCatalog]))
  assert(
    !matchesOpenSpecies(
      dog,
      input.species,
      trialCatalog.map((e) => ({ ...e, open: false })),
    ),
  )
})

test('partial observations keep the action and allow complete species-typical anatomy', () => {
  const spec = { ...input, treatment: 'partial', exclude: 'Remove the door.' }
  const prompt = guide07(spec)
  assert.match(prompt, /Chin on floor/)
  assert.match(prompt, /Reconstruct missing body parts/)
  assert.match(prompt, /Never add identifying scars/)
  assert.doesNotMatch(prompt, /gesture, perspective|hook, fishing line/)
  assert.throws(() => guide07({ ...spec, setting: 'peeking' }))
  assert.throws(() => guide07({ ...spec, treatment: 'unknown' }))
})

test('hooked fish use a natural swimming pose even when the observation says to preserve the pose', () => {
  const spec = {
    species: 'Cyprinus carpio',
    anatomy: 'Deep-bodied fish.',
    traits: 'Two dark dorsal patches.',
    pose: 'Keep the fish hanging vertically.',
    exclude: 'Keep the tackle.',
    treatment: 'hooked-fish',
    setting: 'swimming',
  }
  const prompt = guide07(spec)
  assert.match(prompt, /Remove the hook, fishing line, lure, bait/)
  assert.match(prompt, /natural mouth contour/)
  assert.match(prompt, /near-horizontal swimming axis/)
  assert.match(prompt, /three-quarter side view/)
  assert.match(prompt, /Two dark dorsal patches/)
  assert.match(prompt, /Reconstruct missing body parts/)
  assert.doesNotMatch(prompt, /Keep the fish|Keep the tackle|gesture, perspective|Ground the animal/)
  assert.throws(() => guide07({ ...spec, setting: 'ground' }))
  assert.throws(() => guide07(spec, true))
  const free = guide07({ ...spec, treatment: 'observed', pose: 'Swimming left.', exclude: 'No rocks.' })
  assert.doesNotMatch(free, /fishing line|Reconstruct missing/)
})

test('pale ground subjects retain a light coat without competing bright ground cues', () => {
  const original = guide07(input)
  const refined = guide071(input, { pale: true })
  assert.match(refined, /mid-value blue sage/)
  assert.match(refined, /Keep the pale coat luminous/)
  assert.doesNotMatch(refined, /dissolving oval pool/)
  assert.match(original, /dissolving oval pool/)
  assert.equal(guide07(input), original)
})
test('keep the perch only when a supporting twig was observed', () => {
  const bird = { ...input, species: 'Passer montanus', setting: 'perched' }
  const refined = guide071(bird, { twig: true })
  assert.match(refined, /BOTH gripping feet/)
  assert.doesNotMatch(refined, /No literal rail|fading patch of light/)
  assert.throws(() => guide071({ ...bird, setting: 'airborne' }, { twig: true }))
  assert.match(guide07(bird), /No literal rail/)
})
test('face-only alternatives preserve the whole outline and never replace an observed body pose', () => {
  const face = { ...input, species: 'Felis catus', treatment: 'partial', pose: 'Seated body.' }
  const subtle = guide071(face, { faceOnly: true })
  assert.match(subtle, /Do not project facial stripes/)
  assert.match(subtle, /Seated body/)
  const compact = guide071(face, refinementFor('47', true))
  assert.throws(() => refinementFor('03', true))
  assert.throws(() => refinementFor('02'))
  assert.match(compact, /complete compact cat loaf/)
  assert.match(compact, /entire animal/)
  assert.doesNotMatch(compact, /Seated body|entire seated silhouette/)
  assert.throws(() => guide071(face, { compact: true }))
  assert.throws(() =>
    guide071({ ...face, species: 'Canis familiaris' }, { faceOnly: true, compact: true }),
  )
  assert.throws(() => guide071({ ...face, treatment: 'observed' }, { faceOnly: true, compact: true }))
})
