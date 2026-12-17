-- No paid intake until a budget and a per-scan reservation have been configured.
create table public.scan_policy (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  daily_limit_micros bigint not null default 0 check (daily_limit_micros >= 0),
  reserve_micros bigint not null default 0 check (reserve_micros >= 0),
  check (not enabled or reserve_micros > 0)
);
insert into public.scan_policy default values;

create table public.player_scans (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players,
  instance_id uuid not null,
  submission_id uuid not null,
  received_at timestamptz not null,
  photo_key text not null unique,
  upload_sha256 text not null check (upload_sha256 ~ '^[0-9a-f]{64}$'),
  upload_bytes integer not null check (upload_bytes between 1 and 8388608),
  game_day date not null,
  remaining integer not null check (remaining >= 0),
  released_at timestamptz,
  unique (player_id, submission_id)
);
create unique index player_scan_slot on public.player_scans(player_id, instance_id)
  where released_at is null;
create index on public.player_scans(player_id, game_day);

create table public.scan_reservations (
  observation_id uuid primary key references public.player_scans,
  budget_day date not null,
  micros bigint not null check (micros > 0)
);
create index on public.scan_reservations(budget_day);
create table public.scan_tasks (
  observation_id uuid primary key references public.player_scans,
  stage text not null default 'queued' check (stage = 'queued'),
  next_attempt_at timestamptz not null default now()
);
create index on public.scan_tasks(stage, next_attempt_at);

alter table public.scan_policy enable row level security;
alter table public.player_scans enable row level security;
alter table public.scan_reservations enable row level security;
alter table public.scan_tasks enable row level security;
revoke all on public.scan_policy, public.player_scans, public.scan_reservations, public.scan_tasks
  from public, anon, authenticated;

-- One accepted observation currently represents one free scan held on the player's game day.
create function public.scan_availability(owner_id uuid, zone text, decision timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  with usage as (
    select 5 as allowance, count(*) as used from public.player_scans
    where player_id = owner_id and game_day = (decision at time zone zone)::date
  )
  select jsonb_build_object('remaining',greatest(0,allowance-used), 'allowance',allowance,
    'resetAt', ((decision at time zone zone)::date + 1)::timestamp at time zone zone,
    'restriction',
    case when used >= allowance then 'exhausted'
         when not enabled then 'paused'
         when reserve_micros + (select coalesce(sum(micros),0) from public.scan_reservations
              where budget_day = (decision at time zone 'UTC')::date) > daily_limit_micros
           then 'budget' end)
  from usage cross join public.scan_policy
$$;
revoke execute on function public.scan_availability from public, anon, authenticated;
grant execute on function public.scan_availability to service_role;
