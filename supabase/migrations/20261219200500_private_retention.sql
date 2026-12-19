create table public.private_cleanup (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('upload','staged','outcome','feedback','account','avatar','receipt')),
  player_id uuid,
  objects text[] not null,
  observation_id uuid,
  asset_id uuid,
  due_at timestamptz not null,
  retry_at timestamptz,
  attempts integer not null default 0,
  cleaned_at timestamptz
);
create index private_due on public.private_cleanup(coalesce(retry_at,due_at),id) where cleaned_at is null;
create index private_owner on public.private_cleanup(player_id) where cleaned_at is null;
create unique index staged_object on public.private_cleanup((objects[1]))
  where kind in ('upload','staged') and cleaned_at is null;
alter table public.private_cleanup enable row level security;
revoke all on public.private_cleanup from public,anon,authenticated;

alter table public.player_deletions drop constraint player_deletions_player_id_fkey,
  add column scrubbed_at timestamptz, add column cleaned_at timestamptz;
alter table public.player_scans alter column player_id drop not null,
  alter column upload_sha256 drop not null, alter column upload_bytes drop not null,
  add constraint private_upload_owner check (
    (player_id is not null and upload_sha256 is not null and upload_bytes is not null)
    or (player_id is null and released_at is not null and upload_sha256 is null and upload_bytes is null)
  );
alter table public.catalog_calls add column created_at timestamptz;
update public.catalog_calls set created_at=(budget_day+1)::timestamp at time zone 'UTC';
alter table public.catalog_calls alter column created_at set not null, alter column created_at set default now();
alter table public.collection_ledger alter column player_id drop not null;
alter table public.scan_tasks add column cleanup_queued_at timestamptz;
create index pending_outcomes on public.scan_tasks(settled_at)
  where settled_at is not null and cleanup_queued_at is null;

create function public.stage_private_upload(owner_id uuid, object_key text, incoming boolean)
returns boolean language plpgsql set search_path='' as $$
begin
  perform from public.players where id=owner_id and deleted_at is null for share;
  if not found then return false; end if;
  if not starts_with(object_key,(case when incoming then 'incoming/' else 'photos/' end)
    ||'players/'||owner_id||'/') then raise exception 'Invalid upload path'; end if;
  insert into public.private_cleanup as q(kind,player_id,objects,due_at)
    values(case when incoming then 'upload' else 'staged' end,owner_id,array[object_key],now()+interval '22 hours')
    on conflict ((objects[1])) where kind in ('upload','staged') and cleaned_at is null
    do update set due_at=q.due_at where q.due_at>now()+interval '5 minutes' and q.retry_at is null;
  return found;
end $$;

create function public.adopt_scan_photo() returns trigger language plpgsql set search_path='' as $$
begin
  if starts_with(new.photo_key,'photos/players/'||new.player_id||'/v1/') then
    delete from public.private_cleanup where kind='staged' and objects[1]=new.photo_key
      and player_id=new.player_id and cleaned_at is null and retry_at is null;
    if not found then raise exception 'Upload expired'; end if;
  end if;
  if starts_with(new.photo_key,'photos/players/') then
    insert into public.private_cleanup(kind,player_id,objects,due_at)
      values('upload',new.player_id,
        array['incoming/players/'||new.player_id||'/'||new.submission_id||'/'||new.upload_sha256],
        new.received_at+interval '22 hours') on conflict do nothing;
  end if;
  return null;
end $$;
create trigger adopt_scan_photo after insert on public.player_scans
  for each row execute function public.adopt_scan_photo();

insert into public.private_cleanup(kind,player_id,objects,due_at)
  select 'upload',player_id,array['incoming/players/'||player_id||'/'||submission_id||'/'||upload_sha256],
    received_at+interval '22 hours' from public.player_scans;

create function public.retire_feedback(cutoff timestamptz, owner_id uuid)
returns void language sql set search_path='' as $$
  with expired as (
    delete from public.feedback_attachments
    where case when owner_id is null then
      expires_at<=cutoff or (request_id is null and expires_at<=cutoff+interval '2 hours')
      else player_id=owner_id end returning *
  )
  insert into public.private_cleanup(kind,player_id,asset_id,objects,due_at)
    select 'feedback',player_id,id,array['feedback/'||player_id||'/'||id],least(expires_at,cutoff) from expired;
$$;

create function public.scrub_deleted_player(owner_id uuid, cutoff timestamptz)
returns void language plpgsql set search_path='' as $$
declare
  account uuid;
  mailbox text;
