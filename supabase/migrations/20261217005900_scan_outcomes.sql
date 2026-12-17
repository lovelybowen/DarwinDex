-- The outcome is part of the task, never a second credit or a second observation.
alter table public.scan_tasks
  add column result_reason text check (result_reason in ('no_animal','unclear','ambiguous','outside','paused')),
  add column result_species jsonb,
  add column settlement text check (settlement in ('used','returned','carryover')),
  add column settled_at timestamptz,
  add constraint scan_settlement_complete check (
    (settlement is null) = (settled_at is null) and (settlement is null) = (result_reason is null)
  );
create index scanner_recent on public.player_scans(player_id, instance_id, received_at desc);

-- Both identification and the final catalog check in illustration can discover
-- a pause. Settle under the same observation lock and commit with the stage.
create function public.settle_scan_outcome() returns trigger
language plpgsql set search_path = '' as $$
declare
  scan public.player_scans;
  zone text;
  today date;
begin
  if old.settled_at is not null then return old; end if;
  if new.stage not in ('unconfirmed','outside','paused') then return new; end if;

  select * into strict scan from public.player_scans where id = new.observation_id for update;
  if scan.released_at is not null or exists (
    select from public.player_cards where observation_id = scan.id
  ) then return old; end if;
  select time_zone into strict zone from public.players where id = scan.player_id for update;
  new.settled_at := clock_timestamp();
  today := (new.settled_at at time zone zone)::date;
  new.settlement := 'used';
  if new.stage = 'paused' then
    new.result_reason := 'paused';
    -- An illustration can be stopped after the original mapping was removed.
    if old.identification is not null then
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
revoke execute on function public.settle_scan_outcome from public, anon, authenticated;
create trigger settle_scan_outcome before update of stage on public.scan_tasks
  for each row execute function public.settle_scan_outcome();

-- Previously blocked terminal scans have no recorded personal settlement.
-- Confirm now, without inventing absent historical names or re-running a model.
update public.scan_tasks set stage = stage where stage in ('unconfirmed','outside','paused');

create or replace function public.record_identification(task uuid, candidate jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  matched public.published_scan_species;
  matches integer := 0;
  item public.published_scan_species;
  result text;
  details jsonb;
  reason text;
  names jsonb;
begin
  perform from public.player_scans where id = task and released_at is null for update;
  if not found then return; end if;
  if candidate is null or candidate = 'null'::jsonb then
    result := 'unknown';
  elsif candidate->>'clear' is distinct from 'true' then
    result := 'unconfirmed';
    reason := case when candidate->>'reason' = 'no_animal' then 'no_animal' else 'unclear' end;
  else
    for item in select * from public.published_scan_species
        where candidate->>'sourceId' = any(source_ids)
           or scientific_name = candidate->>'scientificName'
           or candidate->>'scientificName' = any(synonyms) for share
    loop
      matches := matches + 1;
      if candidate->>'sourceId' = any(item.source_ids)
         and (item.scientific_name = candidate->>'scientificName'
              or candidate->>'scientificName' = any(item.synonyms)) then
        matched := item;
      end if;
    end loop;
    -- With no authoritative directory match, never present a placeholder or
    -- unstructured model text as a confirmed binomial/trinomial name.
    if matches = 0 and (candidate->>'scientificName' !~ '^[A-Z][a-z]+ [a-z][a-z-]+( [a-z][a-z-]+)?$'
        or candidate->>'scientificName' ~* '^(unknown|unidentified) | (sp|spp|unknown)$') then
      result := 'unconfirmed';
      reason := 'unclear';
    elsif matches = 0 then
      result := 'outside';
      names := jsonb_strip_nulls(jsonb_build_object('scientificName',candidate->>'scientificName',
        'commonName',candidate->'commonName'));
    elsif matches <> 1 or matched.species_id is null then
      matched := null;
      result := 'unconfirmed';
      reason := 'ambiguous';
    elsif not matched.collecting or exists (
      select from public.scan_pauses where species_id = matched.species_id
    ) then result := 'paused';
    else
      result := 'identified';
      details := jsonb_build_object('scientificName',matched.scientific_name,
        'commonName',jsonb_build_object('zh',matched.zh,'en',matched.en),
        'traits',candidate->'traits','guide',candidate->'guide');
    end if;
  end if;
  update public.scan_tasks set stage = result, identification = details,
      result_reason = reason, result_species = names,
      species_id = matched.species_id, release_id = matched.release_id
    where observation_id = task and stage = 'identifying';
end $$;
create or replace function public.scan_availability(owner_id uuid, zone text, decision timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  with today as (
    select (decision at time zone zone)::date as game_day, 5 as allowance
  ), boundary as (
    -- PostgreSQL resolves ambiguous midnight to the later occurrence. Also
    -- try the current offset, but only if that instant reaches the new date.
    select game_day, allowance,
      (game_day + 1)::timestamp at time zone zone as midnight,
      decision + ((game_day + 1)::timestamp - (decision at time zone zone)) as candidate
    from today
  ), usage as (
    select count(*) filter (where allowance_kind = 'free' and settlement is distinct from 'returned') as daily_used,
           count(*) filter (where allowance_kind = 'extra' and settlement is distinct from 'returned') as extra_used,
           count(*) filter (where settlement = 'used' or drawing = 'ready') as settled
    from public.player_scans s join today using (game_day)
    left join public.scan_tasks t on t.observation_id = s.id
    where s.player_id = owner_id
  ), balance as (
    select allowance, settled,
      least(midnight, case when (candidate at time zone zone)::date > game_day then candidate end) as reset_at,
      greatest(0, allowance - daily_used) as daily,
      greatest(0, coalesce((select sum(quantity) from public.scan_credits c
        where c.player_id = owner_id and c.game_day = boundary.game_day),0) - extra_used) as extra
    from boundary cross join usage
  )
  select jsonb_build_object('remaining',daily + extra, 'allowance',allowance,
    'dailyRemaining',daily, 'extraRemaining',extra, 'used',settled,
    'resetAt',reset_at,
    'restriction',
    case when daily + extra = 0 then 'exhausted'
         when not enabled then 'paused'
         when reserve_micros + (select coalesce(sum(micros),0) from public.scan_reservations
              where budget_day = (decision at time zone 'UTC')::date) > daily_limit_micros
           then 'budget' end)
  from balance cross join public.scan_policy
$$;

-- Read the slot, the latest presentation and the personal balance on one snapshot.
create function public.scanner_state(owner_id uuid, browser_id uuid, zone text, decision timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  select public.scan_availability(owner_id,zone,decision) ||
    jsonb_build_object('active',case when recent.released_at is null and recent.id is not null then
      jsonb_build_object('id',recent.id,'submissionId',recent.submission_id,
        'receivedAt',recent.received_at,'remaining',recent.remaining,'charged',1,'status','queued') end,
      'resultId',case when recent.settled_at is not null then recent.id end)
  from (select 1) seed left join lateral (
    select s.*,t.settled_at from public.player_scans s join public.scan_tasks t on t.observation_id = s.id
      where s.player_id = owner_id and s.instance_id = browser_id
      order by s.received_at desc limit 1
  ) recent on true
$$;
revoke execute on function public.scanner_state from public, anon, authenticated;
grant execute on function public.scanner_state to service_role;
