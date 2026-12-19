import type { readProfile } from '@darwindex/contracts/api/scans'
import type { z } from 'zod'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import { collectDue } from '../collection/index.js'
import { avatarKey, isCurrentAvatar, loadProfile } from './repository.js'

type ProfileQuery = z.infer<typeof readProfile.request.query>

export async function playerProfile(
  db: DatabaseClient,
  owner: string,
  { section, after }: ProfileQuery,
) {
  if (section) await collectDue(db, owner)
  return loadProfile(db, { owner_id: owner, section, after_card: after })
}

export async function currentAvatar(db: DatabaseClient, owner: string, version: string) {
  if (!(await isCurrentAvatar(db, owner, version))) return
  const bytes = await privatePhotos().find(avatarKey(owner, version))
  if (bytes && (await isCurrentAvatar(db, owner, version))) return bytes
}
