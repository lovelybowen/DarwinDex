import sharp from 'sharp'
import { z } from 'zod'
import {
  Library,
  AssetResult,
  readAssets,
  changeAssets,
  drawAssets,
} from '@darwindex/contracts/api/admin'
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
    const { width, height, pages, hasAlpha } = await image.metadata()
    if (!hasAlpha || !height || !width || (pages ?? 1) !== 1) return
    const alpha = await image.clone().extractChannel('alpha').stats()
    if ((alpha.channels.at(-1)?.min ?? 255) >= 128) return
    const size = 64
    const mask = await image
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .extractChannel('alpha')
      .raw()
      .toBuffer()
    const pixels = Buffer.alloc(size * size * 4)
    let filled = 0
    for (const [i, opacity] of mask.entries()) {
      if (opacity < 128) continue
      pixels.writeUInt32BE(0x111827ff, i * 4)
      filled++
    }
    if (filled < 16 || filled >= size * size * 0.95) return
    return sharp(pixels, { raw: { width: size, height: size, channels: 4 } })
      .resize(256, 256, { kernel: 'nearest' })
      .png()
      .toBuffer()
  } catch {
    return
  }
}

// Input objects must be pre-cleared cutouts in the private catalog bucket.
export async function approvedSilhouette(scientificName: string) {
  const raw = process.env.CATALOG_SILHOUETTE_REFERENCES
  if (!raw) return
  const references = z
    .array(
      z.object({
        scientificName: z.string(),
        digest: z.string().regex(/^[a-f0-9]{64}$/),
        rights: z.string().trim().min(1).max(500),
      }),
    )
    .parse(JSON.parse(raw))
  const matches = references.filter((row) => row.scientificName === scientificName)
  if (matches.length !== 1) return
  const { digest, rights } = matches[0]!
  const bytes = await readCatalogObject('artwork', digest)
  if (!bytes) return
  const silhouette = await normalize(Buffer.from(bytes).toString('base64'))
  if (!silhouette) return
  return { rights, files: { silhouette: await saveCatalogObject('artwork', silhouette) } }
}

export async function draw(db: DatabaseClient, task_id: string, scientificName?: string) {
  let files
  let charge
  try {
    const result = await controlledArtwork(scientificName)
    charge = result.charge
    if (result.silhouette)
      files = {
        silhouette: await saveCatalogObject('artwork', result.silhouette),
        rights: 'DarwinDex · Internal testing only / 仅限内部测试',
      }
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
    let scientificName: string | undefined
    if (changes && typeof changes === 'object' && 'action' in changes && changes.action === 'draw') {
      const rows = await db.rpc('species_library', { session_hash: session(c) }).throwOnError()
      if (!rows.data) return null
      scientificName = Library.parse(rows.data).find((x) => x.record.speciesId === target)?.record
        .scientificName
    }
    let data = await call(changes)
    if (data && typeof data === 'object' && 'start' in data) {
      await draw(db, z.uuid().parse(data.start), scientificName)
      data = await call()
    }
    if (!data) return null
    if (typeof data === 'object' && 'status' in data && data.status === 'missing') return 'missing'
    const result = AssetResult.parse(data)
    await Promise.all(
      [result.selected, result.candidate].map(async (pair) => {
        if (!pair) return
        pair.silhouette = await preview(pair.silhouette)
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
      if (!state.candidate?.silhouette || (state.selected && !state.selected.silhouette))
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
    const silhouette = await normalize(change.silhouette)
    if (!silhouette) return invalid()
    const files = { silhouette: await saveCatalogObject('artwork', silhouette) }
    return respond(c, await execute(c, id, { action, version, files }))
  })
}
