import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { database } from './database.js'
import { privatePhotos } from './photos.js'

function key(player: string, version: string) {
  return 'avatars/players/' + player + '/' + version
}

// All keys and image bytes come from the authenticated collection, never the client.
export async function stageAvatar(owner: string, cardId: string) {
  const db = database()
  const { data } = await db
    .from('card_collections')
    .select('player_cards!inner(illustration_key)')
    .eq('card_id', cardId)
    .eq('player_id', owner)
    .maybeSingle()
    .throwOnError()
  if (!data) return
  const photos = privatePhotos()
  const source = await photos.find(data.player_cards.illustration_key)
  if (!source) return
  const png = await sharp(source).resize(256, 256).png().toBuffer()
  const id = randomUUID()
  await db.from('player_avatars').insert({ id, player_id: owner, source_card_id: cardId }).throwOnError()
  await photos.save(key(owner, id), png, true)
  return id
}

export async function currentAvatar(owner: string, version: string) {
  const current = () =>
    database()
      .from('player_avatars')
      .select('id')
      .eq('id', version)
      .eq('player_id', owner)
      .is('cleanup_at', null)
      .is('official', null)
      .maybeSingle()
      .throwOnError()
  if (!(await current()).data) return
  const bytes = await privatePhotos().find(key(owner, version))
  if (bytes && (await current()).data) return bytes
}

// A failed upload or an interrupted replacement leaves a durable cleanup record.
export async function clearAvatars(owner?: string) {
  const db = database()
  let query = db
    .from('player_avatars')
    .select('id,player_id')
    .lte('cleanup_at', new Date().toISOString())
  if (owner) query = query.eq('player_id', owner)
  const { data } = await query.order('cleanup_at').limit(25).throwOnError()
  let errors = 0
  for (const item of data) {
    try {
      await privatePhotos().discard(key(item.player_id, item.id))
      await db.from('player_avatars').delete().eq('id', item.id).throwOnError()
    } catch {
      errors++
    }
  }
  return errors
}
