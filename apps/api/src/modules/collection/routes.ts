import {
  cardDecision,
  deleteCard,
  discardCard,
  saveCard,
  scanError,
} from '@darwindex/contracts/api/scans'
import type { Context } from 'hono'
import type { z } from 'zod'
import { database } from '../../infrastructure/database.js'
import { playerAccess, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { decideCard, deleteCollectedCard, type DecisionAction } from './commands.js'

export function collectionRoutes() {
  const db = database()
  const app = apiRouter<PlayerEnv>((code) => scanError(code))
  const { renew } = playerAccess(db)

  function failure(c: Context<PlayerEnv>, code: 'unauthorized' | 'not_found' | 'conflict') {
    return c.json(scanError(code), code === 'not_found' ? 404 : code === 'conflict' ? 409 : 401)
  }

  app.openapi({ ...deleteCard, middleware: renew }, async (c) => {
    const result = await deleteCollectedCard(db, {
      owner_id: c.get('owner'),
      session_hash: c.get('sessionHash'),
      target: c.req.valid('param').id,
      operation: c.req.valid('query').requestId,
      expected_copies: c.req.valid('query').copies,
    })
    if ('code' in result) return failure(c, result.code)
    return c.json(result, 200)
  })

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
    if ('code' in result) return failure(c, result.code)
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
