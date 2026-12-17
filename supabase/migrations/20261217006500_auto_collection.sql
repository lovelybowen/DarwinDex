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
    'nextDeadline',case when owner_id is not null then (
      select min(coalesce(c.expires_at,now()+interval '1 minute')) from public.player_scans s
        left join public.player_cards c on s.id=c.observation_id
        where s.player_id=owner_id and s.released_at is null
    ) end);
end $$;
revoke execute on function public.collect_due from public,anon,authenticated;
grant execute on function public.collect_due to service_role;

-- A public-facing paging cursor must not disclose a legacy species slug.
alter table public.published_scan_species add column dex_key uuid not null default gen_random_uuid() unique;

create function public.dex_page(owner_id uuid, after_key uuid default null)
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
  ), ordered as (
    select *,row_number() over(order by collected_at desc nulls last,key) as position from catalog
  ), page as (
    select * from ordered where after_key is null or position>(select position from ordered where key=after_key)
      order by position limit 30
  )
  select jsonb_build_object(
    'serverTime',now(),
    -- Waiting in Dex may begin before the card is ready. Recheck in
    -- one minute until there is an actual deadline to schedule against.
    'nextDeadline',(select min(coalesce(c.expires_at,now()+interval '1 minute'))
      from public.player_scans s left join public.player_cards c on s.id=c.observation_id
      where s.player_id=owner_id and s.released_at is null),
    'unread',exists(select from public.card_collections where player_id=owner_id and read_at is null),
    'openSpecies',(select count(*) from catalog where available),
    'collectedSpecies',(select count(*) from catalog where available and cover_id is not null),
    'next',case when (select max(position) from page)<(select count(*) from catalog)
      then (select key from page order by position desc limit 1) end,
    'entries',coalesce((select jsonb_agg(jsonb_build_object(
      'key',key,'available',available,'silhouette',silhouette,'rarity',rarity,'coverId',cover_id,
      'copies',coalesce(card_count,0),'commonName',labels,'unread',coalesce(unread_count>0,false))
      order by position) from page),'[]'::jsonb))
$$;
revoke execute on function public.dex_page from public,anon,authenticated;
grant execute on function public.dex_page to service_role;
