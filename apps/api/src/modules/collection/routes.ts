import { cardDecision, discardCard, saveCard, scanError } from '@darwindex/contracts/api/scans'
import type { Context } from 'hono'
import type { z } from 'zod'
import { database } from '../../infrastructure/database.js'
import { playerAccess, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { decideCard, type DecisionAction } from './commands.js'

export function collectionRoutes() {
  const db = database()
  const app = apiRouter<PlayerEnv>((code) => scanError(code))
  const { renew } = playerAccess(db)

  async function decide(
    c: Context<PlayerEnv>,
    id: string,
    key: z.infer<typeof cardDecision.request.query>,
    action: DecisionAction,
  ) {
    const result = await decideCard(db, {
      action,
      owner_id: c.get('owner'),
      session_hash: c.get('sessionHash'),
      browser_id: key.instanceId,
      target: id,
      operation: key.requestId,
    })
    if ('code' in result)
      return c.json(
        scanError(result.code),
        result.code === 'not_found' ? 404 : result.code === 'conflict' ? 409 : 401,
      )
    return c.json(result, 200)
  }

  app.openapi({ ...discardCard, middleware: renew }, (c) =>
    decide(c, c.req.valid('param').id, c.req.valid('json'), 'discard'),
  )
  app.openapi({ ...saveCard, middleware: renew }, (c) =>
    decide(c, c.req.valid('param').id, c.req.valid('json'), 'save'),
  )
  app.openapi({ ...cardDecision, middleware: renew }, (c) =>
    decide(c, c.req.valid('param').id, c.req.valid('query'), 'check'),
  )
  return app
}
