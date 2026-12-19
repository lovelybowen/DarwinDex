import { dexPage, DexPage, markRead, ReadMarker, scanError } from '@darwindex/contracts/api/scans'
import { database } from '../../infrastructure/database.js'
import { playerAccess, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { collectDue } from '../collection/index.js'

export function dexRoutes() {
  const db = database()
  const app = apiRouter<PlayerEnv>((code) => scanError(code))
  const { verify, renew } = playerAccess(db)

  app.openapi({ ...dexPage, middleware: verify }, async (c) => {
    const owner = c.get('owner')
    await collectDue(db, owner)
    const { data } = await db
      .rpc('browse_dex', { owner_id: owner, filters: c.req.valid('query') })
      .throwOnError()
    return c.json(DexPage.parse(data), 200)
  })
  app.openapi({ ...markRead, middleware: renew }, async (c) => {
    const { data } = await db
      .rpc('mark_card_read', { owner_id: c.get('owner'), target: c.req.valid('param').id })
      .throwOnError()
    if (!data) return c.json(scanError('not_found'), 404)
    return c.json(ReadMarker.parse(data), 200)
  })
  return app
}
