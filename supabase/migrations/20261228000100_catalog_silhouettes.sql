create or replace function public.catalog_assets(session_hash text,target text,changes jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  snapshot public.catalog_asset_revisions;
  job public.catalog_drawings;
  operation text := changes->>'action';
  outcome text := 'ok';
  history jsonb;
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  select grant_id into strict actor from public.admin_sessions where token_hash=session_hash;
  perform pg_advisory_xact_lock(hashtextextended('catalog:'||target,0));
  if not exists (select from public.published_scan_species where species_id=target)
    and not exists (select from public.catalog_drafts where species_id=target) then
    return '{"status":"missing"}';
  end if;
  select * into snapshot from public.catalog_asset_revisions where species_id=target order by version desc limit 1;
  if not found then snapshot.version := 0; end if;
  -- Preserve old revisions. Return and carry forward only the silhouette and credit.
  snapshot.selected := snapshot.selected - 'illustration';
  snapshot.candidate := snapshot.candidate - 'illustration';
  if operation='draw' then
    perform pg_advisory_xact_lock(hashtextextended('drawing:'||actor||':'||(changes->>'requestId'),0));
    select * into job from public.catalog_drawings where editor=actor and request_id=(changes->>'requestId')::uuid;
    if found then
      if job.species_id<>target or job.version<>(changes->>'version')::int then outcome := 'conflict';
      elsif job.status='budget' then outcome := 'budget';
      elsif job.status in ('failed','superseded') then outcome := 'conflict'; end if;
    elsif snapshot.version<>(changes->>'version')::int then
      outcome := 'conflict';
    else
      insert into public.catalog_drawings(species_id,version,editor,request_id)
        values(target,snapshot.version,actor,(changes->>'requestId')::uuid) returning * into job;
      if public.reserve_catalog_call(job.id,'artwork',1,50000) then
        return jsonb_build_object('start',job.id);
      end if;
      update public.catalog_drawings set status='budget' where id=job.id;
      outcome := 'budget';
    end if;
  elsif changes is not null then
    if snapshot.version is distinct from (changes->>'version')::int then
      outcome := 'conflict';
    elsif operation='select' and (snapshot.candidate->>'silhouette' is null) then
      outcome := 'conflict';
    else
      case operation
        when 'upload' then snapshot.candidate := changes->'files';
        when 'select' then
          snapshot.selected := snapshot.candidate || jsonb_build_object('rights',changes->>'rights');
          snapshot.candidate := null;
        when 'range' then snapshot.distribution := changes->'distribution';
        when 'hide' then snapshot.distribution := null;
      end case;
      snapshot.version := snapshot.version+1;
      insert into public.catalog_asset_revisions(species_id,version,editor,action,selected,candidate,distribution)
        values(target,snapshot.version,actor,operation,snapshot.selected,snapshot.candidate,snapshot.distribution);
    end if;
  end if;
  select coalesce(jsonb_agg(item),'[]') into history from (
    select id,status from public.catalog_drawings where species_id=target order by created_at desc limit 5
  ) item;
  return jsonb_build_object('status',outcome,'version',snapshot.version,'selected',snapshot.selected,
    'candidate',snapshot.candidate,'distribution',snapshot.distribution,'history',history);
end $$;

-- Read the latest draft alongside live availability. Identity search is capped at 50.
create or replace function public.species_library(session_hash text)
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
    'image',coalesce(a.selected->>'silhouette',p.card_profile#>>'{artwork,silhouette}'),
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
