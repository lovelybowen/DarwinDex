import { clearAvatars } from './modules/profile/index.js'
import { cleanDiscards } from './discard-cleanup.js'
import { z } from 'zod'
import { timingSafeEqual } from 'node:crypto'
import { parseIdentification } from '../../../packages/jobs/identification.js'
import { database } from './infrastructure/database.js'
import { saveIllustration, savedIllustration } from './illustration.js'
import { reportCall } from './scan-calls.js'

type Invoice = { provider: string; amount: number; units: Record<string, number> }
type Reply =
  | { state: 'unknown' | 'failed' | 'rejected' }
  | { state: 'identified'; candidate: unknown }
  | { state: 'illustrated'; bytes: Uint8Array }

export type Recovery = {
  active: (workflow: string) => Promise<boolean>
  lookup: (ref: string) => Promise<Reply>
  invoice: (ref: string) => Promise<Invoice | null>
  resume: (task: string) => Promise<void>
}

export function authorizedTick(header?: string) {
  const secret = process.env.SCAN_RECOVERY_SECRET
  if (!header || !secret || secret.length < 32) return false
  const expected = Buffer.from('Bearer ' + secret)
  const provided = Buffer.from(header)
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}

async function recoverStep(task: string, services: Recovery, active: boolean) {
  const db = database()
  const { data: job } = await db
    .from('scan_tasks')
    .select('stage,settled_at,drawing,next_attempt_at,player_scans!inner(received_at,released_at)')
    .eq('observation_id', task)
    .single()
    .throwOnError()
  if (job.settled_at || job.drawing === 'ready' || job.player_scans.released_at) return
  const verifying = Date.now() - Date.parse(job.player_scans.received_at) >= 5 * 60_000
  const drawing = job.stage === 'identified'
  if (drawing) {
    const { data: allowed } = await db.rpc('review_drawing', { task }).throwOnError()
    if (!allowed) return
  }
  const { data: call } = await db
    .from('scan_calls')
    .select('status,call_id,attempt')
    .eq('observation_id', task)
    .eq('step', drawing ? 'illustration' : 'identification')
    .order('attempt', { ascending: false })
    .limit(1)
    .maybeSingle()
    .throwOnError()
  if (!call || call.status === 'prepared') {
    if (!active) await services.resume(task)
    return
  }
  const ref = call.call_id
  if (call.status === 'not_sent' || call.status === 'rejected') {
    if (!active && call.attempt < 3 && Date.parse(job.next_attempt_at) <= Date.now())
      await services.resume(task)
    return
  }
  if (call.status === 'sent' && (!active || verifying)) await reportCall(task, ref, 'unknown')
  // An object write may have succeeded even if the receipt/transaction failed.
  if (drawing && (await savedIllustration(task))) {
    await reportCall(task, ref, 'saved')
    return
  }
  // A live workflow has the first five minutes to complete its in-flight
  // request. After that, independently check the original even if it is live.
  if (active && !verifying && call.status === 'sent') return
  if (call.status === 'failed' && !verifying) return
  const reply = await services.lookup(ref)
  if (reply.state === 'identified' && !drawing) {
    await reportCall(task, ref, 'saved', parseIdentification(reply.candidate))
    if (!active) {
      const { data } = await db
        .from('scan_tasks')
        .select('stage,drawing')
        .eq('observation_id', task)
        .single()
        .throwOnError()
      if (data.stage === 'identified' && !data.drawing) await services.resume(task)
    }
  } else if (reply.state === 'illustrated' && drawing) {
    await saveIllustration(task, reply.bytes)
    await reportCall(task, ref, 'saved')
  } else if (reply.state === 'rejected') {
    const delay = await reportCall(task, ref, 'rejected')
    if (delay && !active) await services.resume(task)
  } else if (reply.state === 'failed') {
    await reportCall(task, ref, 'failed')
  }
}

export async function recoverScan(task: string, workflow: string | null, services: Recovery) {
  const active = workflow ? await services.active(workflow).catch(() => true) : false
  try {
    await recoverStep(task, services, active)
  } catch (error) {
    // A lookup outage must not suppress the unresolved alert or prove failure.
    await review(task, false)
    throw error
  }
  return review(task, true)
}

async function review(task: string, checked: boolean) {
  const { data } = await database().rpc('review_scan_failure', { task, checked }).throwOnError()
  if (data === 'alert') console.warn('Unresolved scan after 15 minutes', task)
  return data
}

export async function reconcileFee(task: string, ref: string, services: Recovery) {
  const invoice = await services.invoice(ref)
  if (!invoice) return
  await database()
    .rpc('record_scan_invoice', { task, ref, ...invoice })
    .throwOnError()
}

// One failed provider lookup should not strand unrelated receipts or invoices.
export async function recoveryTick(services?: Recovery) {
  const db = database()
  const { data } = await db.rpc('collect_due').throwOnError()
  const { players, errors: collectionErrors } = z
    .object({ players: z.number(), errors: z.number() })
    .parse(data)
  if (collectionErrors) console.warn('Automatic collection deferred', collectionErrors)
  const cleanupErrors = (await cleanDiscards()) + (await clearAvatars(db))
  if (!services) return { players, scans: 0, invoices: 0, errors: collectionErrors + cleanupErrors }
  const { data: tasks } = await db.rpc('due_scan_tasks').throwOnError()
  const { data: fees } = await db.rpc('due_scan_fees').throwOnError()
  let errors = collectionErrors + cleanupErrors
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
      await reconcileFee(task, ref, services)
    } catch {
      console.warn('Scan invoice pending', task)
      errors++
    }
  }
  return { players, scans: tasks.length, invoices: fees.length, errors }
}
