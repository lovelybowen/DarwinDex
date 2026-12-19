create table public.deletion_challenges (
  player_id uuid primary key references public.players,
  session_key text not null,
  challenge_id uuid not null default gen_random_uuid(),
  source_key text not null,
  issued_at timestamptz not null,
  proof text,
  failures integer not null default 0 check (failures between 0 and 5),
  confirmation text,
  check (proof is null or confirmation is null)
);
create index on public.deletion_challenges(source_key,issued_at);
create table public.player_deletions (
  player_id uuid primary key references public.players,
  requested_at timestamptz not null,
  cleanup_due timestamptz not null,
  backup_due timestamptz not null,
  retain_admin_identity boolean not null
);
alter table public.deletion_challenges enable row level security;
alter table public.player_deletions enable row level security;
revoke all on public.deletion_challenges,public.player_deletions from public,anon,authenticated;

create function public.request_deletion_code(owner_id uuid,session_hash text,origin_key text,answer text)
returns uuid language plpgsql set search_path='' as $$
declare
  challenge uuid;
  issued timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(origin_key,0));
  perform from public.players where id=owner_id and deleted_at is null for update;
  if not found or (public.peek_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return null; end if;
  issued:=clock_timestamp();
  if (select count(*) from public.deletion_challenges where source_key=origin_key
      and issued_at>issued-interval '60 seconds')>=20 then return null; end if;
  insert into public.deletion_challenges(player_id,session_key,source_key,issued_at,proof)
    values(owner_id,session_hash,origin_key,issued,answer)
    on conflict (player_id) do update set session_key=session_hash,source_key=origin_key,
      challenge_id=gen_random_uuid(),issued_at=issued,proof=answer,failures=0,confirmation=null
    where deletion_challenges.issued_at<=issued-interval '60 seconds'
    returning challenge_id into challenge;
  return challenge;
end $$;

create function public.verify_deletion_code(owner_id uuid,session_hash text,challenge uuid,answer text,ticket text)
returns text language plpgsql set search_path='' as $$
declare
  pending public.deletion_challenges;
begin
  select * into pending from public.deletion_challenges
    where player_id=owner_id and session_key=session_hash and challenge_id=challenge for update;
  if pending.proof is null or pending.issued_at+interval '10 minutes'<=clock_timestamp()
    or (public.peek_player_session(session_hash)#>>'{player,id}')::uuid is distinct from owner_id
    then return 'expired_code'; end if;
  if pending.proof<>answer then
    update public.deletion_challenges set failures=failures+1,
      proof=case when failures<4 then proof end where player_id=owner_id;
    if pending.failures<4 then return 'wrong_code'; end if;
    return 'expired_code';
  end if;
  update public.deletion_challenges set proof=null,confirmation=ticket where player_id=owner_id;
  return 'accepted';
end $$;

create or replace function public.login_player(verified_id uuid, mailbox text, initial_name text, zone text, session_hash text)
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
  if account.deleted_at is not null then return '{"code":"not_admitted"}'; end if;
  if account.disabled then return '{"code":"disabled"}'; end if;
  insert into public.player_sessions(token_hash,player_id) values(session_hash,account.id);
  return public.read_player_session(session_hash);
end $$;

create or replace function public.reconcile_scan_budget(task uuid) returns void
language plpgsql set search_path = '' as $$
declare
  billed bigint;
  complete boolean;
begin
  perform from public.player_scans where id = task for update;
  select coalesce(sum(actual_micros),0),bool_and(actual_micros is not null)
    into billed,complete from public.scan_calls where observation_id = task;
  complete := exists (select from public.scan_tasks where observation_id = task
    and ((complete and (settled_at is not null or drawing = 'ready'))
      or (stage='deleted' and coalesce(complete,true))));
  perform from public.scan_policy for update;
  update public.scan_reservations set original_micros = coalesce(original_micros,micros),
    micros = case when complete then billed else greatest(micros,billed) end,
    reconciled_at = case when complete then clock_timestamp() end
    where observation_id = task and reconciled_at is null;
end $$;

create function public.decide_player_deletion(owner_id uuid,session_hash text,ticket text,remove_account boolean)
returns text language plpgsql security definer set search_path='' as $$
declare
  mailbox text;
  removed timestamptz;
  task uuid;
begin
  if remove_account then
    perform from public.player_scans s join public.scan_tasks t on t.observation_id=s.id
      where s.player_id=owner_id and s.released_at is null and t.drawing is distinct from 'ready'
      order by s.id for update of s;
  end if;
  select lower(u.email) into mailbox from public.players p join auth.users u on u.id=p.identity_id
    where p.id=owner_id and p.deleted_at is null and not p.disabled for update of p;
  if not found or (public.read_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return 'unauthorized'; end if;
  update public.deletion_challenges set confirmation=null
    where player_id=owner_id and session_key=session_hash and confirmation=ticket
      and issued_at+interval '10 minutes'>clock_timestamp();
  if not found then return 'expired_code'; end if;
  if remove_account is not true then return 'kept'; end if;

  removed:=clock_timestamp();
  update public.players set deleted_at=removed where id=owner_id;
  delete from public.player_sessions where player_id=owner_id;
  delete from public.deletion_challenges where player_id=owner_id;
  insert into public.player_deletions values(owner_id,removed,removed+interval '24 hours',
    removed+interval '7 days',exists(select from public.admin_grants where email=mailbox));

  for task in update public.player_scans set released_at=removed
      where player_id=owner_id and released_at is null returning id
  loop
    update public.scan_calls set status='not_sent',actual_micros=0,reported_at=removed
      where observation_id=task and status='prepared';
    update public.scan_tasks set stage='deleted',identification=null where observation_id=task;
    perform public.reconcile_scan_budget(task);
  end loop;
  return 'deleted';
end $$;

revoke execute on function public.request_deletion_code,public.verify_deletion_code,public.decide_player_deletion
  from public,anon,authenticated;
grant execute on function public.request_deletion_code,public.verify_deletion_code,public.decide_player_deletion
  to service_role;

create or replace function public.read_player_session(session_hash text)
returns jsonb language sql security definer set search_path = '' as $$
  update public.player_sessions s set active_at = now()
  from public.players p join auth.users u on u.id = p.identity_id
    join public.player_admissions a on a.email = lower(u.email)
  where s.token_hash = session_hash and p.id = s.player_id and not p.disabled and p.deleted_at is null
    and s.active_at + interval '30 days' > now() and s.started_at + interval '180 days' > now()
  returning jsonb_build_object(
    'player',jsonb_build_object('id',p.id,'email',u.email,'nickname',p.nickname,
      'avatar',p.avatar,'timeZone',p.time_zone),
    'expiresAt',least(s.started_at + interval '180 days',s.active_at + interval '30 days'),
    'absoluteExpiresAt',s.started_at + interval '180 days');
$$;
create or replace function public.peek_player_session(session_hash text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'player',jsonb_build_object('id',p.id,'email',u.email,'nickname',p.nickname,
      'avatar',p.avatar,'timeZone',p.time_zone),
    'expiresAt',least(s.started_at + interval '180 days',s.active_at + interval '30 days'),
    'absoluteExpiresAt',s.started_at + interval '180 days')
  from public.player_sessions s join public.players p on p.id=s.player_id
    join auth.users u on u.id=p.identity_id
    join public.player_admissions a on a.email=lower(u.email)
  where s.token_hash=session_hash and not p.disabled and p.deleted_at is null
    and s.active_at + interval '30 days'>now() and s.started_at + interval '180 days'>now()
$$;
