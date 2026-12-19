import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { cleanPrivateAssets } from '../../../apps/api/src/modules/retention/index.js'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { test } from 'node:test'
import { admin, localSql, sample } from '../../fixtures/services.js'
import { app, player } from '../../fixtures/player.js'
import { offlineTick } from '../../helpers/player.js'
import { sendBudgetAlerts } from '../../../apps/api/src/modules/billing/index.js'
import { Budgets } from '../../../packages/contracts/admin.js'

test('UTC budgets isolate intake, settle once against the original day and mail each threshold once', async (t) => {
  const email = randomUUID() + '@example.test'
  const token = randomUUID()
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('admin-login:' + token)
    .digest('hex')
  const origin = process.env.ADMIN_ORIGIN!
  const request = (body?: object, cookie = 'admin=' + token) =>
    app.request('/v1/admin/budgets', {
      method: body ? 'POST' : 'GET',
      headers: { origin, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const read = async () => Budgets.parse(await (await request()).json())
  const prior = localSql('select daily_limit_micros from public.scan_policy')
  localSql(
    `insert into auth.users(id,email,email_confirmed_at) values (gen_random_uuid(),:'email',now());
    insert into public.admin_grants(email) values(:'email');
    insert into public.admin_sessions(token_hash,grant_id,identity_id)
      select :'hash',g.id,u.id from public.admin_grants g join auth.users u using(email) where email=:'email'`,
    { email, hash },
  )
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
