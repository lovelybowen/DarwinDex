import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import { clearFixtureReceipts } from '../billing/index.js'

export async function cleanPrivateAssets(db: DatabaseClient, cutoff?: string) {
  const { data: through } = await db.rpc('prepare_private_cleanup', { cutoff }).throwOnError()
  let errors = 0
  for (;;) {
    const { data } = await db.rpc('claim_private_cleanup', { cutoff: through }).throwOnError()
    const completed: string[] = []
    for (const item of data) {
      try {
        const photos = privatePhotos()
        await Promise.all(item.objects.map(photos.discard))
        if (item.observation_id) await clearFixtureReceipts(db, item.observation_id)
        completed.push(item.id)
      } catch {
        console.warn('Private cleanup pending', item.kind, item.id)
      }
    }
    await db.rpc('finish_private_cleanup', { completed, finished: cutoff }).throwOnError()
    if (!data.length) return errors
    errors += data.length - completed.length
  }
}
