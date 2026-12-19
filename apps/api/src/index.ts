import { controlledScansEnabled } from './identification.js'
import { controlledReceipts } from './controlled-scans.js'
import { identifyPlayerScan } from '../workflows/identification.js'
import { getRun, start } from 'workflow/api'
import { HookConflictError } from 'workflow/errors'
import { discover } from '../workflows/discovery.js'
import { createApp } from './app.js'
import { database } from './infrastructure/database.js'

async function dispatch(id: string) {
  if (!controlledScansEnabled()) return
  // Atomic admission checks the owner even if the first start succeeded
  // without returning a run id. The token is released when that run ends.
  let runId: string
  try {
    const run = await start(identifyPlayerScan, [id], { hook: { token: 'player-scan:' + id } })
    runId = run.runId
  } catch (error) {
    if (!HookConflictError.is(error) || !error.conflictingRunId) throw error
    runId = error.conflictingRunId
  }
  await database()
    .from('scan_tasks')
    .update({ workflow_id: runId })
    .eq('observation_id', id)
    .throwOnError()
}

export default createApp(
  async (id) => {
    await start(discover, [id])
  },
  Date.now,
  dispatch,
  controlledScansEnabled()
    ? {
        ...controlledReceipts,
        async active(id) {
          const run = getRun(id)
          if (!(await run.exists)) return false
          return ['pending', 'running'].includes(await run.status)
        },
        resume: dispatch,
      }
    : undefined,
)
