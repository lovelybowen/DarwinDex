create table public.catalog_batches (
  id uuid primary key,
  number bigint generated always as identity unique,
  editor uuid not null,
  submitted timestamptz not null default clock_timestamp(),
  actions jsonb not null default '{}',
  names text[] not null
);
create index on public.catalog_batches(editor,number desc);
create table public.catalog_batch_rows (
  batch uuid references public.catalog_batches on delete cascade,
  line integer not null,
  primary key(batch,line),
  state text not null default 'queued' check (state in ('queued','duplicate','missing','conflict','generated')),
  species jsonb,
  receipts uuid[] not null default '{}'
);
alter table public.catalog_batches enable row level security;
alter table public.catalog_batch_rows enable row level security;
revoke all on public.catalog_batches, public.catalog_batch_rows from public,anon,authenticated,service_role;

create function public.read_catalog_batches(session_hash text, target uuid default null, entries text[] default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  result jsonb;
begin
  if public.read_admin_session(session_hash,entries is not null) is null then return null; end if;
  select grant_id into strict actor from public.admin_sessions where token_hash=session_hash;
  if target is not null and entries is null then
    select b.id into target from public.catalog_batches b
      where b.editor=actor and (b.id=target or b.actions ? target::text);
    if not found then return '[]'; end if;
  end if;
  if entries is not null then
    perform pg_advisory_xact_lock(hashtextextended(actor||':'||target,0));
    if exists(select from public.catalog_batches where editor=actor and actions ? target::text) then return '"conflict"'; end if;
    insert into public.catalog_batches(id,editor,names) values(target,actor,entries) on conflict(id) do nothing;
    if found then
      insert into public.catalog_batch_rows(batch,line) select target,generate_subscripts(entries,1);
    elsif not exists(select from public.catalog_batches where id=target and editor=actor and names=entries) then
      return '"conflict"';
    end if;
  end if;

  with items as (
    select b.id,b.number,b.submitted,r.line,b.names[r.line] as name,r.species,r.receipts,
      case when r.state<>'generated' then r.state
        when g.status='budget' then 'budget'
        when g.status='pending' then 'pending'
        when cardinality(g.failed)>0 then 'partial' else 'ready' end as state,
      g.failed,
      exists(select from public.catalog_generations newer where newer.species_id=g.species_id
        and newer.status<>'budget' and newer.id<>g.id and newer.version>=g.version) as superseded
    from public.catalog_batches b join public.catalog_batch_rows r on r.batch=b.id
      left join public.catalog_generations g on g.id=r.receipts[cardinality(r.receipts)]
    where b.editor=actor and (target is null or b.id=target)
  ), summaries as (
    select number,jsonb_build_object('id',id,'number',number,'submitted',submitted,'total',count(*),
      'ready',count(*) filter(where state='ready'),'running',count(*) filter(where state in ('queued','pending')),
      'skipped',count(*) filter(where state='duplicate'),'failed',count(*) filter(where state in ('partial','budget')),
      'rows',case when target is not null then jsonb_agg(jsonb_build_object(
        'line',line,'name',name,'state',state,'superseded',superseded,
        'failed',coalesce(failed,'{}'),'calls',coalesce((
          select jsonb_agg(jsonb_build_object('id',j.id,'module',j.request->>'module',
            'reserved',case when j.status='budget' then 0 else c.reserved_micros end,
            'charge',c.actual_micros,'status',j.status) order by pos)
          from unnest(receipts) with ordinality as h(job,pos)
            join public.catalog_generations j on j.id=h.job left join public.catalog_calls c on c.task=j.id
        ),'[]')) || case when species is null then '{}'::jsonb else jsonb_build_object('species',species) end
        order by line) filter (where target is not null) else '[]'::jsonb end) as detail
    from items group by id,number,submitted
  )
  select coalesce(jsonb_agg(detail order by number desc),'[]') into result from summaries;
  return result;
end $$;

create function public.advance_catalog_batch(session_hash text,target uuid,position_in_batch int,settings jsonb,
  proposal jsonb default null, retry jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item public.catalog_batch_rows;
  actor uuid;
  operation text := retry->>'requestId';
  prior public.catalog_batches;
  term text;
  identity_result jsonb;
  record_id text;
  previous public.catalog_generations;
  current_job uuid;
  part text := coalesce(retry->>'module','all');
  snapshot jsonb;
  generated jsonb;
  job uuid;
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  select b.names[position_in_batch],b.editor into term,actor from public.catalog_batches b
    join public.admin_sessions s on b.editor=s.grant_id where s.token_hash=session_hash and b.id=target;
  if term is null then return '"missing"'; end if;
  select * into strict item from public.catalog_batch_rows where batch=target and line=position_in_batch for update;

  if operation is not null then
    perform pg_advisory_xact_lock(hashtextextended(actor||':'||operation,0));
    select * into prior from public.catalog_batches where editor=actor and (id=operation::uuid or actions ? operation);
    if found then
      if prior.id=target and prior.actions->operation=retry then return '"unchanged"'; end if;
      return '"conflict"';
    end if;
  end if;

  if item.state='generated' then
    if retry is null then return '"unchanged"'; end if;
    select * into strict previous from public.catalog_generations where id=item.receipts[cardinality(item.receipts)];
    if previous.id is distinct from (retry->>'receipt')::uuid or previous.status='pending'
      or (previous.status='budget' and part<>previous.request->>'module')
      or (previous.status='complete' and not part=any(previous.failed)) then return '"conflict"'; end if;
    record_id := previous.species_id;
    snapshot := public.catalog_suggestions(session_hash,record_id);
    current_job := (snapshot#>>'{job,id}')::uuid;
    if (previous.status='complete' and current_job is distinct from previous.id)
      or (previous.status='budget' and (select id from public.catalog_generations
          where id=any(item.receipts) and status<>'budget' order by version desc limit 1) is distinct from current_job)
      then return '"conflict"'; end if;
  else
    if retry ? 'receipt' then return '"conflict"'; end if;
    if item.state<>'queued' and (item.state='duplicate' or retry is null) then return '"unchanged"'; end if;
    identity_result := public.catalog_identity(session_hash,term);
    if identity_result->>'status'='missing' and proposal is not null then
      identity_result := public.catalog_identity(session_hash,term,proposal,true);
    end if;
    item.species := identity_result#>'{records,0}';
    if identity_result->>'status'<>'created' then
      update public.catalog_batch_rows set
        state=case identity_result->>'status' when 'existing' then 'duplicate' when 'missing' then 'missing' else 'conflict' end,
        species=case when identity_result->>'status'='existing' then item.species end
        where batch=target and line=position_in_batch;
      if operation is not null then
        update public.catalog_batches set actions=actions||jsonb_build_object(operation,retry) where id=target;
      end if;
      return '"checked"';
    end if;
    record_id := item.species->>'speciesId';
    snapshot := public.catalog_suggestions(session_hash,record_id);
  end if;
  generated := public.catalog_suggestions(session_hash,record_id,
    jsonb_build_object('requestId',gen_random_uuid(),'version',snapshot#>'{draft,version}','module',part),
    item.species->'source',settings);
  job := coalesce(generated->>'start',generated#>>'{receipt,id}')::uuid;
  if job is null then
    if item.state='generated' then return '"conflict"'; end if;
    raise exception 'Invalid batch source or generation';
  end if;
  update public.catalog_batch_rows set state='generated',species=item.species,receipts=array_append(receipts,job)
    where batch=target and line=position_in_batch;
  if operation is not null then
    update public.catalog_batches set actions=actions||jsonb_build_object(operation,retry) where id=target;
  end if;
  if generated ? 'start' then return generated; end if;
  return '"budget"';
end $$;

revoke execute on function public.read_catalog_batches,public.advance_catalog_batch from public,anon,authenticated;
grant execute on function public.read_catalog_batches,public.advance_catalog_batch to service_role;
