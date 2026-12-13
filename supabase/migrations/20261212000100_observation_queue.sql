-- No client grants. Only the API may act on an identity verified by Auth.
create table public.eligible_guests (
  owner_id uuid primary key references auth.users(id)
);
create table public.observations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  submission_id uuid not null,
  received_at timestamptz not null default clock_timestamp(),
  upload_sha256 text not null check (upload_sha256 ~ '^[a-f0-9]{64}$'),
  upload_bytes integer not null check (upload_bytes between 1 and 8388608),
  photo_key text not null unique,
  status text not null default 'queued' check (status = 'queued'),
  unique (owner_id, submission_id)
);
create index observations_journal on public.observations (owner_id, received_at desc);
create table public.pending_tasks (
  observation_id uuid primary key references public.observations(id)
);

alter table public.eligible_guests enable row level security;
alter table public.observations enable row level security;
alter table public.pending_tasks enable row level security;
revoke all on public.eligible_guests, public.observations, public.pending_tasks from public, anon, authenticated;
grant all on public.eligible_guests, public.observations, public.pending_tasks to service_role;

create function public.receive_observation(
  guest uuid, submission uuid, digest text, size_bytes integer
) returns public.observations
language plpgsql security invoker set search_path = ''
as $$
declare
  receipt public.observations;
begin
  perform 1 from public.eligible_guests where owner_id = guest for key share;
  if not found then
    raise insufficient_privilege;
  end if;
  insert into public.observations(owner_id, submission_id, upload_sha256, upload_bytes, photo_key)
    values (guest, submission, digest, size_bytes, 'photos/' || guest || '/' || submission || '/' || digest)
    on conflict (owner_id, submission_id) do nothing returning * into receipt;
  if found then
    insert into public.pending_tasks(observation_id) values (receipt.id);
  else
    select * into strict receipt from public.observations
      where owner_id = guest and submission_id = submission;
    if receipt.upload_sha256 <> digest or receipt.upload_bytes <> size_bytes then
      raise unique_violation;
    end if;
  end if;
  return receipt;
end $$;
revoke all on function public.receive_observation from public, anon, authenticated;
grant execute on function public.receive_observation to service_role;
