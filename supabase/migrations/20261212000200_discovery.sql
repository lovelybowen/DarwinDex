-- The original observation is a stable receipt. Its outbox key doubles as the task id.
create table public.species (
  id text primary key,
  scientific_name text not null unique,
  zh text not null, en text not null,
  trait_zh text not null, trait_en text not null,
  collecting boolean not null default false
);
alter table public.pending_tasks
  add column stage text not null default 'queued'
    check (stage in ('queued','recognizing','recognized','drawing','ready','review','stopped')),
  add column species_id text references public.species(id),
  add column dispatched_at timestamptz;
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  observation_id uuid not null unique references public.pending_tasks(observation_id),
  issued_at timestamptz not null default clock_timestamp(),
  artwork_key text not null unique,
  output_version text not null
);
alter table public.species enable row level security;
alter table public.cards enable row level security;
revoke all on public.species, public.cards from public, anon, authenticated;
grant all on public.species, public.cards to service_role;

create function public.issue_card(task uuid, artwork text, version text)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  available boolean;
begin
  select s.collecting into available
    from public.pending_tasks t join public.species s on s.id = t.species_id
    where t.observation_id = task and t.stage = 'drawing'
    for update of t for share of s;
  if not found then return; end if;
  if available then
    insert into public.cards(observation_id, artwork_key, output_version)
      values(task, artwork, version);
  end if;
  update public.pending_tasks set stage = case when available then 'ready' else 'stopped' end
    where observation_id = task;
end $$;
revoke all on function public.issue_card from public, anon, authenticated;
grant execute on function public.issue_card to service_role;
