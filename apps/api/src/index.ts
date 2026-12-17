import { controlledScansEnabled } from './identification.js'
import { controlledReceipts } from './controlled-scans.js'
import { identifyPlayerScan } from '../workflows/identification.js'
import { getRun, start } from 'workflow/api'
import { discover } from '../workflows/discovery.js'
import { createApp } from './app.js'
import { database } from './database.js'

async function dispatch(id: string) {
  if (!controlledScansEnabled()) return
  const { runId } = await start(identifyPlayerScan, [id])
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
