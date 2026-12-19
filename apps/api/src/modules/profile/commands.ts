import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import type { z } from 'zod'
import type { editProfile } from '@darwindex/contracts/api/scans'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import {
  avatarKey,
  ownedIllustration,
  recordCopy,
  removeCopy,
  retiredAvatars,
  saveProfile,
} from './repository.js'

type ProfileChange = z.infer<(typeof editProfile.request.body.content)['application/json']['schema']>

async function stageAvatar(db: DatabaseClient, owner: string, cardId: string) {
  const key = await ownedIllustration(db, owner, cardId)
  if (!key) return
  const photos = privatePhotos()
  const source = await photos.find(key)
  if (!source) return
  const png = await sharp(source).resize(256, 256).png().toBuffer()
  const id = randomUUID()
  await recordCopy(db, owner, cardId, id)
  await photos.save(avatarKey(owner, id), png, true)
  return id
}

export async function updateProfile(
  db: DatabaseClient,
  owner: string,
  sessionHash: string,
  change: ProfileChange,
) {
  const identity = { owner_id: owner, session_hash: sessionHash }
  if ('nickname' in change) return saveProfile(db, { ...identity, display_name: change.nickname })

  const { avatar } = change
  const update =
    'official' in avatar
      ? { official_name: avatar.official }
      : { image_id: await stageAvatar(db, owner, avatar.cardId) }
  if ('image_id' in update && !update.image_id) return { code: 'not_found' } as const
  const result = await saveProfile(db, { ...identity, ...update })
  if (!('code' in result))
    await clearAvatars(db, owner).catch(() => console.warn('Avatar cleanup pending'))
  return result
}

export async function clearAvatars(db: DatabaseClient, owner?: string) {
  const retired = await retiredAvatars(db, owner)
  let errors = 0
  for (const item of retired) {
    try {
      await privatePhotos().discard(avatarKey(item.player_id, item.id))
      await removeCopy(db, item.id)
    } catch {
      errors++
    }
  }
  return errors
}
