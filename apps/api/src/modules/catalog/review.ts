import {
  AssetResult,
  DraftResult,
  readReview,
  ReviewResult,
  source,
  submitReview,
} from '@darwindex/contracts/api/admin'
import type { Context } from 'hono'
import type { z } from 'zod'
import type { Json } from '../../database.types.js'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { readCatalogObject } from '../../infrastructure/catalog.js'
import type { apiRouter } from '../../middleware/router.js'
import { publishedRange } from '../../species-range.js'

type Result = z.infer<typeof ReviewResult>

async function inspect(row: Record<string, Json | undefined>) {
  const draft = DraftResult.parse({ ...(row.draft as object), ovr: null })
  const assets = AssetResult.parse(row.assets)
  const result = ReviewResult.parse({
    version: draft.version,
    assets: assets.version,
    revision: row.revision,
    current: row.current,
    decision: row.decision ?? undefined,
    blockers: row.blockers,
    retest: row.retest,
  })
  const { blockers } = result
  const { name, introduction, trait, stats, rarity, facts, clues } = draft.content
  const text = [name, introduction, trait, ...facts, ...clues].flatMap((x) => [x.en, x.zh])
  if (text.some((value) => !value.trim())) blockers.push('language')
  if (
    text.some((value) =>
      /[\p{Cn}\p{Co}\p{Cs}\p{Cf}\uFFFD\u25a1\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value),
    )
  )
    blockers.push('glyphs')
  if (!draft.version || !rarity || stats.includes(null) || facts.length < 5 || clues.length < 3)
    blockers.push('profile')
  if (!source.safeParse(row.source).success && !blockers.includes('source')) blockers.push('source')
  const pair = assets.selected
  if (!pair?.rights?.trim()) blockers.push('rights')
  const files = await Promise.all(
    [pair?.illustration, pair?.silhouette].map(
      (key) => key && readCatalogObject('artwork', key).catch(() => undefined),
    ),
  )
  if (!files.every(Boolean)) blockers.push('artwork')
  if (assets.distribution && !(await publishedRange(assets.distribution.digest))) blockers.push('range')
  return result
}

export function registerReview(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  session: (c: Context) => string,
) {
  async function review(c: Context, target: string, submission?: NonNullable<Result['decision']>) {
    const call = async (input?: Json) => {
      const { data } = await db
        .rpc('catalog_review', { session_hash: session(c), target, submission: input })
        .throwOnError()
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null
      return data
    }
    const row = await call()
    if (!row) return c.json({ code: 'unauthorized' } as const, 401)
    if (row.status === 'missing') return c.json({ code: 'missing' } as const, 404)
    const result = await inspect(row)
    if (!submission) return c.json(result, 200)
    if (
      submission.version !== result.version ||
      submission.assets !== result.assets ||
      submission.revision !== result.revision
    )
      return c.json({ code: 'conflict' } as const, 409)
    if (submission.outcome === 'approve' && result.blockers.length) return c.json(result, 200)
    const saved = await call(submission)
    if (!saved) return c.json({ code: 'unauthorized' } as const, 401)
    if (saved.status === 'missing') return c.json({ code: 'missing' } as const, 404)
    if (saved.status === 'conflict') return c.json({ code: 'conflict' } as const, 409)
    return c.json(
      ReviewResult.parse({
        ...result,
        decision: saved.decision,
        current: saved.current,
        revision: saved.revision,
        retest: saved.retest,
        blockers: submission.outcome === 'return' ? result.blockers : saved.blockers,
      }),
      200,
    )
  }
  app.openapi(readReview, (c) => review(c, c.req.valid('param').id))
  app.openapi(submitReview, (c) => review(c, c.req.valid('param').id, c.req.valid('json')))
}
