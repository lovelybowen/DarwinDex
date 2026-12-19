create table public.scan_grant_events (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default clock_timestamp(),
  administrator uuid,
  player_id uuid,
  request_id uuid unique,
  result text not null check(result in ('applied','denied','missing','conflict')),
  reason text,
  quantity integer,
  preview_balance integer,
  before_balance integer,
  after_balance integer,
  reset_at timestamptz
);
create index on public.scan_grant_events(player_id,occurred_at);
create index on public.scan_grant_events(occurred_at);
alter table public.scan_grant_events enable row level security;
revoke all on public.scan_grant_events from public,anon,authenticated,service_role;

create function public.scrub_scan_grants() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.scan_grant_events set player_id=null,reason=null,request_id=null where player_id=new.id;
  return null;
end $$;
revoke execute on function public.scrub_scan_grants from public,anon,authenticated;
create trigger scrub_scan_grants after update of deleted_at on public.players
  for each row when (new.deleted_at is not null) execute function public.scrub_scan_grants();

create function public.admin_scan_grant(session_hash text, owner_id uuid, operation uuid, command jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  zone text;
  decision timestamptz;
  balance jsonb;
  event public.scan_grant_events;
  amount integer := (command->>'quantity')::integer;
  preview integer := (command->>'before')::integer;
  prior integer;
  expiry timestamptz;
  today date;
begin
  perform pg_advisory_xact_lock(hashtextextended(operation::text,0));
  select p.time_zone into zone from public.players p join auth.users u on u.id=p.identity_id
    where p.id=owner_id and p.deleted_at is null and u.deleted_at is null for update of p;
  if public.read_admin_session(session_hash,command is not null) is not null then
    select s.grant_id into actor from public.admin_sessions s join public.admin_grants g on g.id=s.grant_id
      where s.token_hash=session_hash and (command is null or g.email=command->>'operator');
  end if;
  if actor is null then
    if command is not null then
      insert into public.scan_grant_events(player_id,result) values(case when zone is not null then owner_id end,'denied');
    end if;
    return '"unauthorized"';
  end if;
  if zone is null then
    if command is not null then
      insert into public.scan_grant_events(administrator,result) values(actor,'missing');
    end if;
    return '"not_found"';
  end if;

  decision:=clock_timestamp();
  today:=(decision at time zone zone)::date;
  balance:=public.scan_availability(owner_id,zone,decision);
  prior:=(balance->>'remaining')::integer;
  expiry:=(balance->>'resetAt')::timestamptz;
  select * into event from public.scan_grant_events where request_id=operation;
  if command is null then
    if event.administrator is distinct from actor or event.player_id is distinct from owner_id then
      return '"not_found"';
    end if;
  elsif found then
    if event.administrator<>actor or event.player_id<>owner_id or event.reason<>command->>'reason'
      or event.quantity<>amount or event.preview_balance<>preview
      or event.reset_at<>(command->>'resetAt')::timestamptz then
      insert into public.scan_grant_events(administrator,player_id,result,reason,quantity,
        preview_balance,before_balance,after_balance,reset_at)
        values(actor,owner_id,'conflict',command->>'reason',amount,preview,prior,prior,expiry);
      return '"conflict"';
    end if;
  elsif prior<>preview or expiry<>(command->>'resetAt')::timestamptz
    or amount>2147483647-prior then
    insert into public.scan_grant_events(administrator,player_id,request_id,result,reason,quantity,
      preview_balance,before_balance,after_balance,reset_at)
      values(actor,owner_id,operation,'conflict',command->>'reason',amount,preview,prior,prior,
        (command->>'resetAt')::timestamptz);
    return '"conflict"';
  else
    insert into public.scan_grant_events(administrator,player_id,request_id,result,reason,quantity,
      preview_balance,before_balance,after_balance,reset_at,occurred_at)
      values(actor,owner_id,operation,'applied',command->>'reason',amount,preview,prior,prior+amount,expiry,decision)
      returning * into event;
    insert into public.scan_credits(player_id,game_day,source,source_id,quantity)
      values(owner_id,today,'manual',event.id,amount);
    balance:=public.scan_availability(owner_id,zone,decision);
  end if;
  if event.result<>'applied' then return '"conflict"'; end if;
  return jsonb_build_object(
    'receipt',jsonb_build_object('auditId',event.id,'requestId',operation,'before',event.before_balance,
      'after',event.after_balance,'quantity',event.quantity,'resetAt',event.reset_at,'reason',event.reason),
    'balance',balance-'restriction',
    'grants',(select coalesce(sum(quantity),0) from public.scan_credits
      where player_id=owner_id and game_day=today and source='manual'));
end $$;

create or replace function public.prepare_private_cleanup(cutoff timestamptz default now())
returns timestamptz language plpgsql security definer set search_path='' as $$
begin
  delete from public.scan_grant_events where occurred_at<=cutoff-interval '365 days';
  delete from public.original_views where occurred_at<=cutoff-interval '365 days';
  return public.prepare_asset_cleanup(cutoff);
end $$;
revoke execute on function public.admin_scan_grant from public,anon,authenticated;
grant execute on function public.admin_scan_grant to service_role;
