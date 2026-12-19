import { CardDecision } from '@darwindex/contracts/api/scans'
import { z } from 'zod'
import type { Database } from '../../database.types.js'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { cleanDiscards } from './cleanup.js'

export type DecisionAction = 'save' | 'discard' | 'check'
type Decision = Database['public']['Functions']['pending_decision']['Args'] & {
  action: DecisionAction
}

const decisionResult = z.union([
  z.object({ code: z.enum(['unauthorized', 'not_found', 'conflict']) }),
  CardDecision,
])

export async function collectDue(db: DatabaseClient, owner: string) {
  const { data } = await db.rpc('collect_due', { owner_id: owner }).throwOnError()
  return z.object({ nextDeadline: z.string().nullable() }).parse(data).nextDeadline
}

export async function decideCard(db: DatabaseClient, decision: Decision) {
  if (decision.action === 'check') await collectDue(db, decision.owner_id)
  const { data } = await db.rpc('pending_decision', decision).throwOnError()
  const result = decisionResult.parse(data)
  if (decision.action === 'discard' && !('code' in result) && result.status === 'discarded')
    await cleanDiscards(db, decision.target).catch(() =>
      console.warn('Discard cleanup queued', decision.target),
    )
  return result
}

export async function recoverCollections(db: DatabaseClient) {
  const { data } = await db.rpc('collect_due').throwOnError()
  const { players, errors } = z.object({ players: z.number(), errors: z.number() }).parse(data)
  if (errors) console.warn('Automatic collection deferred', errors)
  return { players, errors: errors + (await cleanDiscards(db)) }
}
