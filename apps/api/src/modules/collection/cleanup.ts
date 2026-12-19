import { clearFixtureReceipts } from '../../controlled-scans.js'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'

export async function cleanDiscards(db: DatabaseClient, target?: string) {
  const { data } = await db.rpc('claim_discard_cleanup', { target }).throwOnError()
  let errors = 0
  for (const item of data) {
    try {
      const photos = privatePhotos()
      await Promise.all([item.photo, item.art, item.incoming].map(photos.discard))
      await clearFixtureReceipts(db, item.observation)
      if (item.final_pass)
        await db
          .from('card_discards')
          .update({ cleaned_at: new Date().toISOString() })
          .eq('card_id', item.card)
          .is('cleaned_at', null)
          .throwOnError()
    } catch {
      console.warn('Discard cleanup pending', item.card)
      errors++
    }
  }
  return errors
}
