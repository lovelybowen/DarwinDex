import { getCookie } from 'hono/cookie'
import { FeedbackPage, readFeedback, readFeedbackImage } from '@darwindex/contracts/api/admin'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import type { apiRouter } from '../../middleware/router.js'
import { key } from './attachments.js'

export function registerFeedback(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  digest: (token: string) => string,
) {
  app.openapi(readFeedback, async (c) => {
    const { player, from, until, page } = c.req.valid('query')
    const { data } = await db
      .rpc('admin_feedback', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        search_text: player ?? '',
        start_at: from,
        end_at: until,
        page_number: page,
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(FeedbackPage.parse(data), 200)
  })
  app.openapi(readFeedbackImage, async (c) => {
    const { id, assetId } = c.req.valid('param')
    const args = {
      session_hash: digest(getCookie(c, 'admin') ?? ''),
      feedback_id: id,
      asset_id: assetId,
    }
    const owner = async () => (await db.rpc('feedback_image_owner', args).throwOnError()).data
    const player = await owner()
    if (player === 'unauthorized') return c.json({ code: 'unauthorized' } as const, 401)
    if (!player) return c.json({ code: 'not_found' } as const, 404)
    const bytes = await privatePhotos().find(key(player, assetId))
    if (!bytes || (await owner()) !== player) return c.json({ code: 'not_found' } as const, 404)
    return c.body(bytes, 200, { 'Content-Type': 'image/jpeg' })
  })
}
