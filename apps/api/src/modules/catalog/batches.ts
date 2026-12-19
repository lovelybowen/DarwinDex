import type { Context } from 'hono'
import { z } from 'zod'
import {
  Batch,
  BatchAction,
  BatchHistory,
  CatalogInput,
  listBatches,
  createBatch,
  readBatch,
  retryBatch,
} from '@darwindex/contracts/api/admin'
import { controlledSource, preset } from '@darwindex/ai/controlled-catalog'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { controlledScansEnabled } from '../../infrastructure/models.js'
import type { apiRouter } from '../../middleware/router.js'
import { run, start } from './suggestions.js'

type Action = z.infer<typeof BatchAction>
type Detail = z.infer<typeof Batch>

export function registerBatches(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  session: (c: Context) => string,
) {
  async function read(session_hash: string, target?: string, entries?: string[]) {
    const { data } = await db
      .rpc('read_catalog_batches', { session_hash, target, entries })
      .throwOnError()
    if (data === null || data === 'conflict') return data
    return z.array(Batch).parse(data)
  }
  async function advance(
    session_hash: string,
    target: string,
    row: Detail['rows'][number],
    action?: Action,
  ) {
    const proposal = action && 'draft' in action ? action.draft : controlledSource(row.name)
    const { data } = await db
      .rpc('advance_catalog_batch', {
        session_hash,
        target,
        position_in_batch: row.line,
        settings: preset,
        proposal: CatalogInput.shape.draft.parse(proposal),
        retry: action,
      })
      .throwOnError()
    if (data && typeof data === 'object') {
      await run(db, start.parse(data), action && 'module' in action ? action.module : 'all')
    }
    return data
  }
  async function processRows(hash: string, batch: Detail) {
    for (const row of batch.rows) {
      if (row.state !== 'queued') continue
      try {
        if ((await advance(hash, batch.id, row)) === null) break
      } catch {
        continue
      }
    }
  }
  const unauthorized = (c: Context) => c.json({ code: 'unauthorized' } as const, 401)
  const conflict = (c: Context) => c.json({ code: 'conflict' } as const, 409)
  const missing = (c: Context) => c.json({ code: 'missing' } as const, 404)
  app.openapi(listBatches, async (c) => {
    const batches = await read(session(c))
    if (!batches || batches === 'conflict') return unauthorized(c)
    return c.json(BatchHistory.parse({ batches, preset }), 200)
  })
  async function detail(c: Context, id: string, names?: string[], action?: Action) {
    const hash = session(c)
    if ((names || action) && !controlledScansEnabled())
      return c.json({ code: 'unavailable' } as const, 503)
    const batches = await read(hash, id, names)
    if (!batches) return unauthorized(c)
    if (batches === 'conflict') return conflict(c)
    const batch = batches[0]
    if (!batch || batch.id !== id.toLowerCase()) return missing(c)
    if (names) void processRows(hash, batch)
    if (!action) return c.json(batch, 200)
    const row = batch.rows[action.line - 1]
    if (!row) return missing(c)
    const result = await advance(hash, id, row, action)
    if (result === null) return unauthorized(c)
    if (result === 'conflict') return conflict(c)
    const updated = await read(hash, id)
    if (!updated || updated === 'conflict') return unauthorized(c)
    return c.json(updated[0]!, 200)
  }
  app.openapi(readBatch, (c) => detail(c, c.req.valid('param').id))
  app.openapi(createBatch, (c) => {
    const { requestId, names } = c.req.valid('json')
    return detail(c, requestId, names)
  })
  app.openapi(retryBatch, (c) => detail(c, c.req.valid('param').id, undefined, c.req.valid('json')))
}
