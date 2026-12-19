import { createHash } from 'node:crypto'
import { AwsClient } from 'aws4fetch'

export async function readCatalogRange(digest: string) {
  if (!/^[0-9a-f]{64}$/.test(digest)) return
  const {
    CATALOG_R2_BUCKET_URL: url,
    CATALOG_R2_ACCESS_KEY_ID: accessKeyId,
    CATALOG_R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env
  if (!url || !accessKeyId || !secretAccessKey) return
  const bucket = new URL(url)
  const privateBucket = new URL(process.env.R2_BUCKET_URL!)
  if (
    bucket.origin === privateBucket.origin &&
    bucket.pathname.replace(/\/+$/, '') === privateBucket.pathname.replace(/\/+$/, '')
  )
    return
  const s3 = new AwsClient({ service: 's3', region: 'auto', retries: 0, accessKeyId, secretAccessKey })
  const response = await s3.fetch(bucket.href.replace(/\/+$/, '') + '/ranges/' + digest + '.geojson', {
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
