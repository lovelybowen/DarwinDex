import { reportCall } from '../../../apps/api/src/scan-calls.js'
import { saveIllustration } from '../../../apps/api/src/illustration.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { admin, localSql } from '../../fixtures/services.js'
import { player, acceptedScan, readyCard } from '../../fixtures/player.js'
import { recovery, offlineTick } from '../../helpers/player.js'

test('discard revokes all access, removes stored content once and preserves quota and billing', async () => {
  const { p, id: observation } = await acceptedScan()
  await recovery.resume(observation)
  const path = 'observations/' + observation + '/'
  const query = '?instanceId=' + p.instanceId
  const { id } = await (await p.request(path + 'card' + query)).json()
  const key = { instanceId: p.instanceId, requestId: randomUUID() }
  const discard = () => p.request('cards/' + id + '/discard', { ...key, confirmed: true })
  const { data: scan } = await admin
    .from('player_scans')
    .select('photo_key,submission_id,upload_sha256,upload_bytes')
    .eq('id', observation)
    .single()
    .throwOnError()
  const keys = [
    scan.photo_key,
    'illustrations/players/' + observation,
    'incoming/players/' + p.id + '/' + scan.submission_id + '/' + scan.upload_sha256,
    'fixtures/receipts/' + observation + '/identification',
    'fixtures/receipts/' + observation + '/illustration',
  ]
  for (const name of keys) assert.ok(await privatePhotos().find(name))
  const oldBytes = await privatePhotos().read(keys[1]!)
  const body = { submissionId: scan.submission_id, sha256: scan.upload_sha256, bytes: scan.upload_bytes }
  assert.equal((await p.request('uploads', body)).status, 409)
  assert.equal((await p.request('cards/' + id + '/discard', key)).status, 400)
  assert.equal((await p.request('cards/' + id + '/discard', { ...key, confirmed: false })).status, 400)
  assert.equal(
    (await player().request('cards/' + id + '/discard', { ...key, confirmed: true })).status,
    404,
  )
  assert.equal(
    (await p.request('cards/' + id + '/discard', { ...key, instanceId: randomUUID(), confirmed: true }))
      .status,
    404,
  )
  const [a, b] = await Promise.all([discard(), discard()])
  assert.equal(a.status, 200)
  const result = await a.json()
  assert.partialDeepStrictEqual(result, { id, status: 'discarded', receipt: null })
  assert.ok(result.discardedAt)
  assert.deepEqual(await b.json(), result)
  assert.deepEqual(
    await (await p.request('cards/' + id + '?' + new URLSearchParams(key))).json(),
    result,
  )
  for (const asset of ['card', 'photo', 'illustration'])
    assert.equal((await p.request(path + asset + query)).status, 404)
  assert.equal((await p.request('cards/' + id + '/illustration')).status, 404)
  assert.equal((await p.request('cards/' + id + '/save', key)).status, 409)
  await assert.rejects(saveIllustration(observation, oldBytes), /Discarded scan/)
  await reportCall(observation, observation + '/illustration', 'saved')
  await recovery.resume(observation)
  await offlineTick()
  for (const name of keys) assert.equal(await privatePhotos().find(name), null)
  assert.partialDeepStrictEqual(await p.scanner(), {
    remaining: 4,
    used: 1,
    active: null,
    unread: false,
    collectedToday: 0,
  })
  assert.equal(
    localSql(
      `select stage,identification is null,micros,reconciled_at is not null,
      (select count(*) from public.player_growth where player_id=:'owner'),
      (select count(*) from public.card_operations where card_id=:'card')
    from public.scan_tasks join public.scan_reservations using(observation_id) where observation_id=:'id'`,
      { owner: p.id, id: observation, card: id },
    ),
    'discarded|t|51000|t|0|1',
  )
  const next = await readyCard(p)
  assert.equal((await next.discard(key.requestId)).status, 409)
  assert.equal((await (await next.decision()).json()).status, 'pending')
})

