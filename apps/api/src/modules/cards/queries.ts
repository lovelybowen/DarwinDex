import { DexCard, PendingCard } from '@darwindex/contracts/api/scans'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { publishedRange } from '../../species-range.js'
import { collectDue } from '../collection/index.js'
import { activeScan, type ActiveScanKey } from '../scans/index.js'

type CollectedCardKey = { owner: string; cardId: string }
export type CardSource = ActiveScanKey | CollectedCardKey

async function withRange(data: unknown) {
  const fields = data && typeof data === 'object' ? data : {}
  const range = 'rangeDigest' in fields ? await publishedRange(fields.rangeDigest) : undefined
  return { ...fields, range }
}

export async function pendingDetail(db: DatabaseClient, scan: ActiveScanKey, now: () => number) {
  const { data } = await activeScan(
    db,
    scan,
    'game_day,discovery_locations(latitude,longitude),players!inner(nickname),player_cards!inner(id,created_at,expires_at,species_id,rarity)',
  )
  if (!data?.player_cards) return
  const pending = data.player_cards
  const { data: species } = await db
    .from('published_scan_species')
    .select('card_profile')
    .eq('species_id', pending.species_id)
    .single()
    .throwOnError()
  const card = PendingCard.parse({
    ...(await withRange(species.card_profile)),
    id: pending.id,
    createdAt: pending.created_at,
    expiresAt: pending.expires_at,
    serverTime: new Date(now()).toISOString(),
    foundOn: data.game_day,
    discovery: data.discovery_locations,
    nickname: data.players.nickname,
    rarity: pending.rarity,
  })
  if (card.discovery && !(await stillVisible(db, scan))) return
  return card
}

export async function collectedDetail(
  db: DatabaseClient,
  owner: string,
  speciesId: string,
  cardId?: string,
) {
  await collectDue(db, owner)
  const { data } = await db
    .rpc('dex_card', { owner_id: owner, slot: speciesId, target: cardId })
    .throwOnError()
  if (!data) return
  const card = DexCard.parse(await withRange(data))
  if (card.discovery && !(await stillVisible(db, { owner, cardId: card.id }))) return
  return card
}

function ownedCard(db: DatabaseClient, { owner, cardId }: CollectedCardKey) {
  return db
    .from('card_collections')
    .select('player_cards!inner(illustration_key,player_scans!inner(photo_key))')
    .eq('card_id', cardId)
    .eq('player_id', owner)
    .maybeSingle()
    .throwOnError()
}

export async function stillVisible(db: DatabaseClient, source: CardSource) {
  const { data } = 'cardId' in source ? await ownedCard(db, source) : await activeScan(db, source, 'id')
  return !!data
}

export async function imageKey(
  db: DatabaseClient,
  source: CardSource,
  kind: 'original' | 'illustration',
) {
  if ('cardId' in source) {
    const { data } = await ownedCard(db, source)
    const card = data?.player_cards
    return kind === 'original' ? card?.player_scans.photo_key : card?.illustration_key
  }
  if (kind === 'original') {
    const { data } = await activeScan(db, source, 'photo_key')
    return data?.photo_key
  }
  const { data } = await activeScan(db, source, 'player_cards!inner(illustration_key)')
  return data?.player_cards?.illustration_key
}
