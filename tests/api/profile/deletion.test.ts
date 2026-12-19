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
  const { p, save, id } = await readyCard()
  await save()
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
})

test('an in-flight illustration after account deletion can settle fees but cannot create a card', async () => {
  const { p, id, check } = await acceptedScan()
  await identifyScan(id, identifyFixture)
  const decision = await deletionReview(p)
  const ref = id + '/illustration'
  let returned = false
  await illustrateScan(id, async (input) => {
    const image = await illustrateFixture(input)
    const result = await p.request('account/deletions', decision)
    returned = result.status === 204
    return image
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
  assert.equal(
    localSql(
      "select micros,reconciled_at is not null from public.scan_reservations where observation_id=:'id'",
      { id },
    ),
    '51000|t',
  )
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
