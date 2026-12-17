-- Resolve the same current publication as the card text, never a personal point.
create or replace function public.dex_card(owner_id uuid, slot uuid, target uuid default null)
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
    'discovery',case when loc.observation_id is not null then jsonb_build_object(
      'latitude',loc.latitude,'longitude',loc.longitude) end,
    'id',o.card_id,'copies',o.copies,'position',o.position,
    'previous',case when o.copies>1 then coalesce(o.previous,o.oldest) end,
    'next',case when o.copies>1 then coalesce(o.next,o.newest) end,
    'nickname',p.nickname,'foundOn',scan.game_day,'rarity',card.rarity,
    'rangeDigest',s.card_profile->'rangeDigest',
    'stats',s.card_profile->'stats','introduction',s.card_profile->'introduction','fact',s.card_profile->'fact',
    'identification',jsonb_build_object('commonName',jsonb_build_object('zh',s.zh,'en',s.en),
      'scientificName',s.scientific_name,'traits',t.identification->'traits','guide',t.identification->'guide'))
  from owned o join public.player_cards card on card.id=o.card_id
    join public.player_scans scan on scan.id=card.observation_id and scan.player_id=owner_id
    left join public.discovery_locations loc on loc.observation_id=scan.id
    join public.scan_tasks t on t.observation_id=scan.id
    join public.published_scan_species s on s.species_id=o.species_id
    join public.players p on p.id=scan.player_id and not p.disabled
  where o.card_id=coalesce(target,o.newest)
$$;