test('discard retries a failed storage cleanup without reopening a released card', async () => {
  const { p, id, discard, observation } = await readyCard()
  const path = localSql("select photo_key from public.player_scans where id=:'id'", { id: observation })
  const prior = process.env.R2_SECRET_ACCESS_KEY
  try {
    process.env.R2_SECRET_ACCESS_KEY = 'invalid-fixture-key'
    const result = await discard()
    assert.equal(result.status, 200)
    assert.equal((await result.json()).status, 'discarded')
  } finally {
    process.env.R2_SECRET_ACCESS_KEY = prior
  }
  assert.ok(await privatePhotos().find(path))
  assert.equal(
    (await p.request('observations/' + observation + '/photo?instanceId=' + p.instanceId)).status,
    404,
  )
  localSql(
    `update public.player_scans set received_at=now()-interval '6 minutes' where id=:'observation';
    update public.card_discards set cleanup_at=now() where card_id=:'id'`,
    { observation, id },
  )
  await offlineTick()
  assert.equal(await privatePhotos().find(path), null)
  assert.equal(
    localSql("select cleaned_at is not null from public.card_discards where card_id=:'id'", { id }),
    't',
  )
})

test('a stale discard never deletes either a manual or an automatic collection', async () => {
  for (const expired of [false, true]) {
    const { p, id, discard, save, path, decision } = await readyCard()
    if (expired)
      localSql(
        "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
        { id },
      )
    else await save(randomUUID())
    const result = await (await discard()).json()
    assert.partialDeepStrictEqual(result, {
      status: 'collected',
      original: false,
      receipt: { method: expired ? 'automatic' : 'manual', totalXp: 60 },
    })
    assert.deepEqual(await (await discard()).json(), result)
    assert.deepEqual(await (await decision()).json(), result)
    assert.equal((await p.request(path + '/illustration')).status, 200)
    assert.equal(localSql("select count(*) from public.card_discards where card_id=:'id'", { id }), '0')
  }
})

test('a manual save racing discard leaves one durable disposition', async () => {
  const { id, p, save, discard } = await readyCard()
  const [d, s] = await Promise.all([discard(), save(randomUUID())])
  const result = await d.json()
  assert.ok(['collected', 'discarded'].includes(result.status))
  const collected = result.status === 'collected'
  assert.equal(s.status, 200)
  if (!collected) assert.deepEqual(await s.json(), result)
  assert.deepEqual(await (await discard()).json(), result)
  assert.equal(
    localSql(
      `select (select count(*) from public.card_discards where card_id=:'id')+
    (select count(*) from public.card_collections where card_id=:'id')`,
      { id },
    ),
    '1',
  )
  assert.partialDeepStrictEqual(await p.scanner(), {
    remaining: 4,
    used: 1,
    active: null,
    unread: collected,
  })
  assert.equal(
    localSql(`select not has_table_privilege('authenticated','public.card_discards','select')
    and not has_function_privilege('anon','public.pending_decision(uuid,text,uuid,uuid,uuid,text)','execute')
    and not has_function_privilege('authenticated','public.claim_discard_cleanup(uuid)','execute')`),
    't',
  )
})

test('save and discard cannot reuse a request ID for a different card in either direction', async () => {
  const a = await readyCard()
  const saved = await (await a.save()).json()
  assert.equal((await a.discard()).status, 409)
  const b = await readyCard(a.p)
  assert.equal((await b.discard(a.key.requestId)).status, 409)
  assert.deepEqual(await (await a.decision()).json(), saved)
  assert.equal((await (await b.decision()).json()).status, 'pending')
  const discarded = await (await b.discard()).json()
  const lateSave = randomUUID()
  assert.deepEqual(await (await b.save(lateSave)).json(), discarded)
  const c = await readyCard(a.p)
  assert.equal((await c.save(lateSave)).status, 409)
  assert.equal((await c.save(b.key.requestId)).status, 409)
  assert.deepEqual(await (await b.decision()).json(), discarded)
  assert.equal((await (await c.decision()).json()).status, 'pending')
})
