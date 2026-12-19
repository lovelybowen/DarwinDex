import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { AwsClient } from 'aws4fetch'
import { bucket, catalogBucket, seedStorage, storage } from '../../fixtures/services.js'

test('private and catalog identities only access their own objects, catalog is read-only', async (t) => {
  const catalog = new AwsClient({
    service: 's3',
    region: 'auto',
    accessKeyId: process.env.CATALOG_R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.CATALOG_R2_SECRET_ACCESS_KEY!,
  })
  const writer = new AwsClient({
    service: 's3',
    region: 'auto',
    accessKeyId: process.env.CATALOG_R2_WRITE_KEY_ID!,
    secretAccessKey: process.env.CATALOG_R2_WRITE_SECRET!,
  })
  const key = '/ranges/' + randomUUID()
  const photo = bucket + key
  const range = catalogBucket + key
  for (const url of [photo, range]) {
    t.after(async () => {
      assert.ok((await seedStorage.fetch(url, { method: 'DELETE' })).ok)
    })
  }
  assert.ok((await storage.fetch(photo, { method: 'PUT', body: 'private' })).ok)
  assert.ok((await writer.fetch(range, { method: 'PUT', body: 'public' })).ok)
  for (const [client, url] of [
    [writer, photo],
    [writer, range],
    [storage, range],
    [catalog, photo],
    [catalog, range],
  ] as const) {
    for (const method of ['GET', 'PUT', 'DELETE']) {
      if (client === writer && url === range && method === 'PUT') continue
      if (client === catalog && url === range && method === 'GET') continue
      const response = await client.fetch(url, {
        method,
        body: method === 'PUT' ? 'overwrite' : undefined,
      })
      assert.equal(response.status, 403, method + ' ' + url)
      assert.match(await response.text(), /AccessDenied/)
    }
  }
  assert.equal(await (await storage.fetch(photo)).text(), 'private')
  assert.equal(await (await catalog.fetch(range)).text(), 'public')
  assert.ok((await storage.fetch(photo, { method: 'DELETE' })).ok)
})
