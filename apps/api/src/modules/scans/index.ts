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
