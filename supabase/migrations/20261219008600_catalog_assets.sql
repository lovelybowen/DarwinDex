create table public.catalog_asset_revisions (
  species_id text not null,
  version integer not null,
  primary key (species_id,version),
  editor uuid not null,
  created_at timestamptz not null default now(),
  action text not null check (action in ('upload','draw','select','range','hide')),
  selected jsonb,
  candidate jsonb,
  distribution jsonb
);
create table public.catalog_drawings (
  id uuid primary key default gen_random_uuid(),
  species_id text not null,
  version integer not null,
  editor uuid not null,
  request_id uuid not null,
  unique (editor,request_id),
  created_at timestamptz not null default now(),
  status text not null default 'drawing' check (status in ('drawing','ready','failed','superseded','budget'))
);
create index on public.catalog_drawings(species_id,created_at desc);
alter table public.catalog_asset_revisions enable row level security;
alter table public.catalog_drawings enable row level security;
revoke all on public.catalog_asset_revisions, public.catalog_drawings from public,anon,authenticated;

create function public.catalog_assets(session_hash text,target text,changes jsonb default null)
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
    elsif operation='select' and (snapshot.candidate->>'illustration' is null or snapshot.candidate->>'silhouette' is null) then
      outcome := 'conflict';
    else
      case operation
        when 'upload' then snapshot.candidate := coalesce(snapshot.candidate,snapshot.selected-'rights','{}') || (changes->'files');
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

create function public.finish_catalog_drawing(task_id uuid, files jsonb default null, charge bigint default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  job public.catalog_drawings;
  snapshot public.catalog_asset_revisions;
  result text := 'failed';
begin
  select * into strict job from public.catalog_drawings where id=task_id for update;
  if job.status<>'drawing' then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('catalog:'||job.species_id,0));
  perform public.report_catalog_cost(job.id,'artwork',1,charge);
  if files is not null then
    select * into snapshot from public.catalog_asset_revisions where species_id=job.species_id order by version desc limit 1;
    if coalesce(snapshot.version,0)=job.version then
      insert into public.catalog_asset_revisions(species_id,version,editor,action,selected,candidate,distribution)
        values(job.species_id,job.version+1,job.editor,'draw',snapshot.selected,files,snapshot.distribution);
      result := 'ready';
    else
      result := 'superseded';
    end if;
  end if;
  update public.catalog_drawings set status=result where id=job.id;
end $$;

revoke execute on function public.catalog_assets,public.finish_catalog_drawing from public,anon,authenticated;
grant execute on function public.catalog_assets,public.finish_catalog_drawing to service_role;
