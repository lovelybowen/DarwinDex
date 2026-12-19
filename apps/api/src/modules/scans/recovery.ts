import { parseIdentification } from '@darwindex/jobs/identification'
import type { ScanReceipts } from '@darwindex/jobs/scans'
import { database } from '../../infrastructure/database.js'
import { saveIllustration, savedIllustration } from './illustration.js'
import { reportCall } from './jobs.js'

export type ScanRecovery = Pick<ScanReceipts, 'lookup'> & {
  active: (workflow: string) => Promise<boolean>
  resume: (task: string) => Promise<void>
}

async function recoverStep(task: string, services: ScanRecovery, active: boolean) {
  const db = database()
  const { data: job } = await db
    .from('scan_tasks')
    .select('stage,settled_at,drawing,next_attempt_at,player_scans!inner(received_at,released_at)')
    .eq('observation_id', task)
    .single()
    .throwOnError()
  if (job.settled_at || job.drawing === 'ready' || job.player_scans.released_at) return
  const verificationDue = Date.now() - Date.parse(job.player_scans.received_at) >= 5 * 60_000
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
  const inFlight = call.status === 'sent' && active && !verificationDue
  if (call.status === 'sent' && !inFlight) await reportCall(task, ref, 'unknown')
  if (drawing && (await savedIllustration(task))) {
    await reportCall(task, ref, 'saved')
    return
  }
  if (inFlight || (call.status === 'failed' && !verificationDue)) return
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

export async function recoverScan(task: string, workflow: string | null, services: ScanRecovery) {
  const active = workflow ? await services.active(workflow).catch(() => true) : false
  try {
    await recoverStep(task, services, active)
  } catch (error) {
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
