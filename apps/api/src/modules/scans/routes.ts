import {
  playerUpload,
  scanError,
  scanner,
  scanBalance,
  ScanBalance,
  scanOutcome,
  scanProgress,
  submission,
  submitScan,
} from '@darwindex/contracts/api/scans'
import { database } from '../../infrastructure/database.js'
import { playerAccess, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { scanIntake } from './commands.js'
import type { StartScan } from './dispatch.js'
import { findSubmission, outcome, progress, receipt, scannerState } from './queries.js'

export function scanRoutes(now: () => number, startScan?: StartScan) {
  const db = database()
  const app = apiRouter<PlayerEnv>((code, c) => scanError(code, c.get('submissionId')))
  const { renew, verify } = playerAccess(db)
  const { signUpload, receive } = scanIntake(db, startScan)

  app.openapi({ ...scanBalance, middleware: verify }, async (c) => {
    const serverTime = new Date(now()).toISOString()
    const { data } = await db
      .rpc('scan_availability', { owner_id: c.get('owner'), zone: c.get('zone'), decision: serverTime })
      .throwOnError()
    return c.json(ScanBalance.parse({ ...(typeof data === 'object' ? data : {}), serverTime }), 200)
  })
  app.openapi({ ...scanner, middleware: renew }, async (c) => {
    const { instanceId } = c.req.valid('query')
    return c.json(await scannerState(db, c.get('owner'), instanceId, c.get('zone'), now), 200)
  })
  app.openapi({ ...playerUpload, middleware: renew }, async (c) => {
    const upload = c.req.valid('json')
    c.set('submissionId', upload.submissionId)
    const putUrl = await signUpload(c.get('owner'), upload)
    if (!putUrl) return c.json(scanError('conflict', upload.submissionId), 409)
    return c.json({ putUrl }, 200)
  })
  app.openapi({ ...submission, middleware: renew }, async (c) => {
    const { id } = c.req.valid('param')
    c.set('submissionId', id)
    const row = await findSubmission(db, c.get('owner'), id)
    if (!row) return c.json(scanError('not_found', id), 404)
    return c.json(receipt(row), 200)
  })
  app.openapi({ ...submitScan, middleware: renew }, async (c) => {
    const body = c.req.valid('json')
    c.set('submissionId', body.submissionId)
    const result = await receive(c.get('owner'), c.get('sessionHash'), body)
    if (!('code' in result)) return c.json(result, 200)
    if (result.code === 'unauthorized') return c.json(scanError(result.code), 401)
    if (result.code === 'invalid_upload') return c.json(scanError(result.code, body.submissionId), 422)
    return c.json(scanError(result.code, body.submissionId), 409)
  })
  app.openapi({ ...scanOutcome, middleware: renew }, async (c) => {
    const result = await outcome(db, {
      owner: c.get('owner'),
      observationId: c.req.valid('param').id,
      instanceId: c.req.valid('query').instanceId,
    })
    if (!result) return c.json(scanError('not_found'), 404)
    return c.json(result, 200)
  })
  app.openapi({ ...scanProgress, middleware: renew }, async (c) => {
    const result = await progress(db, {
      owner: c.get('owner'),
      observationId: c.req.valid('param').id,
      instanceId: c.req.valid('query').instanceId,
    })
    if (!result) return c.json(scanError('not_found'), 404)
    return c.json(result, 200)
  })
  return app
}
