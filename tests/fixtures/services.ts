import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import type { createApp } from '../../apps/api/src/app.js'
import { Discovery, Ticket, Observation } from '../../packages/contracts/observations.js'
import { createClient } from '@supabase/supabase-js'
import { AwsClient } from 'aws4fetch'
import { createHash, randomUUID } from 'node:crypto'
import sharp from 'sharp'
import type { Database } from '../../apps/api/src/database.types.js'

const url = process.env.SUPABASE_URL
export const catalogBucket = process.env.CATALOG_R2_BUCKET_URL
export const bucket = process.env.R2_BUCKET_URL
const project = process.env.DARWINDEX_TEST_PROJECT
const isolated = /^darwindex-ci-[a-z0-9]{10}$/.test(project ?? '')
const ports = isolated ? '5642' : '5632'
if (
  (!isolated && project !== 'darwindex-t01') ||
  url !== `http://127.0.0.1:${ports}1` ||
  catalogBucket !== `http://127.0.0.1:${ports}3/catalog` ||
  bucket !== `http://127.0.0.1:${ports}3/observations`
) {
  throw new Error('Tests require the disposable local services')
}
// Matches the disposable RustFS bootstrap identity in storage.sh. Never exported to the app.
export const seedStorage = new AwsClient({
  service: 's3',
  region: 'us-east-1',
  accessKeyId: 'local-only',
  secretAccessKey: 'local-only-darwindex',
})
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

export async function submit(app: ReturnType<typeof createApp>) {
  const owner = await visitor()
  const { photo, upload } = await sample()
  const post = (path: string) =>
    app.request(path, {
      method: 'POST',
      headers: { authorization: owner.authorization, 'content-type': 'application/json' },
      body: JSON.stringify(upload),
    })
  const { putUrl } = Ticket.parse(await (await post('/v1/uploads')).json())
  assert.ok(
    (
      await fetch(putUrl, {
        method: 'PUT',
        body: new Uint8Array(photo),
        headers: { 'content-type': 'image/jpeg' },
      })
    ).ok,
  )
  const replay = () => post('/v1/observations')
  const receipt = Observation.parse(await (await replay()).json())
  const get = (path: string, guest = owner) =>
    app.request(path, { headers: { authorization: guest.authorization } })
  const path = '/v1/discoveries/' + receipt.id
  const read = async () => Discovery.parse(await (await get(path)).json())
  return { owner, get, read, path, receipt, replay }
}

export function localSql(input: string | Buffer, variables: Record<string, string> = {}) {
  const args = Object.entries(variables).flatMap(([name, value]) => ['-v', name + '=' + value])
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      `supabase_db_${project}`,
      'psql',
      '-U',
      'postgres',
      '-qAt',
      '-v',
      'ON_ERROR_STOP=1',
      ...args,
    ],
    { input, encoding: 'utf8' },
  ).trim()
}
