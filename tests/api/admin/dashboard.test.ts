import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { test } from 'node:test'
import { app, player } from '../../fixtures/player.js'
import { localSql } from '../../fixtures/services.js'
import { Dashboard, GrowthDashboard } from '../../../packages/contracts/admin.js'

test('only foreground entries count as visits and dashboard access follows the live admin grant', async () => {
  const actor = player()
  const token = randomUUID()
  const hash = (scope: string) =>
    createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
      .update(scope + '-login:' + token)
      .digest('hex')
  localSql(
    `insert into public.admin_grants(email) select email from auth.users where id=:'id';
insert into public.admin_sessions(token_hash,grant_id,identity_id)
select :'admin',g.id,u.id from public.admin_grants g join auth.users u using(email) where u.id=:'id';
insert into public.player_sessions(token_hash,player_id) values(:'player',:'id');`,
    { id: actor.id, admin: hash('admin'), player: hash('player') },
  )
  const read = (days: string, cookie = 'admin=' + token, origin = process.env.ADMIN_ORIGIN!) =>
    app.request('/v1/admin/dashboard/growth?days=' + days, { headers: { cookie, origin } })
  assert.equal((await read('7', 'player=' + token)).status, 401)
  assert.equal((await read('7', 'admin=' + token, process.env.H5_ORIGIN)).status, 403)
  assert.equal((await read('8')).status, 400)
  const entry = (foreground: boolean) =>
    app.request('/v1/player/session', {
      headers: { cookie: 'player=' + token, ...(foreground ? { 'x-player-entry': 'foreground' } : {}) },
    })
  assert.equal((await entry(false)).status, 200)
  const visited = () =>
    localSql(
      "select last_visit_day=(now() at time zone 'UTC')::date from public.players where id=:'id'",
      { id: actor.id },
    )
  assert.equal(visited(), '')
  for (const response of await Promise.all([entry(true), entry(true)]))
    assert.equal(response.status, 200)
  assert.equal(visited(), 't')
  const legacy = await app.request('/v1/admin/dashboard?days=7', {
    headers: { cookie: 'admin=' + token, origin: process.env.ADMIN_ORIGIN! },
  })
  assert.equal(legacy.status, 200)
  Dashboard.parse(await legacy.json())
  const report = await read('7')
  assert.equal(report.status, 200)
  assert.match(report.headers.get('cache-control')!, /no-store/)
  const data = GrowthDashboard.parse(await report.json())
  assert.equal(data.trend.length, 7)
  assert.ok(data.activity.dau >= 1)
  assert.equal(data.day, data.trend.at(-1)?.day)
  assert.deepEqual(
    data.growth.days.map((d) => d.day),
    data.trend.map((d) => d.day),
  )
  assert.equal(data.growth.days.at(-1)?.active, data.activity.dau)

  assert.equal(
    localSql(`
    select has_function_privilege('anon','public.admin_dashboard_growth(text,integer)','execute')
      or has_function_privilege('authenticated','public.admin_dashboard_growth(text,integer)','execute')
      or has_function_privilege('service_role','public.dashboard_growth(timestamptz,integer)','execute')
  `),
    'f',
  )
  localSql("delete from public.admin_grants where email=:'email'", { email: actor.id + '@example.test' })
  assert.equal((await read('30')).status, 401)
})

