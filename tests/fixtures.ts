import { createClient } from '@supabase/supabase-js'
import { AwsClient } from 'aws4fetch'
import { createHash, randomUUID } from 'node:crypto'
import sharp from 'sharp'
import type { Database } from '../apps/api/src/database.types.js'

const url = process.env.SUPABASE_URL
export const bucket = process.env.R2_BUCKET_URL
if (url !== 'http://127.0.0.1:56321' || bucket !== 'http://127.0.0.1:56323/observations') {
  throw new Error('Tests require the disposable local services')
}
export const storage = new AwsClient({
  service: 's3',
  region: 'auto',
  accessKeyId: process.env.R2_ACCESS_KEY_ID!,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
})
const options = { auth: { persistSession: false, autoRefreshToken: false } }
export const admin = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)
export async function visitor(eligible = true) {
  const client = createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    options,
  )
  const { data, error } = await client.auth.signInAnonymously()
  if (error || !data.session) throw error
  const id = data.session.user.id
  if (eligible) await admin.from('eligible_guests').insert({ owner_id: id }).throwOnError()
  return { id, client, authorization: 'Bearer ' + data.session.access_token }
}
export async function sample() {
  const photo = await sharp({ create: { width: 48, height: 32, channels: 3, background: 'orange' } })
    .jpeg()
    .toBuffer()
  return { photo, upload: reference(photo) }
}
export function reference(photo: Buffer) {
  return {
    submissionId: randomUUID(),
    bytes: photo.length,
    sha256: createHash('sha256').update(photo).digest('hex'),
  }
}
