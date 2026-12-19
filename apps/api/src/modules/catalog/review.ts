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

export async function inspect(row: Record<string, Json | undefined>) {
  const draft = DraftResult.parse({ ...(row.draft as object), ovr: null })
  const assets = AssetResult.parse(row.assets)
  const result = ReviewResult.parse({
    version: draft.version,
    assets: assets.version,
    revision: row.revision,
    current: row.current,
    decision: row.decision ?? undefined,
    receipt: row.receipt ?? undefined,
    blockers: row.blockers,
    retest: row.retest,
  })
  const { blockers } = result
  const { name, introduction, trait, stats, rarity, facts, clues } = draft.content
  const text = [name, introduction, trait, ...facts, ...clues].flatMap((x) => [x.en, x.zh])
  if (assets.distribution) {
    const feature = await publishedRange(assets.distribution.digest)
    if (!feature) blockers.push('range')
    else
      for (const label of [feature.properties.source, feature.properties.precision])
        text.push(label.en, label.zh)
  }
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
  return result
}

export function registerReview(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  session: (c: Context) => string,
) {
  async function review(c: Context, target: string, submission?: NonNullable<Result['decision']>) {
    for (const record_review of [false, true]) {
      const { data } = await db
        .rpc('catalog_review', { session_hash: session(c), target, submission, record_review })
        .throwOnError()
      if (!data || typeof data !== 'object' || Array.isArray(data))
        return c.json({ code: 'unauthorized' } as const, 401)
      if (data.status === 'missing') return c.json({ code: 'missing' } as const, 404)
      if (data.status === 'conflict')
        return c.json(
          {
            code: 'conflict' as const,
            version: Number(data.version),
            assets: Number(data.assets),
            revision: Number(data.revision),
          },
          409,
        )
      const result = await inspect(data)
      if (
        record_review ||
        !submission ||
        result.receipt ||
        (submission.outcome === 'approve' && result.blockers.length)
      )
        return c.json(result, 200)
    }
    throw Error('Invalid review state')
  }
  app.openapi(readReview, (c) => review(c, c.req.valid('param').id))
  app.openapi(submitReview, (c) => review(c, c.req.valid('param').id, c.req.valid('json')))
}
