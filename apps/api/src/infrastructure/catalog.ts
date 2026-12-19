import { createHash } from 'node:crypto'
import { AwsClient } from 'aws4fetch'

type Kind = 'ranges' | 'artwork'
function object(kind: Kind, digest: string, write = false) {
  if (!/^[0-9a-f]{64}$/.test(digest)) return
  const url = process.env.CATALOG_R2_BUCKET_URL
  const accessKeyId = write ? process.env.CATALOG_R2_WRITE_KEY_ID : process.env.CATALOG_R2_ACCESS_KEY_ID
  const secretAccessKey = write
    ? process.env.CATALOG_R2_WRITE_SECRET
    : process.env.CATALOG_R2_SECRET_ACCESS_KEY
  if (!url || !accessKeyId || !secretAccessKey) return
  const bucket = new URL(url)
  const privateBucket = new URL(process.env.R2_BUCKET_URL!)
  if (
    bucket.origin === privateBucket.origin &&
    bucket.pathname.replace(/\/+$/, '') === privateBucket.pathname.replace(/\/+$/, '')
  )
    return
  const s3 = new AwsClient({ service: 's3', region: 'auto', retries: 0, accessKeyId, secretAccessKey })
  const key = kind + '/' + digest + (kind === 'ranges' ? '.geojson' : '.png')
  return { s3, url: bucket.href.replace(/\/+$/, '') + '/' + key }
}

export async function saveCatalogObject(kind: Kind, bytes: Buffer) {
  const digest = createHash('sha256').update(bytes).digest('hex')
  const target = object(kind, digest, true)
  if (!target) throw new Error('Catalog writer unavailable')
  const response = await target.s3.fetch(target.url, {
    method: 'PUT',
    body: new Uint8Array(bytes),
    headers: { 'Content-Type': kind === 'ranges' ? 'application/geo+json' : 'image/png' },
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  })
  await response.body?.cancel()
  if (!response.ok) throw new Error('Catalog upload failed')
  return digest
}

export function readCatalogRange(digest: string) {
  return readCatalogObject('ranges', digest)
}

export async function readCatalogObject(kind: Kind, digest: string) {
  const target = object(kind, digest)
  if (!target) return
  const response = await target.s3.fetch(target.url, {
    redirect: 'error',
    signal: AbortSignal.timeout(2000),
  })
  const length = Number(response.headers.get('content-length'))
  if (!response.ok || !length || length > 512 * 1024) {
    await response.body?.cancel()
    return
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (createHash('sha256').update(bytes).digest('hex') !== digest) return
  return bytes
}
