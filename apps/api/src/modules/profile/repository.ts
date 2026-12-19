import { PlayerProfile } from '@darwindex/contracts/api/scans'
import { z } from 'zod'
import type { Database } from '../../database.types.js'
import type { DatabaseClient } from '../../infrastructure/database.js'

type Functions = Database['public']['Functions']

export async function loadProfile(db: DatabaseClient, args: Functions['player_profile']['Args']) {
  const { data } = await db.rpc('player_profile', args).throwOnError()
  return data ? PlayerProfile.parse(data) : null
}

export async function saveProfile(db: DatabaseClient, args: Functions['set_player_profile']['Args']) {
  const { data } = await db.rpc('set_player_profile', args).throwOnError()
  return z.union([PlayerProfile, z.object({ code: z.enum(['unauthorized', 'not_found']) })]).parse(data)
}

export function avatarKey(player: string, version: string) {
  return 'avatars/players/' + player + '/' + version
}

export async function ownedIllustration(db: DatabaseClient, owner: string, cardId: string) {
  const { data } = await db
    .from('card_collections')
    .select('player_cards!inner(illustration_key)')
    .eq('card_id', cardId)
    .eq('player_id', owner)
    .maybeSingle()
    .throwOnError()
  return data?.player_cards.illustration_key
}

export async function recordCopy(db: DatabaseClient, owner: string, cardId: string, id: string) {
  await db.from('player_avatars').insert({ id, player_id: owner, source_card_id: cardId }).throwOnError()
}

export async function isCurrentAvatar(db: DatabaseClient, owner: string, version: string) {
  const { data } = await db
    .from('player_avatars')
    .select('id')
    .eq('id', version)
    .eq('player_id', owner)
    .is('cleanup_at', null)
    .is('official', null)
    .maybeSingle()
    .throwOnError()
  return !!data
}

export async function retiredAvatars(db: DatabaseClient, owner?: string) {
  let query = db
    .from('player_avatars')
    .select('id,player_id')
    .lte('cleanup_at', new Date().toISOString())
  if (owner) query = query.eq('player_id', owner)
  const { data } = await query.order('cleanup_at').limit(25).throwOnError()
  return data
}

export async function removeCopy(db: DatabaseClient, id: string) {
  await db.from('player_avatars').delete().eq('id', id).throwOnError()
}
