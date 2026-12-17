-- An extra credit belongs to one game day. Its key is the granting operation
-- or the original observation for a failure confirmed on a later day.
create table public.scan_credits (
  player_id uuid not null references public.players,
  game_day date not null,
  source text not null check (source in ('manual','carryover')),
  source_id uuid not null,
  quantity integer not null check (quantity > 0 and (source = 'manual' or quantity = 1)),
  primary key (player_id, source, source_id)
);
create index on public.scan_credits(player_id, game_day);
alter table public.scan_credits enable row level security;
revoke all on public.scan_credits from public, anon, authenticated;

-- All receipts before this migration reserved a free scan.
alter table public.player_scans add column allowance_kind text not null default 'free'
  check (allowance_kind in ('free','extra'));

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
    select count(*) filter (where allowance_kind = 'free') as daily_used,
           count(*) filter (where allowance_kind = 'extra') as extra_used,
           count(*) filter (where stage in ('outside','unconfirmed')) as settled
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

create or replace function public.receive_scan(
  owner_id uuid, session_hash text, browser_id uuid, submission uuid,
  digest text, size_bytes integer, asset_key text
) returns jsonb language plpgsql set search_path = '' as $$
declare
  zone text;
  decision timestamptz;
  balance jsonb;
  cost bigint;
  observation public.player_scans;
begin
  -- Serialize a player's receipts before looking for duplicates or taking a slot.
  select time_zone into zone from public.players where id = owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash) #>> '{player,id}')::uuid
     is distinct from owner_id then return '{"code":"unauthorized"}'; end if;

  select * into observation from public.player_scans
    where player_id = owner_id and submission_id = submission;
  if found then
    if observation.instance_id <> browser_id or observation.upload_sha256 <> digest
       or observation.upload_bytes <> size_bytes then
      return '{"code":"conflict"}';
    end if;
  else
    if exists (select from public.player_scans where player_id = owner_id
        and instance_id = browser_id and released_at is null) then
      return '{"code":"occupied"}';
    end if;

    -- Policy changes and all writers of the shared UTC budget take this lock.
    select reserve_micros into strict cost from public.scan_policy for update;
    decision := clock_timestamp();
    balance := public.scan_availability(owner_id, zone, decision);
    if balance->>'restriction' is not null then
      return jsonb_build_object('code',balance->>'restriction');
    end if;
    insert into public.player_scans(player_id, instance_id, submission_id, received_at, photo_key,
        upload_sha256, upload_bytes, game_day, remaining, allowance_kind)
      values (owner_id, browser_id, submission, decision, asset_key,
        digest, size_bytes, (decision at time zone zone)::date, (balance->>'remaining')::integer - 1,
        case when (balance->>'dailyRemaining')::integer > 0 then 'free' else 'extra' end)
      returning * into observation;
    insert into public.scan_reservations(observation_id, budget_day, micros)
      values (observation.id, (decision at time zone 'UTC')::date, cost);
    insert into public.scan_tasks(observation_id) values (observation.id);
  end if;
  return jsonb_build_object('id', observation.id, 'submissionId', submission,
    'receivedAt', observation.received_at, 'remaining', observation.remaining,
    'photoKey', observation.photo_key);
end $$;
