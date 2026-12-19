import { activity } from '../../helpers/activity.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { beforeReply } from '../../helpers/concurrency.js'
import { app, player, readyCard, deletionReview, acceptedScan } from '../../fixtures/player.js'
import { collectedCard } from '../../fixtures/collection.js'
import { admin, localSql, sample } from '../../fixtures/services.js'
import { AdminScan, AdminScans, Budgets } from '../../../packages/contracts/admin.js'

function unusedBudgetDay() {
  const day_key = localSql(
    "select coalesce(min(budget_day),date '2000-01-01')-1 from public.scan_reservations",
  )
  const readDay = async () => {
    const { data } = await admin.rpc('daily_budget', { category: 'scan', day_key }).throwOnError()
    return Budgets.shape.scan.parse(data)
  }
  return { day_key, readDay }
}

function operator() {
  const actor = player()
  const token = randomUUID()
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('admin-login:' + token)
    .digest('hex')
  localSql(
    `insert into public.admin_grants(email) select email from auth.users where id=:'id';
    insert into public.admin_sessions(token_hash,grant_id,identity_id)
      select :'hash',g.id,u.id from public.admin_grants g join auth.users u using(email) where u.id=:'id'`,
    { id: actor.id, hash },
  )
  const read = (path: string, cookie = 'admin=' + token) =>
    app.request('/v1/admin/scans' + path, { headers: { cookie, origin: process.env.ADMIN_ORIGIN! } })
  const detail = async (id: string) => {
    const response = await read('/' + id)
    assert.equal(response.status, 200)
    const text = await response.text()
    assert.doesNotMatch(
      text,
      /latitude|longitude|coordinates|photo_key|illustration_key|https?:|location|photos\/|illustrations\/|provider_id|traits/i,
    )
    return AdminScan.parse(JSON.parse(text))
  }
  return {
    cookie: 'admin=' + token,
    read,
    detail,
    list: async (q: string) => AdminScans.parse(await (await read('?q=' + q)).json()),
    revoke: () =>
      localSql("delete from public.admin_grants where email=:'email'", {
        email: actor.id + '@example.test',
      }),
  }
}

test('scan photos require live access and leave a result for each original read', async () => {
  const { detail, read, revoke, cookie } = operator()
  const { p, observation, id, save } = await readyCard()
  const path = '/' + observation
  const photo = path + '/original'
  const art = path + '/illustration'
  const views = () =>
    localSql(
      "select result from public.original_views where observation_id=:'id' order by occurred_at",
      { id: observation },
    )
  const pending = await detail(observation)
  assert.equal(pending.outcome, 'pending')
  assert.equal(pending.cardId, id)
  assert.equal(pending.readable, true)
  assert.deepEqual(
    pending.calls.map((c) => c.step),
    ['identification', 'illustration'],
  )
  assert.ok(pending.calls.every((c) => c.model && c.sentAt && c.reportedAt))
  assert.equal((await read(art)).headers.get('content-type'), 'image/png')
  assert.equal(views(), '')
  const res = await read(photo)
  assert.equal(res.headers.get('content-type'), 'image/jpeg')
  assert.match(res.headers.get('cache-control')!, /no-store/)
  assert.ok((await res.arrayBuffer()).byteLength)
  assert.equal(views(), 'viewed')
  assert.equal((await save()).status, 200)
  const saved = await detail(observation)
  assert.equal(saved.outcome, 'manual')
  assert.equal((await read(photo)).status, 200)
  assert.equal(
    (
      await p.request(
        'cards/' + id + '?confirm=delete&copies=1&requestId=' + randomUUID(),
        undefined,
        p.id,
        'DELETE',
      )
    ).status,
    200,
  )
  const removed = await detail(observation)
  assert.ok(removed.deletedAt)
  assert.equal(removed.outcome, 'manual')
  assert.equal(removed.savedAt, saved.savedAt)
  assert.equal(removed.readable, false)
  for (const route of [photo, art]) assert.equal((await read(route)).status, 404)
  assert.equal(views(), 'viewed\nviewed\nunavailable')
  assert.deepEqual(
    (await activity(cookie, { object: observation })).items.map((row) => row.outcome),
    ['unavailable', 'viewed', 'viewed'],
  )
  const second = await readyCard(p)
  await second.discard()
  const discard = await detail(second.observation)
  assert.equal(discard.outcome, 'discarded')
  assert.ok(discard.discardedAt)
  assert.equal(discard.savedAt, null)
  assert.equal((await read('/' + second.observation + '/original')).status, 404)
  const live = await readyCard()
  const original = '/' + live.observation + '/original'
  assert.equal((await read(original, 'player=invalid')).status, 401)
  assert.equal((await read(original)).status, 200)
  const { id: auditId } = (await activity(cookie, { object: live.observation, result: 'success' }))
    .items[0]!
  const decision = await deletionReview(live.p)
  assert.equal((await live.p.request('account/deletions', decision)).status, 204)
  assert.equal((await read(original)).status, 404)
  assert.equal((await activity(cookie, { object: live.observation })).total, 0)
  assert.equal((await activity(cookie, { object: auditId })).items[0]!.object, null)
  assert.equal((await read('/' + live.observation)).status, 404)
  localSql(
    `update public.player_deletions set requested_at='2021-01-01Z',cleanup_due='2021-01-02Z' where player_id=:'id';
    select public.prepare_private_cleanup('2021-01-02Z')`,
    { id: live.p.id },
  )
  assert.equal(
    localSql("select player_id is null from public.player_scans where id=:'id'", {
      id: live.observation,
    }),
    't',
  )
  assert.equal((await read(original)).status, 404)
  const fresh = await readyCard()
  const key = localSql("select photo_key from public.player_scans where id=:'id'", {
    id: fresh.observation,
  })
  const intercepted = await beforeReply(
    new URL(process.env.R2_BUCKET_URL + '/' + key).pathname,
    async () => read('/' + fresh.observation + '/original'),
    async () => {
      revoke()
    },
  )
  assert.equal(intercepted.status, 401)
  for (const suffix of [
    '',
    '/' + fresh.observation,
    '/' + fresh.observation + '/original',
    '/' + fresh.observation + '/illustration',
  ])
    assert.equal((await read(suffix)).status, 401)
  assert.equal(
    localSql(
      "select result from public.original_views where administrator is not null and observation_id=:'id'",
      {
        id: fresh.observation,
      },
    ),
    'denied',
  )
})

