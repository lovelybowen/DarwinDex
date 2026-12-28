import { GenerationResult } from '@darwindex/contracts/api/admin'
import { controlledProfile, preset } from '@darwindex/ai/controlled-catalog'
import type { DatabaseClient } from '../../infrastructure/database.js'
import type { Json } from '../../database.types.js'
import { approvedSilhouette, draw } from './assets.js'
import { run, start } from './suggestions.js'

// Re-read every head before applying a result. A new manual edit supersedes the job.
export async function produce(
  db: DatabaseClient,
  session_hash: string,
  target: string,
  jobId: string,
  scientificName: string,
  batch?: { id: string; line: number },
) {
  const profile = async () =>
    GenerationResult.parse({
      preset,
      ...((
        await db.rpc('catalog_suggestions', { session_hash, target, settings: preset }).throwOnError()
      ).data as object),
    })
  let state = await profile()
  if (state.job?.id !== jobId || state.job.version !== state.draft.version || state.job.version !== 1)
    return
  if (batch && state.job.failed.length === 1) {
    const module = state.job.failed[0]!
    const retry = await db
      .rpc('advance_catalog_batch', {
        session_hash,
        target: batch.id,
        position_in_batch: batch.line,
        settings: preset,
        retry: { requestId: crypto.randomUUID(), module, receipt: jobId, line: batch.line },
      })
      .throwOnError()
    const next = start.safeParse(retry.data)
    if (next.success) {
      await run(db, next.data, module)
      state = await profile()
      if (
        state.job?.id !== next.data.start ||
        state.job.version !== state.draft.version ||
        state.job.version !== 2
      )
        return
    }
  }
  const job = state.job
  if (!job || job.status !== 'complete') return
  const { guide, facts, clues, scores } = job.suggestions
  const { version, content } = state.draft
  const match = controlledProfile(scientificName)
  const changes = {
    version,
    content: {
      ...content,
      ...guide,
      facts: facts ?? [],
      clues: clues ?? [],
      stats: scores?.stats ?? content.stats,
      rarity: scores?.rarity ?? null,
      name: match?.name ?? content.name,
      categoryId: match?.categoryId ?? null,
    },
  }
  const { data } = await db.rpc('edit_catalog_draft', { session_hash, target, changes }).throwOnError()
  if (
    !data ||
    typeof data !== 'object' ||
    !('status' in data) ||
    data.status !== 'ok' ||
    job.failed.length
  )
    return
  const assets = async (changes?: Json) =>
    (await db.rpc('catalog_assets', { session_hash, target, changes }).throwOnError()).data
  const reference = await approvedSilhouette(scientificName)
  if (reference) {
    const uploaded = await assets({ action: 'upload', version: 0, files: reference.files })
    if (uploaded && typeof uploaded === 'object' && 'status' in uploaded && uploaded.status === 'ok')
      await assets({ action: 'select', version: 1, rights: reference.rights })
    return
  }
  const task = await assets({ action: 'draw', version: 0, requestId: jobId })
  if (!task || typeof task !== 'object' || !('start' in task) || typeof task.start !== 'string') return
  await draw(db, task.start, scientificName)
  const current = await assets()
  if (
    !current ||
    typeof current !== 'object' ||
    !('history' in current) ||
    !Array.isArray(current.history)
  )
    return
  const latest = current.history[0]
  if (
    latest &&
    typeof latest === 'object' &&
    'id' in latest &&
    latest.id === task.start &&
    latest.status === 'ready'
  )
    await assets({ action: 'select', version: 1, rights: 'Local test artwork · 本地测试素材' })
}
