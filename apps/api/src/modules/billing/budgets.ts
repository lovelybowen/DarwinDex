import type { z } from 'zod'
import {
  Budgets,
  SettingsSummary,
  type SettingsChange,
  type BudgetChange,
} from '@darwindex/contracts/api/admin'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { loginMailer } from '../../infrastructure/mail.js'

function policyResult<T>(data: unknown, schema: z.ZodType<T>) {
  if (!data) return null
  if (typeof data === 'object' && 'error' in data && data.error === 'conflict')
    return 'conflict' as const
  return schema.parse(data)
}

export async function adminBudgets(
  db: DatabaseClient,
  sessionHash: string,
  change?: z.infer<typeof BudgetChange>,
  lookup?: string,
) {
  const { data } = await db
    .rpc('admin_budgets', { session_hash: sessionHash, change, lookup })
    .throwOnError()
  return policyResult(data, Budgets)
}

export async function adminSettings(
  db: DatabaseClient,
  sessionHash: string,
  change?: z.infer<typeof SettingsChange>,
  lookup?: string,
) {
  const { data } = await db
    .rpc('admin_settings', { session_hash: sessionHash, change, lookup })
    .throwOnError()
  return policyResult(data, SettingsSummary)
}

export async function sendBudgetAlerts(db: DatabaseClient) {
  const { data } = await db.rpc('claim_budget_alerts').throwOnError()
  let errors = 0
  for (const { kind, budget_day, threshold, recipient } of data) {
    const title = kind === 'scan' ? 'Player scans' : 'Catalog production'
    try {
      await loginMailer('ADMIN')({
        to: recipient,
        subject: `DarwinDex · ${title} budget · ${threshold}%`,
        text: `${budget_day} UTC · ${title} reached ${threshold}% of the daily limit including outstanding reservations. Check Usage & Budget in Admin.`,
      })
      await db
        .from('budget_alerts')
        .update({ sent_at: new Date().toISOString() })
        .match({ kind, budget_day, threshold })
        .throwOnError()
    } catch {
      console.warn('Budget alert delivery unconfirmed', kind, budget_day, threshold)
      errors++
    }
  }
  return errors
}
