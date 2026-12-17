create function public.next_collection_check(owner_id uuid) returns timestamptz
language sql stable set search_path='' as $$
  -- If processing has not produced a card yet, check again in a minute.
  select min(coalesce(c.expires_at,now()+interval '1 minute')) from public.player_scans s
    left join public.player_cards c on s.id=c.observation_id
    where s.player_id=owner_id and s.released_at is null
$$;
revoke execute on function public.next_collection_check from public,anon,authenticated;
grant execute on function public.next_collection_check to service_role;

-- The decision and the ordering are the same as for a manual save. No
-- session is opened, touched, or required by the scheduler.
alter table public.player_cards add column retry_collection_at timestamptz;
create function public.collect_due(owner_id uuid default null)
returns jsonb language plpgsql set search_path='' as $$
declare
  account uuid;
  processed integer:=0;
  failed integer:=0;
begin
  if owner_id is not null then
    if exists(select from public.player_cards c join public.player_scans s on s.id=c.observation_id
              where s.player_id=owner_id and s.released_at is null and c.expires_at<=clock_timestamp()) then
      perform public.collect_player_cards(owner_id,null);
      processed:=1;
    end if;
  else
    -- A concurrent manual save already owns its player's settlement order.
    -- Avoid blocking unrelated players, and defer a broken account for one tick.
    for account in
      select p.id from public.players p join (
        select s.player_id,min(coalesce(c.retry_collection_at,c.expires_at)) as due_at
        from public.player_cards c join public.player_scans s on s.id=c.observation_id
        where s.released_at is null and c.expires_at<=now()
          and (c.retry_collection_at is null or c.retry_collection_at<=now())
        group by s.player_id
      ) due on due.player_id=p.id order by due.due_at,p.id limit 50 for update of p skip locked
    loop
      begin
        perform public.collect_player_cards(account,null);
        processed:=processed+1;
      exception when others then
        failed:=failed+1;
        update public.player_cards c set retry_collection_at=clock_timestamp()+interval '1 minute'
          from public.player_scans s where c.observation_id=s.id and s.player_id=account
            and s.released_at is null and c.expires_at<=now();
      end;
    end loop;
  end if;
  return jsonb_build_object('players',processed,'errors',failed,
    'nextDeadline',case when owner_id is not null then public.next_collection_check(owner_id) end);
end $$;
revoke execute on function public.collect_due from public,anon,authenticated;
grant execute on function public.collect_due to service_role;

-- A public-facing paging cursor must not disclose a legacy species slug.
alter table public.published_scan_species add column dex_key uuid not null default gen_random_uuid() unique;

create function public.dex_page(owner_id uuid, after_key text default null, section text default 'open')
returns jsonb language sql stable set search_path='' as $$
  with catalog as (
    select s.dex_key as key,s.rarity,
      case s.category_id when 'fish' then 'fish' when 'birds' then 'bird' when 'insects' then 'butterfly'
        when 'arachnids' then 'spider' when 'reptiles' then 'turtle' when 'amphibians' then 'frog'
        when 'mammals' then 'quadruped' else 'animal' end as silhouette,s.collecting and p.species_id is null as available,
      e.cover_id,e.card_count,e.unread_count,c.collected_at,
      case when e.cover_id is not null then jsonb_build_object('en',s.en,'zh',s.zh) end as labels
    from public.published_scan_species s
      left join public.scan_pauses p on p.species_id=s.species_id
      left join public.dex_entries e on e.player_id=owner_id and e.species_id=s.species_id
      left join public.card_collections c on c.card_id=e.cover_id and c.player_id=owner_id
    where s.rarity is not null and ((s.collecting and p.species_id is null) or e.cover_id is not null)
  ), visible as (
    select * from catalog where available=(section='open')
  ), snapshot as (
    -- Cursor binds the page to its sort order and covers. A changed catalog
    -- returns a replacement first page, never a stale or truncated suffix.
    select md5(coalesce(string_agg(key::text || coalesce(cover_id::text,'') ||
      coalesce(unread_count::text,'') || rarity,',' order by key),'')) as revision from visible
  ), ordered as (
    select *,row_number() over(order by collected_at desc nulls last,key) as position,
      md5(key::text || (select revision from snapshot)) as cursor_key from visible
  ), boundary as (
    select coalesce((select position from ordered where cursor_key=after_key),0) as start_at
  ), page as (
    select * from ordered where position>(select start_at from boundary)
      order by position limit 30
  )
  select jsonb_build_object(
    'serverTime',now(),
    'section',section,'order','recent',
    'restart',after_key is not null and (select start_at from boundary)=0,
    'pausedSpecies',(select count(*) from catalog where not available),
    'nextDeadline',public.next_collection_check(owner_id),
    'unread',exists(select from public.card_collections where player_id=owner_id and read_at is null),
    'openSpecies',(select count(*) from catalog where available),
    'collectedSpecies',(select count(*) from catalog where available and cover_id is not null),
    'next',case when (select max(position) from page)<(select count(*) from visible)
      then (select cursor_key from page order by position desc limit 1) end,
    'entries',coalesce((select jsonb_agg(jsonb_build_object(
      'key',key,'available',available,'silhouette',silhouette,'rarity',rarity,'coverId',cover_id,
      'copies',coalesce(card_count,0),'commonName',labels,'unread',coalesce(unread_count>0,false))
      order by position) from page),'[]'::jsonb))
$$;
revoke execute on function public.dex_page from public,anon,authenticated;
grant execute on function public.dex_page to service_role;

-- Current holdings can change after the original settlement. Keep both values.
create or replace function public.card_decision(owner_id uuid, session_hash text, browser_id uuid,
    target uuid, operation uuid, save boolean)
returns jsonb language plpgsql set search_path='' as $$
declare
  item public.player_cards;
  prior public.save_requests;
  result jsonb;
  released boolean;
  original boolean:=false;
begin
  perform from public.players where id=owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return '{"code":"unauthorized"}'; end if;
  select c.* into item from public.player_cards c join public.player_scans s on s.id=c.observation_id
    where c.id=target and s.player_id=owner_id and s.instance_id=browser_id;
  if not found then return '{"code":"not_found"}'; end if;

  select * into prior from public.save_requests where player_id=owner_id and request_id=operation;
  if found and prior.card_id<>target then return '{"code":"conflict"}'; end if;
  select receipt into result from public.card_collections where card_id=target;
  select released_at is not null into released from public.player_scans where id=item.observation_id;
  if released and result is null then return '{"code":"not_found"}'; end if;
  if save and prior.card_id is null then
    if result is null then
      perform public.collect_player_cards(owner_id,target);
      select receipt into strict result from public.card_collections where card_id=target;
      original:=result->>'method'='manual';
    end if;
    insert into public.save_requests values(owner_id,operation,target,original);
  else
    original:=coalesce(prior.original,false);
  end if;
  return jsonb_build_object('id',target,'expiresAt',item.expires_at,'receipt',result,
    'currentCopies',(select card_count from public.dex_entries
       where player_id=owner_id and species_id=item.species_id and result is not null),
    'original',original,'status',case when result is null then 'pending' else 'collected' end);
end $$;
