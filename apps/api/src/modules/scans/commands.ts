import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Upload } from '@darwindex/contracts/api/observations'
import type { submitScan } from '@darwindex/contracts/api/scans'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import { collectDue } from '../collection/index.js'
import { dispatchScan, type StartScan } from './dispatch.js'
import { findSubmission, receipt } from './queries.js'

type Submission = z.infer<(typeof submitScan.request.body.content)['application/json']['schema']>

const postgresRollback = z.object({
  code: z.union([
    z.string().regex(/^(22|23)[0-9A-Z]{3}$/),
    z.enum(['40001', '40P01', '55P03', '57014', 'P0001', 'P0002', 'P0003', 'P0004']),
  ]),
  message: z.string(),
  details: z.string().nullable(),
  hint: z.string().nullable(),
})

const intakeResult = z.union([
  z.object({ code: z.enum(['unauthorized', 'conflict', 'occupied', 'paused', 'budget', 'exhausted']) }),
  z.object({
    photoKey: z.string(),
    id: z.uuid(),
    submissionId: z.uuid(),
    receivedAt: z.string(),
    remaining: z.number(),
  }),
])

export function scanIntake(db: DatabaseClient, startScan?: StartScan) {
  const photos = privatePhotos()

  async function stage(owner: string, key: string, incoming: boolean) {
    const { data } = await db
      .rpc('stage_private_upload', {
        owner_id: owner,
        object_key: key,
        incoming,
      })
      .throwOnError()
    return data
  }

  async function signUpload(owner: string, upload: Upload) {
    if (await findSubmission(db, owner, upload.submissionId)) return
    const path = 'players/' + owner
    if (await stage(owner, photos.incomingKey(path, upload), true)) return photos.sign(path, upload)
  }

  async function receive(owner: string, sessionHash: string, { discovery, ...upload }: Submission) {
    const prior = await findSubmission(db, owner, upload.submissionId)
    if (prior) {
      if (
        prior.instance_id !== upload.instanceId ||
        prior.upload_sha256 !== upload.sha256 ||
        prior.upload_bytes !== upload.bytes
      )
        return { code: 'conflict' } as const
      await dispatchScan(db, startScan, prior.id, 'replay')
      return receipt(prior)
    }

    await collectDue(db, owner)
    const key = 'photos/players/' + owner + '/v1/' + randomUUID()
    if (!(await stage(owner, key, false))) return { code: 'unauthorized' } as const
    if (!(await photos.accept('players/' + owner, upload, key)))
      return { code: 'invalid_upload' } as const

    const intake = {
      owner_id: owner,
      session_hash: sessionHash,
      browser_id: upload.instanceId,
      submission: upload.submissionId,
      digest: upload.sha256,
      size_bytes: upload.bytes,
      asset_key: key,
    }
    const { data, error, status } = discovery
      ? await db.rpc('receive_located_scan', {
          ...intake,
          lat: discovery.latitude,
          lon: discovery.longitude,
        })
      : await db.rpc('receive_scan', intake)
    if (error) {
      if (status >= 400 && status <= 500 && postgresRollback.safeParse(error).success)
        await photos.discard(key)
      throw new Error('Scan intake unavailable')
    }

    const result = intakeResult.parse(data)
    if ('code' in result || result.photoKey !== key) await photos.discard(key)
    else await dispatchScan(db, startScan, result.id, 'accepted')
    return 'code' in result ? result : receipt(result)
  }

  return { signUpload, receive }
}
