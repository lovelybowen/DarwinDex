import { controlledScansEnabled } from './identification.js'
import { identifyPlayerScan } from '../workflows/identification.js'
import { start } from 'workflow/api'
import { discover } from '../workflows/discovery.js'
import { createApp } from './app.js'

export default createApp(
  async (id) => {
    await start(discover, [id])
  },
  Date.now,
  async (id) => {
    if (controlledScansEnabled()) {
      await start(identifyPlayerScan, [id])
    }
  },
)
