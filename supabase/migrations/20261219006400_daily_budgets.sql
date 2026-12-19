alter table public.scan_policy
  add column thresholds integer[] not null default '{70,90}',
  add column notify_email text,
  add column revision uuid not null default gen_random_uuid();

create table public.catalog_policy (
  singleton boolean primary key default true check (singleton),
  daily_limit_micros bigint not null default 0 check (daily_limit_micros >= 0),
  thresholds integer[] not null default '{70,90}',
  notify_email text,
  revision uuid not null default gen_random_uuid()
);
insert into public.catalog_policy default values;

create table public.catalog_calls (
  task uuid not null,
  work text not null check (work in ('text','clues','artwork')),
  attempt integer not null check (attempt > 0),
  primary key (task,work,attempt),
  budget_day date not null default (clock_timestamp() at time zone 'UTC')::date,
  reserved_micros bigint not null check (reserved_micros > 0),
  status text not null default 'reserved' check (status in ('reserved','unknown','settled')),
  actual_micros bigint check (actual_micros >= 0),
  check ((status='settled')=(actual_micros is not null))
);
create index on public.catalog_calls(budget_day);

create table public.budget_alerts (
  kind text not null check (kind in ('scan','catalog')),
  budget_day date not null,
  threshold integer not null check (threshold between 1 and 100),
  primary key (kind,budget_day,threshold),
  recipient text not null,
  claimed_at timestamptz,
  sent_at timestamptz
);
create table public.budget_changes (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  actor uuid not null,
  kind text not null check (kind in ('scan','catalog')),
  previous jsonb not null,
  requested jsonb not null,
  saved_revision uuid,
  result text not null check (result in ('saved','conflict','failed'))
);

create unique index on public.budget_changes(actor,(requested->>'requestId')) where result='saved';

alter table public.catalog_policy enable row level security;
alter table public.catalog_calls enable row level security;
alter table public.budget_changes enable row level security;
alter table public.budget_alerts enable row level security;
revoke all on public.catalog_policy, public.catalog_calls, public.budget_alerts, public.budget_changes
  from public,anon,authenticated;

create view public.budget_policies with (security_invoker=true) as
  select 'scan' as kind,daily_limit_micros,thresholds,notify_email,revision,reserve_micros
    from public.scan_policy
  union all
  select 'catalog',daily_limit_micros,thresholds,notify_email,revision,0 from public.catalog_policy;
revoke all on public.budget_policies from public,anon,authenticated;

create function public.reserve_catalog_call(job uuid, step text, number integer, amount bigint)
returns boolean language plpgsql set search_path='' as $$
declare
  cap bigint;
  today date;
begin
  select daily_limit_micros into strict cap from public.catalog_policy for update;
  today := (clock_timestamp() at time zone 'UTC')::date;
  if amount + (select coalesce(sum(coalesce(actual_micros,reserved_micros)),0)
    from public.catalog_calls where budget_day=today) > cap then return false; end if;
  insert into public.catalog_calls(task,work,attempt,budget_day,reserved_micros)
    values(job,step,number,today,amount) on conflict do nothing;
  return found;
end $$;

create function public.report_catalog_cost(job uuid, step text, number integer, charge bigint default null)
returns boolean language plpgsql set search_path='' as $$
begin
  perform from public.catalog_policy for update;
  update public.catalog_calls set actual_micros=charge,
    status=case when charge is null then 'unknown' else 'settled' end
    where task=job and work=step and attempt=number and actual_micros is null
      and (charge is not null or status='reserved');
  return found;
end $$;

create function public.queue_budget_alerts(category text, day_key date)
returns void language plpgsql set search_path='' as $$
declare
  policy public.budget_policies;
  committed numeric;
begin
  select * into strict policy from public.budget_policies where kind=category;
  if policy.notify_email is null or policy.daily_limit_micros=0 then return; end if;
  if category='scan' then
    select sum(micros) into committed from public.scan_reservations where budget_day=day_key;
  else
    select sum(coalesce(actual_micros,reserved_micros)) into committed
      from public.catalog_calls where budget_day=day_key;
  end if;
  insert into public.budget_alerts(kind,budget_day,threshold,recipient)
    select category,day_key,pct,policy.notify_email from unnest(policy.thresholds) pct
    where committed * 100 >= policy.daily_limit_micros::numeric * pct
    on conflict do nothing;
end $$;

create function public.check_budget_alerts() returns trigger language plpgsql set search_path='' as $$
begin
  perform public.queue_budget_alerts(tg_argv[0],new.budget_day);
  return new;
end $$;
create trigger scan_budget_alerts after insert or update of micros on public.scan_reservations
  for each row execute function public.check_budget_alerts('scan');
create trigger catalog_budget_alerts after insert or update of actual_micros on public.catalog_calls
  for each row execute function public.check_budget_alerts('catalog');

create function public.claim_budget_alerts() returns setof public.budget_alerts
language sql set search_path='' as $$
  update public.budget_alerts set claimed_at=clock_timestamp()
    where claimed_at is null returning *;
$$;

