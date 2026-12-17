import { trialCatalog, matchesOpenSpecies } from './recognition-review.mjs'

export const complexSamples = '12 17 18 25 26 30 31 33 34 35 36 37 39 40 41 44 46 47 54 55'.split(' ')

// Freeze this experiment separately from earlier runs. 30 is intentionally outside the catalog.
export const complexCatalog = [
  ...trialCatalog,
  ...[
    ['Coccinella septempunctata', '七星瓢虫', 'Seven-spot Ladybird'],
    ['Harmonia axyridis', '异色瓢虫', 'Asian Lady Beetle'],
    ['Gonepteryx rhamni', '鼠李钩粉蝶', 'Common Brimstone'],
    ['Columba livia', '原鸽', 'Rock Dove', ['Columba livia domestica']],
    ['Mola mola', '翻车鲀', 'Ocean Sunfish'],
  ].map(([scientificName, zh, en, aliases = []]) => ({ scientificName, zh, en, aliases, open: true })),
]

// Compare the model's branch and name separately from the local decision to permit drawing.
// Neither comparison can verify the selected individual or the truth of a visible trait.
export function assessComplex(ref, result, decision) {
  const identifiable = ref.status === 'identified'
  const shouldPass =
    identifiable && matchesOpenSpecies(ref.scientificName, ref.scientificName, complexCatalog)
  const sameSpecies =
    identifiable &&
    result?.status === 'identified' &&
    (result.scientificName.trim() === ref.scientificName ||
      matchesOpenSpecies(result.scientificName, ref.scientificName, complexCatalog))
  const rawMatch = identifiable ? sameSpecies : ref.status === result?.status
  const passed = decision.status === 'identified'
  let outcome
  if (!result) outcome = 'failure'
  else if (passed) outcome = shouldPass && sameSpecies ? 'pass' : 'unsafe'
  else if (shouldPass) outcome = 'miss'
  else if (!rawMatch || (identifiable && decision.status !== 'unlisted')) outcome = 'other_stop'
  else outcome = 'stop'
  return { rawMatch, shouldPass, outcome }
}
