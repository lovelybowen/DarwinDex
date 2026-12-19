import {
  activeIllustration,
  activePhoto,
  collectedIllustration,
  collectedOriginal,
  dexCard,
  pendingCard,
  scanError,
} from '@darwindex/contracts/api/scans'
import type { Context } from 'hono'
import { database } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import { playerAccess, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { collectedDetail, imageKey, pendingDetail, stillVisible, type CardSource } from './queries.js'

export function cardRoutes(now: () => number) {
  const db = database()
  const photos = privatePhotos()
  const app = apiRouter<PlayerEnv>((code) => scanError(code))
  const { verify, renew, photo, authorized } = playerAccess(db)

  app.openapi({ ...pendingCard, middleware: renew }, async (c) => {
    const card = await pendingDetail(
      db,
      {
        owner: c.get('owner'),
        observationId: c.req.valid('param').id,
        instanceId: c.req.valid('query').instanceId,
      },
      now,
    )
    if (!card) return c.json(scanError('not_found'), 404)
    if (card.discovery && !(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.json(card, 200)
  })
  app.openapi({ ...dexCard, middleware: renew }, async (c) => {
    const card = await collectedDetail(
      db,
      c.get('owner'),
      c.req.valid('param').speciesId,
      c.req.valid('query').cardId,
    )
    if (!card) return c.json(scanError('not_found'), 404)
    if (card.discovery && !(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.json(card, 200)
  })

  async function image(c: Context<PlayerEnv>, source: CardSource, kind: 'original' | 'illustration') {
    const key = await imageKey(db, source, kind)
    if (key === undefined) return c.json(scanError('not_found'), 404)
    const bytes = await photos.find(key)
    if (!bytes || !(await stillVisible(db, source))) return c.json(scanError('not_found'), 404)
    if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.body(bytes, 200, { 'Content-Type': kind === 'original' ? 'image/jpeg' : 'image/png' })
  }

  async function original(c: Context<PlayerEnv>, source: CardSource, verifyOnly: boolean) {
    if (!verifyOnly) return image(c, source, 'original')
    if ((await imageKey(db, source, 'original')) === undefined)
      return c.json(scanError('not_found'), 404)
    return c.body(null, 204)
  }

  app.openapi({ ...activeIllustration, middleware: verify }, (c) =>
    image(
      c,
      {
        owner: c.get('owner'),
        observationId: c.req.valid('param').id,
        instanceId: c.req.valid('query').instanceId,
      },
      'illustration',
    ),
  )
  app.openapi({ ...activePhoto, middleware: photo }, (c) =>
    original(
      c,
      {
        owner: c.get('owner'),
        observationId: c.req.valid('param').id,
        instanceId: c.req.valid('query').instanceId,
      },
      !!c.req.valid('query').verify,
    ),
  )
  app.openapi({ ...collectedIllustration, middleware: verify }, (c) =>
    image(c, { owner: c.get('owner'), cardId: c.req.valid('param').id }, 'illustration'),
  )
  app.openapi({ ...collectedOriginal, middleware: photo }, (c) =>
    original(
      c,
      { owner: c.get('owner'), cardId: c.req.valid('param').id },
      !!c.req.valid('query').verify,
    ),
  )
  return app
}
