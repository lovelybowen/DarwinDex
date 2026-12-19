import type { DatabaseClient } from '../../infrastructure/database.js'

export type StartScan = (id: string) => Promise<void>

export async function recordScanWorkflow(db: DatabaseClient, id: string, runId: string) {
  await db.from('scan_tasks').update({ workflow_id: runId }).eq('observation_id', id).throwOnError()
}

export async function dispatchScan(
  db: DatabaseClient,
  startScan: StartScan | undefined,
  id: string,
  source: 'accepted' | 'replay',
) {
  if (!startScan) return
  try {
    if (source === 'replay') {
      const { data } = await db
        .from('scan_tasks')
        .select('player_scans!inner(id)')
        .eq('observation_id', id)
        .eq('stage', 'queued')
        .is('workflow_id', null)
        .is('player_scans.released_at', null)
        .maybeSingle()
        .throwOnError()
      if (!data) return
    }
    await startScan(id)
  } catch {
    console.warn('Scan dispatch pending')
  }
}
