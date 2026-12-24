import type { paths } from '@darwindex/contracts/player'

type Query = NonNullable<paths['/v1/player/dex']['get']['parameters']['query']>
export type Filters = Omit<Query, 'after' | 'section' | 'q'>

export function filterCount({ category, rarity, collection }: Filters) {
  return [category, rarity, collection && collection !== 'all'].filter(Boolean).length
}
