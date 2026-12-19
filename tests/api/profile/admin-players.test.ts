import { activity, activityRequest } from '../../helpers/activity.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { app, player, readyCard } from '../../fixtures/player.js'
import { localSql, sample } from '../../fixtures/services.js'
import { collectedCard } from '../../fixtures/collection.js'
import { AdminPlayers, AdminPlayer, AdminDex } from '../../../packages/contracts/admin.js'

test('admin lookup separates namesakes and reads only live cards with their original tier and source', async () => {
  const { p, id, observation, save } = await readyCard()
  const other = player()
  const email = p.id + '@example.test'
  const token = randomUUID()
  const name = 'Sam' + token.slice(0, 6)
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('admin-login:' + token)
    .digest('hex')
  localSql(
    `insert into public.admin_grants(email) values(:'email');
    insert into public.admin_sessions(token_hash,grant_id,identity_id)
      select :'hash',id,:'owner' from public.admin_grants where email=:'email';
    update public.players set nickname=:'name' where id in (:'owner',:'other');
    update public.players set disabled=true where id=:'other';`,
    { email, hash, owner: p.id, other: other.id, name },
  )
  const read = (path: string, cookie = 'admin=' + token, origin = process.env.ADMIN_ORIGIN!) =>
    app.request('/v1/admin/' + path, { headers: { cookie, origin } })
  const path = 'players/' + p.id
  const art = 'cards/' + id + '/illustration'
  const list = async (q: string) => AdminPlayers.parse(await (await read('players?q=' + q)).json())
  const dex = async () => AdminDex.parse(await (await read(path + '/dex')).json())
  const detail = async () => AdminPlayer.parse(await (await read(path)).json())
  for (const route of ['players', path, path + '/dex', art]) {
    assert.equal((await read(route, 'player=' + token)).status, 401)
    assert.equal((await read(route, 'admin=' + token, process.env.H5_ORIGIN)).status, 403)
  }
  assert.equal((await read('players?after=bad')).status, 400)
  const group = 'paging' + token.slice(0, 8)
  const add = (n: number) =>
    localSql(
      `with added as (
       insert into auth.users(id,email,email_confirmed_at)
       select gen_random_uuid(),gen_random_uuid()::text||'@example.test',now() from generate_series(1,:'n'::int)
       returning id
     ) insert into public.players(identity_id,nickname,time_zone) select id,:'group','UTC' from added`,
      { group, n: String(n) },
    )
  add(9)
  const batch = await list(group)
  assert.equal(batch.total, 9)
  assert.equal(batch.items.length, 8)
  assert.deepEqual(batch.filters, { q: group, access: 'all', days: 0 })
  const more = () => list(group + '&after=' + encodeURIComponent(batch.items[7]!.cursor))
  add(1)
  const tail = await more()
  assert.equal(tail.items.length, 1)
  assert.ok(batch.items.every((row) => row.id !== tail.items[0]?.id))
  localSql("update public.players set deleted_at=now() where id in (:'one',:'two')", {
    one: batch.items[0]!.id,
    two: batch.items[7]!.id,
  })
  assert.deepEqual((await more()).items, tail.items)
  assert.equal((await list(name + 'missing')).total, 0)
  assert.deepEqual(
    new Set((await list(name.toLowerCase())).items.map((x) => x.id)),
    new Set([p.id, other.id]),
  )
  assert.equal((await list(email.toUpperCase())).items[0]?.id, p.id)
  const disabled = (await list(name + '&access=disabled')).items
  assert.equal(disabled.length, 1)
  assert.equal(disabled[0]?.id, other.id)
  assert.ok(disabled[0]?.lastLoginAt)
  assert.equal((await read('players/' + other.id)).status, 200)
  assert.equal((await dex()).cards, 0)
  assert.equal((await read(art)).status, 404)
  assert.equal((await save()).status, 200)
  const deadline = new Date(Date.now() - 60000).toISOString()
  const automatic = collectedCard(p, { rarity: 'epic', deadline })
  assert.equal((await list(p.id)).items[0]?.cards, 2)
  const profile = await detail()
  assert.equal(profile.species, 1)
  assert.equal(profile.cards, 2)
  assert.equal(profile.items[0]?.scanId, observation)
  assert.equal(profile.items[0]?.outcome, 'manual')
  const page = await dex()
  assert.equal(page.species.length, 1)
  assert.deepEqual(
    page.items.map((row) => row.cardId),
    [id, automatic],
  )
  assert.equal(page.items[0]?.scanId, observation)
  const auto = page.items[1]!
  assert.equal(auto.outcome, 'automatic')
  assert.equal(auto.rarity, 'epic')
  assert.equal(Date.parse(auto.savedAt) - Date.parse(auto.readyAt), 1800000)
  assert.equal(Date.parse(auto.savedAt), Date.parse(deadline))
  const older = await read(path + '/dex?after=' + encodeURIComponent(page.items[0]!.cursor))
  assert.deepEqual(AdminDex.parse(await older.json()).items, [auto])
  const earlier = await read(path + '?after=' + encodeURIComponent(profile.items[0]!.cursor))
  assert.deepEqual(AdminPlayer.parse(await earlier.json()).items, profile.items.slice(1))
  const filtered = await read(path + '/dex?species=missing')
  assert.deepEqual(AdminDex.parse(await filtered.json()).items, [])
  assert.equal((await read(path + '/dex?after=bad')).status, 400)
  assert.equal((await read(path + '?after=bad')).status, 400)
  for (const route of ['players?q=' + name, path, path + '/dex']) {
    const res = await read(route)
    assert.match(res.headers.get('cache-control')!, /no-store/)
    assert.doesNotMatch(
      await res.text(),
      /latitude|longitude|original|storage|photo_key|illustration_key|https?:|location|coordinates/i,
    )
  }
  assert.equal((await read(art)).headers.get('content-type'), 'image/png')
  assert.equal(
    (
      await p.request(
        'cards/' + id + '?confirm=delete&copies=2&requestId=' + randomUUID(),
        undefined,
        p.id,
        'DELETE',
      )
    ).status,
    200,
  )
  assert.equal((await read(art)).status, 404)
  assert.equal((await dex()).cards, 1)
  assert.equal((await detail()).xp, profile.xp)
  assert.equal((await detail()).items[0]?.outcome, 'deleted')
  const delayed = randomUUID()
  localSql(
    `insert into public.player_scans(id,player_id,instance_id,submission_id,received_at,photo_key,
       upload_sha256,upload_bytes,game_day,remaining)
     select :'scan',id,gen_random_uuid(),gen_random_uuid(),now()-interval '1 day','fixture/photo/'||:'scan',
       repeat('0',64),1,(now() at time zone time_zone)::date-1,4 from public.players where id=:'owner';
     insert into public.scan_tasks(observation_id) values(:'scan');
     insert into public.scan_credits(player_id,game_day,source,source_id,quantity)
     select id,(now() at time zone time_zone)::date,'manual',gen_random_uuid(),2
     from public.players where id=:'owner'`,
    { owner: p.id, scan: delayed },
  )
  assert.equal((await detail()).items.find((row) => row.scanId === delayed)?.outcome, 'processing')
  localSql("update public.scan_tasks set stage='failed' where observation_id=:'scan'", { scan: delayed })
  const settled = await detail()
  assert.equal(settled.items.find((row) => row.scanId === delayed)?.outcome, 'no_card')
  assert.equal(settled.returned, 1)
  assert.equal(settled.grants, 2)
  assert.equal(settled.balance.extraRemaining, 3)
  localSql("update public.players set deleted_at=now() where id=:'owner'", { owner: p.id })
  assert.equal((await list(email)).total, 0)
  for (const route of [path, path + '/dex', 'cards/' + automatic + '/illustration'])
    assert.equal((await read(route)).status, 404)
  localSql("delete from public.admin_grants where email=:'email'", { email })
  for (const route of ['players', path, path + '/dex', art])
    assert.equal((await read(route)).status, 401)
})

