import type { ScanReceipts } from '@darwindex/jobs/scans'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { cleanupReceipts } from '../../infrastructure/models.js'
import { privatePhotos } from '../../infrastructure/photos.js'

type Invoices = Pick<ScanReceipts, 'invoice'>

export async function reconcileFee(db: DatabaseClient, task: string, ref: string, services: Invoices) {
  const invoice = await services.invoice(ref)
  if (!invoice) return false
  await db.rpc('record_scan_invoice', { task, ref, ...invoice }).throwOnError()
  return true
}

export async function clearFixtureReceipts(db: DatabaseClient, task: string) {
  const receipts = cleanupReceipts()
  if (!receipts) return
  const { data: calls } = await db
    .from('scan_calls')
    .select('call_id,actual_micros')
    .eq('observation_id', task)
    .eq('channel', 'controlled')
    .throwOnError()
  for (const { call_id: ref, actual_micros } of calls) {
    if (actual_micros === null && !(await reconcileFee(db, task, ref, receipts))) continue
    await privatePhotos().discardFixtureReceipt(ref)
  }
}
export { adminBudgets, adminSettings, sendBudgetAlerts } from './budgets.js'
