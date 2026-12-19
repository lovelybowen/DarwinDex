import { cleanPrivateAssets } from './modules/retention/index.js'
import { clearAvatars } from './modules/profile/index.js'
import { recoverCollections } from './modules/collection/index.js'
import { timingSafeEqual } from 'node:crypto'
import type { ScanReceipts } from '@darwindex/jobs/scans'
import { database } from './infrastructure/database.js'
import { recoverScan, type ScanRecovery } from './modules/scans/index.js'
import { reconcileFee, sendBudgetAlerts } from './modules/billing/index.js'

export type Recovery = ScanRecovery & Pick<ScanReceipts, 'invoice'>

export function authorizedTick(header?: string) {
  const secret = process.env.SCAN_RECOVERY_SECRET
  if (!header || !secret || secret.length < 32) return false
  const expected = Buffer.from('Bearer ' + secret)
  const provided = Buffer.from(header)
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}

export async function recoveryTick(services?: Recovery) {
  const db = database()
  const { players, errors: collectionErrors } = await recoverCollections(db)
  let errors = collectionErrors + (await clearAvatars(db))
  errors += await cleanPrivateAssets(db)
  errors += await sendBudgetAlerts(db)
  if (!services) return { players, scans: 0, invoices: 0, errors }
  const { data: tasks } = await db.rpc('due_scan_tasks').throwOnError()
  const { data: fees } = await db.rpc('due_scan_fees').throwOnError()
  for (const { task, workflow } of tasks) {
    try {
      await recoverScan(task, workflow, services)
    } catch {
      console.warn('Scan recovery pending', task)
      errors++
    }
  }
  for (const { task, ref } of fees) {
    try {
      await reconcileFee(db, task, ref, services)
    } catch {
      console.warn('Scan invoice pending', task)
      errors++
    }
  }
  return { players, scans: tasks.length, invoices: fees.length, errors }
}
