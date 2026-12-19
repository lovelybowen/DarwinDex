import { beforeReply } from '../../helpers/concurrency.js'
import { cleanPrivateAssets } from '../../../apps/api/src/modules/retention/index.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { admin, localSql, sample } from '../../fixtures/services.js'
import { acceptedScan, player, readyCard, deletionReview } from '../../fixtures/player.js'
import { deletionCode } from '../../helpers/mail.js'
import { recovery } from '../../helpers/player.js'
import { identifyScan, illustrateScan, reportCall } from '../../../apps/api/src/modules/scans/index.js'
import { identifyFixture, illustrateFixture } from '../../../apps/api/src/infrastructure/models.js'
import { reconcileFee } from '../../../apps/api/src/modules/billing/index.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'

test('deletion requires a fresh session-bound code and a separate one-use decision', async () => {
  const { p, save, id, observation } = await readyCard()
  await save()
  const { avatar } = await (await p.request('profile', { avatar: { cardId: id } })).json()
  const keys = [
    localSql("select photo_key from public.player_scans where id=:'observation'", { observation }),
    'avatars/players/' + p.id + '/' + avatar.version,
    'illustrations/players/' + observation,
  ]
  for (const key of keys) assert.ok(await privatePhotos().find(key))
  const other = player(p.id)
  const owner = { id: p.id }
  const age = () =>
    localSql(
      "update public.deletion_challenges set issued_at=now()-interval '1 minute' where player_id=:'id'",
      owner,
    )
  const send = () => p.request('account/deletion-challenges', { language: 'zh' })
  const { challengeId } = await (await send()).json()
  const code = await deletionCode(p.id + '@example.test', 'zh')
  assert.equal((await send()).status, 429)
  const verify = 'account/deletion-verifications'
  assert.equal((await other.request(verify, { code, challengeId })).status, 422)
  for (let i = 0; i < 5; i++)
    assert.equal(
      (await (await p.request(verify, { code: '000000', challengeId })).json()).code,
      i < 4 ? 'wrong_code' : 'expired_code',
    )
  assert.equal((await p.request(verify, { code, challengeId })).status, 422)
  age()
  const first = await deletionReview(p)
  const decide = 'account/deletions'
  assert.equal((await other.request(decide, first)).status, 422)
  assert.equal((await p.request(decide, { confirmation: first.confirmation })).status, 400)
  assert.equal((await p.request(decide, { ...first, decision: 'keep' })).status, 204)
  assert.equal((await p.request(decide, first)).status, 422)
  const original = 'cards/' + id + '/original'
  for (const session of [p, other]) assert.equal((await session.request(original)).status, 200)
  age()
  const stale = await deletionReview(p)
  localSql(
    "update public.deletion_challenges set issued_at=now()-interval '10 minutes' where player_id=:'id'",
    owner,
  )
  assert.equal((await p.request(decide, stale)).status, 422)
  const discarded = await readyCard(p)
  const discardedPhoto = localSql("select photo_key from public.player_scans where id=:'observation'", {
    observation: discarded.observation,
  })
  const prior = process.env.R2_SECRET_ACCESS_KEY
  try {
    process.env.R2_SECRET_ACCESS_KEY = 'invalid-fixture-key'
    assert.equal((await discarded.discard()).status, 200)
  } finally {
    process.env.R2_SECRET_ACCESS_KEY = prior
  }
  const decision = await deletionReview(p)
  const replies = await Promise.all([p.request(decide, decision), p.request(decide, decision)])
  assert.deepEqual(replies.map((r) => r.status).sort(), [204, 401])
  for (const session of [p, other]) {
    for (const path of ['session', 'profile', original, 'cards/' + id + '/illustration'])
      assert.equal((await session.request(path)).status, 401)
  }
  assert.equal(
    localSql(
      `select disabled,retain_admin_identity,deleted_at=requested_at,
   cleanup_due=requested_at+interval '24 hours',backup_due=requested_at+interval '7 days'
   from public.players join public.player_deletions on player_id=id where id=:'id'`,
      owner,
    ),
    'f|f|t|t|t',
  )
  localSql(
    `update public.player_deletions set requested_at='2021-01-01Z',cleanup_due='2021-01-02Z'
    where player_id=:'id';
    update public.card_discards set cleanup_at=now() where card_id=:'discard';
    insert into public.discovery_locations values(:'observation',1,2)`,
    { ...owner, observation, discard: discarded.id },
  )
  try {
    process.env.R2_SECRET_ACCESS_KEY = 'invalid-fixture-key'
    assert.ok((await cleanPrivateAssets(admin, '2021-01-01T23:59:00Z')) > 0)
  } finally {
    process.env.R2_SECRET_ACCESS_KEY = prior
  }
  assert.equal(
    localSql(
      `select scrubbed_at is not null,cleaned_at is null,
    not exists(select from public.players where id=:'id'),
    not exists(select from auth.users where id=:'id'),
    not exists(select from public.discovery_locations where observation_id=:'observation')
    from public.player_deletions where player_id=:'id'`,
      { ...owner, observation },
    ),
    't|t|t|t|t',
  )
  assert.equal((await other.request(original)).status, 401)
  assert.ok(await privatePhotos().find(keys[0]!))
  assert.ok(await privatePhotos().find(discardedPhoto))
  assert.equal(
    localSql("select count(*) from public.claim_discard_cleanup(:'id')", { id: discarded.id }),
    '0',
  )
  const retry = () => cleanPrivateAssets(admin, '2021-01-02T00:00:00Z')
  assert.deepEqual(await Promise.all([retry(), retry()]), [0, 0])
  for (const key of [...keys, discardedPhoto]) assert.equal(await privatePhotos().find(key), null)
  assert.equal(
    localSql("select cleaned_at is not null from public.card_discards where card_id=:'id'", {
      id: discarded.id,
    }),
    't',
  )
  assert.equal(
    localSql(`select cleaned_at=cleanup_due from public.player_deletions where player_id=:'id'`, owner),
    't',
  )
  assert.equal(
    localSql(
      `select s.player_id is null,l.player_id is null,t.identification is null,
    s.photo_key not like '%'||:'id'||'%',count(*) from public.player_scans s
    join public.scan_tasks t on t.observation_id=s.id join public.scan_calls i using(observation_id)
    join public.player_cards c using(observation_id) join public.collection_ledger l on l.card_id=c.id
    where s.id=:'observation' group by s.id,l.card_id,t.observation_id`,
      { ...owner, observation },
    ),
    't|t|t|t|2',
  )
})

