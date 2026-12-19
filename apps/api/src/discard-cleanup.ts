import { controlledReceipts } from './controlled-scans.js'
import { database } from './infrastructure/database.js'
import { controlledScansEnabled } from './identification.js'
import { privatePhotos } from './infrastructure/photos.js'

// The disposable provider keeps its own synthetic reply. Keep the billing
// evidence before removing it. Never contact an external model for cleanup.
async function clearFixtureReceipts(task: string) {
  if (!controlledScansEnabled()) return
  const db = database()
  const { data: calls } = await db
    .from('scan_calls')
    .select('call_id,actual_micros')
    .eq('observation_id', task)
    .eq('channel', 'controlled')
    .throwOnError()
  for (const { call_id: ref, actual_micros } of calls) {
    if (actual_micros === null) {
      const invoice = await controlledReceipts.invoice(ref)
      if (invoice) await db.rpc('record_scan_invoice', { task, ref, ...invoice }).throwOnError()
    }
    await privatePhotos().discard('fixtures/receipts/' + ref)
  }
}

export async function cleanDiscards(target?: string) {
  const db = database()
  const { data } = await db.rpc('claim_discard_cleanup', { target }).throwOnError()
  let errors = 0
  for (const item of data) {
    try {
      const photos = privatePhotos()
      await Promise.all([item.photo, item.art, item.incoming].map(photos.discard))
      await clearFixtureReceipts(item.observation)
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
