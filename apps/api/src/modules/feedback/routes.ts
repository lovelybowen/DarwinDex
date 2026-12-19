import { feedbackAttachment, submitFeedback, scanError } from '@darwindex/contracts/api/scans'
import { database } from '../../infrastructure/database.js'
import { playerAccess, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { stageImage } from './attachments.js'

export function feedbackRoutes() {
  const db = database()
  const app = apiRouter<PlayerEnv>((code) => scanError(code))
  const { renew, authorized } = playerAccess(db)
  app.openapi({ ...feedbackAttachment, middleware: renew }, async (c) => {
    const image = await stageImage(db, c.get('owner'), c.req.valid('json').jpeg)
    if (!image) return c.json(scanError('invalid_request'), 400)
    if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.json(image, 200)
  })
  app.openapi({ ...submitFeedback, middleware: renew }, async (c) => {
    const { requestId, message, cardId, attachments } = c.req.valid('json')
    const { data } = await db
      .rpc('submit_feedback', {
        owner_id: c.get('owner'),
        session_hash: c.get('sessionHash'),
        operation: requestId,
        content: message,
        target: cardId,
        images: attachments,
      })
      .throwOnError()
    switch (data) {
      case 'sent':
        return c.json({ sent: true } as const, 200)
      case 'unauthorized':
        return c.json(scanError(data), 401)
      case 'not_found':
        return c.json(scanError(data), 404)
      case 'invalid_request':
        return c.json(scanError(data), 400)
      case 'conflict':
        return c.json(scanError(data), 409)
      default:
        return c.json(scanError('unavailable'), 503)
    }
  })
  return app
}
