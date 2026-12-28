import { registerBatches } from './batches.js'
import { registerSuggestions } from './suggestions.js'
import { registerReleases } from './releases.js'
import { registerReview } from './review.js'
import { registerAssets } from './assets.js'
import { getCookie } from 'hono/cookie'
import type { Context } from 'hono'
import type { apiRouter } from '../../middleware/router.js'
import type { DatabaseClient } from '../../infrastructure/database.js'
import type { Json } from '../../database.types.js'
import {
  Library,
  readLibrary,
  RaritySuggestions,
  readRarity,
  draftRarity,
  CategoryResult,
  DraftResult,
  listCategories,
  createCategory,
  updateCategory,
  readDraft,
  updateDraft,
} from '@darwindex/contracts/api/admin'

export function registerEditing(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  digest: (token: string) => string,
) {
  const session = (c: Context) => digest(getCookie(c, 'admin') ?? '')
  registerAssets(app, db, session)
  registerSuggestions(app, db, session)
  registerBatches(app, db, session)
  registerReview(app, db, session)
  registerReleases(app, db, session)
  const unauthorized = (c: Context) => c.json({ code: 'unauthorized' } as const, 401)
  app.openapi(readRarity, async (c) => {
    const { data } = await db.rpc('rarity_suggestions', { session_hash: session(c) }).throwOnError()
    return data ? c.json(RaritySuggestions.parse(data), 200) : unauthorized(c)
  })
  app.openapi(draftRarity, async (c) => {
    const { data } = await db
      .rpc('draft_rarity', {
        session_hash: session(c),
        target: c.req.valid('param').id,
        proposal: c.req.valid('json'),
      })
      .throwOnError()
    if (!data) return unauthorized(c)
    if (typeof data !== 'object' || !('status' in data) || data.status !== 'ok')
      return c.json({ code: 'conflict' } as const, 409)
    return c.json({ version: DraftResult.shape.version.parse(data.version) }, 200)
  })
  async function categories(c: Context, settings?: Json, target?: string) {
    const { data } = await db
      .rpc('edit_categories', { session_hash: session(c), target, settings })
      .throwOnError()
    return data && CategoryResult.parse(data)
  }
  app.openapi(readLibrary, async (c) => {
    const { data } = await db.rpc('species_library', { session_hash: session(c) }).throwOnError()
    return data ? c.json(Library.parse(data), 200) : unauthorized(c)
  })
  app.openapi(listCategories, async (c) => {
    const result = await categories(c)
    return result ? c.json(result, 200) : unauthorized(c)
  })
  app.openapi(createCategory, async (c) => {
    const result = await categories(c, c.req.valid('json'))
    if (!result) return unauthorized(c)
    return result.status === 'ok' ? c.json(result, 200) : c.json(result, 409)
  })
  app.openapi(updateCategory, async (c) => {
    const result = await categories(c, c.req.valid('json'), c.req.valid('param').id)
    if (!result) return unauthorized(c)
    return result.status === 'ok' ? c.json(result, 200) : c.json(result, 409)
  })
  async function draft(c: Context, target: string, changes?: Json) {
    const { data } = await db
      .rpc('edit_catalog_draft', { session_hash: session(c), target, changes })
      .throwOnError()
    if (!data) return null
    if (typeof data !== 'object' || !('status' in data) || data.status === 'missing') return 'missing'
    const result = DraftResult.parse({ ...data, ovr: null })
    const stats = result.content.stats
    if (stats.every((n) => n !== null)) result.ovr = Math.round(stats.reduce((sum, n) => sum + n, 0) / 6)
    return result
  }
  app.openapi(readDraft, async (c) => {
    const result = await draft(c, c.req.valid('param').id)
    if (!result) return unauthorized(c)
    if (result === 'missing') return c.json({ code: 'missing' } as const, 404)
    return c.json(result, 200)
  })
  app.openapi(updateDraft, async (c) => {
    const result = await draft(c, c.req.valid('param').id, c.req.valid('json'))
    if (!result) return unauthorized(c)
    if (result === 'missing') return c.json({ code: 'missing' } as const, 404)
    return result.status === 'ok' ? c.json(result, 200) : c.json(result, 409)
  })
}
