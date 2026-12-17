-- Provision externally. Deleting a grant invalidates even unredeemed challenges.
-- Re-authorizing the same email creates a different grant.
create table public.admin_grants (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(trim(email)))
);
create table public.admin_codes (
  grant_id uuid primary key references public.admin_grants on delete cascade,
  challenge_id uuid not null unique default gen_random_uuid(),
  source_key text not null,
  issued_at timestamptz not null,
  proof text,
  failures int not null default 0 check (failures between 0 and 5)
);
create index on public.admin_codes (source_key, issued_at);
create table public.admin_sessions (
  token_hash text primary key,
  grant_id uuid not null references public.admin_grants on delete cascade,
  identity_id uuid not null references auth.users on delete cascade,
  started_at timestamptz not null default now(),
  active_at timestamptz not null default now()
);
create index on public.admin_sessions (grant_id);
alter table public.admin_grants enable row level security;
alter table public.admin_codes enable row level security;
alter table public.admin_sessions enable row level security;
revoke all on public.admin_grants, public.admin_codes, public.admin_sessions from public, anon, authenticated;
revoke insert, update, delete, truncate on public.admin_grants from service_role;

create function public.reserve_admin_code(mailbox text, origin_key text, at_time timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare
  authorization_id uuid;
  challenge uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(origin_key, 0));
  if (select count(*) from public.admin_codes where source_key = origin_key
      and issued_at > at_time - interval '60 seconds') >= 20 then
    return 'rate_limited';
  end if;
  select id into authorization_id from public.admin_grants where email = mailbox for share;
  if not found then return 'forbidden'; end if;
  insert into public.admin_codes (grant_id, source_key, issued_at)
    values (authorization_id, origin_key, at_time)
  on conflict (grant_id) do update set source_key = excluded.source_key,
    challenge_id = excluded.challenge_id, issued_at = excluded.issued_at, proof = null, failures = 0
    where admin_codes.issued_at <= at_time - interval '60 seconds'
    returning challenge_id into challenge;
  return coalesce(challenge::text, 'rate_limited');
end $$;

create function public.redeem_admin_code(mailbox text, requested_id uuid, answer text, at_time timestamptz)
returns text language plpgsql set search_path = '' as $$
declare challenge public.admin_codes;
begin
  select c.* into challenge from public.admin_codes c join public.admin_grants g on g.id = c.grant_id
    where g.email = mailbox and c.challenge_id = requested_id for update of c;
  if challenge.proof is null or challenge.issued_at + interval '10 minutes' <= at_time then
    return 'expired_code';
  end if;
  if challenge.proof <> answer then
    update public.admin_codes set failures = failures + 1,
      proof = case when failures < 4 then proof end where challenge_id = requested_id;
    if challenge.failures < 4 then return 'wrong_code'; end if;
    return 'expired_code';
  end if;
  update public.admin_codes set proof = null where challenge_id = requested_id;
  return challenge.grant_id::text;
end $$;

-- Background checks must not keep an unattended console signed in.
create function public.read_admin_session(session_hash text, touch boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account public.admin_sessions;
  mailbox text;
begin
  select s.* into account from public.admin_sessions s
    join public.admin_grants g on g.id = s.grant_id
    join auth.users u on u.id = s.identity_id and lower(u.email) = g.email
    where s.token_hash = session_hash and u.email_confirmed_at is not null
      and not u.is_anonymous and s.active_at + interval '30 minutes' > now()
      and s.started_at + interval '12 hours' > now() for update of s;
  if not found then return null; end if;
  if touch then
    update public.admin_sessions set active_at = now() where token_hash = session_hash
      returning * into account;
  end if;
  select email into strict mailbox from public.admin_grants where id = account.grant_id;
  return jsonb_build_object('email', mailbox,
    'expiresAt', least(account.started_at + interval '12 hours', account.active_at + interval '30 minutes'),
    'absoluteExpiresAt', account.started_at + interval '12 hours');
end $$;

-- A revocation during Auth verification must also defeat a late sign-in.
create function public.login_admin(verified_id uuid, authorized_id uuid, mailbox text, session_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform from public.admin_grants g join auth.users u on lower(u.email) = g.email
    where g.id = authorized_id and g.email = mailbox and u.id = verified_id
      and u.email_confirmed_at is not null and not u.is_anonymous for share;
  if not found then return null; end if;
  insert into public.admin_sessions(token_hash, grant_id, identity_id)
    values (session_hash, authorized_id, verified_id);
  return public.read_admin_session(session_hash, false);
end $$;

revoke execute on function public.reserve_admin_code, public.redeem_admin_code,
  public.read_admin_session, public.login_admin from public, anon, authenticated;
grant execute on function public.reserve_admin_code, public.redeem_admin_code,
  public.read_admin_session, public.login_admin to service_role;
