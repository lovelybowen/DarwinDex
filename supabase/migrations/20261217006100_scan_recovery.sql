-- The observation is the lock for both delivery and reconciliation. A call
-- may still need an invoice after the player's slot has been released.
alter table public.scan_tasks
  drop constraint scan_tasks_stage_check,
  add constraint scan_tasks_stage_check check (stage in
    ('queued','identifying','identified','unconfirmed','outside','paused','unknown','failed')),
  drop constraint scan_tasks_result_reason_check,
  add constraint scan_tasks_result_reason_check check (result_reason in
    ('no_animal','unclear','ambiguous','outside','paused','failed')),
  add column workflow_id text,
  add column recovery_at timestamptz not null default now() + interval '1 minute',
  add column alerted_at timestamptz;

create index scan_recovery_due on public.scan_tasks(recovery_at)
  where settled_at is null and drawing is distinct from 'ready';

create table public.scan_calls (
  observation_id uuid not null references public.scan_tasks on delete cascade,
  step text not null check (step in ('identification','illustration')),
  attempt smallint not null check (attempt between 1 and 3),
  primary key (observation_id,step,attempt),
  call_id text unique not null,
  model text not null,
  config_version text not null,
  channel text not null,
  status text not null check (status in
    ('prepared','sent','unknown','not_sent','rejected','failed','saved')),
  created_at timestamptz not null default clock_timestamp(),
  sent_at timestamptz,
  reported_at timestamptz,
  next_fee_check timestamptz not null default now() + interval '5 minutes',
  provider_id text,
  usage_units jsonb,
  actual_micros bigint check (actual_micros >= 0),
  check (status not in ('not_sent','rejected') or actual_micros is not distinct from 0)
);
alter table public.scan_calls enable row level security;
revoke all on public.scan_calls from public, anon, authenticated;
create index scan_fee_due on public.scan_calls(next_fee_check)
  where actual_micros is null and status <> 'prepared';

-- Retain the original UTC day and reservation. micros is the amount counted
-- against that day, never the sum of a reservation and its invoice.
alter table public.scan_reservations
  drop constraint scan_reservations_micros_check,
  add constraint scan_reservations_micros_check check (micros >= 0),
  add column original_micros bigint check (original_micros > 0),
  add column reconciled_at timestamptz;

-- In older rows a claim could already have reached the provider. No evidence
-- of delivery is not permission to resend. Reuse the original request keys.
insert into public.scan_calls(observation_id,step,attempt,call_id,model,config_version,channel,status,created_at)
select observation_id,'identification',1,observation_id || '/identification',
       'gemini-3.5-flash-lite','V4','legacy',
       case when stage in ('identifying','unknown') then 'unknown' else 'saved' end,s.received_at
from public.scan_tasks t join public.player_scans s on s.id=t.observation_id where stage <> 'queued';
insert into public.scan_calls(observation_id,step,attempt,call_id,model,config_version,channel,status,created_at)
select observation_id,'illustration',1,observation_id || '/illustration',
       drawing_model,drawing_prompt || '/' || drawing_price,'legacy',
       case when drawing = 'ready' then 'saved' else 'unknown' end,s.received_at
from public.scan_tasks t join public.player_scans s on s.id=t.observation_id where drawing is not null;

create or replace function public.settle_scan_outcome() returns trigger
language plpgsql set search_path = '' as $$
declare
  scan public.player_scans;
  zone text;
  today date;
begin
  if old.settled_at is not null then return old; end if;
  if new.stage not in ('unconfirmed','outside','paused','failed') then return new; end if;

  select * into strict scan from public.player_scans where id = new.observation_id for update;
  if scan.released_at is not null or exists (
    select from public.player_cards where observation_id = scan.id
  ) then return old; end if;
  select time_zone into strict zone from public.players where id = scan.player_id for update;
  new.settled_at := clock_timestamp();
  today := (new.settled_at at time zone zone)::date;
  new.settlement := 'used';
  if new.stage in ('paused','failed') then
    new.result_reason := new.stage;
    -- An illustration can be stopped after the original mapping was removed.
    if new.stage = 'failed' then
      new.result_species := null;
    elsif old.identification is not null then
      new.result_species := jsonb_build_object('scientificName',old.identification->'scientificName',
        'commonName',old.identification->'commonName');
    else
      select jsonb_build_object('scientificName',scientific_name,
        'commonName',jsonb_build_object('en',en,'zh',zh))
      into new.result_species from public.published_scan_species where species_id = new.species_id;
    end if;
    if today = scan.game_day then
      new.settlement := 'returned';
    else
      new.settlement := 'carryover';
      insert into public.scan_credits(player_id,game_day,source,source_id,quantity)
        values(scan.player_id,today,'carryover',scan.id,1);
    end if;
  elsif new.stage = 'outside' then
    new.result_reason := 'outside';
  else
    new.result_reason := coalesce(new.result_reason,'unclear');
    new.result_species := null;
  end if;
  update public.player_scans set released_at = new.settled_at where id = scan.id;
  return new;
