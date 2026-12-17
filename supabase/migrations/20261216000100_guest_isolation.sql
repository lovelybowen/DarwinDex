-- Compatibility only. These tables and their task/card foreign keys belong to
-- the guest workflow. A legacy receipt is never a player or collection record.
create table public.guest_intake (
  source_version text primary key check (source_version = 'guest-v0'),
  closed_at timestamptz
);
alter table public.guest_intake enable row level security;
revoke all on public.guest_intake from public, anon, authenticated, service_role;
grant select on public.guest_intake to service_role;
insert into public.guest_intake (source_version) values ('guest-v0');

alter table public.observations
  add column source_version text not null default 'guest-v0'
  references public.guest_intake(source_version);

-- Operator only. Never expose the evidence or the cutover operation via PostgREST.
create schema guest_upgrade;
revoke all on schema guest_upgrade from public, anon, authenticated, service_role;

-- Reconstruct the original idempotency keys used by discoveryJobs. 'review'
-- keeps species_id only when the uncertain step was drawing. Never resubmit.
create view guest_upgrade.unresolved_calls as
  select observation_id, stage, observation_id::text ||
    case when stage = 'drawing' or (stage = 'review' and species_id is not null)
      then '/illustration' else '/recognition' end as call_id
  from public.pending_tasks where stage in ('recognizing', 'drawing', 'review');

create view guest_upgrade.owners as
  select owner_id from public.eligible_guests
  union select owner_id from public.observations;

-- Bind the operator's review to the exact receipt, task and card. Normalize
-- timestamp rendering so inspection and cutover can use different time zones.
create view guest_upgrade.samples as
  select o.id as observation_id, o.owner_id, o.submission_id,
    encode(sha256(convert_to(jsonb_build_array(
      to_jsonb(o) - 'received_at', extract(epoch from o.received_at),
      to_jsonb(t) - 'dispatched_at', extract(epoch from t.dispatched_at),
      to_jsonb(c) - 'issued_at', extract(epoch from c.issued_at)
    )::text, 'UTF8')), 'hex') as fingerprint
  from public.observations o
    left join public.pending_tasks t on t.observation_id = o.id
    left join public.cards c on c.observation_id = o.id;

-- Only operators can see individual exceptions. An invitation or an anonymous
-- identity alone is not evidence that the submitted photo was a test sample.
create function guest_upgrade.problems(verified jsonb)
returns table(reason text, owner_id uuid, observation_id uuid)
language sql stable security invoker set search_path = ''
as $$
    select 'invalid_owner', o.owner_id, null::uuid from guest_upgrade.owners o
      left join auth.users u on u.id = o.owner_id
      where u.is_anonymous is not true
    union all
    select 'unverified_sample', s.owner_id, s.observation_id from guest_upgrade.samples s
      where (verified ->> s.observation_id::text) is distinct from s.fingerprint
    union all
    select 'missing_receipt', null::uuid, k::uuid from jsonb_object_keys(verified) as k
      where not exists (select from public.observations where id = k::uuid)
    union all
    select 'invalid_photo', o.owner_id, o.id from public.observations o
      where o.photo_key <> 'photos/' || o.owner_id || '/' || o.submission_id || '/' || o.upload_sha256
    union all
    select 'invalid_task', o.owner_id, o.id from public.observations o
      left join public.pending_tasks t on t.observation_id = o.id
      left join public.cards c on c.observation_id = o.id
      where t.stage is null or (t.stage = 'ready') <> (c.id is not null)
        or (t.stage in ('recognized','drawing','ready') and t.species_id is null)
        or (t.stage in ('queued','recognizing') and t.species_id is not null)
    union all
    select 'non_sample_species', null::uuid, t.observation_id from public.pending_tasks t
      join public.species s on s.id = t.species_id
      where s.id <> 'test-001' or s.scientific_name <> 'Felis catus'
    union all
    select 'invalid_artwork', null::uuid, observation_id from public.cards
      where artwork_key <> 'illustrations/' || observation_id || '/illustration.png'
    union all
    select 'non_sample_card', null::uuid, observation_id from public.cards where output_version <> 'controlled-D-1'
$$;

create function guest_upgrade.inventory(verified jsonb) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with totals as (
    select reason, count(*) as n from guest_upgrade.problems(verified) group by reason
  )
  select jsonb_build_object(
    'anonymous_identities', (select count(*) from auth.users where is_anonymous),
    'owners', (select count(*) from guest_upgrade.owners),
    'receipts', (select count(*) from public.observations),
    'photos', (select count(photo_key) from public.observations),
    'tasks', (select count(*) from public.pending_tasks),
    'cards', (select count(*) from public.cards),
    'artworks', (select count(artwork_key) from public.cards),
    'unresolved_calls', (select count(*) from guest_upgrade.unresolved_calls),
    'issues', coalesce((select jsonb_object_agg(reason, n) from totals), '{}'::jsonb)
  )
$$;

create function guest_upgrade.close_intake(verified jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare report jsonb;
begin
  lock table public.eligible_guests, public.observations, public.pending_tasks,
    public.cards, public.species in share mode;
  perform 1 from auth.users where id in (
    select owner_id from guest_upgrade.owners
  ) for share;
  report := guest_upgrade.inventory(verified);
  if report->'issues' = '{}'::jsonb then
    update public.guest_intake set closed_at = clock_timestamp() where closed_at is null;
  end if;
  return report;
end $$;

-- AFTER INSERT covers old API versions and direct inserts, while ON CONFLICT
-- DO NOTHING can still replay a receipt. A rejection rolls back the transaction.
create function guest_upgrade.check_receipt() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.guest_intake g join auth.users u on u.id = new.owner_id
    where g.source_version = new.source_version and g.closed_at is null and u.is_anonymous
    for share of g, u;
  if not found then raise insufficient_privilege; end if;
  return null;
end $$;
create trigger check_guest_receipt after insert on public.observations
  for each row execute function guest_upgrade.check_receipt();