begin
  select p.identity_id,lower(u.email) into strict account,mailbox from public.players p
    join auth.users u on u.id=p.identity_id where p.id=owner_id and p.deleted_at is not null
    for update of p,u;

  update public.private_cleanup set due_at=least(due_at,cutoff)
    where player_id=owner_id and cleaned_at is null;
  update public.card_discards d set cleanup_at='infinity'
    from public.player_cards c join public.player_scans s on s.id=c.observation_id
    where s.player_id=owner_id and d.card_id=c.id and d.cleaned_at is null;
  insert into public.private_cleanup(kind,player_id,objects,observation_id,due_at)
    select 'account',owner_id,array[s.photo_key,coalesce(c.illustration_key,'illustrations/players/'||s.id),
      'incoming/players/'||owner_id||'/'||s.submission_id||'/'||s.upload_sha256],
      s.id,cutoff from public.player_scans s left join public.player_cards c on c.observation_id=s.id
    where s.player_id=owner_id;

  with retired as (delete from public.player_avatars where player_id=owner_id returning *)
    insert into public.private_cleanup(kind,player_id,objects,due_at)
      select 'avatar',owner_id,array['avatars/players/'||owner_id||'/'||id],cutoff from retired where official is null;
  perform public.retire_feedback(cutoff,owner_id);
  delete from public.player_feedback where player_id=owner_id;
  delete from public.discovery_locations where observation_id in
    (select id from public.player_scans where player_id=owner_id);
  delete from public.save_requests where player_id=owner_id;
  delete from public.card_operations where player_id=owner_id;
  delete from public.dex_entries where player_id=owner_id;
  delete from public.first_discoveries where player_id=owner_id;
  delete from public.xp_events where player_id=owner_id;
  delete from public.exploration_days where player_id=owner_id;
  delete from public.player_growth where player_id=owner_id;
  delete from public.scan_credits where player_id=owner_id;
  delete from public.collection_events where card_id in
    (select card_id from public.collection_ledger where player_id=owner_id);
  update public.collection_ledger set player_id=null,receipt='{}',read_at=null,
    deleted_at=coalesce(deleted_at,cutoff) where player_id=owner_id;
  update public.scan_tasks set stage='deleted',identification=null,species_id=null,release_id=null,
    workflow_id=null,alerted_at=null where observation_id in
    (select id from public.player_scans where player_id=owner_id) and settled_at is null;
  update public.scan_tasks set result_species=null,workflow_id=null,alerted_at=null,cleanup_queued_at=cutoff
    where observation_id in (select id from public.player_scans where player_id=owner_id);
  update public.player_scans set player_id=null,instance_id=gen_random_uuid(),submission_id=gen_random_uuid(),
    photo_key='removed/'||id,upload_sha256=null,upload_bytes=null where player_id=owner_id;
  delete from public.player_admissions where email=mailbox;
  delete from public.players where id=owner_id;
  perform from public.admin_grants where email=mailbox for share;
  if not found then
    delete from auth.users where id=account;
  end if;
  update public.player_deletions set scrubbed_at=cutoff where player_id=owner_id;
end $$;

create function public.retire_billed_receipt() returns trigger language plpgsql set search_path='' as $$
begin
  insert into public.private_cleanup(kind,player_id,objects,due_at)
    select 'receipt',s.player_id,array['fixtures/receipts/'||new.call_id],clock_timestamp()
    from public.player_scans s join public.scan_tasks t on t.observation_id=s.id
    where s.id=new.observation_id and (t.stage in ('deleted','discarded') or t.cleanup_queued_at is not null);
  return null;
end $$;
create trigger retire_billed_receipt after update of actual_micros on public.scan_calls
  for each row when (new.channel='controlled' and old.actual_micros is null and new.actual_micros is not null)
  execute function public.retire_billed_receipt();

alter table public.category_changes alter column saved_at drop not null;

alter table public.catalog_availability_events
  alter column administrator drop not null,
  alter column action drop not null,
  alter column base_version drop not null,
  add column replay_key bytea,
  add constraint availability_receipt check (
    (replay_key is null and num_nonnulls(administrator,action,base_version)=3)
    or (replay_key is not null and result='applied' and num_nonnulls(administrator,action,base_version)=0)
  );
create index availability_expiry on public.catalog_availability_events(finished_at) where replay_key is null;

create function public.availability_replay_key(request uuid, actor uuid, operation text, base integer)
returns bytea language sql immutable strict set search_path='' as $$
  select sha256(uuid_send(request)||uuid_send(actor)||int4send(base)||convert_to(operation,'UTF8'))
$$;
revoke execute on function public.availability_replay_key from public,anon,authenticated,service_role;

create or replace function public.change_availability(session_hash text, action_name text, input jsonb)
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
    if (receipt.species_id,receipt.revision) is distinct from (target,expected) or
        coalesce(receipt.replay_key,public.availability_replay_key(request,receipt.administrator,receipt.action,receipt.base_version))
          is distinct from public.availability_replay_key(request,actor,action_name,base)
      then return '{"status":"conflict"}'; end if;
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