test('an in-flight illustration after account deletion can settle fees but cannot create a card', async () => {
  for (const arrival of ['before', 'during', 'after']) {
    const { p, id, check } = await acceptedScan()
    await identifyScan(id, identifyFixture)
    const decision = await deletionReview(p)
    const ref = id + '/illustration'
    let returned = false
    await illustrateScan(id, async (input) => {
      let image = arrival === 'before' ? await illustrateFixture(input) : undefined
      const result = await p.request('account/deletions', decision)
      localSql("update public.player_deletions set requested_at='2021-01-01Z' where player_id=:'id'", {
        id: p.id,
      })
      const clean = () => cleanPrivateAssets(admin, '2021-01-02T00:00:00Z')
      if (arrival === 'during') {
        await beforeReply(
          new URL(process.env.R2_BUCKET_URL + '/fixtures/receipts/' + ref).pathname,
          clean,
          async () => {
            image = await illustrateFixture(input)
          },
        )
      } else await clean()
      returned = result.status === 204
      return image ?? (await illustrateFixture(input))
    })
    assert.ok(returned)
    assert.equal((await check()).status, 401)
    await reportCall(id, ref, 'saved')
    assert.equal(await privatePhotos().find('illustrations/players/' + id), null)
    assert.equal(
      localSql("select count(*) from public.player_cards where observation_id=:'id'", { id }),
      '0',
    )
    for (const call of [ref, id + '/identification', ref]) await reconcileFee(admin, id, call, recovery)
    await cleanPrivateAssets(admin)
    assert.equal(await privatePhotos().find('fixtures/receipts/' + ref), null)
    assert.equal(
      localSql(
        "select micros,reconciled_at is not null from public.scan_reservations where observation_id=:'id'",
        { id },
      ),
      '51000|t',
      arrival,
    )
  }
})

test('deletion stops queued work and automatic collection without refunding or awarding a card', async () => {
  const { p, observation } = await readyCard()
  const other = player(p.id)
  const upload = await other.put((await sample()).photo)
  const { id } = await (await other.request('observations', upload)).json()
  assert.ok(id)
  await admin.rpc('prepare_scan_call', { task: id, phase: 'identification' }).throwOnError()
  const decision = await deletionReview(p)
  assert.equal((await p.request('account/deletions', decision)).status, 204)
  const sent = await admin
    .rpc('send_scan_call', { task: id, ref: id + '/identification' })
    .throwOnError()
  assert.equal(sent.data, false)
  localSql(
    "update public.player_cards set created_at=now()-interval '31 minutes',expires_at=now()-interval '1 minute' where observation_id=:'observation'",
    { observation },
  )
  await admin.rpc('collect_due', { owner_id: p.id }).throwOnError()
  assert.equal(
    localSql(
      `select micros,reconciled_at is not null,
   (select count(*) from public.card_collections where player_id=:'owner'),
   (select count(*) from public.scan_credits where player_id=:'owner')
   from public.scan_reservations where observation_id=:'id'`,
      { id, owner: p.id },
    ),
    '0|t|0|0',
  )
})
