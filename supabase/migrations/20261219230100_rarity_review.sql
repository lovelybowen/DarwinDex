create function public.rarity_suggestions(session_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  return (
    with discoveries as (
      select species_id,count(*) as finders from public.first_discoveries group by species_id
    ), holdings as (
      select species_id,sum(card_count) as cards from public.dex_entries group by species_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'record', jsonb_build_object('speciesId',s.species_id,'scientificName',s.scientific_name,
        'synonyms',s.synonyms,'sourceIds',s.source_ids,'matchedBy',null,
        'state',case when not s.collecting or p.species_id is not null then 'paused' else 'published' end)
        || case when s.card_profile ? 'source' then jsonb_build_object('source',s.card_profile->'source') else '{}'::jsonb end,
      'name',jsonb_build_object('en',s.en,'zh',s.zh),'releaseId',s.release_id,
      'version',coalesce(v.version,0),'pending',v.version is not null and v.content->>'rarity' is distinct from s.rarity,
      'finders',coalesce(d.finders,0),'cards',coalesce(h.cards,0),
      'current',s.rarity,'difficulty',g.scores->'weighted',
      'suggested',case when d.finders>0 then coalesce(g.scores->>'rarity',s.rarity) else s.rarity end
    ) order by s.scientific_name,s.species_id),'[]')
    from public.published_scan_species s
    left join public.scan_pauses p using(species_id)
    left join discoveries d using(species_id)
    left join holdings h using(species_id)
    left join lateral (select version,content from public.catalog_revisions where species_id=s.species_id
      order by version desc limit 1) v on true
    left join lateral (select suggestions->'scores' as scores from public.catalog_generations
      where species_id=s.species_id and status='complete' and suggestions ? 'scores'
        and source=s.card_profile->'source' and version<=(s.card_profile->>'version')::int
      order by version desc limit 1) g on true
    where s.rarity is not null
  );
end $$;

create function public.draft_rarity(session_hash text,target text,proposal jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  draft jsonb;
  live public.published_scan_species;
begin
  draft := public.edit_catalog_draft(session_hash,target);
  if draft is null then return null; end if;
  select * into live from public.published_scan_species where species_id=target for share;
  if not found or live.rarity is null or live.release_id is distinct from (proposal->>'releaseId')::uuid
    or live.rarity=proposal->>'rarity' or draft#>>'{content,rarity}' is distinct from live.rarity
    or draft->'version' is distinct from proposal->'version' then
    return '{"status":"conflict"}';
  end if;
  return public.edit_catalog_draft(session_hash,target,jsonb_build_object(
    'version',draft->'version','content',jsonb_set(draft->'content','{rarity}',proposal->'rarity')));
end $$;

revoke execute on function public.rarity_suggestions,public.draft_rarity from public,anon,authenticated;
grant execute on function public.rarity_suggestions,public.draft_rarity to service_role;
