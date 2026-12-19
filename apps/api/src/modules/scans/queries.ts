import type { z } from 'zod'
import {
  DrawingStage,
  Identification,
  ScanOutcome,
  ScannerState,
  ScanReceipt,
  ScanStage,
} from '@darwindex/contracts/api/scans'
import { collectDue } from '../collection/index.js'
import type { DatabaseClient } from '../../infrastructure/database.js'

export type ActiveScanKey = { owner: string; observationId: string; instanceId: string }

export function activeScan<Fields extends string>(
  db: DatabaseClient,
  { owner, observationId, instanceId }: ActiveScanKey,
  fields: Fields,
) {
  return db
    .from('player_scans')
    .select(fields)
    .eq('id', observationId)
    .eq('instance_id', instanceId)
    .eq('player_id', owner)
    .is('released_at', null)
    .maybeSingle()
    .throwOnError()
}

export async function scannerState(
  db: DatabaseClient,
  owner: string,
  instanceId: string,
  zone: string,
  now: () => number,
) {
  const nextDeadline = await collectDue(db, owner)
  const serverTime = new Date(now()).toISOString()
  const { data } = await db
    .rpc('scanner_state', {
      owner_id: owner,
      browser_id: instanceId,
      zone,
      decision: serverTime,
    })
    .throwOnError()
  return ScannerState.parse({
    ...(typeof data === 'object' ? data : {}),
    serverTime,
    nextDeadline,
  })
}

function settledScan(db: DatabaseClient, { owner, observationId, instanceId }: ActiveScanKey) {
  return db
    .from('player_scans')
    .select('id,scan_tasks!inner(stage,result_reason,result_species,settlement)')
    .eq('id', observationId)
    .eq('instance_id', instanceId)
    .eq('player_id', owner)
    .not('scan_tasks.settled_at', 'is', null)
    .maybeSingle()
    .throwOnError()
}

export async function outcome(db: DatabaseClient, key: ActiveScanKey) {
  const { data } = await settledScan(db, key)
  if (!data) return undefined
  const { result_reason, settlement, result_species } = data.scan_tasks
  return ScanOutcome.parse({ id: data.id, reason: result_reason, settlement, species: result_species })
}

export async function progress(db: DatabaseClient, key: ActiveScanKey) {
  const { data } = await activeScan(
    db,
    key,
    'id,scan_tasks!inner(stage,identification,drawing),player_cards(id)',
  )
  if (!data) {
    const { data: ended } = await settledScan(db, key)
    if (!ended) return undefined
    return { id: ended.id, stage: ScanStage.parse(ended.scan_tasks.stage), identification: null }
  }
  const { stage, identification, drawing } = data.scan_tasks
  return {
    id: data.id,
    stage: ScanStage.parse(stage),
    drawing: drawing ? DrawingStage.parse(drawing) : undefined,
    cardId: data.player_cards?.id,
    identification: stage === 'identified' ? Identification.parse(identification) : null,
  }
}

export async function findSubmission(db: DatabaseClient, owner: string, submissionId: string) {
  const { data } = await db
    .from('player_scans')
    .select(
      'id,submissionId:submission_id,receivedAt:received_at,remaining,instance_id,upload_sha256,upload_bytes',
    )
    .eq('player_id', owner)
    .eq('submission_id', submissionId)
    .maybeSingle()
    .throwOnError()
  return data
}

export function receipt(
  row: Pick<z.infer<typeof ScanReceipt>, 'id' | 'submissionId' | 'receivedAt' | 'remaining'>,
) {
  return ScanReceipt.parse({ ...row, status: 'queued', charged: 1 })
}
