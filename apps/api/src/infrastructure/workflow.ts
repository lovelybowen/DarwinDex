import { getRun, start } from 'workflow/api'
import { HookConflictError } from 'workflow/errors'
import { discover } from '../../workflows/discovery.js'
import { identifyPlayerScan } from '../../workflows/identification.js'

export async function startDiscovery(id: string) {
  await start(discover, [id])
}

export async function startPlayerScan(id: string) {
  try {
    const run = await start(identifyPlayerScan, [id], { hook: { token: 'player-scan:' + id } })
    return run.runId
  } catch (error) {
    if (!HookConflictError.is(error) || !error.conflictingRunId) throw error
    return error.conflictingRunId
  }
}

export async function active(id: string) {
  const run = getRun(id)
  if (!(await run.exists)) return false
  return ['pending', 'running'].includes(await run.status)
}
