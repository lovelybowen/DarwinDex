// Run the rollback-only SQL rehearsal with real objects in disposable RustFS.
// fixtures.ts rejects non-local endpoints before we touch either service.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { bucket, localSql, sample, storage } from '../fixtures/services.js'
import { privatePhotos } from '../../apps/api/src/infrastructure/photos.js'

const owner = randomUUID()
const ready = randomUUID()
const { photo, upload } = await sample()
const artwork = readFileSync('tests/fixtures/01D.png')
const assets = privatePhotos()
const submissions = Array.from({ length: 6 }, () => randomUUID())
const originals = submissions.map((id) => `photos/${owner}/${id}/${upload.sha256}`)
const image = `illustrations/${ready}/illustration.png`

async function verify(keys: string[]) {
  assert.deepEqual(keys.sort(), [...originals, image].sort())
  for (const key of keys) {
    assert.deepEqual(Buffer.from(await assets.read(key)), key === image ? artwork : photo)
  }
}

try {
  for (const key of originals) {
    const result = await storage.fetch(bucket + '/' + key, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: new Uint8Array(photo),
    })
    assert.ok(result.ok)
  }
  await assets.save(image, artwork)
  await verify([...originals, image])
  const output = localSql(readFileSync(0), {
    guest: owner,
    ready,
    submissions: '{' + submissions.join(',') + '}',
    digest: upload.sha256,
    size: String(upload.bytes),
  })
  const [clean, legacy, ...keys] = output.split('\n')
  assert.equal(clean, 'clean-install')
  assert.equal(legacy, 'guest-upgrade')
  await verify(keys)
  console.log(clean)
  console.log(legacy)
  console.log('Guest cutover verified with six private photos and one illustration')
} finally {
  for (const key of [...originals, image]) {
    await storage.fetch(bucket + '/' + key, { method: 'DELETE' })
  }
}
