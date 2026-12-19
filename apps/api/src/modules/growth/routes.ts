import { growthSummary, GrowthSummary, scanError } from '@darwindex/contracts/api/scans'
import { database } from '../../infrastructure/database.js'
import { playerAccess, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { collectDue } from '../collection/index.js'

export function growthRoutes(now: () => number) {
  const db = database()
  const app = apiRouter<PlayerEnv>((code) => scanError(code))
  const { verify } = playerAccess(db)

  app.openapi({ ...growthSummary, middleware: verify }, async (c) => {
    const owner = c.get('owner')
    await collectDue(db, owner)
    const { data } = await db
      .rpc('growth_summary', { owner_id: owner, decision: new Date(now()).toISOString() })
      .throwOnError()
    if (!data) return c.json(scanError('unauthorized'), 401)
    return c.json(GrowthSummary.parse(data), 200)
  })
  return app
}
