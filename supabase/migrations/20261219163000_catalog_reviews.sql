create table public.catalog_reviews (
  species_id text not null,
  revision integer not null,
  primary key (species_id,revision),
  reviewer uuid not null,
  reviewed_at timestamptz not null default now(),
  decision jsonb not null,
  approved boolean not null
);
create unique index catalog_review_request on public.catalog_reviews(reviewer,(decision->>'requestId'));
alter table public.catalog_reviews enable row level security;
revoke all on public.catalog_reviews from public,anon,authenticated,service_role;

create function public.catalog_review(session_hash text,target text,submission jsonb default null, record_review boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  draft jsonb;
  assets jsonb;
  identity public.catalog_drafts;
  matches jsonb;
  prior public.catalog_reviews;
  failure public.catalog_reviews;
  receipt public.catalog_reviews;
  conflict jsonb;
  blockers jsonb := '[]';
  current_revision int;
  versions jsonb;
  checking boolean := submission->>'outcome'='approve';
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  select grant_id into strict actor from public.admin_sessions where token_hash=session_hash;
  perform pg_advisory_xact_lock(hashtextextended('catalog:'||target,0));
  draft := public.edit_catalog_draft(session_hash,target);
  if draft->>'status'='missing' then return draft; end if;
  assets := public.catalog_assets(session_hash,target);
  select * into prior from public.catalog_reviews where species_id=target order by revision desc limit 1;
  current_revision := coalesce(prior.revision,0);
  versions := jsonb_build_object('version',draft->'version','assets',assets->'version');
  if submission is not null then
    conflict := versions || jsonb_build_object('status','conflict','revision',current_revision);
    perform pg_advisory_xact_lock(hashtextextended('review:'||actor||':'||(submission->>'requestId'),0));
    select * into receipt from public.catalog_reviews where reviewer=actor
      and decision->>'requestId'=submission->>'requestId';
    if found then
      if receipt.species_id<>target or receipt.decision<>submission then return conflict; end if;
      checking := false;
    elsif not submission @> versions or (submission->>'revision')::int is distinct from current_revision then
      return conflict;
    end if;
  end if;

  if not exists(select from public.catalog_categories
    where id=draft#>>'{content,categoryId}' and enabled for share) then
    blockers := blockers || '["category"]';
  end if;
  lock table public.published_scan_species,public.catalog_drafts in share mode;
  select * into identity from public.catalog_drafts where species_id=target;
  if not found then
    blockers := blockers || '["source"]';
  else
    matches := public.catalog_identity(session_hash,identity.scientific_name,
      jsonb_build_object('scientificName',identity.scientific_name,'synonyms',identity.synonyms,'source',identity.source));
    if matches->>'status'<>'existing' or matches#>>'{records,0,speciesId}' is distinct from target
      or matches#>>'{records,0,matchedBy}' is distinct from 'source' then
      blockers := blockers || '["mapping"]';
    end if;
  end if;

  select * into failure from public.catalog_reviews where species_id=target
    and decision->>'outcome'='misissued' order by revision desc limit 1;
  if exists(select from public.catalog_reviews where species_id=target and approved and revision>failure.revision) then
    failure := null;
  end if;
  if failure.revision is not null then
    if (select content from public.catalog_revisions
        where species_id=target and version=(failure.decision->>'version')::int)
        is not distinct from draft->'content'
      and (select selected from public.catalog_asset_revisions
        where species_id=target and version=(failure.decision->>'assets')::int)
        is not distinct from nullif(assets->'selected','null'::jsonb) then
      blockers := blockers || '["correction"]';
    elsif checking and exists (
      select from public.catalog_reviews old,
        jsonb_each_text(old.decision->'samples') used, jsonb_each_text(submission->'samples') fresh
      where old.species_id=target and used.value=fresh.value
    ) then
      blockers := blockers || '["reused"]';
    end if;
  end if;

  if record_review and submission is not null and receipt.revision is null and (not checking or blockers='[]') then
    current_revision := current_revision+1;
    insert into public.catalog_reviews(species_id,revision,reviewer,decision,approved)
      values(target,current_revision,actor,submission,checking) returning * into prior;
    receipt := prior;
    if submission->>'outcome'='misissued' then
      failure := prior;
      if not blockers ? 'correction' then blockers := blockers || '["correction"]'; end if;
    end if;
  end if;
  return jsonb_build_object('status','ok','draft',draft,'assets',assets,'source',identity.source,
    'blockers',blockers,'receipt',receipt.decision,'revision',current_revision,'decision',prior.decision,
    'current',coalesce(prior.decision @> versions,false),
    'retest',failure.revision is not null and not prior.approved);
end $$;
revoke execute on function public.catalog_review from public,anon,authenticated;
grant execute on function public.catalog_review to service_role;
