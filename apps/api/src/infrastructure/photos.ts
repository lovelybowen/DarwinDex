import sharp from 'sharp'
import { AwsClient } from 'aws4fetch'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { Upload } from '@darwindex/contracts/api/observations'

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
  const incomingKey = (owner: string, upload: Upload) => 'incoming/' + path(owner, upload)
  const temp = (owner: string, upload: Upload) => env.R2_BUCKET_URL + '/' + incomingKey(owner, upload)
  async function find(key: string) {
    const res = await s3.fetch(env.R2_BUCKET_URL + '/' + key)
    if (res.status === 404) return null
    if (!res.ok) throw new Error('Private asset lookup unavailable')
    return new Uint8Array(await res.arrayBuffer())
  }
  const receiptKey = (ref: string) => 'fixtures/receipts/' + ref
  async function discard(key: string) {
    const response = await s3.fetch(env.R2_BUCKET_URL + '/' + key, { method: 'DELETE' })
    if (!response.ok) throw new Error('Photo cleanup unavailable')
  }
  async function saveJpeg(key: string, body: Uint8Array<ArrayBuffer>) {
    const saved = await s3.fetch(env.R2_BUCKET_URL + '/' + key, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body,
    })
    if (!saved.ok) throw new Error('Photo storage unavailable')
  }
  return {
    find,
    incomingKey,
    saveJpeg,
    discardFixtureReceipt: (ref: string) => discard(receiptKey(ref)),
    findFixtureReceipt: (ref: string) => find(receiptKey(ref)),
    async read(key: string) {
      const bytes = await find(key)
      if (!bytes) throw new Error('Private asset unavailable')
      return bytes
    },
    async saveFixtureReceipt(ref: string, body: Uint8Array) {
      const res = await s3.fetch(env.R2_BUCKET_URL + '/' + receiptKey(ref), {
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
    discard,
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
      await saveJpeg(playerKey ?? 'photos/' + path(owner, upload), clean)
      return true
    },
  }
}
