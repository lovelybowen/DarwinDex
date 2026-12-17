-- Observation coordinates are separate from assets, call inputs and receipts.
create table public.discovery_locations (
  observation_id uuid primary key references public.player_scans on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180)
);
alter table public.discovery_locations enable row level security;
revoke all on public.discovery_locations from public, anon, authenticated;

-- Lock in the same order as receive_scan. Only the winning transaction may
-- attach a point, even if the original submission had no location.
create function public.receive_located_scan(
  owner_id uuid, session_hash text, browser_id uuid, submission uuid,
  digest text, size_bytes integer, asset_key text, lat double precision, lon double precision
) returns jsonb language plpgsql set search_path='' as $$
declare
  first_attempt boolean;
  receipt jsonb;
begin
  perform from public.players where id=owner_id for update;
  first_attempt := not exists(select from public.player_scans
    where player_id=owner_id and submission_id=submission);
  receipt := public.receive_scan(owner_id,session_hash,browser_id,submission,digest,size_bytes,asset_key);
  if first_attempt and receipt ? 'id' then
    insert into public.discovery_locations values ((receipt->>'id')::uuid,lat,lon);
  end if;
  return receipt;
end $$;

-- A release without a collection is a terminal rejection or discard. The
-- scan ledger itself survives for quota and fee reconciliation.
create function public.clear_discovery_location() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then
    delete from public.discovery_locations where observation_id=(
      select observation_id from public.player_cards where id=old.card_id);
  elsif not exists(select from public.player_cards c join public.card_collections cc on cc.card_id=c.id
      where c.observation_id=new.id) then
    delete from public.discovery_locations where observation_id=new.id;
  end if;
  return null;
end $$;
create trigger clear_uncollected_location after update of released_at on public.player_scans
  for each row when (old.released_at is null and new.released_at is not null)
  execute function public.clear_discovery_location();
create trigger clear_collected_location after delete on public.card_collections
  for each row execute function public.clear_discovery_location();
revoke execute on function public.clear_discovery_location,public.receive_located_scan from public,anon,authenticated;
grant execute on function public.receive_located_scan to service_role;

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