test('UTC dashboard separates receipt, creation, collection, holdings and billing cohorts', () => {
  const reports = localSql(`
begin;
set local time zone 'Asia/Tokyo';
update public.dashboard_coverage set first_day='2001-01-01';
create function pg_temp.report(days integer) returns jsonb language sql as $$
  select public.dashboard_report('2001-02-15 23:00Z',days)
    || jsonb_build_object('growth', public.dashboard_growth('2001-02-15 23:00Z',days))
$$;
create temp table users84 as select n,gen_random_uuid() id from generate_series(1,4) n;
insert into auth.users(id,email,email_confirmed_at) select id,id||'@example.test',now() from users84;
insert into public.players(id,identity_id,nickname,time_zone,joined_at,last_visit_day)
select id,id,'Scout','Asia/Tokyo','2001-02-14 23:00+00',
  case n when 1 then date '2001-02-15' when 2 then date '2001-01-17' when 3 then date '2001-01-16' end
from users84;
create temp table batch as
  select i,gen_random_uuid() id,u.id owner_id,
    case when i in (121,123) then timestamptz '2001-02-14 23:50Z'
      when i=122 then timestamptz '2001-02-01 12:00Z'
      when i between 96 and 100 then timestamptz '2001-02-15 22:50Z'
      else timestamptz '2001-02-15 16:00Z' end at_time,
    case when i<=30 or i=122 then 'cat' else 'species-'||(i%11) end species
  from generate_series(1,123) i join users84 u on u.n=case when i in (121,123) then 1 when i<=30 then 1+i%3 else 4 end;
insert into public.player_scans(id,player_id,instance_id,submission_id,received_at,photo_key,upload_sha256,upload_bytes,game_day,remaining)
  select id,owner_id,gen_random_uuid(),gen_random_uuid(),at_time,'test/'||id,repeat('a',64),10,at_time::date,0 from batch;
insert into public.scan_tasks(observation_id,stage,identification,drawing,species_id,result_reason,settled_at,settlement)
  select id,case when i<=100 or i>120 then 'identified' when i<=102 then 'failed'
    when i<=111 then 'outside' when i<=118 then 'unconfirmed' else 'queued' end,
    case when i<=100 or i>120 then '{}'::jsonb end,case when i<=100 or i>120 then 'ready' end,
    case when i<=102 or i>120 then species end,
    case when i between 101 and 102 then 'failed' when i between 103 and 111 then 'outside'
      when i between 112 and 118 then 'unclear' end,
    case when i between 101 and 118 then at_time+interval '10 seconds' end,
    case when i between 101 and 118 then 'used' end from batch;
insert into public.player_cards(id,observation_id,species_id,release_id,illustration_key,rarity,reward_version,created_at,expires_at)
  select id,id,species,gen_random_uuid(),'test/'||id,'common','v1',
    at_time+interval '10 seconds',at_time+interval '30 minutes 10 seconds'
  from batch where i<=100 or i>120;
insert into public.collection_ledger(card_id,player_id,species_id,method,collected_at,processed_at,game_day,receipt)
  select id,owner_id,species,case when i<=65 then 'manual' else 'automatic' end,
    at_time+case when i<=65 then interval '1 minute' else interval '30 minutes 10 seconds' end,
    at_time+interval '31 minutes',at_time::date,'{}' from batch where i<=85 or i in (121,122);
insert into public.card_discards(card_id,discarded_at) select id,at_time+interval '1 minute' from batch where i between 86 and 95;
insert into public.scan_reservations(observation_id,budget_day,micros)
  select id,(at_time at time zone 'UTC')::date,case when i=101 then 53000 when i<=102 then 51000 when i<=118 then 1000 else 0 end from batch;
insert into public.scan_calls(observation_id,step,attempt,model,call_id,channel,config_version,status,actual_micros)
  select id,'identification',1,'mock',id||'/id','mock','v1','saved',1000 from batch where i<=118
  union all select id,'illustration',1,'mock',id||'/art','mock','v1',
    case when i>=101 then 'failed' else 'saved' end,50000 from batch where i<=102
  union all select id,'illustration',2,'mock',id||'/retry','mock','v1','failed',2000 from batch where i=101;
insert into public.catalog_calls(task,work,attempt,budget_day,reserved_micros,status,actual_micros)
  values(gen_random_uuid(),'text',1,'2001-02-15',8000,'settled',8000);
insert into public.player_feedback(player_id,request_id,message,attachments,created_at)
  select id,gen_random_uuid(),'mock','{}','2001-02-15 09:00Z' from users84 where n=1;
select pg_temp.report(7);
update public.collection_ledger set deleted_at='2001-02-15 22:00Z' where card_id=(select id from batch where i=1);
update public.scan_calls set actual_micros=null where observation_id=(select id from batch where i=101) and attempt=2;
select pg_temp.report(30);
insert into public.card_discards(card_id,discarded_at)
  select id,'2001-02-15 22:00Z' from batch where i=1;
update public.scan_tasks set stage='deleted',identification=null where observation_id=(select id from batch where i=100);
update public.scan_tasks set stage='paused' where observation_id in (select id from batch where i in (119,120));
update public.scan_tasks set settled_at='2001-02-15 16:00:10Z' where observation_id in (select id from batch where i in (119,120));
insert into public.scan_calls(observation_id,step,attempt,model,call_id,channel,config_version,status,actual_micros)
  select id,'illustration',1,'mock',id||'/art','mock','v1',case when i=119 then 'saved' else 'sent' end,null
  from batch where i in (119,120);
select pg_temp.report(7);
update public.scan_calls set status='not_sent',actual_micros=0 where observation_id=(select id from batch where i=120);
select pg_temp.report(7);
update public.players set deleted_at=now() where id=(select id from users84 where n=1);
update public.player_scans set released_at=now() where player_id=(select id from users84 where n=1);
do $$ begin perform public.scrub_deleted_player(id,now()) from users84 where n=1; end $$;
select pg_temp.report(7);
rollback;
`)
    .split('\n')
    .map((line) => GrowthDashboard.parse(JSON.parse(line)))
  const week = reports[0]!,
    month = reports[1]!
  assert.deepEqual(week.processing, {
    received: 120,
    finished: 118,
    identified: 111,
    generated: 100,
    illustrations: 102,
    illustrated: 100,
    seconds: 10,
    exceptions: 2,
  })
  assert.deepEqual(week.cohort, {
    made: 100,
    manual: 65,
    automatic: 20,
    discarded: 10,
    pending: 5,
    cancelled: 0,
  })
  assert.deepEqual(week.saves, {
    total: 87,
    held: 87,
    manual: 65,
    automatic: 22,
    todayManual: 65,
    todayAutomatic: 21,
  })
  for (const paused of reports.slice(2)) {
    assert.equal(paused.processing.generated, 100)
    assert.equal(paused.processing.illustrations, 103)
    assert.equal(paused.processing.illustrated, 101)
    assert.deepEqual(paused.cohort, { ...week.cohort, pending: 4, cancelled: 1 })
  }
  assert.deepEqual(month.cohort, week.cohort)
  assert.deepEqual(month.saves, { ...week.saves, held: 86 })
  assert.equal(week.growth.previous.players, 4)
  assert.equal(week.growth.previous.scans, 0)
  assert.equal(week.growth.previous.saves, 0)
  assert.equal(week.growth.days.at(-2)?.firstCards, 1)
  assert.equal(week.growth.days.at(-1)?.firstCards, 0)
  assert.equal(week.growth.days.at(-1)?.active, 1)
  assert.equal(week.yesterday, 4)
  assert.deepEqual(week.activity, { dau: 1, mau: 2, returned: 1 })
  const scrubbed = reports.at(-1)!
  assert.equal(scrubbed.registered, week.registered)
  assert.equal(scrubbed.yesterday, week.yesterday)
  assert.deepEqual(scrubbed.activity, week.activity)
  assert.deepEqual(scrubbed.top, week.top)
  assert.deepEqual(scrubbed.growth.days, week.growth.days)
  assert.equal(scrubbed.growth.previous.players, null)
  assert.equal(scrubbed.feedback, 0)
  assert.equal(week.feedback, 1)
  assert.equal(week.trend.length, 7)
  assert.equal(month.trend.length, 30)
  assert.equal(week.trend.at(-2)?.players, 4)
  assert.equal(week.trend.at(-1)?.scans, 120)
  assert.equal(
    month.trend.reduce((n, d) => n + d.scans, 0),
    123,
  )
  assert.equal(week.top.length, 10)
  assert.equal(week.top[0]?.id, 'cat')
  assert.equal(week.top[0]?.players, 3)
  assert.equal(month.top[0]?.players, 4)
  assert.equal(week.catalog.settled, 8000)
  assert.equal(week.scan.settled, 5220000)
  assert.equal(week.scan.scans, 120)
  assert.equal(week.scan.cards, 100)
  assert.equal(week.scan.manual, 65)
  assert.equal(week.scan.ledger.find((l) => l.step === 'illustration')?.retries, 1)
  const growth = JSON.parse(
    localSql(`
    begin;
    update public.dashboard_coverage set first_day='2002-02-10';
    create temp table cohort as select gen_random_uuid() id, n from generate_series(1,2) n;
    insert into auth.users(id,email,email_confirmed_at) select id,id||'@example.test',now() from cohort;
    insert into public.players(id,identity_id,nickname,time_zone,joined_at)
      select id,id,'Scout','Asia/Tokyo','2002-02-08 22:00Z' from cohort;
    update public.players set last_visit_day='2002-02-14' where id in (select id from cohort);
    update public.players set last_visit_day='2002-02-15' where id in (select id from cohort where n=1);
    update public.players set last_visit_day='2002-02-15' where id in (select id from cohort where n=1);
    select public.dashboard_growth('2002-02-15 23:59:59.999999Z',7);
    rollback;
  `),
  ) as typeof week.growth
  assert.equal(growth.days[0]?.active, null)
  assert.equal(growth.days[1]?.active, 0)
  assert.equal(growth.previous.active, 2)
  assert.deepEqual(growth.days.at(-1), {
    day: '2002-02-15',
    active: 1,
    firstCards: 0,
    returned7: 1,
    registered7: 2,
  })
  assert.equal(month.scan.settled, 5218000)
  assert.equal(month.scan.unknownCalls, 1)
  assert.equal(month.trend.at(-1)?.unknown, 1)
  assert.equal(month.trend.at(-1)?.settled, 5218000)
})
