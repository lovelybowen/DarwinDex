create table public.catalog_drafts (
  species_id text primary key default gen_random_uuid()::text,
  scientific_name text not null,
  synonyms text[] not null,
  source jsonb not null,
  source_id text generated always as
    ((source->>'provider') || ':' || (source->>'externalId')) stored not null unique,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.catalog_drafts enable row level security;
revoke all on public.catalog_drafts from public, anon, authenticated, service_role;

create function public.catalog_key(value text) returns text
language sql immutable strict set search_path = '' as $$
  select lower(trim(regexp_replace(value, '[[:space:]]+', ' ', 'g')))
$$;
revoke execute on function public.catalog_key from public, anon, authenticated, service_role;

create function public.catalog_identity(session_hash text, query text, draft jsonb default null, save boolean default false)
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
      select s.species_id, s.scientific_name, s.synonyms, s.source_ids, null,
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
revoke execute on function public.catalog_identity from public, anon, authenticated;
grant execute on function public.catalog_identity to service_role;
