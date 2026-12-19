create table public.catalog_releases (
  request_id uuid primary key default gen_random_uuid(),
  publisher uuid not null,
  base_version integer not null,
  selection jsonb not null,
  previous jsonb not null,
  manifest jsonb not null,
  status text not null check (status in ('preview','published','blocked','failed')),
  blockers jsonb not null default '[]',
  created_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz
);
create unique index catalog_published_version on public.catalog_releases(base_version) where status='published';
alter table public.catalog_releases enable row level security;
revoke all on public.catalog_releases from public,anon,authenticated,service_role;

create function public.release_catalog(session_hash text, operation text, input jsonb default null,
  checks jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  active integer;
  ticket public.catalog_releases;
  pick jsonb;
  target text;
  reviewed jsonb;
  content jsonb;
  files jsonb;
  candidate jsonb;
  live jsonb;
  issues jsonb := coalesce(checks,'[]');
  reviews jsonb := '{}';
  identity public.catalog_drafts;
  row_data public.published_scan_species;
  item record;
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  select grant_id into strict actor from public.admin_sessions where token_hash=session_hash;
  if operation='publish' then
    perform pg_advisory_xact_lock(hashtextextended('catalog-release',0));
  end if;
  select coalesce(max(base_version+1),0) into active from public.catalog_releases where status='published';
  if operation='list' then
    return jsonb_build_object('active',active,'history',coalesce((
      select jsonb_agg(jsonb_build_object('id',request_id,'version',base_version+1,'publisher',publisher,
        'at',finished_at,'count',jsonb_array_length(selection)) order by base_version desc)
      from public.catalog_releases where status='published'),'[]'),
      'drafts',coalesce((select jsonb_agg(jsonb_build_object('id',d.species_id,'revision',r.revision,
        'name',v.content->'name','scientific',d.scientific_name,'rarity',v.content->'rarity','prior',s.rarity)
        order by d.scientific_name)
      from public.catalog_drafts d
      join lateral (select * from public.catalog_reviews where species_id=d.species_id order by revision desc limit 1) r on r.approved
      join lateral (select * from public.catalog_revisions where species_id=d.species_id order by version desc limit 1) v
        on v.version=(r.decision->>'version')::int
      join lateral (select * from public.catalog_asset_revisions where species_id=d.species_id order by version desc limit 1) a
        on a.version=(r.decision->>'assets')::int
      left join public.published_scan_species s on s.species_id=d.species_id
      where s.card_profile->'review' is distinct from to_jsonb(r.revision)),'[]'));
  end if;

  if operation='preview' then
    ticket.base_version := (input->>'base')::int;
    ticket.selection := input->'selection';
    ticket.publisher := actor;
    ticket.request_id := gen_random_uuid();
  else
    select * into ticket from public.catalog_releases where request_id=(input->>'id')::uuid
      and (publisher=actor or (operation='detail' and status='published')) for update;
    if not found then return '{"status":"missing"}'; end if;
    if operation='publish' and (ticket.selection<>input->'selection' or ticket.base_version<>(input->>'base')::int)
      then return '{"status":"conflict"}'; end if;
  end if;

  if operation='preview' or (operation='publish' and ticket.status='preview') then
    for target in select p->>'id' from jsonb_array_elements(ticket.selection) p order by 1 loop
      perform pg_advisory_xact_lock(hashtextextended('catalog:'||target,0));
    end loop;
    if operation='publish' and checks is not null then
      lock table public.published_scan_species in share row exclusive mode;
    else
      lock table public.published_scan_species in share mode;
    end if;
    select coalesce(jsonb_object_agg(s.species_id,to_jsonb(s)-'release_id'),'{}') into live
      from public.published_scan_species s;
    candidate := live;
    if ticket.base_version<>active or (operation='publish' and ticket.previous<>live) then
      issues := issues || '[{"id":"","reason":"base"}]'::jsonb;
    end if;
    for pick in select * from jsonb_array_elements(ticket.selection) loop
      target := pick->>'id';
      reviewed := public.catalog_review(session_hash,target);
      if (reviewed->>'current')::boolean is not true or reviewed->'revision'<>pick->'revision'
        or reviewed#>>'{decision,outcome}' is distinct from 'approve'
        or live->target#>'{card_profile,review}'=pick->'revision' then
        issues := issues || jsonb_build_object('id',target,'reason','review');
        continue;
      end if;
      reviews := reviews || jsonb_build_object(target,reviewed);
      select * into identity from public.catalog_drafts where species_id=target;
      content := reviewed#>'{draft,content}';
      files := reviewed->'assets';
      candidate := candidate || jsonb_build_object(target,jsonb_build_object(
        'species_id',target,'scientific_name',identity.scientific_name,'source_ids',array[identity.source_id],
        'synonyms',identity.synonyms,'collecting',coalesce((live->target->>'collecting')::boolean,true),
        'dex_key',coalesce(live->target->>'dex_key',ticket.manifest->target->>'dex_key',gen_random_uuid()::text),
        'category_id',content->'categoryId','zh',content#>'{name,zh}','en',content#>'{name,en}',
        'rarity',content->'rarity','card_profile', (content-'categoryId'-'name'-'rarity') ||
        jsonb_build_object('fact',content#>'{facts,0}','clue',content#>'{clues,0}',
          'source',identity.source,'artwork',files->'selected','distribution',files->'distribution',
          'rangeDigest',files#>'{distribution,digest}','review',reviewed->'revision',
          'version',reviewed#>'{draft,version}','assets',files->'version')));
      if reviewed->'blockers'<>'[]' then
        issues := issues || jsonb_build_object('id',target,'reason',reviewed#>>'{blockers,0}');
      end if;
    end loop;
    if checks is null and issues='[]' then
      return jsonb_build_object('status','inspect','reviews',reviews);
    end if;
    if operation='preview' then
      insert into public.catalog_releases(request_id,publisher,base_version,selection,previous,manifest,status,blockers,finished_at)
        values(ticket.request_id,actor,ticket.base_version,ticket.selection,live,candidate,
          case when issues='[]' then 'preview' else 'blocked' end,issues,
          case when issues<>'[]' then clock_timestamp() end) returning * into ticket;
    else
      if issues='[]' and candidate<>ticket.manifest then
        issues := '[{"id":"","reason":"base"}]';
      end if;
      if issues<>'[]' then ticket.status := 'blocked';
      else
        begin
          for item in select * from jsonb_each(candidate) loop
            if live->item.key=item.value then continue; end if;
            row_data := jsonb_populate_record(null::public.published_scan_species,item.value);
            row_data.release_id := ticket.request_id;
            insert into public.published_scan_species select row_data.*
              on conflict(species_id) do update set release_id=excluded.release_id,source_ids=excluded.source_ids,
                scientific_name=excluded.scientific_name,synonyms=excluded.synonyms,zh=excluded.zh,en=excluded.en,
                rarity=excluded.rarity,category_id=excluded.category_id,card_profile=excluded.card_profile;
          end loop;
          update public.published_scan_species set release_id=ticket.request_id where release_id<>ticket.request_id;
          ticket.status := 'published';
          active := active+1;
        exception when others then
          ticket.status := 'failed';
        end;
      end if;
      update public.catalog_releases set status=ticket.status,blockers=issues,finished_at=clock_timestamp()
        where request_id=ticket.request_id returning * into ticket;
    end if;
  end if;
  return jsonb_build_object('id',ticket.request_id,'status',ticket.status,'base',ticket.base_version,
    'selection',ticket.selection,'publisher',ticket.publisher,'at',ticket.finished_at,'active',active,
    'blockers',ticket.blockers,'manifest',(select jsonb_agg(jsonb_build_object(
      'id',key,'before',ticket.previous->key,'after',value) order by (value is distinct from ticket.previous->key) desc,key)
      from jsonb_each(ticket.manifest)));
end $$;
revoke execute on function public.release_catalog from public,anon,authenticated;
grant execute on function public.release_catalog to service_role;

create or replace function public.browse_dex(owner_id uuid, filters jsonb)
returns jsonb language sql stable set search_path='' as $$
  with catalog as (
    select s.dex_key as key,case when e.cover_id is null then s.card_profile#>>'{artwork,silhouette}' end as digest,s.rarity,s.collecting and p.species_id is null as available,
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
      'key',key,'digest',digest,'available',available,'silhouette',silhouette,'rarity',rarity,'coverId',cover_id,
      'copies',coalesce(card_count,0),'commonName',labels,'clue',clue,'unread',coalesce(unread_count>0,false))
      order by position) from page),'[]'::jsonb))
$$;

create or replace function public.catalog_identity(session_hash text, query text, draft jsonb default null, save boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  term text := public.catalog_key(coalesce(query, ''));
  names text[] := array[term];
  source_key text := term;
  aliases text[];
  item record;
  reason text;
  conflict boolean := false;
  records jsonb := '[]';
  new_id text;
  new_source text;
begin
  if public.read_admin_session(session_hash, true) is null then return null; end if;
  if draft is not null then
    aliases := array(select jsonb_array_elements_text(draft->'synonyms'));
    names := array(select public.catalog_key(n) from unnest(array[draft->>'scientificName'] || aliases) n);
    source_key := public.catalog_key((draft#>>'{source,provider}') || ':' || (draft#>>'{source,externalId}'));
    if term = '' or (term = source_key or term = any(names)) is not true then
      return jsonb_build_object('status','ambiguous','records',records);
    end if;
  end if;
  if save and draft is not null then
    lock table public.published_scan_species in share mode;
    lock table public.catalog_drafts in share row exclusive mode;
  end if;

  for item in
    select * from (
      select species_id, scientific_name, synonyms, array[source_id] source_ids, source,
        'draft' state, created_at
      from public.catalog_drafts d
      where not exists (select from public.published_scan_species p where p.species_id = d.species_id)
      union all
      select s.species_id, s.scientific_name, s.synonyms, s.source_ids, s.card_profile->'source',
        case when not s.collecting or p.species_id is not null then 'paused' else 'published' end,
        (select max(effective_at) from public.scan_catalog_history h where h.species_id=s.species_id)
      from public.published_scan_species s left join public.scan_pauses p using(species_id)
    ) identities
    order by created_at desc nulls last, species_id
    limit case when term = '' then 50 end
  loop
    reason := case
      when term = '' then null
      when public.catalog_key(item.scientific_name) = any(names) then 'scientificName'
      when exists(select from unnest(item.synonyms) n where public.catalog_key(n) = any(names)) then 'synonym'
    end;
    if term <> '' and exists(select from unnest(item.source_ids) id where public.catalog_key(id) = source_key) then
      conflict := conflict or (draft is not null and reason is null);
      reason := 'source';
    elsif term <> '' and reason is null then
      continue;
    elsif draft is not null and exists(select from unnest(item.source_ids) id
      where split_part(public.catalog_key(id), ':', 1) = draft#>>'{source,provider}') then
      conflict := true;
    end if;
    records := records || (jsonb_build_object('speciesId',item.species_id,
      'scientificName',item.scientific_name,'synonyms',item.synonyms,'sourceIds',item.source_ids,
      'state',item.state,'matchedBy',reason) ||
      case when item.source is null then '{}'::jsonb else jsonb_build_object('source',item.source) end);
  end loop;

  if save and draft is not null and records = '[]' then
    insert into public.catalog_drafts(scientific_name, synonyms, source)
      values(draft->>'scientificName', aliases, draft->'source') returning species_id, source_id into new_id, new_source;
    return jsonb_build_object('status','created','records',jsonb_build_array(draft ||
      jsonb_build_object('speciesId',new_id,'sourceIds',array[new_source],'state','draft','matchedBy',null)));
  end if;
  return jsonb_build_object('status',case when term = '' then 'list'
    when conflict or jsonb_array_length(records) > 1 then 'ambiguous'
    when records = '[]' then 'missing' else 'existing' end, 'records',records);
end $$;
