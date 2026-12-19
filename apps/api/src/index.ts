import { createApp } from './app.js'
import { database } from './infrastructure/database.js'
import { controlledReceipts, controlledScansEnabled } from './infrastructure/models.js'
import { active, startDiscovery, startPlayerScan } from './infrastructure/workflow.js'
import { recordScanWorkflow } from './modules/scans/index.js'

async function dispatch(id: string) {
  if (!controlledScansEnabled()) return
  const runId = await startPlayerScan(id)
  await recordScanWorkflow(database(), id, runId)
}

export default createApp(
  startDiscovery,
  Date.now,
  dispatch,
  controlledScansEnabled() ? { ...controlledReceipts, active, resume: dispatch } : undefined,
)
