alter table public.players add column access_version uuid not null default gen_random_uuid();

create table public.player_access_events (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default clock_timestamp(),
  administrator uuid,
  player_id uuid,
  action text not null check (action in ('disable','restore')),
  result text not null check (result in ('applied','unauthorized','not_found','conflict'))
);
create index on public.player_access_events(player_id,occurred_at);
create index on public.player_access_events(occurred_at);
alter table public.player_access_events enable row level security;
revoke all on public.player_access_events from public,anon,authenticated,service_role;

create function public.scrub_player_access() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.player_access_events set player_id=null where player_id=new.id;
  return null;
end $$;
revoke execute on function public.scrub_player_access from public,anon,authenticated;
create trigger scrub_player_access after update of deleted_at on public.players
  for each row when (new.deleted_at is not null) execute function public.scrub_player_access();

create function public.admin_player_access(session_hash text, operator_email text, owner_id uuid,
  expected_version uuid, disable_account boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  current_version uuid;
  was_disabled boolean;
  outcome text;
  audit_id uuid;
begin
  select p.access_version,p.disabled into current_version,was_disabled
    from public.players p join auth.users u on u.id=p.identity_id
    where p.id=owner_id and p.deleted_at is null and u.deleted_at is null for update of p;

  if public.read_admin_session(session_hash,true) is not null then
    select grant_id into actor from public.admin_sessions where token_hash=session_hash;
  end if;
  if actor is null or not exists(select from public.admin_grants where id=actor and email=operator_email) then
    outcome:='unauthorized';
  elsif current_version is null then
    outcome:='not_found';
  elsif current_version is distinct from expected_version or was_disabled=disable_account then
    outcome:='conflict';
  else
    update public.players set disabled=disable_account,access_version=gen_random_uuid() where id=owner_id;
    outcome:='applied';
  end if;
  insert into public.player_access_events(administrator,player_id,action,result)
    values(actor,case when current_version is not null then owner_id end,
      case when disable_account then 'disable' else 'restore' end,outcome)
    returning id into audit_id;
  if outcome<>'applied' then return to_jsonb(outcome); end if;
  return jsonb_build_object('disabled',disable_account,'auditId',audit_id);
end $$;
revoke execute on function public.admin_player_access from public,anon,authenticated;
grant execute on function public.admin_player_access to service_role;

create or replace function public.admin_player(session_hash text, owner_id uuid, before_time timestamptz, before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  return coalesce((
    select jsonb_build_object(
      'id',p.id,'nickname',p.nickname,'email',u.email,'disabled',p.disabled,'accessVersion',p.access_version,
      'joinedAt',p.joined_at,'lastLoginAt',p.last_login_at,'timeZone',p.time_zone,
      'level',coalesce(g.level,1),'xp',coalesce(g.total_xp,0),'progress',coalesce(g.progress,0),
      'streak',case when g.latest_day in (d.today,d.today-1) then g.streak else 0 end,
      'longest',coalesce(g.longest,0),
      'species',(select count(distinct species_id) from public.card_collections where player_id=p.id),
      'cards',(select count(*) from public.card_collections where player_id=p.id),
      'balance',d.balance-'restriction',
      'grants',(select coalesce(sum(quantity),0) from public.scan_credits
        where player_id=p.id and game_day=d.today and source='manual'),
      'returned',(select count(*) from public.player_scans
        join public.scan_tasks on observation_id=player_scans.id
        where player_id=p.id and game_day=d.today and settlement='returned')
        + (select coalesce(sum(quantity),0) from public.scan_credits
          where player_id=p.id and game_day=d.today and source='carryover'),
      'total',(select count(*) from public.player_scans where player_id=p.id),
      'first',(select count(*) from public.player_scans where player_id=p.id and (received_at,id)>=(before_time,before_id)),
      'items',array(
        select jsonb_build_object('cursor',(to_jsonb(s.received_at)#>>'{}')||'|'||s.id,
          'scanId',s.id,'receivedAt',s.received_at,
          'name',case when t.stage not in ('deleted','discarded') then t.identification->'commonName' end,
          'cardId',cc.card_id,'readyAt',c.created_at,'savedAt',cc.collected_at,
          'outcome',case when cc.card_id is not null then cc.method
            when t.stage in ('deleted','discarded') then t.stage
            when c.id is not null then 'pending'
            when t.settled_at is null then 'processing' else 'no_card' end,
          'xp',(select coalesce(sum(xp),0) from public.xp_events where card_id=c.id and player_id=p.id))
        from public.player_scans s
        left join public.scan_tasks t on t.observation_id=s.id
        left join public.player_cards c on c.observation_id=s.id
        left join public.card_collections cc on cc.card_id=c.id and cc.player_id=p.id
        where s.player_id=p.id and (s.received_at,s.id)<(before_time,before_id)
        order by s.received_at desc,s.id desc limit 8))
    from public.players p join auth.users u on u.id=p.identity_id
    cross join lateral (select (now() at time zone p.time_zone)::date today,
      public.scan_availability(p.id,p.time_zone,now()) balance) d
    left join public.player_growth g on g.player_id=p.id
    where p.id=owner_id and p.deleted_at is null and u.deleted_at is null
  ),'"not_found"'::jsonb);
end $$;

create or replace function public.prepare_private_cleanup(cutoff timestamptz default now())
returns timestamptz language plpgsql security definer set search_path='' as $$
begin
  delete from public.player_access_events where occurred_at<=cutoff-interval '365 days';
  delete from public.scan_grant_events where occurred_at<=cutoff-interval '365 days';
  delete from public.original_views where occurred_at<=cutoff-interval '365 days';
  return public.prepare_asset_cleanup(cutoff);
end $$;
