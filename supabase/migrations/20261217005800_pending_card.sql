-- Incomplete drafts must never start a player's 30-minute decision window.
create function public.valid_card_profile(profile jsonb) returns boolean
language sql immutable strict set search_path = '' as $$
  select case
    when jsonb_typeof(profile->'stats') is distinct from 'array' then false
    else jsonb_array_length(profile->'stats') = 6
      and not exists (
        select from jsonb_array_elements(profile->'stats') value
        where jsonb_typeof(value) <> 'number' or value::text !~ '^([1-9][0-9]?|100)$'
      ) and not exists (
        select from (values (profile#>'{introduction,zh}'),(profile#>'{introduction,en}'),
                            (profile#>'{fact,zh}'),(profile#>'{fact,en}')) as labels(value)
        where jsonb_typeof(value) is distinct from 'string' or btrim(value#>>'{}') = ''
      )
  end
$$;
revoke execute on function public.valid_card_profile from public, anon, authenticated;
grant execute on function public.valid_card_profile to service_role;

-- Only released species with reviewed bilingual card data can issue cards.
alter table public.published_scan_species
  add column rarity text check (rarity in ('common','uncommon','rare','epic','legendary')),
  add column card_profile jsonb;
alter table public.scan_policy
  add column reward_version text not null default 'xp-v1' check (reward_version <> '');
alter table public.scan_tasks
  add column drawing text check (drawing in ('drawing','unknown','ready')),
  add column drawing_model text not null default 'gemini-nano-banana-3',
  add column drawing_prompt text not null default '07.1',
  add column drawing_price text not null default 'controlled-v1';

-- A card is distinct from collection. Its observation keeps the browser slot
-- until a later save/discard decision. The observation also owns the private photo.
create table public.player_cards (
  id uuid primary key default gen_random_uuid(),
  observation_id uuid not null unique references public.player_scans,
  species_id text not null,
  release_id uuid not null,
  illustration_key text not null unique,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  rarity text not null check (rarity in ('common','uncommon','rare','epic','legendary')),
  reward_version text not null,
  check (expires_at = created_at + interval '30 minutes')
);
create index player_card_deadline on public.player_cards(expires_at);
alter table public.player_cards enable row level security;
revoke all on public.player_cards from public, anon, authenticated;

-- Serialize each claim and commit on the observation. Recheck catalog state
-- at both boundaries, including a pause inserted while the provider ran.
create function public.advance_illustration(task uuid, action text, asset_key text default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  scan public.player_scans;
  job public.scan_tasks;
  species public.published_scan_species;
  reward text;
  issued timestamptz;
begin
  select * into scan from public.player_scans where id = task and released_at is null for update;
  if not found then return null; end if;
  select * into job from public.scan_tasks where observation_id = task and stage = 'identified' for update;
  if not found then return null; end if;
  if action = 'claim' then
    if job.drawing is not null then return null; end if;
  elsif action in ('ready','unknown') then
    if job.drawing is distinct from 'drawing' then return null; end if;
    if action = 'unknown' then
      update public.scan_tasks set drawing = 'unknown' where observation_id = task;
      return null;
    end if;
  else
    raise exception 'Invalid illustration transition';
  end if;

  lock table public.scan_pauses in share mode;
  select * into species from public.published_scan_species
    where species_id = job.species_id and collecting for share;
  if not found or exists (select from public.scan_pauses where species_id = job.species_id) then
    update public.scan_tasks set stage = 'paused', identification = null, drawing = null
      where observation_id = task;
    return null;
  end if;
  if public.valid_card_profile(species.card_profile) is not true or species.rarity is null
      or species.scientific_name <> job.identification->>'scientificName' then
    update public.scan_tasks set drawing = 'unknown' where observation_id = task;
    return null;
  end if;
  if action = 'claim' then
    update public.scan_tasks set drawing = 'drawing' where observation_id = task;
    return jsonb_build_object('key',scan.photo_key,'scientificName',species.scientific_name,
                              'model',job.drawing_model,'prompt',job.drawing_prompt);
  end if;

  select reward_version into strict reward from public.scan_policy for share;
  issued := clock_timestamp();
  insert into public.player_cards(observation_id,species_id,release_id,illustration_key,
    created_at,expires_at,rarity,reward_version)
  values(task,species.species_id,species.release_id,asset_key,issued,
    issued + interval '30 minutes',species.rarity,reward);
  update public.scan_tasks set drawing = 'ready' where observation_id = task;
  return null;
end $$;
revoke execute on function public.advance_illustration from public, anon, authenticated;
grant execute on function public.advance_illustration to service_role;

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
           count(*) filter (where stage in ('outside','unconfirmed') or drawing = 'ready') as settled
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
