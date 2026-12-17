-- Current published identity mappings only. Drafts and guest species are never candidates.
create table public.published_scan_species (
  species_id text primary key,
  release_id uuid not null,
  source_ids text[] not null,
  scientific_name text not null,
  synonyms text[] not null default '{}',
  zh text not null,
  en text not null,
  collecting boolean not null
);
create table public.scan_pauses (
  species_id text primary key,
  paused_at timestamptz not null default now()
);
alter table public.published_scan_species enable row level security;
alter table public.scan_pauses enable row level security;
revoke all on public.published_scan_species, public.scan_pauses from public, anon, authenticated;

alter table public.scan_tasks
  drop constraint scan_tasks_stage_check,
  add constraint scan_tasks_stage_check check (stage in
    ('queued','identifying','identified','unconfirmed','outside','paused','unknown')),
  add column species_id text,
  add column release_id uuid,
  add column identification jsonb,
  add constraint identified_only check ((stage = 'identified') = (identification is not null));

-- Only the worker that claims this observation can initiate a model call.
create function public.claim_identification(task uuid) returns text
language sql set search_path = '' as $$
  update public.scan_tasks t set stage = 'identifying'
    from public.player_scans s
    where t.observation_id = task and t.stage = 'queued'
      and s.id = task and s.released_at is null
    returning s.photo_key
$$;

-- Match identity before availability. A conflict with even a paused mapping prevents a match.
create function public.record_identification(task uuid, candidate jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  matched public.published_scan_species;
  matches integer := 0;
  item public.published_scan_species;
  result text;
  details jsonb;
begin
  perform from public.player_scans where id = task and released_at is null for update;
  if not found then return; end if;
  if candidate is null or candidate = 'null'::jsonb then
    result := 'unknown';
  elsif candidate->>'clear' is distinct from 'true' then
    result := 'unconfirmed';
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
    if matches = 0 then result := 'outside';
    elsif matches <> 1 or matched.species_id is null then
      matched := null;
      result := 'unconfirmed';
    elsif not matched.collecting or exists (
      select from public.scan_pauses where species_id = matched.species_id
    ) then result := 'paused';
    else
      result := 'identified';
      details := jsonb_build_object('scientificName',matched.scientific_name,
        'commonName',jsonb_build_object('zh',matched.zh,'en',matched.en),
        'traits',candidate->'traits','guide',candidate->'guide');
    end if;
  end if;
  update public.scan_tasks set stage = result, identification = details,
      species_id = matched.species_id, release_id = matched.release_id
    where observation_id = task and stage = 'identifying';
end $$;
revoke execute on function public.claim_identification, public.record_identification from public, anon, authenticated;
grant execute on function public.claim_identification, public.record_identification to service_role;