create function public.daily_budget(category text, day_key date) returns jsonb
language sql stable set search_path='' as $$
  with scans as (
    select r.observation_id,r.micros,c.id as card,a.method,
      coalesce(sum(i.actual_micros),0) as paid,
      count(*) filter (where i.actual_micros is null and i.status not in ('prepared','sent')) as pending
    from public.scan_reservations r
    left join public.scan_calls i using(observation_id)
    left join public.player_cards c using(observation_id)
    left join public.card_collections a on a.card_id=c.id
    where category='scan' and r.budget_day=day_key
    group by r.observation_id,c.id,a.method
  ), production as (
    select * from public.catalog_calls where category='catalog' and budget_day=day_key
  ), amounts as (
    select paid,greatest(0,micros-paid) as held,pending from scans
    union all
    select coalesce(actual_micros,0),case when actual_micros is null then reserved_micros else 0 end,
      (status='unknown')::int from production
  ), totals as (
    select coalesce(sum(paid),0) as used,
      coalesce(sum(held) filter(where pending=0),0) as reserved,
      coalesce(sum(held) filter(where pending>0),0) as reviewing,
      coalesce(sum(pending),0) as unknown_calls from amounts
  ), calls as (
    select i.step,i.attempt,i.actual_micros,i.actual_micros is null and i.status not in ('prepared','sent') as pending
      from public.scan_calls i join scans using(observation_id)
    union all
    select work,attempt,actual_micros,status='unknown' from production
  ), ledger as (
    select step,count(*) as calls,count(*) filter(where attempt>1) as retries,
      sum(actual_micros) as settled,count(*) filter(where pending) as unknown,
      count(*) filter(where actual_micros is null and not pending) as reserved
      from calls group by step
  )
  select jsonb_build_object(
    'revision',revision,'limitMicros',daily_limit_micros,'thresholds',thresholds,'email',notify_email,
    'settled',used,'reserved',reserved,'reviewing',reviewing,'unknownCalls',unknown_calls,
    'available',greatest(0,daily_limit_micros-used-reserved-reviewing),
    'limited',daily_limit_micros-used-reserved-reviewing < greatest(1,reserve_micros),
    'scans',(select count(*) from scans),'cards',(select count(card) from scans),
    'manual',(select count(*) from scans where method='manual'),
    'ledger',coalesce((select jsonb_agg(ledger order by step) from ledger),'[]'),
    'alerts',coalesce((select jsonb_agg(jsonb_build_object('threshold',threshold,
      'sentAt',sent_at,'claimed',claimed_at is not null) order by threshold)
      from public.budget_alerts where kind=category and budget_day=day_key),'[]'))
  from public.budget_policies cross join totals where kind=category;
$$;

create function public.admin_budgets(session_hash text, change jsonb default null, lookup uuid default null)
returns jsonb language plpgsql set search_path='' as $$
declare
  category text:=change->>'kind';
  owner_id uuid;
  previous_policy public.budget_policies;
  cap bigint:=(change->>'limitMicros')::bigint;
  levels integer[]:=array(select jsonb_array_elements_text(change->'thresholds')::integer);
  operation uuid:=coalesce((change->>'requestId')::uuid,lookup);
  stamp uuid:=gen_random_uuid();
  receipt public.budget_changes;
  cutoff timestamptz;
  outcome text;
  today date;
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  select grant_id into strict owner_id from public.admin_sessions where token_hash=session_hash;
  if operation is not null then
    perform pg_advisory_xact_lock(hashtextextended(owner_id::text || operation::text,0));
    select * into receipt from public.budget_changes
      where actor=owner_id and requested->>'requestId'=operation::text and result='saved';
  end if;
  if change is not null then
    if category='scan' then
      perform from public.scan_policy for update;
    else
      perform from public.catalog_policy for update;
    end if;
    select * into strict previous_policy from public.budget_policies where kind=category;
    if receipt.id is null or receipt.requested<>change then
      if receipt.id is not null or previous_policy.revision<>(change->>'revision')::uuid or (
        select requested<>change from public.budget_changes
          where actor=owner_id and requested->>'requestId'=operation::text order by id limit 1
      ) then
        outcome:='conflict';
      else
        begin
          if category='scan' then
            update public.scan_policy set daily_limit_micros=cap,thresholds=levels,
              notify_email=change->>'email',revision=stamp where singleton;
          else
            update public.catalog_policy set daily_limit_micros=cap,thresholds=levels,
              notify_email=change->>'email',revision=stamp where singleton;
          end if;
          perform public.queue_budget_alerts(category,(clock_timestamp() at time zone 'UTC')::date);
          outcome:='saved';
        exception when others then outcome:='failed';
        end;
      end if;
      insert into public.budget_changes(actor,kind,previous,requested,result,saved_revision)
        values(owner_id,category,to_jsonb(previous_policy),change,outcome,case when outcome='saved' then stamp end)
        returning * into receipt;
    end if;
  end if;
  if outcome in ('conflict','failed') then return jsonb_build_object('error',outcome); end if;
  cutoff:=clock_timestamp();
  today:=(cutoff at time zone 'UTC')::date;
  return jsonb_build_object('day',today,'asOf',cutoff,
    'receipt',case when receipt.id is not null then jsonb_build_object(
      'revision',receipt.saved_revision,'change',receipt.requested,'effective','immediate',
      'previous',jsonb_build_object('limitMicros',receipt.previous->'daily_limit_micros',
        'thresholds',receipt.previous->'thresholds','email',receipt.previous->'notify_email')) end,
    'scan',public.daily_budget('scan',today),
    'catalog',public.daily_budget('catalog',today));
end $$;

revoke execute on function public.reserve_catalog_call, public.report_catalog_cost,
  public.check_budget_alerts, public.queue_budget_alerts, public.claim_budget_alerts,
  public.daily_budget, public.admin_budgets from public,anon,authenticated;
grant execute on function public.reserve_catalog_call, public.report_catalog_cost,
  public.check_budget_alerts, public.queue_budget_alerts, public.claim_budget_alerts,
  public.daily_budget, public.admin_budgets to service_role;