test('scan history counts one receipt across retries, cross-day credit, late invoices and cleanup', async () => {
  const { detail, list, read } = operator()
  const p = player()
  const body = await p.put((await sample()).photo)
  const receive = async () => (await p.request('observations', body)).json()
  const { id } = await receive()
  assert.equal((await receive()).id, id)
  assert.equal((await detail(id)).balance, 'reserved')
  localSql(
    `update public.player_scans set received_at=now()-interval '1 day',game_day=game_day-1 where id=:'id';
    update public.scan_reservations set budget_day=budget_day-1 where observation_id=:'id';
    insert into public.scan_calls(observation_id,step,attempt,call_id,model,config_version,channel,status,actual_micros)
      values(:'id','identification',1,:'id'||'/1','Vision','v1','controlled','saved',2000),
      (:'id','illustration',1,:'id'||'/2','Art','v2','controlled','rejected',0),
      (:'id','illustration',2,:'id'||'/3','Art','v2','controlled','failed',null);
    update public.scan_tasks set stage='failed' where observation_id=:'id'`,
    { id },
  )
  const failed = await detail(id)
  assert.partialDeepStrictEqual(failed, {
    outcome: 'no_card',
    balance: 'carryover',
    reason: 'failed',
    paid: 2000,
    reviewing: 58000,
    reserved: 0,
    unknown: 1,
  })
  assert.ok(failed.creditDay && failed.gameDay < failed.creditDay)
  assert.equal(failed.budgetDay, failed.receivedAt.slice(0, 10))
  assert.deepEqual(
    failed.calls.map((c) => c.attempt),
    [1, 1, 2],
  )
  const invoice = "select public.record_scan_invoice(:'id',:'id'||'/3','test','{}',14000);"
  localSql(invoice + invoice, { id })
  assert.partialDeepStrictEqual(await detail(id), {
    balance: 'carryover',
    paid: 16000,
    reviewing: 0,
    unknown: 0,
  })
  assert.equal((await list(p.id)).total, 1)
  assert.equal((await list(id + '&outcome=failed&day=' + failed.budgetDay)).total, 1)
  const paused = {
    id: (await (await p.request('observations', await p.put((await sample()).photo))).json()).id,
  }
  localSql(
    `insert into public.scan_calls(observation_id,step,attempt,call_id,model,config_version,channel,status,actual_micros)
    values(:'id','identification',1,:'id'||'/1','Vision','v1','controlled','saved',2000),
      (:'id','illustration',1,:'id'||'/3','Art','v2','controlled','sent',null)`,
    paused,
  )
  const { day_key, readDay } = unusedBudgetDay()
  localSql("update public.scan_reservations set budget_day=:'day_key' where observation_id=:'id'", {
    ...paused,
    day_key,
  })
  assert.partialDeepStrictEqual(await detail(paused.id), { reserved: 58000, unknown: 0 })
  assert.equal((await detail(paused.id)).calls[1]?.billing, 'reserved')
  const active = await readDay()
  assert.partialDeepStrictEqual(active, {
    scans: 1,
    settled: 2000,
    reserved: 58000,
    reviewing: 0,
    unknownCalls: 0,
    available: active.limitMicros - 60000,
  })
  assert.deepEqual(active.ledger[1], {
    step: 'illustration',
    calls: 1,
    retries: 0,
    settled: null,
    reserved: 1,
    unknown: 0,
  })
  localSql("update public.scan_tasks set stage='paused' where observation_id=:'id'", paused)
  assert.partialDeepStrictEqual(await detail(paused.id), {
    balance: 'returned',
    reviewing: 58000,
    unknown: 1,
  })
  assert.equal((await detail(paused.id)).calls[1]?.billing, 'reviewing')
  const pending = await readDay()
  assert.partialDeepStrictEqual(pending, {
    scans: 1,
    settled: 2000,
    reserved: 0,
    reviewing: 58000,
    unknownCalls: 1,
    available: active.available,
  })
  assert.deepEqual(pending.ledger, [active.ledger[0], { ...active.ledger[1], reserved: 0, unknown: 1 }])
  localSql(invoice + invoice, paused)
  assert.equal((await detail(paused.id)).calls[1]?.billing, 'settled')
  const billed = await readDay()
  assert.partialDeepStrictEqual(billed, {
    scans: 1,
    settled: 16000,
    reserved: 0,
    reviewing: 0,
    unknownCalls: 0,
    available: active.limitMicros - 16000,
  })
  assert.deepEqual(billed.ledger, [
    active.ledger[0],
    { ...active.ledger[1], reserved: 0, settled: 14000 },
  ])
  assert.partialDeepStrictEqual(await detail(paused.id), {
    balance: 'returned',
    paid: 16000,
    reviewing: 0,
    unknown: 0,
  })
  const old = '/' + id + '/original'
  assert.equal((await read(old)).status, 200)
  localSql("update public.scan_tasks set cleanup_queued_at=now() where observation_id=:'id'", { id })
  assert.equal((await read(old)).status, 404)
  assert.equal((await detail(id)).readable, false)
  for (let i = 0; i < 9; i++) collectedCard(p, { deadline: new Date(Date.now() - 60000).toISOString() })
  const page = await list(p.id + '&outcome=automatic')
  assert.equal(page.items.length, 8)
  assert.equal(page.total, 9)
  const next = await list(p.id + '&outcome=automatic&after=' + encodeURIComponent(page.items[7]!.cursor))
  assert.equal(next.items.length, 1)
  const auto = await detail(next.items[0]!.scanId)
  assert.equal(Date.parse(auto.savedAt!) - Date.parse(auto.readyAt!), 1800000)
  assert.equal(auto.paid, null)
  assert.equal((await read('?after=bad')).status, 400)
})

