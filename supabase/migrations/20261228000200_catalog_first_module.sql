-- A manually created draft can start with a single module. Only inherit compatible earlier results.
create or replace function public.catalog_suggestions(session_hash text,target text, command jsonb default null,
  checked_source jsonb default null, settings jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  state jsonb;
  draft jsonb;
  basis jsonb;
  species text;
  receipt public.catalog_generations;
  latest public.catalog_generations;
  part text := command->>'module';
  outcome text := 'ok';
  number integer := 1;
  job jsonb;
begin
  state := public.catalog_review(session_hash,target);
  if state is null or state->>'status'='missing' then return state; end if;
  draft := state->'draft';
  if not (state->'blockers' ?| array['source','mapping']) then basis := state->'source'; end if;
  select scientific_name into species from public.catalog_drafts where species_id=target;
  select * into latest from public.catalog_generations where species_id=target
    and status<>'budget' order by version desc limit 1;
  if command is not null then
    select grant_id into strict actor from public.admin_sessions where token_hash=session_hash;
    perform pg_advisory_xact_lock(hashtextextended('suggest:'||actor||':'||(command->>'requestId'),0));
    select * into receipt from public.catalog_generations
      where editor=actor and request_id=(command->>'requestId')::uuid;
    if found then
      if receipt.species_id<>target or receipt.request<>command then
        outcome := 'conflict';
        receipt := null;
      elsif receipt.status='budget' then outcome := 'budget'; end if;
    elsif basis is null or basis is distinct from checked_source then outcome := 'source';
    elsif draft->'version' is distinct from command->'version' or latest.status='pending'
      or (part<>'all' and latest.id is not null and (latest.source<>basis or latest.preset<>settings)) then
      outcome := 'conflict';
    else
      if part<>'all' and part=any(latest.failed) then number := latest.attempt+1; end if;
      insert into public.catalog_generations(editor,request_id,species_id,request,version,scientific_name,
          source,preset,attempt,work,status,failed,suggestions)
        values(actor,(command->>'requestId')::uuid,target,command,(draft->>'version')::int+1,species,
          basis,settings,number,case when part='clues' then 'clues' else 'text' end,'budget',
          case when part='all' or latest.id is null then '{}' else latest.failed end,
          case when part='all' or latest.id is null then '{}'::jsonb else latest.suggestions end)
        returning * into receipt;
      if public.reserve_catalog_call(receipt.id,receipt.work,number,1000) then
        update public.catalog_generations set status='pending' where id=receipt.id;
        insert into public.catalog_revisions(species_id,version,content,editor)
          values(target,receipt.version,draft->'content',actor);
        return jsonb_build_object('start',receipt.id,'scientificName',species,'source',basis);
      end if;
      outcome := 'budget';
    end if;
  end if;
  if latest.id is not null then
    select jsonb_build_object('id',latest.id,'version',latest.version,'startedAt',latest.started_at,
      'module',latest.request->'module','source',latest.source,'preset',latest.preset,
      'status',latest.status,'failed',latest.failed,'suggestions',latest.suggestions,'attempt',latest.attempt,
      'charge',c.actual_micros) into job
      from public.catalog_generations g left join public.catalog_calls c on c.task=g.id
      where g.id=latest.id;
  end if;
  return jsonb_build_object('status',outcome,'source',basis,'job',job,'draft',draft,'receipt',
    case when receipt.id is not null then jsonb_build_object('id',receipt.id,'version',receipt.version,
      'charge',(select actual_micros from public.catalog_calls where task=receipt.id)) end);
end $$;
