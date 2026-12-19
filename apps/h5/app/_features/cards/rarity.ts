import type { components } from '@darwindex/contracts/player'

type Tier = components['schemas']['DexCard']['rarity']

const tiers = {
  common: ['普通', 'Common', 'muted'],
  uncommon: ['不常见', 'Uncommon', 'primary-top'],
  rare: ['稀有', 'Rare', 'info'],
  epic: ['史诗', 'Epic', 'violet'],
  legendary: ['传说', 'Legendary', 'gold'],
} satisfies Record<Tier, [string, string, string]>

export function rarity(tier: Tier, english: boolean) {
  const [zh, en, color] = tiers[tier]
  return { label: english ? en.toUpperCase() : zh, backgroundColor: 'var(--' + color + ')' }
}

export function rarityOptions(english: boolean) {
  return Object.fromEntries(
    Object.entries(tiers).map(([tier, [zh, en]]) => [tier, english ? en : zh]),
  ) as Record<Tier, string>
}
