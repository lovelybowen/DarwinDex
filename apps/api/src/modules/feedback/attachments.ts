import sharp from 'sharp'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'

export function key(player: string, id: string) {
  return 'feedback/' + player + '/' + id
}

export async function stageImage(db: DatabaseClient, player: string, jpeg: string) {
  const bytes = Buffer.from(jpeg, 'base64')
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes.toString('base64') !== jpeg) return
  let clean
  try {
    clean = await sharp(bytes, { limitInputPixels: 4096 ** 2, failOn: 'warning' })
      .autoOrient()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84 })
      .toBuffer()
  } catch {
    return
  }
  const { data } = await db
    .from('feedback_attachments')
    .insert({ player_id: player })
    .select('id')
    .single()
    .throwOnError()
  await privatePhotos().saveJpeg(key(player, data.id), new Uint8Array(clean))
  await db.from('feedback_attachments').update({ ready: true }).eq('id', data.id).throwOnError()
  return data
}
