import { collectDue } from './modules/collection/index.js'
import { activeScan } from './modules/scans/index.js'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  scanError,
  scanner,
  playerUpload,
  submitScan,
  submission,
  DrawingStage,
  scanProgress,
  scanOutcome,
  ScanOutcome,
  ScanStage,
  Identification,
  ScanReceipt,
  ScannerState,
} from '@darwindex/contracts/api/scans'
import { database } from './infrastructure/database.js'
import { playerAccess, type PlayerEnv } from './middleware/player.js'
import { apiRouter } from './middleware/router.js'
import { privatePhotos } from './infrastructure/photos.js'

export function playerScans(now: () => number, startScan?: (id: string) => Promise<void>) {
  const db = database()
  const photos = privatePhotos()
  const app = apiRouter<PlayerEnv>((code, c) => scanError(code, c.get('submissionId')))
  const { renew } = playerAccess(db)
  function scans(owner: string) {
    return db
      .from('player_scans')
      .select(
        'id,submissionId:submission_id,receivedAt:received_at,remaining,instance_id,upload_sha256,upload_bytes',
      )
      .eq('player_id', owner)
  }
  async function dispatch(id: string, replay = false) {
    // The receipt is durable even if workflow dispatch is unavailable.
    try {
      if (!startScan) return
      if (replay) {
        const { data } = await db
          .from('scan_tasks')
          .select('player_scans!inner(id)')
          .eq('observation_id', id)
          .eq('stage', 'queued')
          .is('workflow_id', null)
          .is('player_scans.released_at', null)
          .maybeSingle()
          .throwOnError()
        if (!data) return
      }
      await startScan(id)
    } catch {
      console.warn('Scan dispatch pending')
    }
  }
  const receipt = (row: object) => ScanReceipt.parse({ ...row, status: 'queued', charged: 1 })
  app.openapi({ ...scanner, middleware: renew }, async (c) => {
    const owner = c.get('owner')
    const nextDeadline = await collectDue(db, owner)
    const serverTime = new Date(now()).toISOString()
    const { data } = await db
      .rpc('scanner_state', {
        owner_id: owner,
        browser_id: c.req.valid('query').instanceId,
        zone: c.get('zone'),
        decision: serverTime,
      })
      .throwOnError()
    return c.json(
      ScannerState.parse({
        ...(typeof data === 'object' ? data : {}),
        serverTime,
        nextDeadline,
      }),
      200,
    )
  })
  app.openapi({ ...playerUpload, middleware: renew }, async (c) => {
    c.set('submissionId', c.req.valid('json').submissionId)
    const { data: existing } = await scans(c.get('owner'))
      .eq('submission_id', c.req.valid('json').submissionId)
      .maybeSingle()
      .throwOnError()
    if (existing) return c.json(scanError('conflict', existing.submissionId), 409)
    const putUrl = await photos.sign('players/' + c.get('owner'), c.req.valid('json'))
    return c.json({ putUrl }, 200)
  })
  app.openapi({ ...submission, middleware: renew }, async (c) => {
    c.set('submissionId', c.req.valid('param').id)
    const { data } = await scans(c.get('owner'))
      .eq('submission_id', c.req.valid('param').id)
      .maybeSingle()
      .throwOnError()
    if (!data) return c.json(scanError('not_found', c.get('submissionId')), 404)
    return c.json(receipt(data), 200)
  })
  app.openapi({ ...submitScan, middleware: renew }, async (c) => {
    const owner = c.get('owner')
    const { discovery, ...upload } = c.req.valid('json')
    c.set('submissionId', upload.submissionId)
    const { data: prior } = await scans(owner)
      .eq('submission_id', upload.submissionId)
      .maybeSingle()
      .throwOnError()
    if (prior) {
      if (
        prior.instance_id !== upload.instanceId ||
        prior.upload_sha256 !== upload.sha256 ||
        prior.upload_bytes !== upload.bytes
      )
        return c.json(scanError('conflict', upload.submissionId), 409)
      await dispatch(prior.id, true)
      return c.json(receipt(prior), 200)
    }
    await collectDue(db, owner)
    // Each attempt owns a separate object. A losing race can only remove its own copy.
    const key = 'photos/players/' + owner + '/' + randomUUID()
    if (!(await photos.accept('players/' + owner, upload, key)))
      return c.json(scanError('invalid_upload', upload.submissionId), 422)
    const intake = {
      owner_id: owner,
      session_hash: c.get('sessionHash'),
      browser_id: upload.instanceId,
      submission: upload.submissionId,
      digest: upload.sha256,
      size_bytes: upload.bytes,
      asset_key: key,
    }
    const { data, error } = discovery
      ? await db.rpc('receive_located_scan', {
          ...intake,
          lat: discovery.latitude,
          lon: discovery.longitude,
        })
      : await db.rpc('receive_scan', intake)
    // Never delete on an ambiguous transport failure. The commit may have succeeded.
    if (error) {
      if (/^[0-9A-Z]{5}$/.test(error.code)) await photos.discard(key)
      throw error
    }
    const result = z
      .union([
        z.object({
          code: z.enum(['unauthorized', 'conflict', 'occupied', 'paused', 'budget', 'exhausted']),
        }),
        z.object({
          photoKey: z.string(),
          id: z.uuid(),
          submissionId: z.uuid(),
          receivedAt: z.string(),
          remaining: z.number(),
        }),
      ])
      .parse(data)
    if ('code' in result || result.photoKey !== key) await photos.discard(key)
    if ('code' in result) {
      if (result.code === 'unauthorized') return c.json(scanError('unauthorized'), 401)
      return c.json(scanError(result.code, upload.submissionId), 409)
    }
    if (result.photoKey === key) await dispatch(result.id)
    return c.json(receipt(result), 200)
  })
  function settledScan(owner: string, id: string, instance: string) {
    return db
      .from('player_scans')
      .select('id,scan_tasks!inner(stage,result_reason,result_species,settlement)')
      .eq('id', id)
      .eq('instance_id', instance)
      .eq('player_id', owner)
      .not('scan_tasks.settled_at', 'is', null)
      .maybeSingle()
      .throwOnError()
  }
  app.openapi({ ...scanOutcome, middleware: renew }, async (c) => {
    const { data } = await settledScan(
      c.get('owner'),
      c.req.valid('param').id,
      c.req.valid('query').instanceId,
    )
    if (!data) return c.json(scanError('not_found'), 404)
    const { result_reason, settlement, result_species } = data.scan_tasks
    return c.json(
      ScanOutcome.parse({ id: data.id, reason: result_reason, settlement, species: result_species }),
      200,
    )
  })
  app.openapi({ ...scanProgress, middleware: renew }, async (c) => {
    const { data } = await activeScan(
      db,
      {
        owner: c.get('owner'),
        observationId: c.req.valid('param').id,
        instanceId: c.req.valid('query').instanceId,
      },
      'id,scan_tasks!inner(stage,identification,drawing),player_cards(id)',
    )
    if (!data) {
      // Terminal outcomes release the camera slot and revoke the photo. A final
      // poll still needs to signal completion to the observing browser.
      const { data: ended } = await settledScan(
        c.get('owner'),
        c.req.valid('param').id,
        c.req.valid('query').instanceId,
      )
      if (!ended) return c.json(scanError('not_found'), 404)
      return c.json(
        { id: ended.id, stage: ScanStage.parse(ended.scan_tasks.stage), identification: null },
        200,
      )
    }
    const { stage, identification, drawing } = data.scan_tasks
    return c.json(
      {
        id: data.id,
        stage: ScanStage.parse(stage),
        drawing: drawing ? DrawingStage.parse(drawing) : undefined,
        cardId: data.player_cards?.id,
        identification: stage === 'identified' ? Identification.parse(identification) : null,
      },
      200,
    )
  })
  app.use('/v1/player/*', renew)
  return app
}