create function public.prepare_private_cleanup(cutoff timestamptz default now())
returns timestamptz language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid;
begin
  for owner_id in select player_id from public.player_deletions
    where scrubbed_at is null and requested_at<=cutoff-interval '10 minutes'
    order by requested_at for update skip locked
  loop
    perform public.scrub_deleted_player(owner_id,cutoff);
  end loop;

  perform public.retire_feedback(cutoff,null);
  delete from public.player_feedback where expires_at<=cutoff;

  with ended as (
    update public.scan_tasks set cleanup_queued_at=cutoff where settled_at<=cutoff-interval '22 hours'
      and cleanup_queued_at is null returning observation_id,settled_at
  )
  insert into public.private_cleanup(kind,player_id,objects,observation_id,due_at)
    select 'outcome',s.player_id,array[s.photo_key,'illustrations/players/'||s.id],s.id,
      ended.settled_at+interval '22 hours' from ended join public.player_scans s on s.id=ended.observation_id;

  update public.scan_tasks t set workflow_id=null,alerted_at=null from public.player_scans s
    where s.id=t.observation_id and (t.workflow_id is not null or t.alerted_at is not null)
      and s.released_at<=cutoff-interval '30 days';
  update public.scan_calls set sent_at=null,reported_at=null
    where created_at<=cutoff-interval '30 days' and actual_micros is not null
      and (sent_at is not null or reported_at is not null);
  delete from public.scan_reservations r using public.player_scans s
    where r.observation_id=s.id and r.reconciled_at is not null and s.released_at is not null
      and s.received_at<=cutoff-interval '365 days'
      and not exists(select from public.scan_calls c where c.observation_id=s.id
        and (c.created_at>cutoff-interval '365 days' or c.actual_micros is null));
  with expired as (
    delete from public.scan_calls c using public.player_scans s
      where c.observation_id=s.id and s.released_at is not null and c.actual_micros is not null
        and c.created_at<=cutoff-interval '365 days'
        and not exists(select from public.scan_reservations where observation_id=s.id)
      returning s.player_id,c.call_id,c.channel
  )
  insert into public.private_cleanup(kind,player_id,objects,due_at)
    select 'receipt',player_id,array['fixtures/receipts/'||call_id],cutoff
    from expired where channel='controlled';
  delete from public.catalog_calls where status='settled' and created_at<=cutoff-interval '365 days';
  delete from public.budget_changes where occurred_at<=cutoff-interval '365 days';
  delete from public.budget_alerts where budget_day+365<=(cutoff at time zone 'UTC')::date;
  delete from public.category_changes where request_id is null and saved_at<=cutoff-interval '365 days';
  update public.category_changes set saved_at=null,settings=settings-'id'-'version'
    where request_id is not null and saved_at<=cutoff-interval '365 days';
  delete from public.catalog_releases where status in ('failed','blocked') and finished_at<=cutoff-interval '365 days';
  delete from public.catalog_availability_events where result<>'applied' and finished_at<=cutoff-interval '365 days';
  update public.catalog_availability_events set
    replay_key=public.availability_replay_key(request_id,administrator,action,base_version),
    administrator=null,action=null,base_version=null
    where result='applied' and replay_key is null and finished_at<=cutoff-interval '365 days';
  delete from public.player_codes where issued_at<=cutoff-interval '10 minutes';
  delete from public.deletion_challenges where issued_at<=cutoff-interval '10 minutes';
  delete from public.email_verification_locks where expires_at<=cutoff;
  delete from public.private_cleanup where cleaned_at<=cutoff-interval '365 days';
  delete from public.player_deletions where cleaned_at<=cutoff-interval '365 days';

  return cutoff;
end $$;

create function public.claim_private_cleanup(cutoff timestamptz)
returns setof public.private_cleanup language sql set search_path='' as $$
  with due as (
    select id from public.private_cleanup where cleaned_at is null and coalesce(retry_at,due_at)<=cutoff
      order by coalesce(retry_at,due_at),id limit 50 for update skip locked
  )
  update public.private_cleanup q set retry_at=cutoff+interval '1 minute', attempts=attempts+1
    from due where q.id=due.id returning q.*;
$$;

create function public.finish_private_cleanup(completed uuid[], finished timestamptz default clock_timestamp())
returns void language plpgsql set search_path='' as $$
begin
  update public.card_discards d set cleaned_at=finished
    from public.player_cards c join public.private_cleanup q using(observation_id)
    where q.kind='account' and q.id=any(completed) and d.card_id=c.id and d.cleaned_at is null;
  update public.private_cleanup set cleaned_at=finished,objects='{}',player_id=null,retry_at=null
    where id=any(completed) and cleaned_at is null;
  update public.player_deletions d set cleaned_at=finished where scrubbed_at is not null and cleaned_at is null
    and not exists(select from public.private_cleanup q where q.player_id=d.player_id);
end $$;

revoke execute on function public.stage_private_upload,public.adopt_scan_photo,public.scrub_deleted_player,
  public.retire_feedback,public.retire_billed_receipt,
  public.prepare_private_cleanup,public.claim_private_cleanup,public.finish_private_cleanup
  from public,anon,authenticated,service_role;
grant execute on function public.stage_private_upload,public.prepare_private_cleanup,
  public.claim_private_cleanup,public.finish_private_cleanup to service_role;
