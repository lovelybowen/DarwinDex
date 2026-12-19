alter table public.catalog_releases add column target_version integer;

create table public.catalog_availability_events (
  request_id uuid primary key,
  administrator uuid not null,
  species_id text not null,
  action text not null check (action in ('pause','resume')),
  base_version integer not null,
  revision integer not null,
  result text not null check (result in ('applied','missing','conflict','failed')),
  finished_at timestamptz not null default clock_timestamp()
);
create unique index catalog_availability_applied on public.catalog_availability_events(species_id,revision)
  where result='applied';
alter table public.catalog_availability_events enable row level security;
revoke all on public.catalog_availability_events from public,anon,authenticated,service_role;

create function public.change_availability(session_hash text, action_name text, input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  target text := input->>'id';
  request uuid := (input->>'requestId')::uuid;
  base integer := (input->>'base')::int;
  expected integer := (input->>'revision')::int;
  receipt public.catalog_availability_events;
  outcome text := 'applied';
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  select grant_id into strict actor from public.admin_sessions where token_hash=session_hash;
  perform pg_advisory_xact_lock(hashtextextended('catalog-release',0));
  select * into receipt from public.catalog_availability_events where request_id=request;
  if found then
    if (receipt.administrator,receipt.species_id,receipt.action,receipt.base_version,receipt.revision)
        is distinct from (actor,target,action_name,base,expected) then return '{"status":"conflict"}'; end if;
  else
    if not exists(select from public.published_scan_species where species_id=target and collecting) then
      outcome := 'missing';
    elsif expected<>(select count(*) from public.catalog_availability_events
        where species_id=target and result='applied') or base<>(select coalesce(max(base_version+1),0) from public.catalog_releases where status='published') then
      outcome := 'conflict';
    else
      begin
        if action_name='pause' then
          insert into public.scan_pauses(species_id,paused_at) values(target,clock_timestamp()) on conflict do nothing;
        else
          delete from public.scan_pauses where species_id=target;
        end if;
        if not found then outcome := 'conflict'; end if;
      exception when others then
        outcome := 'failed';
      end;
    end if;
    insert into public.catalog_availability_events(request_id,administrator,species_id,action,base_version,revision,result)
      values(request,actor,target,action_name,base,expected,outcome) returning * into receipt;
  end if;
  return jsonb_build_object('status',receipt.result,'at',receipt.finished_at,'requestId',receipt.request_id);
end $$;
revoke execute on function public.change_availability from public,anon,authenticated;
grant execute on function public.change_availability to service_role;

create or replace function public.release_catalog(session_hash text, operation text, input jsonb default null,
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
  destination jsonb;
  issues jsonb := coalesce(checks,'[]');
  reviews jsonb := '{}';
  identity public.catalog_drafts;
  row_data public.published_scan_species;
  item record;
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  select grant_id into strict actor from public.admin_sessions where token_hash=session_hash;
  if operation in ('publish','rollback','list','rollback-preview') then
    perform pg_advisory_xact_lock(hashtextextended('catalog-release',0));
  end if;
  select coalesce(max(base_version+1),0) into active from public.catalog_releases where status='published';
  if operation='list' then
    return jsonb_build_object('active',active,'availability',coalesce((
      select jsonb_agg(jsonb_build_object('id',s.species_id,'zh',s.zh,'en',s.en,'paused',p.species_id is not null,
        'revision',(select count(*) from public.catalog_availability_events e where e.species_id=s.species_id and result='applied'))
        order by s.scientific_name) from public.published_scan_species s
        left join public.scan_pauses p using(species_id) where s.collecting),'[]'),
      'history',coalesce((
      select jsonb_agg(jsonb_build_object('id',request_id,'version',base_version+1,'publisher',publisher,
        'at',finished_at,'target',target_version,'count',case when target_version is null then jsonb_array_length(selection)
          else (select count(*) from jsonb_each(manifest) where value is distinct from previous->key) end) order by base_version desc)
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
      where not s.collecting or s.card_profile->'review' is distinct from to_jsonb(r.revision)),'[]'));
  end if;

  if operation in ('preview','rollback-preview') then
    ticket.base_version := (input->>'base')::int;
    if operation='rollback-preview' then
      ticket.target_version := (input->>'target')::int;
    else
      ticket.selection := input->'selection';
    end if;
    ticket.publisher := actor;
    ticket.request_id := gen_random_uuid();
  else
    select * into ticket from public.catalog_releases where request_id=(input->>'id')::uuid
      and (publisher=actor or (operation='detail' and status='published')) for update;
    if not found then return '{"status":"missing"}'; end if;
    if operation in ('publish','rollback') and (
      ticket.base_version is distinct from (input->>'base')::int
      or (operation='publish' and (ticket.target_version is not null or ticket.selection<>input->'selection'))
      or (operation='rollback' and ticket.target_version is distinct from (input->>'target')::int))
      then return '{"status":"conflict"}'; end if;
  end if;

  if operation in ('preview','rollback-preview') or (operation in ('publish','rollback') and ticket.status='preview') then
    for target in select p->>'id' from jsonb_array_elements(ticket.selection) p where ticket.target_version is null order by 1 loop
      perform pg_advisory_xact_lock(hashtextextended('catalog:'||target,0));
    end loop;
    if operation='rollback' or (operation='publish' and checks is not null) then
      lock table public.published_scan_species in share row exclusive mode;
    else
      lock table public.published_scan_species in share mode;
    end if;
    select coalesce(jsonb_object_agg(s.species_id,to_jsonb(s)-'release_id'),'{}') into live
      from public.published_scan_species s;
    candidate := live;
    if ticket.base_version<>active or (operation in ('publish','rollback') and ticket.previous<>live) then
      issues := issues || '[{"id":"","reason":"base"}]'::jsonb;
    end if;
    if ticket.target_version is not null then
      select manifest,selection into destination,ticket.selection from public.catalog_releases
        where status='published' and base_version=ticket.target_version-1 and ticket.target_version<active;
      if not found then return '{"status":"missing"}'; end if;
      select jsonb_object_agg(key,case when (destination->key->>'collecting')::boolean
        then destination->key else value || '{"collecting":false}'::jsonb end)
        into candidate from jsonb_each(live);
    end if;
    for pick in select * from jsonb_array_elements(ticket.selection) where ticket.target_version is null loop
      target := pick->>'id';
      reviewed := public.catalog_review(session_hash,target);
      if (reviewed->>'current')::boolean is not true or reviewed->'revision'<>pick->'revision'
        or reviewed#>>'{decision,outcome}' is distinct from 'approve'
        or ((live->target->>'collecting')::boolean and live->target#>'{card_profile,review}'=pick->'revision') then
        issues := issues || jsonb_build_object('id',target,'reason','review');
        continue;
      end if;
      reviews := reviews || jsonb_build_object(target,reviewed);
      select * into identity from public.catalog_drafts where species_id=target;
      content := reviewed#>'{draft,content}';
      files := reviewed->'assets';
      candidate := candidate || jsonb_build_object(target,jsonb_build_object(
        'species_id',target,'scientific_name',identity.scientific_name,'source_ids',array[identity.source_id],
        'synonyms',identity.synonyms,'collecting',true,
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
    if ticket.target_version is null and checks is null and issues='[]' then
      return jsonb_build_object('status','inspect','reviews',reviews);
    end if;
    if operation in ('preview','rollback-preview') then
      insert into public.catalog_releases(request_id,publisher,base_version,selection,previous,manifest,target_version,status,blockers,finished_at)
        values(ticket.request_id,actor,ticket.base_version,ticket.selection,live,candidate,ticket.target_version,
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
              on conflict(species_id) do update set collecting=excluded.collecting,release_id=excluded.release_id,source_ids=excluded.source_ids,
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

create function public.scan_interrupted(task uuid, species text)
returns boolean language sql stable set search_path='' as $$
  select exists(select from public.scan_pauses where species_id=species)
    or exists(
      select from public.scan_calls c
      where c.observation_id=task and c.step='identification' and c.attempt=1
        and (exists(select from public.scan_catalog_history h where h.species_id=species
              and not h.available and h.effective_at>=c.created_at)
          or (select not h.available from public.scan_catalog_history h where h.species_id=species
              and h.effective_at<c.created_at order by h.effective_at desc,h.revision desc limit 1))
    )
$$;
revoke execute on function public.scan_interrupted from public,anon,authenticated;
grant execute on function public.scan_interrupted to service_role;

create or replace function public.record_identification(task uuid, candidate jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  matched public.published_scan_species;
  matches integer := 0;
  item public.published_scan_species;
  result text;
  details jsonb;
  reason text;
  names jsonb;
begin
  perform from public.player_scans where id = task and released_at is null for update;
  if not found then return; end if;
  if candidate is null or candidate = 'null'::jsonb then
    result := 'unknown';
  elsif candidate->>'clear' is distinct from 'true' then
    result := 'unconfirmed';
    reason := case when candidate->>'reason' = 'no_animal' then 'no_animal' else 'unclear' end;
  else
    for item in select * from public.published_scan_species
        where candidate->>'sourceId' = any(source_ids)
           or scientific_name = candidate->>'scientificName'
           or candidate->>'scientificName' = any(synonyms) for share
    loop
      matches := matches + 1;
      if candidate->>'sourceId' = any(item.source_ids)
         and (item.scientific_name = candidate->>'scientificName'
              or candidate->>'scientificName' = any(item.synonyms)) then
        matched := item;
      end if;
    end loop;
    if matches = 0 and (candidate->>'scientificName' !~ '^[A-Z][a-z]+ [a-z][a-z-]+( [a-z][a-z-]+)?$'
        or candidate->>'scientificName' ~* '^(unknown|unidentified) | (sp|spp|unknown)$') then
      result := 'unconfirmed';
      reason := 'unclear';
    elsif matches = 0 then
      result := 'outside';
      names := jsonb_strip_nulls(jsonb_build_object('scientificName',candidate->>'scientificName',
        'commonName',candidate->'commonName'));
    elsif matches <> 1 or matched.species_id is null then
      matched := null;
      result := 'unconfirmed';
      reason := 'ambiguous';
    elsif not matched.collecting or public.scan_interrupted(task,matched.species_id) then result := 'paused';
    else
      result := 'identified';
      details := jsonb_build_object('scientificName',matched.scientific_name,
        'commonName',jsonb_build_object('zh',matched.zh,'en',matched.en),
        'traits',candidate->'traits','guide',candidate->'guide');
    end if;
  end if;
  update public.scan_tasks set stage = result, identification = details,
      result_reason = reason, result_species = names,
      species_id = matched.species_id, release_id = matched.release_id
    where observation_id = task and stage = 'identifying';
end $$;

create or replace function public.advance_illustration(task uuid, action text, asset_key text default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  scan public.player_scans;
  job public.scan_tasks;
  species public.published_scan_species;
  reward text;
  issued timestamptz;
begin
  select * into scan from public.player_scans where id = task and released_at is null for update;
  if not found then return null; end if;
  select * into job from public.scan_tasks where observation_id = task and stage = 'identified' for update;
  if not found then return null; end if;
  if action = 'claim' then
    if job.drawing is not null then return null; end if;
  elsif action in ('ready','unknown') then
    if job.drawing is distinct from 'drawing' then return null; end if;
    if action = 'unknown' then
      update public.scan_tasks set drawing = 'unknown' where observation_id = task;
      return null;
    end if;
  else
    raise exception 'Invalid illustration transition';
  end if;

  lock table public.scan_pauses in share mode;
  select * into species from public.published_scan_species
    where species_id = job.species_id and collecting for share;
  if not found or public.scan_interrupted(task,job.species_id) then
    update public.scan_tasks set stage = 'paused', identification = null, drawing = null
      where observation_id = task;
    return null;
  end if;
  if public.valid_card_profile(species.card_profile) is not true or species.rarity is null
      or species.scientific_name <> job.identification->>'scientificName' then
    update public.scan_tasks set drawing = 'unknown' where observation_id = task;
    return null;
  end if;
  if action = 'claim' then
    update public.scan_tasks set drawing = 'drawing' where observation_id = task;
    return jsonb_build_object('key',scan.photo_key,'scientificName',species.scientific_name,
                              'model',job.drawing_model,'prompt',job.drawing_prompt);
  end if;

  select reward_version into strict reward from public.scan_policy for share;
  issued := clock_timestamp();
  insert into public.player_cards(observation_id,species_id,release_id,illustration_key,
    created_at,expires_at,rarity,reward_version)
  values(task,species.species_id,species.release_id,asset_key,issued,
    issued + interval '30 minutes',species.rarity,reward);
  update public.scan_tasks set drawing = 'ready' where observation_id = task;
  return null;
end $$;

create or replace function public.review_drawing(task uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  job public.scan_tasks;
  species public.published_scan_species;
begin
  perform from public.player_scans where id=task and released_at is null for update;
  if not found then return false; end if;
  select * into job from public.scan_tasks where observation_id=task and stage='identified'
    and drawing is distinct from 'ready' for update;
  if not found then return false; end if;
  lock table public.scan_pauses in share mode;
  select * into species from public.published_scan_species
    where species_id=job.species_id and collecting for share;
  if not found or public.scan_interrupted(task,job.species_id) then
    update public.scan_calls set status='not_sent',actual_micros=0,reported_at=clock_timestamp()
      where observation_id=task and step='illustration' and status='prepared';
    update public.scan_tasks set stage='paused',identification=null,drawing=null where observation_id=task;
    perform public.reconcile_scan_budget(task);
    return false;
  end if;
  if public.valid_card_profile(species.card_profile) is not true or species.rarity is null
      or species.scientific_name <> job.identification->>'scientificName' then
    update public.scan_tasks set drawing='unknown' where observation_id=task;
    return false;
  end if;
  return true;
end $$;