test('daily grants replay only for the same administrator and preview, expire and cannot buy budget', async (t) => {
  const actor = player()
  const operator = actor.id + '@example.test'
  const token = randomUUID()
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('admin-login:' + token)
    .digest('hex')
  const { p } = await readyCard()
  localSql(
    `insert into public.admin_grants(email) values(:'operator');
    insert into public.admin_sessions(token_hash,grant_id,identity_id)
      select :'hash',id,:'actor' from public.admin_grants where email=:'operator'`,
    { operator, hash, actor: actor.id },
  )
  const send = (body: object, id = p.id, cookie = 'admin=' + token) =>
    app.request('/v1/admin/players/' + id + '/grants', {
      method: 'POST',
      headers: { cookie, origin: process.env.ADMIN_ORIGIN!, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const check = (requestId: string, id = p.id) =>
    app.request('/v1/admin/players/' + id + '/grants?requestId=' + requestId, {
      headers: { origin: process.env.ADMIN_ORIGIN!, cookie: 'admin=' + token },
    })
  const { resetAt, remaining } = await p.scanner()
  assert.equal(remaining, 4)
  const first = {
    requestId: randomUUID(),
    operator,
    before: 4,
    quantity: 2,
    reason: 'Field session',
    resetAt,
  }
  const privateReasons = [
    '31.2304、121.4737',
    '31.2304 / 121.4737',
    'N31.2304 E121.4737',
    'N 31.2304, E 121.4737',
    'N: 31.2304, E: 121.4737',
    '31.2304, −121.4737',
    'Scan failed at 31.2304, 121.4737.',
    '31.2304,121',
    '31,121.4737',
    '31,121',
    '121.4737 31.2304',
    'admin=' + 'a'.repeat(64),
  ]
  for (const bad of [
    { reason: '  ' },
    { reason: 'https://example.test/file' },
    { reason: '42.123, -122.111' },
    ...privateReasons.map((reason) => ({ reason })),
    { reason: '纬度 42.123 经度 -122.111' },
    { reason: 'lat=42.123 lng=-122.111' },
    { reason: '密码：测试' },
    { reason: 'Authorization: Basic sample' },
    { reason: 'Basic dGVzdDp0ZXN0' },
    { reason: '{"latitude":42.123,"longitude":-122.111}' },
    { reason: 'GPS: 42.123° N, 122.111° W' },
    { reason: '{"access_token":"sample"}' },
    { reason: '验证码 123456' },
    { reason: '\u200b' },
    { quantity: 0 },
    { quantity: 1.5 },
    { quantity: -2 },
  ])
    assert.equal((await send({ ...first, ...bad })).status, 400)
  assert.equal((await send(first, p.id, 'player=' + token)).status, 401)
  assert.equal((await send({ ...first, operator: p.id + '@example.test' })).status, 401)
  const grant = async (body: object) => {
    const res = await send(body)
    assert.equal(res.status, 200)
    return res.json()
  }
  const [one, replay] = await Promise.all([grant(first), grant(first)])
  assert.deepEqual(one, replay)
  assert.deepEqual(await (await check(first.requestId)).json(), one)
  assert.equal((await check(first.requestId, actor.id)).status, 404)
  const active = () =>
    localSql("select active_at from public.player_sessions where player_id=:'id'", { id: p.id })
  const seen = active()
  const balance = await p.request('scan-balance')
  assert.partialDeepStrictEqual(await balance.json(), {
    dailyRemaining: 4,
    extraRemaining: 2,
    remaining: 6,
  })
  assert.equal(active(), seen)
  assert.equal((await actor.request('scan-balance', undefined, p.id)).status, 403)
  assert.partialDeepStrictEqual(one.receipt, {
    requestId: first.requestId,
    before: 4,
    after: 6,
    resetAt,
    quantity: 2,
  })
  assert.equal((await p.scanner()).remaining, 6)
  assert.equal((await send({ ...first, reason: 'Another' })).status, 409)
  assert.equal((await send(first, actor.id)).status, 409)
  assert.equal(
    (await send({ ...first, requestId: randomUUID(), before: 6, resetAt: '2000-01-01T00:00:00Z' }))
      .status,
    409,
  )
  const second = { ...first, requestId: randomUUID(), before: 6, reason: 'Second session' }
  const race = await Promise.all([send(second), send({ ...second, requestId: randomUUID() })])
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409])
  const two = await race.find((r) => r.ok)!.json()
  const latest = await grant(first)
  assert.deepEqual(latest.receipt, one.receipt)
  assert.equal(latest.balance.remaining, 8)
  assert.equal((await p.scanner()).remaining, 8)
  assert.equal(
    localSql(
      `select e.id,e.reason,e.before_balance,e.after_balance,e.occurred_at is not null
    from public.scan_grant_events e join public.admin_grants g on g.id=e.administrator
    where g.email=:'operator' and e.player_id=:'player' and e.result='applied' order by e.before_balance`,
      { operator, player: p.id },
    ),
    one.receipt.auditId + '|Field session|4|6|t\n' + two.receipt.auditId + '|Second session|6|8|t',
  )
  assert.equal(
    localSql(`select public.scan_availability(:'id','Asia/Tokyo',:'reset')->>'remaining'`, {
      id: p.id,
      reset: resetAt,
    }),
    '5',
  )
  const cookie = 'admin=' + token
  const filters = { object: p.id, action: 'grant', result: 'success' }
  const grants = await activity(cookie, filters)
  assert.equal(grants.total, 2)
  assert.partialDeepStrictEqual(grants.items, [
    { id: two.receipt.auditId, reason: second.reason, before: 6, after: 8, resetAt },
    { id: one.receipt.auditId, reason: first.reason, before: 4, after: 6, resetAt },
  ])
  const actorId = grants.items[0]!.actor!
  assert.ok(actorId)
  assert.equal((await activity(cookie, { ...filters, actor: actorId, result: 'failure' })).total, 3)
  assert.equal((await activity(cookie, { ...filters, actor: randomUUID() })).total, 0)
  const from = grants.items[0]!.at
  assert.equal((await activity(cookie, { ...filters, from })).total, 1)
  assert.equal((await activity(cookie, { ...filters, until: from })).total, 1)
  assert.equal((await activityRequest(cookie, { from, until: from })).status, 400)
  assert.equal((await activityRequest('player=' + token, filters)).status, 401)
  assert.equal((await activityRequest(cookie, filters, process.env.H5_ORIGIN)).status, 403)
  const historical = (reason: string) =>
    localSql("update public.scan_grant_events set reason=:'reason' where id=:'id'", {
      reason,
      id: one.receipt.auditId,
    })
  historical('N31.2304 E121.4737')
  const recovered = await check(first.requestId)
  assert.equal(recovered.status, 200)
  assert.deepEqual((await recovered.json()).receipt, { ...one.receipt, reason: '******' })
  historical(first.reason)
  const hidden = randomUUID()
  localSql(
    `insert into public.scan_grant_events(id,administrator,result,reason,player_id)
      values(:'id',:'actor','conflict','OTP 542816',:'player')`,
    { id: hidden, actor: actorId, player: actor.id },
  )
  for (const [reason, expected] of [
    ['OTP 542816', null],
    ...privateReasons.map((reason) => [reason, null] as const),
    ['2026/12/19 扫描失败', '2026/12/19 扫描失败'],
    ['2026-12-19 15:30 扫描失败', '2026-12-19 15:30 扫描失败'],
    ['安卓 14.0 升级 15.0 后闪退', '安卓 14.0 升级 15.0 后闪退'],
    ['验证码过期，补偿玩家', '验证码过期，补偿玩家'],
    ['客服补发：20261219 扫描失败', '客服补发：20261219 扫描失败'],
    ['客服工单 #123456 手机卡顿', '客服工单 #****** 手机卡顿'],
  ] as const) {
    localSql("update public.scan_grant_events set reason=:'reason' where id=:'id'", {
      reason,
      id: hidden,
    })
    assert.partialDeepStrictEqual((await activity(cookie, { object: hidden })).items, [
      { reason: expected },
    ])
  }
  assert.equal(
    localSql(
      `begin;
    update public.players set deleted_at=now() where id=:'player';
    select public.admin_activity(:'hash',jsonb_build_object('object',:'audit','page',1,
      'from','2000-01-01Z','until','2100-01-01Z'))#>'{items,0,reason}';
    update public.scan_grant_events set occurred_at=statement_timestamp()-interval '365 days' where id=:'id';
    select public.admin_activity(:'hash',jsonb_build_object('object',:'id','page',1,
      'from','2000-01-01Z','until','2100-01-01Z'))->>'total';
    rollback;`,
      { hash, id: hidden, player: p.id, audit: one.receipt.auditId },
    ),
    'null\n0',
  )
  const recipient = player()
  const preview = await recipient.scanner()
  const grantThree = {
    ...first,
    requestId: randomUUID(),
    before: 5,
    quantity: 3,
    resetAt: preview.resetAt,
  }
  assert.equal((await send(grantThree, recipient.id)).status, 200)
  assert.equal((await recipient.scanner()).remaining, 8)
  const card = await readyCard(recipient)
  await card.save()
  assert.equal((await recipient.scanner()).remaining, 7)
  assert.partialDeepStrictEqual(await (await recipient.request('growth')).json(), {
    dailyRemaining: 4,
    extraRemaining: 3,
    today: { scans: 1, used: 1, returned: 0, cards: 1 },
  })
  const limit = localSql('select daily_limit_micros from public.scan_policy')
  t.after(() => {
    localSql("update public.scan_policy set daily_limit_micros=:'limit'", { limit })
  })
  localSql('update public.scan_policy set daily_limit_micros=0')
  const other = player()
  const blocked = await other.put((await sample()).photo)
  const body = { ...first, requestId: randomUUID(), before: 5, resetAt: (await other.scanner()).resetAt }
  assert.equal((await send(body, other.id)).status, 200)
  assert.equal((await (await other.request('observations', blocked)).json()).code, 'budget')
  assert.partialDeepStrictEqual(await other.scanner(), {
    remaining: 7,
    restriction: 'budget',
    allowance: 5,
  })
  localSql("delete from public.admin_grants where email=:'operator'", { operator })
  assert.equal((await activityRequest(cookie, filters)).status, 401)
  assert.equal((await check(first.requestId)).status, 401)
  assert.equal((await send(first)).status, 401)
  assert.equal((await send({ ...first, requestId: randomUUID(), before: 8 })).status, 401)
  assert.equal((await p.scanner()).remaining, 8)
  assert.equal(
    localSql(
      `select reason,quantity,preview_balance,before_balance,after_balance
        from public.scan_grant_events where player_id=:'id' and result='conflict' order by occurred_at`,
      { id: p.id },
    ),
    'Another|2|4|6|6\nField session|2|6|6|6\nSecond session|2|6|8|8',
  )
  assert.equal(
    localSql(
      `begin;
    update public.players set deleted_at=now() where id=:'id';
    select player_id is null and reason is null and request_id is null from public.scan_grant_events where id=:'audit';
    update public.scan_grant_events set occurred_at=now()-interval '365 days' where id=:'audit';
    do $$ begin perform public.prepare_private_cleanup(); end $$;
    select count(*) from public.scan_grant_events where id=:'audit';
    rollback;`,
      { id: p.id, audit: one.receipt.auditId },
    ),
    't\n0',
  )
})
