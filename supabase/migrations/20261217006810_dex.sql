-- Only the opaque dex_key can leave an unlit slot. A name query must not
-- become an oracle for the public catalog, even in combination with filters.
create function public.browse_dex(owner_id uuid, filters jsonb)
returns jsonb language sql stable set search_path='' as $$
  with catalog as (
    select s.dex_key as key,s.rarity,s.collecting and p.species_id is null as available,
      coalesce(s.category_id,'others') as category,
      case s.category_id when 'fish' then 'fish' when 'birds' then 'bird' when 'insects' then 'butterfly'
        when 'arachnids' then 'spider' when 'reptiles' then 'turtle' when 'amphibians' then 'frog'
        when 'mammals' then 'quadruped' else 'animal' end as silhouette,
      case when public.valid_card_profile(s.card_profile) then
        (select round(avg(n::integer)) from jsonb_array_elements_text(s.card_profile->'stats') n) end as ovr,
      e.cover_id,e.card_count,e.unread_count,c.collected_at,
      case when e.cover_id is not null then jsonb_build_object('en',s.en,'zh',s.zh) end as labels,
      case when e.cover_id is not null then s.scientific_name end as scientific,
      case when e.cover_id is null and btrim(h.en)<>'' and btrim(h.zh)<>''
        and not exists(select from unnest(array[s.zh,s.en,s.scientific_name]||s.synonyms) n
          where n<>'' and (strpos(lower(h.en),lower(n))>0 or strpos(lower(h.zh),lower(n))>0))
        then jsonb_build_object('en',h.en,'zh',h.zh) end as clue
    from public.published_scan_species s
      cross join lateral (select s.card_profile#>>'{clue,en}' as en,s.card_profile#>>'{clue,zh}' as zh) h
      left join public.scan_pauses p on p.species_id=s.species_id
      left join public.dex_entries e on e.player_id=owner_id and e.species_id=s.species_id
      left join public.card_collections c on c.card_id=e.cover_id and c.player_id=owner_id
    where s.rarity is not null and ((s.collecting and p.species_id is null) or e.cover_id is not null)
  ), visible as (
    select * from catalog
    where available=(coalesce(filters->>'section','open')='open')
      and case filters->>'collection' when 'collected' then cover_id is not null
          when 'undiscovered' then cover_id is null else true end
      and (filters->>'rarity' is null or rarity=filters->>'rarity')
      and (filters->>'category' is null or category=filters->>'category')
      and (coalesce(filters->>'q','')='' or (cover_id is not null and exists(
            select from unnest(array[labels->>'en',labels->>'zh',scientific]) label
            where strpos(lower(label),lower(filters->>'q'))>0)))
  ), snapshot as (
    -- Bind the cursor to all visible data, the selected filters and the order.
    select md5((filters-'after')::text||coalesce(string_agg(to_jsonb(v)::text,',' order by key),'')) as revision
    from visible v
  ), ordered as (
    select *,row_number() over(order by
      case when filters->>'sort'='rarity' then
        array_position(array['common','uncommon','rare','epic','legendary'],rarity) end desc,
      case when filters->>'sort'='ovr' then ovr end desc nulls last,
      collected_at desc nulls last,key) as position,
      md5(key::text || (select revision from snapshot)) as cursor_key from visible
  ), boundary as (
    select coalesce((select position from ordered where cursor_key=filters->>'after'),0) as start_at
  ), page as (
    select * from ordered where position>(select start_at from boundary) order by position limit 30
  )
  select jsonb_build_object(
    'serverTime',now(),'section',coalesce(filters->>'section','open'),'order',coalesce(filters->>'sort','recent'),
    'restart',filters->>'after' is not null and (select start_at from boundary)=0,
    'pausedSpecies',(select count(*) from catalog where not available),
    'nextDeadline',public.next_collection_check(owner_id),
    'unread',exists(select from public.card_collections where player_id=owner_id and read_at is null),
    'openSpecies',(select count(*) from catalog where available),
    'collectedSpecies',(select count(*) from catalog where available and cover_id is not null),
    'next',case when (select max(position) from page)<(select count(*) from visible)
      then (select cursor_key from page order by position desc limit 1) end,
    'entries',coalesce((select jsonb_agg(jsonb_build_object(
      'key',key,'available',available,'silhouette',silhouette,'rarity',rarity,'coverId',cover_id,
      'copies',coalesce(card_count,0),'commonName',labels,'clue',clue,'unread',coalesce(unread_count>0,false))
      order by position) from page),'[]'::jsonb))
$$;
revoke execute on function public.browse_dex from public,anon,authenticated;
grant execute on function public.browse_dex to service_role;

-- Existing deployed clients still use the original paging signature.
create or replace function public.dex_page(owner_id uuid,after_key text default null,section text default 'open')
returns jsonb language sql stable set search_path='' as $$
  select public.browse_dex(owner_id,jsonb_build_object('section',section,'after',after_key))
$$;

-- Resolve one owned individual with both neighbours from one snapshot. Never
-- mix a newer catalog's labels and stats with a different individual's traits.
create function public.dex_card(owner_id uuid, slot uuid, target uuid default null)
returns jsonb language sql stable set search_path='' as $$
  with owned as (
    select cc.card_id,cc.species_id,row_number() over recency as position,
      count(*) over () as copies,lag(cc.card_id) over recency as previous,lead(cc.card_id) over recency as next,
      first_value(cc.card_id) over recency as newest,
      last_value(cc.card_id) over (recency rows between unbounded preceding and unbounded following) as oldest
    from public.card_collections cc join public.published_scan_species s using(species_id)
    where s.dex_key=slot and cc.player_id=owner_id
    window recency as (order by cc.collected_at desc,cc.card_id desc)
  )
  select jsonb_build_object(
    'id',o.card_id,'copies',o.copies,'position',o.position,
    'previous',case when o.copies>1 then coalesce(o.previous,o.oldest) end,
    'next',case when o.copies>1 then coalesce(o.next,o.newest) end,
    'nickname',p.nickname,'foundOn',scan.game_day,'rarity',card.rarity,
    'stats',s.card_profile->'stats','introduction',s.card_profile->'introduction','fact',s.card_profile->'fact',
    'identification',jsonb_build_object('commonName',jsonb_build_object('zh',s.zh,'en',s.en),
      'scientificName',s.scientific_name,'traits',t.identification->'traits','guide',t.identification->'guide'))
  from owned o join public.player_cards card on card.id=o.card_id
    join public.player_scans scan on scan.id=card.observation_id and scan.player_id=owner_id
    join public.scan_tasks t on t.observation_id=scan.id
    join public.published_scan_species s on s.species_id=o.species_id
    join public.players p on p.id=scan.player_id and not p.disabled
  where o.card_id=coalesce(target,o.newest)
$$;
revoke execute on function public.dex_card from public,anon,authenticated;
grant execute on function public.dex_card to service_role;

-- Use the same player lock as settlement. Replaying a read never consumes
-- another card's marker, including a later collection of the same species.
create function public.mark_card_read(owner_id uuid, target uuid)
returns jsonb language plpgsql set search_path='' as $$
declare
  species text;
begin
  perform from public.players where id=owner_id and not disabled for update;
  if not found then return null; end if;
  select species_id into species from public.card_collections where player_id=owner_id and card_id=target;
  if not found then return null; end if;
  update public.card_collections set read_at=clock_timestamp()
    where player_id=owner_id and card_id=target and read_at is null;
  if found then
    update public.dex_entries set unread_count=unread_count-1 where player_id=owner_id and species_id=species;
  end if;
  return jsonb_build_object('unread',exists(select from public.card_collections
    where player_id=owner_id and read_at is null));
end $$;
revoke execute on function public.mark_card_read from public,anon,authenticated;
grant execute on function public.mark_card_read to service_role;

-- Maintenance only. Rebuild the projection without replaying any rewards.
create function public.rebuild_dex(owner_id uuid)
returns void language plpgsql set search_path='' as $$
begin
  perform from public.players where id=owner_id for update;
  delete from public.dex_entries where player_id=owner_id;
  insert into public.dex_entries(player_id,species_id,card_count,cover_id,unread_count)
    select player_id,species_id,count(*),(array_agg(card_id order by collected_at desc,card_id desc))[1],
      count(*) filter(where read_at is null)
    from public.card_collections where player_id=owner_id group by player_id,species_id;
end $$;
revoke execute on function public.rebuild_dex from public,anon,authenticated;
grant execute on function public.rebuild_dex to service_role;
