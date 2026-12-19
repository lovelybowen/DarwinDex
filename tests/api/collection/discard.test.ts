import { beforeReply } from '../../helpers/concurrency.js'
import { reportCall, saveIllustration } from '../../../apps/api/src/modules/scans/index.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { admin, localSql } from '../../fixtures/services.js'
import { player, acceptedScan, readyCard } from '../../fixtures/player.js'
import { growth, recovery, offlineTick, tickWithoutModels } from '../../helpers/player.js'

function reachCleanupDeadline(id: string, observation: string) {
  assert.equal(
    localSql(
      `begin;
    update public.player_scans set received_at=now()-interval '25 hours' where id=:'observation';
    update public.card_discards set discarded_at=now()-interval '24 hours',cleanup_at=now() where card_id=:'id';
    select final_pass from public.claim_discard_cleanup(:'id');
    update public.card_discards set cleanup_at=now() where card_id=:'id';
    commit;`,
      { observation, id },
    ),
    't',
  )
}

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
  assert.equal((await player(p.id).request('cards/' + id + '/original')).status, 404)
  assert.equal(
    (await p.request('observations/' + observation + '/photo?instanceId=' + p.instanceId)).status,
    404,
  )
  reachCleanupDeadline(id, observation)
  await tickWithoutModels()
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

test('deleting a collected card removes only that holding and preserves its avatar and historical awards', async () => {
  const first = await readyCard()
  const { p, id, observation, path } = first
  const requestId = randomUUID()
  const remove = (copies: number, actor = p, card = id, operation = randomUUID()) =>
    actor.request(
      'cards/' + card + '?confirm=delete&copies=' + copies + '&requestId=' + operation,
      undefined,
      actor.id,
      'DELETE',
    )
  assert.equal((await remove(1)).status, 404)
  localSql("insert into public.discovery_locations values(:'observation',45,-120)", { observation })
  await first.save()
  const { avatar } = await (await p.request('profile', { avatar: { cardId: id } })).json()
  const avatarPath = 'profile/avatar/' + avatar.version
  const copy = await (await p.request(avatarPath)).arrayBuffer()
  assert.ok(copy.byteLength)
  const other = await readyCard(p)
  await other.save()
  const { cards } = await (await p.request('profile?section=cards')).json()
  const detail = 'dex/' + cards[0].speciesId + '/cards?cardId=' + id
  assert.deepEqual((await (await p.request(detail)).json()).discovery, { latitude: 45, longitude: -120 })
  const art = path + '/illustration'
  const original = path + '/original'
  for (const url of [art, original]) assert.equal((await p.request(url)).status, 200)
  const bytes = Buffer.from(await (await p.request(art)).arrayBuffer())
  assert.equal((await p.request(path + '?copies=2', undefined, p.id, 'DELETE')).status, 400)
  assert.equal((await remove(2, player())).status, 404)
  assert.equal((await remove(1)).status, 409)
  const photo = localSql("select photo_key from public.player_scans where id=:'observation'", {
    observation,
  })
  const key = 'illustrations/players/' + observation
  assert.equal((await remove(2, p, id, first.key.requestId)).status, 409)
  let deletedAt: string
  const held = await beforeReply(
    new URL(process.env.R2_BUCKET_URL + '/' + photo).pathname,
    async () => p.request(original),
    async () => {
      const responses = await Promise.all([
        remove(2, p, id, requestId),
        remove(2, player(p.id), id, requestId),
      ])
      const result = await responses[0].json()
      assert.equal(result.remaining, other.id)
      assert.ok(result.deletedAt)
      deletedAt = result.deletedAt
      assert.deepEqual(await responses[1].json(), result)
    },
  )
  assert.equal(held.status, 404)
  assert.equal((await remove(2, p, other.id, requestId)).status, 409)
  assert.equal((await remove(1, p, id, requestId)).status, 409)
  for (const url of [detail, art, original, original + '?verify=1'])
    assert.equal((await p.request(url)).status, 404)
  assert.equal((await first.decision()).status, 404)
  assert.equal((await first.discard(randomUUID())).status, 404)
  assert.equal((await p.request('profile', { avatar: { cardId: id } })).status, 404)
  assert.equal(await privatePhotos().find(key), null)
  assert.equal(await privatePhotos().find(photo), null)
  await assert.rejects(saveIllustration(observation, bytes), /Discarded scan/)
  assert.equal(
    localSql("select count(*) from public.discovery_locations where observation_id=:'observation'", {
      observation,
    }),
    '0',
  )
  assert.partialDeepStrictEqual(await growth(p), { cards: 1, species: 1, totalXp: 60, unread: true })
  assert.equal((await p.request(other.path + '/original')).status, 200)
  assert.equal((await remove(2, p, other.id)).status, 409)
  assert.partialDeepStrictEqual(await (await remove(1, p, other.id)).json(), { remaining: null })
  assert.partialDeepStrictEqual(await growth(p), {
    today: { used: 2, cards: 0, discoveries: 1, xp: 60, thumbnails: [] },
    cards: 0,
    species: 0,
    totalXp: 60,
    streak: 1,
    unread: false,
  })
  assert.partialDeepStrictEqual(await (await p.request('profile?section=cards')).json(), {
    total: 0,
    avatar: { version: avatar.version, cardId: null },
  })
  assert.deepEqual(await (await p.request(avatarPath)).arrayBuffer(), copy)
  const again = await readyCard(p)
  assert.partialDeepStrictEqual(await (await again.save()).json(), {
    receipt: { copies: 1, dailyXp: 0, firstXp: 0, totalXp: 60 },
  })
  assert.deepEqual(await (await remove(2, p, id, requestId)).json(), {
    remaining: again.id,
    deletedAt: deletedAt!,
  })
  assert.equal(
    localSql(
      `select f.card_id,f.method,count(*) from public.first_discoveries f
     join public.collection_ledger l using(player_id,species_id)
     where f.player_id=:'owner' and l.method='manual' and l.deleted_at is not null group by f.card_id,f.method`,
      { owner: p.id },
    ),
    id + '|manual|2',
  )
  assert.partialDeepStrictEqual(await growth(p), { cards: 1, species: 1, totalXp: 60 })
})

