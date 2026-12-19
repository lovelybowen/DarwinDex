import sharp from 'sharp'
import { z } from 'zod'
import { AssetResult, readAssets, changeAssets, drawAssets } from '@darwindex/contracts/api/admin'
import type { Context } from 'hono'
import type { Json } from '../../database.types.js'
import type { DatabaseClient } from '../../infrastructure/database.js'
import type { apiRouter } from '../../middleware/router.js'
import { controlledScansEnabled, controlledArtwork } from '../../infrastructure/models.js'
import { saveCatalogObject, readCatalogObject } from '../../infrastructure/catalog.js'
import { parseRange, publishedRange } from '../../species-range.js'

async function normalize(encoded?: string) {
  if (!encoded) return
  const input = Buffer.from(encoded, 'base64')
  if (
    input.toString('base64') !== encoded ||
    !input.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
  )
    return
  try {
    const image = sharp(input, { limitInputPixels: 2048 ** 2, failOn: 'warning' })
    const { width, height, pages } = await image.metadata()
    if (width !== height || (pages ?? 1) > 1) return
    const png = await image.png().toBuffer()
    if (png.length <= 512 * 1024) return png
  } catch {
    return
  }
}

async function saveFiles(illustration?: Buffer, silhouette?: Buffer) {
  return {
    illustration: illustration && (await saveCatalogObject('artwork', illustration)),
    silhouette: silhouette && (await saveCatalogObject('artwork', silhouette)),
  }
}

async function draw(db: DatabaseClient, task_id: string) {
  let files
  let charge
  try {
    const result = await controlledArtwork()
    charge = result.charge
    files = await saveFiles(result.illustration, result.silhouette)
  } finally {
    await db.rpc('finish_catalog_drawing', { task_id, files, charge }).throwOnError()
  }
}

async function preview(digest?: string) {
  if (!digest) return
  const bytes = await readCatalogObject('artwork', digest).catch(() => undefined)
  if (!bytes) return
  return Buffer.from(bytes).toString('base64')
}

export function registerAssets(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  session: (c: Context) => string,
) {
  async function execute(c: Context, target: string, changes?: Json) {
    const call = async (input?: Json) =>
      (
        await db
          .rpc('catalog_assets', { session_hash: session(c), target, changes: input })
          .throwOnError()
      ).data
    let data = await call(changes)
    if (data && typeof data === 'object' && 'start' in data) {
      await draw(db, z.uuid().parse(data.start))
      data = await call()
    }
    if (!data) return null
    if (typeof data === 'object' && 'status' in data && data.status === 'missing') return 'missing'
    const result = AssetResult.parse(data)
    await Promise.all(
      [result.selected, result.candidate].map(async (pair) => {
        if (!pair) return
        ;[pair.illustration, pair.silhouette] = await Promise.all([
          preview(pair.illustration),
          preview(pair.silhouette),
        ])
      }),
    )
    const range = result.distribution
    if (range) {
      const feature = await publishedRange(range.digest)
      range.geojson = feature ? JSON.stringify(feature) : null
    }
    return result
  }
  const respond = (c: Context, result: Awaited<ReturnType<typeof execute>>) => {
    if (!result) return c.json({ code: 'unauthorized' } as const, 401)
    if (result === 'missing') return c.json({ code: 'missing' } as const, 404)
    return result.status === 'ok' ? c.json(result, 200) : c.json(result, 409)
  }
  app.openapi(readAssets, async (c) => respond(c, await execute(c, c.req.valid('param').id)))
  app.openapi(drawAssets, async (c) => {
    const id = c.req.valid('param').id
    if (!controlledScansEnabled()) {
      const state = await execute(c, id)
      if (!state || state === 'missing') return respond(c, state)
      return c.json({ code: 'unavailable' } as const, 503)
    }
    return respond(c, await execute(c, id, { action: 'draw', ...c.req.valid('json') }))
  })
  app.openapi(changeAssets, async (c) => {
    const id = c.req.valid('param').id
    const change = c.req.valid('json')
    const { action, version } = change
    if (action === 'hide') return respond(c, await execute(c, id, change))
    const state = await execute(c, id)
    if (!state || state === 'missing') return respond(c, state)
    if (state.version !== version) return respond(c, { ...state, status: 'conflict' })
    const invalid = () => c.json({ code: 'invalid_request' } as const, 400)
    if (action === 'select') {
      if (
        [state.candidate, state.selected].some(
          (pair) => pair && (!pair.illustration || !pair.silhouette),
        )
      )
        return respond(c, { ...state, status: 'conflict' })
      return respond(c, await execute(c, id, change))
    }
    if (action === 'range') {
      const feature = parseRange(change.geojson)
      if (!feature) return invalid()
      const bytes = Buffer.from(JSON.stringify(feature))
      if (bytes.length > 512 * 1024) return invalid()
      const digest = await saveCatalogObject('ranges', bytes)
      return respond(
        c,
        await execute(c, id, {
          action,
          version,
          distribution: { record: change.record, digest, geojson: null },
        }),
      )
    }
    const illustration = await normalize(change.illustration)
    const silhouette = await normalize(change.silhouette)
    if ((change.illustration && !illustration) || (change.silhouette && !silhouette)) return invalid()
    const files = await saveFiles(illustration, silhouette)
    return respond(c, await execute(c, id, { action, version, files }))
  })
}
