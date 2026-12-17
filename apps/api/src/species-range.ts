import { createHash } from 'node:crypto'
import { AwsClient } from 'aws4fetch'
import { SpeciesRange } from '../../../packages/contracts/scans.js'

// A ring must close, enclose area and already be split at the date line.
// Otherwise a tiny range can paint most of the world in this projection.
function validRing(ring: number[][]) {
  let twiceArea = 0
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1]! as [number, number]
    const [u, v] = ring[i]! as [number, number]
    if (Math.abs(x - u) > 180) return false
    twiceArea += x * v - u * y
  }
  return twiceArea !== 0 && ring[0]![0] === ring.at(-1)![0] && ring[0]![1] === ring.at(-1)![1]
}

// Only the publication selects a key. Never fall back to the personal bucket
// or its credentials. A missing range must not block the owner's card.
export async function publishedRange(digest: unknown) {
  if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) return
  const {
    CATALOG_R2_BUCKET_URL: url,
    CATALOG_R2_ACCESS_KEY_ID: accessKeyId,
    CATALOG_R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env
  if (!url || !accessKeyId || !secretAccessKey) return
  try {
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
    const feature = SpeciesRange.parse(JSON.parse(new TextDecoder().decode(bytes)))
    const { source, precision } = feature.properties
    if ([source.en, source.zh, precision.en, precision.zh].some((text) => !text.trim())) return
    if (feature.geometry.coordinates.every((polygon) => polygon.every(validRing))) return feature
  } catch {
    return
  }
}
