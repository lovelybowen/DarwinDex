import type { Context } from 'hono'
import { z } from 'zod'
import {
  Batch,
  estimateBatch,
  Library,
  BatchAction,
  BatchHistory,
  CatalogInput,
  listBatches,
  createBatch,
  readBatch,
  retryBatch,
} from '@darwindex/contracts/api/admin'
import { controlledSource, controlledProfile, preset } from '@darwindex/ai/controlled-catalog'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { controlledScansEnabled } from '../../infrastructure/models.js'
import type { apiRouter } from '../../middleware/router.js'
import { produce } from './production.js'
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
    automatic = false,
  ) {
    const proposal = action && 'draft' in action ? action.draft : controlledSource(row.name, automatic)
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
      const input = start.parse(data)
      await run(db, input, action && 'module' in action ? action.module : 'all')
      if (automatic) {
        const updated = await read(session_hash, target)
        const id =
          updated && updated !== 'conflict' && updated[0]?.rows[row.line - 1]?.species?.speciesId
        if (id)
          await produce(db, session_hash, id, input.start, input.scientificName, {
            id: target,
            line: row.line,
          })
      }
    }
    return data
  }
  async function processRows(hash: string, batch: Detail, automatic = false) {
    for (const row of batch.rows) {
      if (row.state !== 'queued') continue
      try {
        if ((await advance(hash, batch.id, row, undefined, automatic)) === null) break
      } catch {
        continue
      }
    }
  }
  const unauthorized = (c: Context) => c.json({ code: 'unauthorized' } as const, 401)
  const conflict = (c: Context) => c.json({ code: 'conflict' } as const, 409)
  const missing = (c: Context) => c.json({ code: 'missing' } as const, 404)
  app.openapi(estimateBatch, async (c) => {
    const { data } = await db.rpc('species_library', { session_hash: session(c) }).throwOnError()
    if (!data) return unauthorized(c)
    if (!controlledScansEnabled()) return c.json({ code: 'unavailable' } as const, 503)
    const known = new Set(
      Library.parse(data).flatMap(({ record: r }) =>
        [r.scientificName, ...r.synonyms, ...r.sourceIds].map((x) => x.toLowerCase()),
      ),
    )
    let matched = 0,
      duplicates = 0
    const unresolved: string[] = []
    for (const name of c.req.valid('json').names) {
      const scientific = controlledProfile(name)?.scientificName ?? name
      const source = controlledSource(scientific, true)
      const key = scientific.toLowerCase()
      if (known.has(key)) {
        duplicates++
        continue
      }
      if (!source || known.has('gbif:' + source.source.externalId)) {
        unresolved.push(name)
        continue
      }
      known.add(key)
      known.add('gbif:' + source.source.externalId)
      matched++
    }
    return c.json({ matched, duplicates, unresolved, reserveMicros: matched * 52000 }, 200)
  })
  app.openapi(listBatches, async (c) => {
    const batches = await read(session(c))
    if (!batches || batches === 'conflict') return unauthorized(c)
    return c.json(BatchHistory.parse({ batches, preset }), 200)
  })
  async function detail(c: Context, id: string, names?: string[], action?: Action, automatic = false) {
    const hash = session(c)
    if ((names || action) && !controlledScansEnabled())
      return c.json({ code: 'unavailable' } as const, 503)
    const batches = await read(hash, id, names)
    if (!batches) return unauthorized(c)
    if (batches === 'conflict') return conflict(c)
    const batch = batches[0]
    if (!batch || batch.id !== id.toLowerCase()) return missing(c)
    if (names) void processRows(hash, batch, automatic)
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
    const { requestId, names, automatic } = c.req.valid('json')
    return detail(
      c,
      requestId,
      automatic ? names.map((n) => controlledProfile(n)?.scientificName ?? n) : names,
      undefined,
      automatic,
    )
  })
  app.openapi(retryBatch, (c) => detail(c, c.req.valid('param').id, undefined, c.req.valid('json')))
}