test('UTC budgets retain an outstanding sent call after account deletion and scrubbing', async () => {
  const { day_key, readDay } = unusedBudgetDay()
  const empty = await readDay()
  assert.partialDeepStrictEqual(empty, {
    scans: 0,
    settled: 0,
    reserved: 0,
    reviewing: 0,
    unknownCalls: 0,
    available: empty.limitMicros,
  })
  assert.deepEqual(empty.ledger, [])
  const { p, id } = await acceptedScan()
  localSql("update public.scan_reservations set budget_day=:'day_key' where observation_id=:'id'", {
    id,
    day_key,
  })
  const held = await readDay()
  assert.partialDeepStrictEqual(held, { scans: 1, reserved: 60000, reviewing: 0, unknownCalls: 0 })
  assert.deepEqual(held.ledger, [])
  const ref = id + '/identification'
  await admin.rpc('prepare_scan_call', { task: id, phase: 'identification' }).throwOnError()
  await admin.rpc('send_scan_call', { task: id, ref }).throwOnError()
  assert.equal((await readDay()).ledger[0]?.reserved, 1)
  assert.equal((await p.request('account/deletions', await deletionReview(p))).status, 204)
  const pending = await readDay()
  assert.partialDeepStrictEqual(pending, {
    scans: 1,
    settled: 0,
    reserved: 0,
    reviewing: 60000,
    unknownCalls: 1,
    available: held.available,
  })
  assert.deepEqual(pending.ledger, [
    { step: 'identification', calls: 1, retries: 0, settled: null, reserved: 0, unknown: 1 },
  ])
  localSql(
    `update public.player_deletions set requested_at='2021-01-01Z',cleanup_due='2021-01-02Z' where player_id=:'owner';
    select public.prepare_private_cleanup('2021-01-02Z')`,
    { owner: p.id },
  )
  assert.equal(localSql("select player_id is null from public.player_scans where id=:'id'", { id }), 't')
  assert.deepEqual(await readDay(), pending)
  for (const amount of [3000, 8000])
    await admin
      .rpc('record_scan_invoice', { task: id, ref, provider: 'fixture', units: {}, amount })
      .throwOnError()
  const billed = await readDay()
  assert.partialDeepStrictEqual(billed, {
    scans: 1,
    settled: 3000,
    reserved: 0,
    reviewing: 0,
    unknownCalls: 0,
    available: empty.limitMicros - 3000,
  })
  assert.deepEqual(billed.ledger, [{ ...pending.ledger[0], settled: 3000, unknown: 0 }])
})
