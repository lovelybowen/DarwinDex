import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createApp } from '../apps/api/src/app.js'
import { Discovery, Ticket } from '../packages/contracts/observations.js'
import { admin, sample, visitor } from './fixtures.js'
import { jobs } from '../apps/api/src/jobs.js'
import { controlledModels } from '../packages/ai/controlled.js'
import { privatePhotos } from '../apps/api/src/photos.js'
import { readFileSync } from 'node:fs'

async function submit(app: ReturnType<typeof createApp>) {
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
  const receipt = await (await replay()).json()
  const get = (path: string, guest = owner) =>
    app.request(path, { headers: { authorization: guest.authorization } })
  const path = '/v1/discoveries/' + receipt.id
  const read = async () => Discovery.parse(await (await get(path)).json())
  return { owner, get, read, path, receipt, replay }
}

test('a saved observation has one private progress record and its old receipt stays readable', async () => {
  const app = createApp()
  const { get, read, path, receipt } = await submit(app)
  const other = await visitor()
  assert.equal((await get(path, other)).status, 404)
  assert.equal((await app.request(path)).status, 401)
  assert.equal((await get('/v1/discoveries/bad')).status, 400)
  const item = await read()
  assert.deepEqual(item, {
    id: receipt.id,
    receivedAt: receipt.receivedAt,
    stage: 'queued',
    species: null,
    card: null,
  })
  assert.deepEqual(await (await get('/v1/discoveries')).json(), { observations: [item] })
  assert.deepEqual(await (await get('/v1/observations')).json(), { observations: [receipt] })
})

test('concurrent deliveries reveal the catalog name then issue one private D card', async () => {
  const { get, read, receipt, replay } = await submit(createApp())
  const models = controlledModels(privatePhotos())
  const calls: string[] = []
  const job = jobs(admin, privatePhotos(), {
    recognize(input) {
      calls.push('identify')
      return models.recognize(input)
    },
    draw(input) {
      calls.push('draw')
      return models.draw(input)
    },
  })
  const id = receipt.id
  await Promise.all([job.recognize(id), job.recognize(id)])
  const pending = await read()
  assert.equal(pending.species?.scientificName, 'Felis catus')
  assert.equal(pending.stage, 'drawing')
  assert.equal(pending.card, null)
  await Promise.all([job.draw(id), job.draw(id)])
  const result = await read()
  assert.equal(result.stage, 'ready')
  assert.ok(result.card)
  await job.recognize(id)
  await job.draw(id)
  assert.deepEqual(calls, ['identify', 'draw'])
  assert.deepEqual(await read(), result)
  assert.deepEqual(await (await replay()).json(), receipt)
  const path = '/v1/cards/' + result.card.id + '/illustration'
  const image = await get(path)
  assert.equal(image.headers.get('content-type'), 'image/png')
  assert.match(image.headers.get('cache-control') ?? '', /no-store/)
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), readFileSync('poc/card-detail/art/01D.png'))
  const other = await visitor()
  assert.equal((await get(path, other)).status, 404)
  assert.ok((await other.client.from('cards').select()).error)
  assert.ok((await other.client.rpc('issue_card', { task: id, artwork: 'x', version: 'x' })).error)
})

test('a failed workflow start is retried by task id, without losing the receipt', async () => {
  const ids: string[] = []
  const app = createApp(async (id: string) => {
    ids.push(id)
    if (ids.length === 1) throw new Error('Unavailable')
  })
  const { receipt, replay, read } = await submit(app)
  assert.deepEqual(ids, [receipt.id, receipt.id])
  await read()
  assert.deepEqual(ids, [receipt.id, receipt.id])
  assert.equal(receipt.status, 'queued')
  assert.deepEqual(await (await replay()).json(), receipt)
  assert.deepEqual(ids, [receipt.id, receipt.id])
})

test('an unknown drawing result is kept for review, never paid for twice', async () => {
  let attempts = 0
  const photos = privatePhotos()
  const job = jobs(admin, photos, {
    ...controlledModels(photos),
    async draw() {
      attempts++
      throw new Error('Accepted but response lost')
    },
  })
  const { receipt, read } = await submit(createApp())
  for (let i = 0; i < 2; i++) {
    await job.recognize(receipt.id)
    await job.draw(receipt.id)
  }
  const result = await read()
  assert.equal(result.stage, 'review')
  assert.equal(result.species?.scientificName, 'Felis catus')
  assert.equal(result.card, null)
  assert.equal(attempts, 1)
})

test('a malformed drawing reply cannot publish an external URL as a card', async () => {
  const photos = privatePhotos()
  const job = jobs(admin, photos, {
    ...controlledModels(photos),
    async draw() {
      return { key: 'https://invalid.example/drawing', version: 'sample' }
    },
  })
  const { receipt, read } = await submit(createApp())
  await job.recognize(receipt.id)
  await job.draw(receipt.id)
  const result = await read()
  assert.equal(result.stage, 'review')
  assert.equal(result.card, null)
})

test('a temporary photo failure leaves the step safe to retry before recognition', async () => {
  const { receipt, read } = await submit(createApp())
  const photos = privatePhotos()
  const job = jobs(
    admin,
    {
      ...photos,
      async read() {
        throw new Error('temporarily unavailable')
      },
    },
    controlledModels(photos),
  )
  await assert.rejects(job.recognize(receipt.id))
  assert.equal((await read()).stage, 'queued')
  await jobs(admin, photos, controlledModels(photos)).recognize(receipt.id)
  assert.equal((await read()).stage, 'drawing')
})

test('reading progress does not dispatch a stranded task, replay uses its original id', async () => {
  const starts: string[] = []
  const app = createApp(async (id) => {
    starts.push(id)
    if (starts.length <= 2) throw new Error('Unavailable')
  })
  const { read, receipt, replay } = await submit(app)
  assert.equal((await read()).stage, 'queued')
  assert.deepEqual(starts, [receipt.id, receipt.id])
  assert.deepEqual(await (await replay()).json(), receipt)
  assert.deepEqual(starts, [receipt.id, receipt.id, receipt.id])
})
