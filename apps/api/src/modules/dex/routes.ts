import sharp from 'sharp'
import { readCatalogObject } from '../../infrastructure/catalog.js'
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
    const page = DexPage.parse(data)
    const rows = (data as { entries: { digest?: string }[] }).entries
    await Promise.all(
      page.entries.map(async (entry, index) => {
        const digest = rows[index]?.digest
        if (!digest || entry.coverId) return
        const bytes = await readCatalogObject('artwork', digest).catch(() => undefined)
        if (bytes)
          entry.silhouettePng = await sharp(bytes)
            .resize(156)
            .png()
            .toBuffer()
            .then((png) => png.toString('base64'))
            .catch(() => undefined)
      }),
    )
    return c.json(page, 200)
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
