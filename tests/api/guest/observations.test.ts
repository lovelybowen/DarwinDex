import { admin, bucket, reference, sample, storage, visitor } from '../../fixtures/services.js'
import { Journal, Observation, Ticket } from '../../../packages/contracts/observations.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createApp } from '../../../apps/api/src/app.js'

const app = createApp()

test('private journal rejects an unauthenticated request', async () => {
  const response = await app.request('/v1/observations')
  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { code: 'unauthorized' })
  assert.match(response.headers.get('cache-control') ?? '', /no-store/)
})

function request(authorization: string, body?: unknown, path = '/v1/observations') {
  return app.request(path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('a new guest cannot self-grant shooting rights or read another journal', async () => {
  const { authorization, client, id } = await visitor(false)
  assert.ok((await client.from('eligible_guests').insert({ owner_id: id })).error)
  assert.deepEqual(await (await request(authorization)).json(), { observations: [] })
  const { upload } = await sample()
  assert.equal((await request(authorization, upload, '/v1/uploads')).status, 403)
  assert.equal((await request(authorization, upload)).status, 403)
  assert.equal((await request(authorization, { ...upload, owner: id, eligible: true })).status, 400)
  assert.equal((await request('Bearer invalid')).status, 401)
})

async function put(authorization: string, { upload, photo }: Awaited<ReturnType<typeof sample>>) {
  const response = await request(authorization, upload, '/v1/uploads')
  assert.equal(response.status, 200)
  const { putUrl } = Ticket.parse(await response.json())
  assert.equal(new URL(putUrl).searchParams.get('X-Amz-Expires'), '300')
  const sent = await fetch(putUrl, {
    method: 'PUT',
    body: new Uint8Array(photo),
    headers: { 'Content-Type': 'image/jpeg' },
  })
  assert.ok(sent.ok, 'signed upload rejected: ' + sent.status)
  assert.equal((await fetch(putUrl.split('?')[0]!)).status, 403)
}

test('only the owner sees one queued observation after concurrent replays', async () => {
  const owner = await visitor()
  const other = await visitor()
  const file = await sample()
  const { upload } = file
  await put(owner.authorization, file)
  assert.equal((await request(other.authorization, upload)).status, 422)
  const start = Date.now()
  const receipts = await Promise.all(
    [1, 2, 3].map(async () => {
      const result = await request(owner.authorization, upload)
      assert.equal(result.status, 200)
      return Observation.parse(await result.json())
    }),
  )
  const first = receipts[0]!
  assert.ok(Date.parse(first.receivedAt) >= start - 1000)
  assert.deepEqual(receipts, [first, first, first])
  assert.deepEqual(Journal.parse(await (await request(owner.authorization)).json()).observations, [
    first,
  ])
  assert.deepEqual(await (await request(other.authorization)).json(), { observations: [] })
  assert.ok((await other.client.from('observations').select().eq('id', first.id)).error)
  assert.ok(
    (
      await other.client.rpc('receive_observation', {
        guest: owner.id,
        submission: upload.submissionId,
        digest: upload.sha256,
        size_bytes: upload.bytes,
      })
    ).error,
  )
  assert.equal((await request(owner.authorization, { ...upload, bytes: 1 })).status, 409)
  await admin.from('eligible_guests').delete().eq('owner_id', owner.id).throwOnError()
})

test('missing, mismatched, malformed and truncated uploads leave the journal empty', async () => {
  const { authorization } = await visitor()
  const { photo, upload } = await sample()
  assert.equal((await request(authorization, upload)).status, 422)
  for (const file of [
    { photo: Buffer.alloc(photo.length), upload },
    { photo: Buffer.alloc(42), upload: reference(Buffer.alloc(42)) },
    { photo: photo.subarray(0, -8), upload: reference(photo.subarray(0, -8)) },
  ]) {
    await put(authorization, file)
    assert.equal((await request(authorization, file.upload)).status, 422)
  }
  assert.deepEqual(await (await request(authorization)).json(), { observations: [] })
})

test('even an upload bypassing H5 cannot put EXIF in the accepted photo', async () => {
  const { authorization } = await visitor()
  const photo = await sharp((await sample()).photo)
    .withExif({ IFD0: { Artist: 'synthetic' } })
    .jpeg()
    .toBuffer()
  assert.ok((await sharp(photo).metadata()).exif)
  const upload = { ...reference(photo), submissionId: 'ABCDEFAB-1234-4890-ABCD-ABCDEFABCDEF' as const }
  await put(authorization, { photo, upload })
  const result = await request(authorization, upload)
  assert.equal(result.status, 200)
  const { id } = Observation.parse(await result.json())
  const { data } = await admin
    .from('observations')
    .select('photo_key')
    .eq('id', id)
    .single()
    .throwOnError()
  const saved = await storage.fetch(bucket + '/' + data.photo_key)
  assert.equal(saved.status, 200)
  assert.equal((await sharp(await saved.arrayBuffer()).metadata()).exif, undefined)
})

test('invalid wire data is rejected before signing or accepting anything', async () => {
  const { authorization } = await visitor()
  const { upload } = await sample()
  for (const path of ['/v1/uploads', '/v1/observations']) {
    const text = await app.request(path, {
      method: 'POST',
      headers: { authorization, 'content-type': 'text/plain' },
      body: JSON.stringify(upload),
    })
    assert.equal(text.status, 400)
    for (const input of [
      { ...upload, bytes: 0 },
      { ...upload, bytes: 8388609 },
      { ...upload, sha256: 'bad' },
    ]) {
      const result = await request(authorization, input, path)
      assert.equal(result.status, 400)
      assert.deepEqual(await result.json(), { code: 'invalid_request' })
    }
  }
  assert.deepEqual(await (await request(authorization)).json(), { observations: [] })
})

test('a verified email identity cannot use the guest API even with a stale invitation', async () => {
  const email = crypto.randomUUID() + '@example.com'
  const password = crypto.randomUUID()
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  assert.ifError(error)
  const { client } = await visitor(false)
  const { data, error: loginError } = await client.auth.signInWithPassword({ email, password })
  assert.ifError(loginError)
  assert.ok(data.session)
  const token = 'Bearer ' + data.session.access_token
  await admin.from('eligible_guests').insert({ owner_id: data.user.id }).throwOnError()
  const { upload } = await sample()
  assert.equal((await request(token)).status, 401)
  assert.equal((await request(token, upload, '/v1/uploads')).status, 401)
  assert.equal((await request(token, upload)).status, 401)
})
