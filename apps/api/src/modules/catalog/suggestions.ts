import {
  generateSuggestions,
  readSuggestions,
  GenerationResult,
  source,
  suggestionModules,
} from '@darwindex/contracts/api/admin'
import type { Context } from 'hono'
import { z } from 'zod'
import type { Json } from '../../database.types.js'
import type { DatabaseClient } from '../../infrastructure/database.js'
import type { apiRouter } from '../../middleware/router.js'
import { controlledScansEnabled } from '../../infrastructure/models.js'
import { catalogFixture, preset } from '@darwindex/ai/controlled-catalog'

export const start = z.object({ start: z.uuid(), scientificName: z.string(), source })
type Module = NonNullable<z.infer<typeof GenerationResult>['job']>['module']

export async function run(db: DatabaseClient, input: z.infer<typeof start>, part: Module) {
  let modules: Record<string, Json> | undefined
  let charge: number | undefined
  try {
    const result = await catalogFixture.generate(input, part)
    charge = result.charge
    modules = {}
    for (const [key, schema] of Object.entries(suggestionModules)) {
      if (part !== 'all' && part !== key) continue
      const parsed = schema.safeParse(result.output[key])
      if (parsed.success) modules[key] = parsed.data
    }
  } finally {
    await db.rpc('finish_catalog_generation', { task_id: input.start, modules, charge }).throwOnError()
  }
}

export function registerSuggestions(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  session: (c: Context) => string,
) {
  async function execute(
    c: Context,
    target: string,
    command?: { module: Module; version: number; requestId: string },
  ) {
    const session_hash = session(c)
    async function read(input?: typeof command, checked_source?: Json) {
      const { data } = await db
        .rpc('catalog_suggestions', {
          session_hash,
          target,
          command: input,
          checked_source,
          settings: preset,
        })
        .throwOnError()
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null
      if (data.status === 'missing') return 'missing' as const
      if ('start' in data) return start.parse(data)
      const checked = source.safeParse(data.source)
      return GenerationResult.parse({ ...data, source: checked.success ? checked.data : null, preset })
    }
    let result = await read()
    if (command && result && result !== 'missing' && 'draft' in result) {
      if (!controlledScansEnabled()) return c.json({ code: 'unavailable' } as const, 503)
      result = await read(command, result.source ?? undefined)
      if (result && result !== 'missing' && 'start' in result) {
        await run(db, result, command.module)
        result = await read(command)
      }
    }
    if (!result) return c.json({ code: 'unauthorized' } as const, 401)
    if (result === 'missing') return c.json({ code: 'missing' } as const, 404)
    if ('start' in result) throw new Error('Unexpected generation start')
    return result.status === 'ok' ? c.json(result, 200) : c.json(result, 409)
  }
  app.openapi(readSuggestions, (c) => execute(c, c.req.valid('param').id))
  app.openapi(generateSuggestions, (c) => execute(c, c.req.valid('param').id, c.req.valid('json')))
}
