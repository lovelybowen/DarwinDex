-- Shared Auth also records admin sign-ins. Keep the player timestamp after logout.
alter table public.players add column last_login_at timestamptz;
update public.players p set last_login_at=s.latest
  from (select player_id,max(started_at) latest from public.player_sessions group by player_id) s
  where p.id=s.player_id and p.deleted_at is null;

create function public.record_player_login() returns trigger language plpgsql set search_path='' as $$
begin
  update public.players set last_login_at=greatest(last_login_at,new.started_at)
    where id=new.player_id and deleted_at is null;
  return new;
end $$;
revoke execute on function public.record_player_login from public,anon,authenticated;
create trigger record_player_login after insert on public.player_sessions
  for each row execute function public.record_player_login();

create function public.admin_players(session_hash text, search_text text, access_filter text,
  joined_days integer, before_time timestamptz, before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  return (
    with matches as (
      select p.id,p.nickname,u.email,p.joined_at,p.last_login_at,p.disabled,p.time_zone
      from public.players p join auth.users u on u.id=p.identity_id
      where p.deleted_at is null and u.deleted_at is null
        and (access_filter='all' or p.disabled=(access_filter='disabled'))
        and (joined_days=0 or p.joined_at>=now()-joined_days*interval '24 hours')
        and (search_text='' or strpos(lower(p.nickname),lower(search_text))>0
          or strpos(lower(u.email),lower(search_text))>0 or p.id::text=lower(search_text))
    ), page as (
      select * from matches where (joined_at,id)<(before_time,before_id) order by joined_at desc,id desc limit 8
    )
    select jsonb_build_object('total',(select count(*) from matches),
      'first',(select count(*) from matches where (joined_at,id)>=(before_time,before_id)),
      'filters',jsonb_build_object('q',search_text,'access',access_filter,'days',joined_days),
      'items',coalesce(jsonb_agg(jsonb_build_object(
        'cursor',(to_jsonb(p.joined_at)#>>'{}')||'|'||p.id,
          'id',p.id,'nickname',p.nickname,'email',p.email,'disabled',p.disabled,
        'joinedAt',p.joined_at,'lastLoginAt',p.last_login_at,'level',coalesce(g.level,1),
        'cards',(select count(*) from public.card_collections where player_id=p.id),
        'remaining',public.scan_availability(p.id,p.time_zone,now())->'remaining')
        order by p.joined_at desc,p.id desc),'[]'::jsonb))
    from page p left join public.player_growth g on g.player_id=p.id
  );
end $$;

create function public.admin_player(session_hash text, owner_id uuid, before_time timestamptz, before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  return coalesce((
    select jsonb_build_object(
      'id',p.id,'nickname',p.nickname,'email',u.email,'disabled',p.disabled,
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

create function public.admin_player_dex(session_hash text, owner_id uuid, species_filter text, before_time timestamptz, before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  return coalesce((
    with holdings as (
      select cc.card_id,cc.collected_at,cc.method,cc.species_id,c.rarity,c.created_at,s.id scan_id,s.received_at,
        case when sp.species_id is null then cc.receipt->'commonName' else jsonb_build_object('en',sp.en,'zh',sp.zh) end labels
      from public.card_collections cc join public.player_cards c on c.id=cc.card_id
      join public.player_scans s on s.id=c.observation_id and s.player_id=cc.player_id
      left join public.published_scan_species sp on sp.species_id=cc.species_id
      where cc.player_id=owner_id
    ), filtered as (
      select * from holdings where species_filter='' or species_id=species_filter
    )
    select jsonb_build_object('id',p.id,'nickname',p.nickname,
      'cards',(select count(*) from holdings),
      'species',array(select distinct on (species_id) jsonb_build_object('id',species_id,'name',labels)
        from holdings order by species_id,collected_at desc,card_id desc),
      'total',(select count(*) from filtered),'speciesFilter',species_filter,
      'first',(select count(*) from filtered where (collected_at,card_id)>=(before_time,before_id)),
      'items',array(select jsonb_build_object('cursor',(to_jsonb(collected_at)#>>'{}')||'|'||card_id,
          'cardId',card_id,'name',labels,'rarity',rarity,
        'scanId',scan_id,'receivedAt',received_at,'readyAt',created_at,'savedAt',collected_at,'outcome',method)
        from filtered where (collected_at,card_id)<(before_time,before_id)
        order by collected_at desc,card_id desc limit 8))
    from public.players p join auth.users u on u.id=p.identity_id
    where p.id=owner_id and p.deleted_at is null and u.deleted_at is null
  ),'"not_found"'::jsonb);
end $$;

create function public.admin_card_scan(session_hash text, target uuid)
returns text language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return 'unauthorized'; end if;
  return (
    select s.id::text from public.card_collections cc
    join public.player_cards c on c.id=cc.card_id
    join public.player_scans s on s.id=c.observation_id and s.player_id=cc.player_id
    join public.players p on p.id=cc.player_id and p.deleted_at is null
    join auth.users u on u.id=p.identity_id and u.deleted_at is null
    where cc.card_id=target
  );
end $$;
revoke execute on function public.admin_players,public.admin_player,public.admin_player_dex,public.admin_card_scan
  from public,anon,authenticated;
grant execute on function public.admin_players,public.admin_player,public.admin_player_dex,public.admin_card_scan
  to service_role;
