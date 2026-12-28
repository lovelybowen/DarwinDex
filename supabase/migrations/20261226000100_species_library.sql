-- Read the latest draft alongside live availability. Identity search is capped at 50.
create function public.species_library(session_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'record',jsonb_strip_nulls(jsonb_build_object(
      'speciesId',i.id,'scientificName',coalesce(d.scientific_name,p.scientific_name),
      'sourceIds',coalesce(p.source_ids,array[d.source_id]),'source',d.source,
      'synonyms',coalesce(d.synonyms,p.synonyms),
      'state',case when p.species_id is null then 'draft' when not p.collecting or s.species_id is not null then 'paused' else 'published' end
    )) || '{"matchedBy":null}'::jsonb,
    'name',coalesce(v.content->'name',jsonb_build_object('en',coalesce(p.en,''),'zh',coalesce(p.zh,''))),
    'category',coalesce(v.content->>'categoryId',p.category_id),
    'rarity',coalesce(v.content->>'rarity',p.rarity),
    'stats',coalesce(v.content->'stats',p.card_profile->'stats'),
    'image',coalesce(a.selected->>'illustration',p.card_profile#>>'{artwork,illustration}'),
    'version',coalesce(v.version,0),'assets',coalesce(a.version,0),
    'pending',p.species_id is null or coalesce(v.version,0)<>coalesce((p.card_profile->>'version')::int,0)
      or coalesce(a.version,0)<>coalesce((p.card_profile->>'assets')::int,0),
    'running',exists(select from public.catalog_generations g where g.species_id=i.id and g.status='pending')
      or exists(select from public.catalog_drawings j where j.species_id=i.id and j.status='drawing')
  ) order by d.created_at desc nulls last,i.id),'[]'::jsonb) into result
  from (select species_id id from public.catalog_drafts union select species_id from public.published_scan_species) i
  left join public.catalog_drafts d on d.species_id=i.id
  left join public.published_scan_species p on p.species_id=i.id
  left join public.scan_pauses s on s.species_id=i.id
  left join lateral (select version,content from public.catalog_revisions where species_id=i.id order by version desc limit 1) v on true
  left join lateral (select version,selected from public.catalog_asset_revisions where species_id=i.id order by version desc limit 1) a on true;
  return result;
end $$;
revoke execute on function public.species_library from public,anon,authenticated;
grant execute on function public.species_library to service_role;
