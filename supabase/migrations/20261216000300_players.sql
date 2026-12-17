-- A controlled, affirmative decision for this mailbox. No row means no access.
create table public.player_admissions (email text primary key check (email = lower(email)));
create table public.player_registration (singleton boolean primary key default true check(singleton), enabled boolean not null);
insert into public.player_registration (enabled) values (true);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  identity_id uuid not null unique references auth.users(id),
  nickname text not null,
  avatar text not null default 'fox',
  time_zone text not null,
  joined_at timestamptz not null default now(),
  disabled boolean not null default false
);
create table public.player_sessions (
  token_hash text primary key,
  player_id uuid not null references public.players on delete cascade,
  started_at timestamptz not null default now(),
  active_at timestamptz not null default now()
);
create index on public.player_sessions(player_id);
alter table public.player_admissions enable row level security;
alter table public.player_registration enable row level security;
alter table public.players enable row level security;
alter table public.player_sessions enable row level security;
revoke all on public.player_admissions, public.player_registration, public.players, public.player_sessions
  from public, anon, authenticated;

create function public.read_player_session(session_hash text)
returns jsonb language sql security definer set search_path = '' as $$
  update public.player_sessions s set active_at = now()
  from public.players p join auth.users u on u.id = p.identity_id
    join public.player_admissions a on a.email = lower(u.email)
  where s.token_hash = session_hash and p.id = s.player_id and not p.disabled
    and s.active_at + interval '30 days' > now() and s.started_at + interval '180 days' > now()
  returning jsonb_build_object(
    'player',jsonb_build_object('id',p.id,'email',u.email,'nickname',p.nickname,
      'avatar',p.avatar,'timeZone',p.time_zone),
    'expiresAt',least(s.started_at + interval '180 days',s.active_at + interval '30 days'),
    'absoluteExpiresAt',s.started_at + interval '180 days');
$$;
revoke execute on function public.read_player_session from public, anon, authenticated;
grant execute on function public.read_player_session to service_role;

create function public.revoke_disabled_sessions() returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.player_sessions where player_id = new.id;
  return new;
end $$;
create trigger disable_player after update of disabled on public.players
  for each row when (new.disabled) execute function public.revoke_disabled_sessions();

-- Check the verified identity and lock the decisions in the transaction that creates the player.
create function public.login_player(verified_id uuid, mailbox text, initial_name text, zone text, session_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare account public.players;
begin
  perform from auth.users where id = verified_id and lower(email) = mailbox
    and email_confirmed_at is not null and not is_anonymous for share;
  if not found then return '{"code":"not_admitted"}'; end if;
  perform from public.player_admissions where email = mailbox for share;
  if not found then return '{"code":"not_admitted"}'; end if;

  select * into account from public.players where identity_id = verified_id for update;
  if not found then
    perform from public.player_registration where enabled for share;
    if not found then return '{"code":"registration_closed"}'; end if;
    insert into public.players(identity_id,nickname,time_zone)
      values (verified_id, initial_name, zone)
      on conflict (identity_id) do nothing;
    select * into strict account from public.players where identity_id = verified_id for update;
  end if;
  if account.disabled then return '{"code":"disabled"}'; end if;
  insert into public.player_sessions(token_hash,player_id) values(session_hash,account.id);
  return public.read_player_session(session_hash);
end $$;
revoke execute on function public.login_player from public, anon, authenticated;
grant execute on function public.login_player to service_role;