test('deleting an automatic cover revokes access before the cleanup retry and restores the previous cover', async () => {
  const first = await readyCard()
  const { p } = first
  await first.save()
  await p.request(first.path + '/read', {})
  const { id, path, observation, discard } = await readyCard(p)
  localSql(
    "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
    { id },
  )
  assert.partialDeepStrictEqual(await (await discard()).json(), { receipt: { method: 'automatic' } })
  const grid = async () => (await (await p.request('dex')).json()).entries[0]
  assert.partialDeepStrictEqual(await grid(), { copies: 2, coverId: id, unread: true })
  const prior = process.env.R2_SECRET_ACCESS_KEY
  try {
    process.env.R2_SECRET_ACCESS_KEY = 'invalid-fixture-key'
    const removed = await p.request(
      path + '?confirm=delete&copies=2&requestId=' + randomUUID(),
      undefined,
      p.id,
      'DELETE',
    )
    assert.partialDeepStrictEqual(await removed.json(), { remaining: first.id })
  } finally {
    process.env.R2_SECRET_ACCESS_KEY = prior
  }
  const art = 'illustrations/players/' + observation
  assert.ok(await privatePhotos().find(art))
  assert.equal((await player(p.id).request(path + '/illustration')).status, 404)
  assert.equal((await p.request(path + '/illustration')).status, 404)
  assert.partialDeepStrictEqual(await grid(), { copies: 1, coverId: first.id, unread: false })
  reachCleanupDeadline(id, observation)
  await tickWithoutModels()
  assert.equal(await privatePhotos().find(art), null)
  assert.equal(
    localSql(
      "select method from public.collection_ledger where card_id=:'id' and deleted_at is not null",
      { id },
    ),
    'automatic',
  )
})
