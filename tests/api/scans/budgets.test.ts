import { activity } from '../../helpers/activity.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { cleanPrivateAssets } from '../../../apps/api/src/modules/retention/index.js'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { test } from 'node:test'
import { admin, localSql, sample } from '../../fixtures/services.js'
import { createApp } from '../../../apps/api/src/app.js'
import { app, player, acceptedScan, readyCard } from '../../fixtures/player.js'
import { growth, offlineTick, recovery } from '../../helpers/player.js'
import { sendBudgetAlerts } from '../../../apps/api/src/modules/billing/index.js'
import { Budgets, SettingsSummary } from '../../../packages/contracts/admin.js'

function operator(path: string) {
  const email = randomUUID() + '@example.test'
  const token = randomUUID()
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('admin-login:' + token)
    .digest('hex')
  const origin = process.env.ADMIN_ORIGIN!
  const request = (body?: object, cookie = 'admin=' + token) =>
    app.request('/v1/admin/' + path, {
      method: body ? (path === 'settings' ? 'PATCH' : 'POST') : 'GET',
      headers: { origin, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  localSql(
    `insert into auth.users(id,email,email_confirmed_at) values (gen_random_uuid(),:'email',now());
    insert into public.admin_grants(email) values(:'email');
    insert into public.admin_sessions(token_hash,grant_id,identity_id)
      select :'hash',g.id,u.id from public.admin_grants g join auth.users u using(email) where email=:'email'`,
    { email, hash },
  )
  return { email, token, request }
}

test('UTC budgets isolate intake, settle once against the original day and mail each threshold once', async (t) => {
  const { email, token, request } = operator('budgets')
  const read = async () => Budgets.parse(await (await request()).json())
  const prior = localSql('select daily_limit_micros from public.scan_policy')
  t.after(() =>
    localSql(
      `update public.scan_policy set daily_limit_micros=:'prior',notify_email=null;
    update public.catalog_policy set daily_limit_micros=0,notify_email=null;
    delete from public.admin_grants where email=:'email'`,
      { prior, email },
    ),
  )
  assert.equal((await request(undefined, 'player=' + token)).status, 401)
  const start = await read()
  const change = {
    kind: 'catalog',
    email,
    limitMicros: 100000,
    revision: start.catalog.revision,
    requestId: randomUUID(),
    thresholds: [70, 90],
  }
  for (const bad of [
    { limitMicros: -1 },
    { thresholds: [90, 70] },
    { thresholds: [70, 70] },
    { email: 'bad' },
  ])
    assert.equal((await request({ ...change, ...bad })).status, 400)
  assert.equal((await read()).catalog.revision, start.catalog.revision)
  assert.equal((await request({ ...change, requestId: change.requestId.toUpperCase() })).status, 200)
  assert.equal((await request(change)).status, 200)
  const staleId = randomUUID()
  assert.equal((await request({ ...change, requestId: staleId })).status, 409)
  assert.equal(
    localSql(
      "select string_agg(result,',' order by id) from public.budget_changes where requested->>'email'=:'email'",
      { email },
    ),
    'saved,conflict',
  )
  const first = (await read()).catalog
  assert.equal((await request({ ...change, revision: first.revision, requestId: staleId })).status, 409)
  const second = {
    ...change,
    revision: first.revision,
    requestId: randomUUID(),
    thresholds: [70, 90, 100],
  }
  assert.equal((await request(second)).status, 200)
  const replay = Budgets.parse(await (await request(change)).json())
  assert.equal(replay.day, new Date(replay.asOf).toISOString().slice(0, 10))
  assert.equal(replay.receipt?.revision, first.revision)
  assert.deepEqual(replay.receipt?.change, change)
  assert.deepEqual(replay.catalog.thresholds, [70, 90, 100])
  assert.equal(
    (await request({ ...change, revision: replay.catalog.revision, limitMicros: 0 })).status,
    409,
  )
  assert.equal(
    (await request({ ...change, revision: replay.catalog.revision, requestId: randomUUID() })).status,
    200,
  )
  const job = randomUUID()
  const reserve = async (step: string, amount: number, number = 1) =>
    (await admin.rpc('reserve_catalog_call', { job, number, step, amount }).throwOnError()).data
  const report = async (step: string, charge?: number) =>
    (await admin.rpc('report_catalog_cost', { job, number: 1, step, charge }).throwOnError()).data
  assert.equal(await reserve('text', 70000), true)
  assert.equal(await report('text'), true)
  assert.partialDeepStrictEqual((await read()).catalog, {
    settled: 0,
    reserved: 0,
    reviewing: 70000,
    unknownCalls: 1,
    available: 30000,
    ledger: [{ settled: null, unknown: 1 }],
  })
  assert.deepEqual((await Promise.all([reserve('artwork', 30000), reserve('artwork', 30000)])).sort(), [
    false,
    true,
  ])
  assert.equal(await reserve('clues', 1), false)
  const p = player()
  const photo = (await sample()).photo
  const accepted = await p.request('observations', await p.put(photo))
  assert.equal(accepted.status, 200)
  const { id } = await accepted.json()
  const scanChange = {
    ...change,
    kind: 'scan',
    revision: start.scan.revision,
    requestId: randomUUID(),
    limitMicros: 60000,
  }
  assert.equal((await request(scanChange)).status, 200)
  const lookup = await app.request('/v1/admin/settings?requestId=' + scanChange.requestId, {
    headers: { origin: process.env.ADMIN_ORIGIN!, cookie: 'admin=' + token },
  })
  assert.equal(lookup.status, 200)
  assert.partialDeepStrictEqual(SettingsSummary.parse(await lookup.json()).receipt, {
    change: scanChange,
    effective: ['budget_immediate'],
  })
  const other = player()
  assert.equal((await other.scanner()).restriction, 'budget')
  assert.equal((await other.scanner()).remaining, 5)
  assert.equal((await read()).scan.available, 0)
  assert.equal(await report('artwork', 10000), true)
  assert.equal(await reserve('artwork', 10000, 2), true)
  const mixed = (await read()).catalog.ledger.find((row) => row.step === 'artwork')
  assert.deepEqual(mixed, {
    step: 'artwork',
    calls: 2,
    retries: 1,
    settled: 10000,
    reserved: 1,
    unknown: 0,
  })
  await admin.rpc('report_catalog_cost', { job, step: 'artwork', number: 2, charge: 0 }).throwOnError()
  assert.equal(await reserve('clues', 20000), true)
  assert.equal(await report('clues', 10000), true)
  await Promise.all([offlineTick(), sendBudgetAlerts(admin)])
  await offlineTick()
  const inbox = new URL(process.env.ADMIN_SMTP_URL!)
  const mail = await fetch(
    'http://127.0.0.1:' +
      (Number(inbox.port) - 1) +
      '/api/v1/search?query=' +
      encodeURIComponent('to:' + email),
  )
  const { messages } = await mail.json()
  assert.deepEqual(
    messages.map((m: { Subject: string }) => m.Subject).sort(),
    ['Catalog production', 'Player scans'].flatMap((name) =>
      [70, 90].map((level) => 'DarwinDex · ' + name + ' budget · ' + level + '%'),
    ),
  )
  localSql(
    `update public.catalog_calls set budget_day=budget_day-1 where task=:'job' and work='text';
    update public.scan_reservations set budget_day=budget_day-1 where observation_id=:'id';
    update public.scan_tasks set stage='unconfirmed' where observation_id=:'id';
    insert into public.scan_calls(observation_id,step,attempt,call_id,model,config_version,channel,status)
      values(:'id','identification',1,:'id','mock','1','controlled','saved');
    select public.record_scan_invoice(:'id',:'id','mock','{}',12000);`,
    { job, id },
  )
  assert.equal(await report('text', 50000), true)
  assert.equal(await report('text', 60000), false)
  assert.equal(
    localSql(
      `select micros,reconciled_at is not null from public.scan_reservations where observation_id=:'id' and budget_day=(now() at time zone 'UTC')::date-1`,
      { id },
    ),
    '12000|t',
  )
  assert.equal(
    localSql(
      "select actual_micros from public.catalog_calls where task=:'job' and budget_day=(now() at time zone 'UTC')::date-1",
      { job },
    ),
    '50000',
  )
  assert.partialDeepStrictEqual((await read()).catalog, {
    settled: 20000,
    reviewing: 0,
    reserved: 0,
    available: 80000,
  })
  assert.equal(
    localSql(
      "select has_function_privilege('anon','public.admin_budgets(text,jsonb,uuid)','execute'),has_table_privilege('authenticated','public.budget_alerts','select')",
    ),
    'f|f',
  )
  const sampleIds = { job, id, email }
  await privatePhotos().saveFixtureReceipt(id, Buffer.from('synthetic'))
  localSql(
    `update public.budget_changes set occurred_at='2021-01-01Z' where requested->>'email'=:'email';
    update public.catalog_calls set budget_day='2021-01-01',created_at='2021-01-01Z' where task=:'job';
    update public.player_scans set received_at='2021-01-01Z',released_at='2021-01-01Z' where id=:'id';
    update public.scan_tasks set workflow_id='synthetic',alerted_at='2021-01-01Z' where observation_id=:'id';
    update public.scan_calls set created_at='2021-01-01Z',sent_at='2021-01-01Z',reported_at='2021-01-01Z'
      where observation_id=:'id'`,
    sampleIds,
  )
  const logs = () =>
    localSql(
      `select workflow_id is null and alerted_at is null,sent_at is null and reported_at is null
    from public.scan_tasks join public.scan_calls using(observation_id) where observation_id=:'id'`,
      sampleIds,
    )
  const amounts = () =>
    localSql(
      `select
    (select sum(actual_micros) from public.scan_calls where observation_id=:'id'),
    (select micros from public.scan_reservations where observation_id=:'id'),
    (select sum(actual_micros) from public.catalog_calls where task=:'job'),
    exists(select from public.budget_changes where requested->>'email'=:'email')`,
      sampleIds,
    )
  await cleanPrivateAssets(admin, '2021-01-30T23:59:59.999Z')
  assert.equal(logs(), 'f|f')
  await cleanPrivateAssets(admin, '2021-01-31T00:00:00Z')
  assert.equal(logs(), 't|t')
  await cleanPrivateAssets(admin, '2021-12-31T23:59:59.999Z')
  assert.equal(amounts(), '12000|12000|70000|t')
  assert.ok(await privatePhotos().findFixtureReceipt(id))
  await cleanPrivateAssets(admin, '2022-01-01T00:00:00Z')
  assert.equal(amounts(), '|||f')
  assert.equal(await privatePhotos().findFixtureReceipt(id), null)
  localSql("delete from public.admin_grants where email=:'email'", { email })
  assert.equal((await request(scanChange)).status, 401)
})

test('settings serialize edits and separate intake, local reset, card rewards and level progression', async (t) => {
  const { email, request, token } = operator('settings')
  const other = operator('settings')
  const read = async () => SettingsSummary.parse(await (await request()).json())
  const start = await read()
  const { limitMicros, thresholds, revision } = start.scan
  const old = await readyCard()
  const inFlight = await acceptedScan()
  const fresh = player()
  const upload = await fresh.put((await sample()).photo)
  const settings = {
    ...start.settings,
    registration: false,
    scanning: false,
    allowance: 7,
    levelStep: 40,
    rewards: { ...start.settings.rewards, common: 30, first: 0 },
  }
  const command = {
    kind: 'scan',
    requestId: randomUUID(),
    revision,
    settings,
    limitMicros,
    thresholds,
    email: start.scan.email,
  }
  const before = localSql(
    "select format('update public.scan_policy set reward_version=%L,enabled=%L,revision=%L,reserve_micros=%L',reward_version,enabled,revision,reserve_micros) from public.scan_policy",
  )
  t.after(() =>
    localSql(
      `${before};
    update public.player_registration set enabled=:'registration';
    delete from public.game_rules where version in (select saved_revision::text from public.budget_changes b join public.admin_grants a on b.actor=a.id where a.email in (:'email',:'other'));
    delete from public.admin_grants where email in (:'email',:'other')`,
      { email, other: other.email, registration: String(start.settings.registration) },
    ),
  )
  assert.equal((await request(command, 'player=wrong')).status, 401)
  for (const bad of [
    { levelStep: 0 },
    { allowance: -1 },
    { scanning: 'yes' },
    { rewards: { ...settings.rewards, epic: 1.5 } },
    { rewards: { ...settings.rewards, first: 10000 } },
  ]) {
    assert.equal((await request({ ...command, settings: { ...settings, ...bad } })).status, 400)
  }
  assert.equal((await request({ ...command, kind: 'catalog', email })).status, 400)
  assert.equal((await read()).scan.revision, revision)
  const competing = { ...command, requestId: randomUUID() }
  const [a, b] = await Promise.all([request(command), other.request(competing)])
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  const retry = a.ok ? request : other.request
  const winner = a.ok ? command : competing
  const saved = SettingsSummary.parse(await (a.ok ? a : b).json())
  assert.deepEqual(saved.settings, settings)
  assert.deepEqual(saved.receipt?.previous.settings, start.settings)
  assert.deepEqual(saved.receipt?.change, winner)
  assert.deepEqual(saved.receipt?.effective, [
    'new_registrations',
    'new_scans',
    'next_game_day',
    'new_cards',
    'next_level',
  ])
  assert.deepEqual((await (await retry(winner)).json()).receipt, saved.receipt)
  assert.equal((await retry({ ...winner, settings: start.settings })).status, 409)
  const actor = localSql("select id from public.admin_grants where email=:'email'", {
    email: a.ok ? email : other.email,
  })
  const changes = await activity('admin=' + token, { action: 'settings', object: 'scan', actor })
  assert.partialDeepStrictEqual(changes.items, [
    {
      success: false,
      outcome: 'conflict',
      savedRevision: null,
      requested: { settings: start.settings },
    },
    {
      success: true,
      revision,
      savedRevision: saved.scan.revision,
      before: { settings: start.settings, limitMicros, thresholds },
      requested: { settings },
    },
  ])
  assert.equal(saved.catalog.revision, start.catalog.revision)
  assert.equal(
    localSql(
      `select count(*) from public.budget_changes where requested->>'requestId'=:'op' and result='saved'
    and previous->'settings'->>'scanning'='true' and requested->'settings'->>'scanning'='false'`,
      { op: winner.requestId },
    ),
    '1',
  )
  const newcomer = localSql(
    "insert into public.player_admissions(email) values (:'email'); select id from auth.users where email=:'email'",
    { email },
  )
  const login = (verified_id: string, mailbox: string) =>
    admin
      .rpc('login_player', {
        verified_id,
        mailbox,
        initial_name: 'Scout',
        zone: 'UTC',
        session_hash: randomUUID(),
      })
      .throwOnError()
  assert.deepEqual((await login(newcomer, email)).data, { code: 'registration_closed' })
  assert.partialDeepStrictEqual((await login(fresh.id, fresh.id + '@example.test')).data, {
    player: { id: fresh.id },
  })
  assert.partialDeepStrictEqual(await (await fresh.request('observations', upload)).json(), {
    code: 'paused',
  })
  assert.partialDeepStrictEqual(await fresh.scanner(), {
    remaining: 5,
    allowance: 5,
    restriction: 'paused',
  })
  assert.partialDeepStrictEqual(await (await old.save()).json(), {
    receipt: { firstXp: 50, dailyXp: 10, level: 2, progress: 20, totalXp: 60, nextLevelXp: 80 },
  })
  await recovery.resume(inFlight.id)
  const card = await (
    await inFlight.p.request(inFlight.path.replace('?', '/card?') + inFlight.p.instanceId)
  ).json()
  const collect = await inFlight.p.request('cards/' + card.id + '/save', {
    requestId: randomUUID(),
    instanceId: inFlight.p.instanceId,
  })
  assert.partialDeepStrictEqual(await collect.json(), {
    receipt: { firstDiscovery: true, firstXp: 0, dailyXp: 30, totalXp: 30 },
  })
  assert.partialDeepStrictEqual(await growth(old.p), {
    rewards: settings.rewards,
    level: 2,
    totalXp: 60,
    progress: 20,
    nextLevelXp: 80,
  })
  assert.partialDeepStrictEqual((await growth(inFlight.p)).today, { discoveries: 1, xp: 30, cards: 1 })
  for (const zone of ['Asia/Tokyo', 'America/Los_Angeles']) {
    assert.equal(
      localSql(
        `with times as (select (((published_at at time zone :'zone')::date+1)::timestamp at time zone :'zone') as reset
      from public.game_rules where version=:'version')
      select public.scan_availability(:'owner',:'zone',reset-interval '1 second')->>'allowance',
      public.scan_availability(:'owner',:'zone',reset)->>'allowance' from times`,
        { zone, owner: fresh.id, version: saved.scan.revision },
      ),
      '5|7',
    )
  }
  const resume = {
    ...command,
    requestId: randomUUID(),
    revision: saved.scan.revision,
    settings: {
      ...settings,
      registration: true,
      scanning: true,
      levelStep: 250,
      allowance: 0,
      rewards: { ...settings.rewards, common: 0 },
    },
  }
  const reserve = localSql('select reserve_micros from public.scan_policy')
  localSql('update public.scan_policy set reserve_micros=0')
  assert.equal((await request(resume)).status, 503)
  assert.deepEqual((await read()).settings, settings)
  assert.equal(
    localSql("select result from public.budget_changes where requested->>'requestId'=:'op'", {
      op: resume.requestId,
    }),
    'failed',
  )
  localSql("update public.scan_policy set reserve_micros=:'reserve'", { reserve })
  assert.equal((await request(resume)).status, 200)
  assert.partialDeepStrictEqual(await growth(old.p), {
    level: 2,
    totalXp: 60,
    progress: 20,
    nextLevelXp: 500,
  })
  assert.partialDeepStrictEqual(await (await old.decision()).json(), {
    receipt: { nextLevelXp: 80, totalXp: 60 },
  })
  const current = await fresh.scanner()
  assert.equal(current.restriction, null)
  const free = await readyCard(fresh)
  await free.save()
  assert.partialDeepStrictEqual(await growth(fresh), {
    allowance: 5,
    dailyRemaining: 4,
    today: { used: 1, discoveries: 1, xp: 0, cards: 1 },
  })
  const tomorrow = player(
    fresh.id,
    createApp(undefined, () => Date.parse(current.resetAt)),
  )
  assert.partialDeepStrictEqual(await growth(tomorrow), {
    allowance: 0,
    dailyRemaining: 0,
    today: { scans: 0, discoveries: 0, xp: 0, cards: 0 },
  })
  assert.equal((await tomorrow.scanner()).restriction, 'exhausted')
  assert.partialDeepStrictEqual((await login(newcomer, email)).data, { player: { email } })
})
