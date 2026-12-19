import {
  previewRollback,
  confirmRollback,
  pauseSpecies,
  resumeSpecies,
  AvailabilityReceipt,
  listReleases,
  previewRelease,
  publishRelease,
  readRelease,
  readOperation,
  Batch,
  Publication,
  Releases,
} from '@darwindex/contracts/api/admin'
import type { Context } from 'hono'
import type { Json } from '../../database.types.js'
import type { DatabaseClient } from '../../infrastructure/database.js'
import type { apiRouter } from '../../middleware/router.js'
import { inspect } from './review.js'

export function registerReleases(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  session: (c: Context) => string,
) {
  const unauthorized = (c: Context) => c.json({ code: 'unauthorized' } as const, 401)
  app.openapi(listReleases, async (c) => {
    const { data } = await db
      .rpc('release_catalog', { session_hash: session(c), operation: 'list' })
      .throwOnError()
    return data ? c.json(Releases.parse(data), 200) : unauthorized(c)
  })
  async function release(
    c: Context,
    operation: 'preview' | 'publish' | 'detail' | 'lookup' | 'rollback-preview' | 'rollback',
    input: Json,
  ) {
    const call = async (checks?: Json) =>
      (
        await db
          .rpc('release_catalog', { session_hash: session(c), operation, input, checks })
          .throwOnError()
      ).data
    let data = await call()
    if (data && typeof data === 'object' && 'status' in data && data.status === 'inspect') {
      const checks: Json[] = []
      for (const [id, row] of Object.entries(data.reviews as Record<string, Record<string, Json>>)) {
        const result = await inspect(row)
        for (const reason of result.blockers) checks.push({ id, reason })
      }
      data = await call(checks)
    }
    if (!data || typeof data !== 'object' || !('status' in data)) return unauthorized(c)
    if (data.status === 'missing') return c.json({ code: 'missing' } as const, 404)
    if (data.status === 'conflict') return c.json({ code: 'conflict' } as const, 409)
    return c.json(Publication.parse(data), 200)
  }
  app.openapi(previewRelease, (c) => release(c, 'preview', c.req.valid('json')))
  app.openapi(publishRelease, (c) => release(c, 'publish', c.req.valid('json')))
  app.openapi(readRelease, (c) => release(c, 'detail', c.req.valid('param')))
  app.openapi(readOperation, async (c) => {
    const input = c.req.valid('param')
    const type = 'application/vnd.darwindex.batch+json'
    if (c.req.header('Accept') !== type) return release(c, 'lookup', input)
    const { data } = await db
      .rpc('read_catalog_batches', { session_hash: session(c), target: input.id })
      .throwOnError()
    if (!Array.isArray(data)) return unauthorized(c)
    if (!data.length) return c.json({ code: 'missing' } as const, 404)
    return c.json(Batch.parse(data[0]), 200, { 'Content-Type': type })
  })

  app.openapi(previewRollback, (c) => release(c, 'rollback-preview', c.req.valid('json')))
  app.openapi(confirmRollback, (c) => release(c, 'rollback', c.req.valid('json')))
  async function change(c: Context, action: 'pause' | 'resume', input: Json) {
    const { data } = await db
      .rpc('change_availability', {
        session_hash: session(c),
        action_name: action,
        input,
      })
      .throwOnError()
    if (!data || typeof data !== 'object' || !('status' in data)) return unauthorized(c)
    if (data.status === 'missing') return c.json({ code: 'missing' } as const, 404)
    if (data.status === 'conflict') return c.json({ code: 'conflict' } as const, 409)
    if (data.status === 'failed') return c.json({ code: 'unavailable' } as const, 503)
    return c.json(AvailabilityReceipt.parse(data), 200)
  }
  app.openapi(pauseSpecies, (c) =>
    change(c, 'pause', { ...c.req.valid('param'), ...c.req.valid('json') }),
  )
  app.openapi(resumeSpecies, (c) =>
    change(c, 'resume', { ...c.req.valid('param'), ...c.req.valid('json') }),
  )
}
