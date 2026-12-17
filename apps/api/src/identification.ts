import { identifyPhoto, type Identify } from '../../../packages/jobs/identification.js'
import { database } from './database.js'
import { privatePhotos } from './photos.js'

export async function identifyScan(task: string, identify: Identify) {
  const db = database()
  const { data: key } = await db.rpc('claim_identification', { task }).throwOnError()
  if (!key) return

  let candidate = null
  try {
    candidate = await identifyPhoto(task, await privatePhotos().read(key), identify)
  } catch {
    // Unknown outcomes need reconciliation. Never pay for a second call on redelivery.
  }
  await db.rpc('record_identification', { task, candidate }).throwOnError()
}

export function controlledScansEnabled() {
  return (
    process.env.CONTROLLED_SPECIES === 'Felis catus' &&
    !process.env.VERCEL &&
    /^http:\/\/127\.0\.0\.1:56[34]21$/.test(process.env.SUPABASE_URL ?? '') &&
    /^http:\/\/127\.0\.0\.1:56[34]23\/observations$/.test(process.env.R2_BUCKET_URL ?? '')
  )
}