end $$;

-- Keep all unconfirmed cost under the initial hold until the last bill and
-- the business decision are known. A late invoice cannot change that decision.
create function public.reconcile_scan_budget(task uuid) returns void
language plpgsql set search_path = '' as $$
declare
  billed bigint;
  complete boolean;
begin
  perform from public.player_scans where id = task for update;
  select coalesce(sum(actual_micros),0),bool_and(actual_micros is not null)
    into billed,complete from public.scan_calls where observation_id = task;
  complete := complete and exists (select from public.scan_tasks where observation_id = task
    and (settled_at is not null or drawing = 'ready'));
  perform from public.scan_policy for update;
  update public.scan_reservations set original_micros = coalesce(original_micros,micros),
    micros = case when complete then billed else greatest(micros,billed) end,
    reconciled_at = case when complete then clock_timestamp() end
    where observation_id = task and reconciled_at is null;
end $$;

-- Recheck the catalog after a suspended read, and while a drawing is unresolved.
-- A pause is a business decision even if the original invoice is still missing.
create function public.review_drawing(task uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  job public.scan_tasks;
  species public.published_scan_species;
begin
  perform from public.player_scans where id=task and released_at is null for update;
  if not found then return false; end if;
  select * into job from public.scan_tasks where observation_id=task and stage='identified'
    and drawing is distinct from 'ready' for update;
  if not found then return false; end if;
  lock table public.scan_pauses in share mode;
  select * into species from public.published_scan_species
    where species_id=job.species_id and collecting for share;
  if not found or exists(select from public.scan_pauses where species_id=job.species_id) then
    update public.scan_calls set status='not_sent',actual_micros=0,reported_at=clock_timestamp()
      where observation_id=task and step='illustration' and status='prepared';
    update public.scan_tasks set stage='paused',identification=null,drawing=null where observation_id=task;
    perform public.reconcile_scan_budget(task);
    return false;
  end if;
  if public.valid_card_profile(species.card_profile) is not true or species.rarity is null
      or species.scientific_name <> job.identification->>'scientificName' then
    update public.scan_tasks set drawing='unknown' where observation_id=task;
    return false;
  end if;
  return true;
end $$;

-- Preparation has no network side effect. Only the compare-and-set from
-- prepared to sent allows a runner to cross the external call boundary.
create function public.prepare_scan_call(task uuid, phase text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  scan public.player_scans;
  job public.scan_tasks;
  prior public.scan_calls;
  n integer;
  ref text;
  input jsonb;
begin
  select * into scan from public.player_scans where id=task and released_at is null for update;
  if not found then return null; end if;
  select * into strict job from public.scan_tasks where observation_id=task for update;
  if job.settled_at is not null or job.drawing='ready' then return null; end if;
  select * into prior from public.scan_calls where observation_id=task and step=phase
    order by attempt desc limit 1;
  if found then
    if prior.status='prepared' then
      return jsonb_build_object('ref',prior.call_id,'key',scan.photo_key,
        'scientificName',job.identification->>'scientificName',
        'model',job.drawing_model,'prompt',job.drawing_prompt);
    end if;
    if prior.status not in ('not_sent','rejected') or prior.attempt >= 3 then return null; end if;
    if job.next_attempt_at > clock_timestamp() then
      return jsonb_build_object('wait',greatest(1,ceil(extract(epoch from
        job.next_attempt_at-clock_timestamp())*1000)::integer));
    end if;
  end if;

  n := coalesce(prior.attempt,0)+1;
  ref := task || '/' || phase || case when n=1 then '' else '/' || n end;
  if phase='identification' then
    if n>1 and job.stage='unknown' then
      update public.scan_tasks set stage='queued' where observation_id=task;
    end if;
    if public.claim_identification(task) is null then return null; end if;
    input := jsonb_build_object('key',scan.photo_key);
  elsif phase='illustration' and job.stage='identified' then
    -- An incomplete catalog profile can stop a claim before any attempt exists.
    if job.drawing='unknown' then
      update public.scan_tasks set drawing=null where observation_id=task;
    end if;
    input := public.advance_illustration(task,'claim');
    if input is null then
      perform public.reconcile_scan_budget(task);
      return null;
    end if;
  else
    return null;
  end if;
  insert into public.scan_calls(observation_id,step,attempt,call_id,model,config_version,channel,status)
  values(task,phase,n,ref,
    case when phase='identification' then 'gemini-3.5-flash-lite' else job.drawing_model end,
    case when phase='identification' then 'V4' else job.drawing_prompt || '/' || job.drawing_price end,
    'controlled','prepared');
  return input || jsonb_build_object('ref',ref);
end $$;

create function public.report_scan_call(task uuid, ref text, outcome text, candidate jsonb default null)
returns integer language plpgsql set search_path = '' as $$
declare
  job public.scan_tasks;
  request public.scan_calls;
  delay integer := 0;
begin
  perform from public.player_scans where id=task and released_at is null for update;
  if not found then return 0; end if;
  select * into strict job from public.scan_tasks where observation_id=task for update;
  if job.settled_at is not null or job.drawing='ready' then return 0; end if;
  select * into request from public.scan_calls where observation_id=task and call_id=ref for update;
  if not found or request.status in ('not_sent','rejected') or
    (request.status='unknown' and outcome='unknown') or
    (request.status='prepared' and outcome<>'not_sent') or
    (request.status<>'prepared' and outcome='not_sent') or
    (request.status in ('failed','saved') and outcome<>'saved') or
    (request.status='saved' and request.step='identification') or
    (request.step='identification' and job.stage not in ('identifying','unknown')) or
    (request.step='illustration' and job.stage<>'identified') then return 0; end if;
  if outcome not in ('unknown','not_sent','rejected','failed','saved') then
    raise exception 'Invalid scan evidence';
  end if;
  if outcome in ('not_sent','rejected') then
    if request.actual_micros > 0 then return 0; end if;
    if request.attempt < 3 then
      delay := (case when request.attempt=1 then 2000 else 5000 end) + floor(random()*251)::integer;
      update public.scan_tasks set next_attempt_at=clock_timestamp()+delay*interval '1 millisecond'
        where observation_id=task;
    end if;
  end if;
  update public.scan_calls set status=outcome, reported_at=clock_timestamp(),
      actual_micros=case when outcome in ('not_sent','rejected') then 0 else actual_micros end
    where call_id=ref;
  if request.step='identification' then
    if outcome='saved' then
      if candidate is null or jsonb_typeof(candidate)<>'object' then raise exception 'Missing identification'; end if;
      update public.scan_tasks set stage='identifying' where observation_id=task;
      perform public.record_identification(task,candidate);
    else
      update public.scan_tasks set stage='unknown' where observation_id=task;
    end if;
  elsif outcome='saved' then
    -- Take the receipt lock order before issuance reads the reward version
    -- FOR SHARE. Two simultaneous issuances must not upgrade shared locks.
    perform from public.players p join public.player_scans s on s.player_id=p.id
      where s.id=task for update of p;
    perform from public.scan_policy for update;
    update public.scan_tasks set drawing='drawing' where observation_id=task;
    perform public.advance_illustration(task,'ready','illustrations/players/' || task);
  else
    update public.scan_tasks set drawing='unknown' where observation_id=task;
  end if;
  perform public.reconcile_scan_budget(task);
  return delay;
end $$;

-- No player state transition is permitted in fee reconciliation.
create function public.record_scan_invoice(task uuid, ref text, provider text, units jsonb, amount bigint)
returns void language plpgsql set search_path = '' as $$
begin
  perform from public.player_scans where id=task for update;
  update public.scan_calls set actual_micros=amount, provider_id=provider, usage_units=units
    where observation_id=task and call_id=ref and actual_micros is null
      and status<>'prepared' and amount>=0 and btrim(provider)<>'' and jsonb_typeof(units)='object';
  if found then perform public.reconcile_scan_budget(task); end if;
end $$;

-- A delayed reader must not buy anything if the slot was released while
-- it loaded the photograph. A lost claim response is treated as unknown.
create function public.send_scan_call(task uuid, ref text) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform from public.player_scans where id=task and released_at is null for update;
  if not found then return false; end if;
  if exists(select from public.scan_calls where observation_id=task and call_id=ref
      and step='illustration' and status='prepared') then
    if not public.review_drawing(task) then return false; end if;
    update public.scan_tasks set drawing='drawing' where observation_id=task;
  end if;
  update public.scan_calls set status='sent',sent_at=clock_timestamp()
    where observation_id=task and call_id=ref and status='prepared';
  return found;
end $$;

-- Only a final, evidenced failure of the *current* step can release a slot.
-- A saved illustration still waiting on catalog data remains recoverable.
create function public.review_scan_failure(task uuid, checked boolean) returns text
language plpgsql set search_path = '' as $$
declare
  scan public.player_scans;
  job public.scan_tasks;
  last_call public.scan_calls;
  age interval;
begin
  select * into scan from public.player_scans where id=task and released_at is null for update;
  if not found then return 'finished'; end if;
  select * into strict job from public.scan_tasks where observation_id=task for update;
  if job.settled_at is not null or job.drawing='ready'
     or exists(select from public.player_cards where observation_id=task) then return 'finished'; end if;
  age := clock_timestamp()-scan.received_at;
  if age < interval '5 minutes' then return 'recover'; end if;
  if age < interval '15 minutes' then return 'verify'; end if;
  select * into last_call from public.scan_calls where observation_id=task
    and step=case when job.stage='identified' then 'illustration' else 'identification' end
    order by attempt desc limit 1 for update;
  if checked and (last_call.status='failed' or
     (last_call.status in ('not_sent','rejected') and last_call.attempt=3 and last_call.actual_micros=0)) then
    update public.scan_tasks set stage='failed', identification=null, drawing=null
      where observation_id=task;
    perform public.reconcile_scan_budget(task);
    return 'failed';
  end if;
  update public.scan_tasks set alerted_at=clock_timestamp() where observation_id=task and alerted_at is null;
  if found then return 'alert'; end if;
  return 'unresolved';
end $$;

-- Short claims let a later tick resume after the caller disappeared. Separate
-- queues ensure a terminal player result never strands an outstanding bill.
create function public.due_scan_tasks() returns table(task uuid, workflow text)
language sql set search_path = '' as $$
  with due as (
    select t.observation_id from public.scan_tasks t join public.player_scans s on s.id=t.observation_id
    where s.released_at is null and t.settled_at is null and t.drawing is distinct from 'ready'
      and t.recovery_at <= now()
    order by t.recovery_at limit 20 for update of t skip locked
  )
  update public.scan_tasks t set recovery_at=now()+interval '1 minute'
    from due where due.observation_id=t.observation_id returning t.observation_id,t.workflow_id
$$;

create function public.due_scan_fees() returns table(task uuid, ref text)
language sql set search_path = '' as $$
  with due as (
    select call_id from public.scan_calls where actual_micros is null and status <> 'prepared'
      and next_fee_check <= now() order by next_fee_check limit 50 for update skip locked
  )
  update public.scan_calls c set next_fee_check=now()+interval '5 minutes'
    from due where due.call_id=c.call_id returning c.observation_id,c.call_id
$$;
revoke execute on function public.reconcile_scan_budget, public.prepare_scan_call, public.report_scan_call,
  public.record_scan_invoice, public.review_drawing, public.send_scan_call, public.review_scan_failure, public.due_scan_tasks, public.due_scan_fees
  from public, anon, authenticated;
grant execute on function public.reconcile_scan_budget, public.prepare_scan_call, public.report_scan_call,
  public.record_scan_invoice, public.review_drawing, public.send_scan_call, public.review_scan_failure, public.due_scan_tasks, public.due_scan_fees
  to service_role;
