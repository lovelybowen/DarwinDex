import { SpeciesRange } from '../../../packages/contracts/scans.js'
import sharp from 'sharp'
import { AwsClient } from 'aws4fetch'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { Upload } from '../../../packages/contracts/observations.js'

// A ring must close, enclose area and already be split at the date line.
// Otherwise a tiny range can paint most of the world in this projection.
function validRing(ring: number[][]) {
  let twiceArea = 0
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1]! as [number, number]
    const [u, v] = ring[i]! as [number, number]
    if (Math.abs(y) > 90 || Math.abs(x - u) > 180) return false
    twiceArea += x * v - u * y
  }
  return twiceArea !== 0 && ring[0]![0] === ring.at(-1)![0] && ring[0]![1] === ring.at(-1)![1]
}

export function privatePhotos() {
  const env = z
    .object({
      R2_BUCKET_URL: z.url(),
      R2_ACCESS_KEY_ID: z.string().min(1),
      R2_SECRET_ACCESS_KEY: z.string().min(1),
    })
    .parse(process.env)
  const s3 = new AwsClient({
    service: 's3',
    region: 'auto',
    retries: 1,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  })
  function path(owner: string, upload: Upload) {
    return owner + '/' + upload.submissionId + '/' + upload.sha256
  }
  const temp = (owner: string, upload: Upload) => env.R2_BUCKET_URL + '/incoming/' + path(owner, upload)
  async function find(key: string) {
    const res = await s3.fetch(env.R2_BUCKET_URL + '/' + key)
    if (res.status === 404) return null
    if (!res.ok) throw new Error('Private asset lookup unavailable')
    return new Uint8Array(await res.arrayBuffer())
  }
  return {
    find,
    // Only a published content digest selects an object. No observer data is
    // sent to storage. Missing or malformed data must not hide the card.
    async range(digest: unknown) {
      if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) return
      try {
        const response = await s3.fetch(env.R2_BUCKET_URL + '/ranges/' + digest + '.geojson', {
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
    },
    async read(key: string) {
      const bytes = await find(key)
      if (!bytes) throw new Error('Private asset unavailable')
      return bytes
    },
    async saveFixtureReceipt(ref: string, body: Uint8Array) {
      const res = await s3.fetch(env.R2_BUCKET_URL + '/fixtures/receipts/' + ref, {
        method: 'PUT',
        headers: { 'If-None-Match': '*' },
        body: new Uint8Array(body),
      })
      if (!res.ok) throw new Error('Controlled receipt unavailable')
    },
    async save(key: string, bytes: Uint8Array, createOnly = false) {
      const png = await sharp(bytes).metadata()
      if (png.format !== 'png' || png.width !== png.height) throw new Error('Invalid sample')
      const res = await s3.fetch(env.R2_BUCKET_URL + '/' + key, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png', ...(createOnly ? { 'If-None-Match': '*' } : {}) },
        body: new Uint8Array(bytes),
      })
      if (!res.ok && !(createOnly && res.status === 412)) throw new Error('Private storage unavailable')
    },
    async sign(owner: string, upload: Upload) {
      const signed = await s3.sign(temp(owner, upload) + '?X-Amz-Expires=300', {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(upload.bytes) },
        aws: { signQuery: true, allHeaders: true },
      })
      return signed.url
    },
    async discard(key: string) {
      const response = await s3.fetch(env.R2_BUCKET_URL + '/' + key, { method: 'DELETE' })
      if (!response.ok) throw new Error('Photo cleanup unavailable')
    },
    async accept(owner: string, upload: Upload, playerKey?: string) {
      const response = await s3.fetch(temp(owner, upload))
      if (response.status === 404) return false
      if (!response.ok) throw new Error('Upload storage unavailable')
      if (Number(response.headers.get('Content-Length')) !== upload.bytes) {
        await response.body?.cancel()
        return false
      }
      const bytes = await response.arrayBuffer()
      if (createHash('sha256').update(new Uint8Array(bytes)).digest('hex') !== upload.sha256)
        return false
      let clean: Uint8Array<ArrayBuffer>
      try {
        const image = sharp(bytes, { limitInputPixels: 16_777_216, failOn: 'warning' })
        const metadata = await image.metadata()
        if (metadata.format !== 'jpeg') return false
        // Camera canvas output has no EXIF, XMP or IPTC. Reject these containers
        // before re-encoding, including unparsed APP1 and APP13 location tags.
        if (
          playerKey &&
          (metadata.exif ||
            metadata.xmp ||
            metadata.iptc ||
            Buffer.from(bytes).includes(Buffer.from([0xff, 0xe1])) ||
            Buffer.from(bytes).includes(Buffer.from([0xff, 0xed])))
        )
          return false
        clean = new Uint8Array(await image.autoOrient().jpeg({ quality: 94 }).toBuffer())
      } catch {
        return false
      }
      // A still-valid temporary PUT must never be able to overwrite the accepted photo.
      const saved = await s3.fetch(
        env.R2_BUCKET_URL + '/' + (playerKey ?? 'photos/' + path(owner, upload)),
        {
          method: 'PUT',
          headers: { 'Content-Type': 'image/jpeg' },
          body: clean,
        },
      )
      if (!saved.ok) throw new Error('Photo storage unavailable')
      return true
    },
  }
}
