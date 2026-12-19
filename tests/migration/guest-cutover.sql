-- Approve only the six synthetic submissions supplied by the fixture.
create temporary table approved as
  select jsonb_object_agg(observation_id, fingerprint) as manifest
  from rehearsal.samples where owner_id = :'guest' and submission_id = any(:'submissions'::uuid[]);

-- No observation is considered a sample solely because it belongs to a guest.
do $$
declare
  known jsonb := (select manifest from approved);
  report jsonb;
begin
  report := rehearsal.close_intake('{}');
  if report->'issues' is distinct from '{"unverified_sample":6}'::jsonb
      or exists (select from upgrade.guest_intake where closed_at is not null) then
    raise exception 'Unverified data must block cutover: %', report;
  end if;
  report := rehearsal.close_intake(known - (select id::text from original));
  if report->'issues' is distinct from '{"unverified_sample":1}'::jsonb
      or exists (select from upgrade.guest_intake where closed_at is not null) then
    raise exception 'Partially approved batch must not switch: %', report;
  end if;
  update auth.users set is_anonymous = false where id in (select owner_id from original);
  report := rehearsal.close_intake(known);
  if report->'issues' is distinct from '{"invalid_owner":1}'::jsonb
      or exists (select from upgrade.guest_intake where closed_at is not null) then
    raise exception 'A non-guest owner must block cutover: %', report;
  end if;
  update auth.users set is_anonymous = true where id in (select owner_id from original);
end $$;

savepoint reassigned;
insert into auth.users(id, is_anonymous) values (gen_random_uuid(), true) returning id as other \gset
update upgrade.observations set owner_id = :'other',
  photo_key = 'photos/' || :'other' || '/' || submission_id || '/' || upload_sha256
  where id in (select id from original);
do $$
declare report jsonb := rehearsal.close_intake((select manifest from approved));
begin
  if report->'issues' is distinct from '{"unverified_sample":1}'::jsonb
      or exists (select from upgrade.guest_intake where closed_at is not null) then
    raise exception 'Approval survived a change of owner: %', report;
  end if;
  if (select observation_id from rehearsal.problems((select manifest from approved)))
      is distinct from (select id from original) then
    raise exception 'Operator cannot identify the affected receipt';
  end if;
end $$;
rollback to reassigned;

savepoint missing;
delete from upgrade.pending_tasks where stage = 'queued';
delete from upgrade.observations where id in (select id from original);
do $$
declare report jsonb := rehearsal.close_intake((select manifest from approved));
begin
  if report->'issues' is distinct from '{"missing_receipt":1}'::jsonb
      or exists (select from upgrade.guest_intake where closed_at is not null) then
    raise exception 'A missing receipt must block cutover: %', report;
  end if;
end $$;
rollback to missing;

savepoint corrupt;
update upgrade.observations set photo_key = 'unrelated' where id in (select id from original);
update upgrade.cards set output_version = 'unapproved', artwork_key = 'unrelated';
delete from upgrade.pending_tasks where stage = 'queued';
do $$
declare report jsonb := rehearsal.close_intake((select manifest from approved));
begin
  if report->'issues' is distinct from
     '{"unverified_sample":2,"invalid_photo":1,"invalid_artwork":1,"non_sample_card":1,"invalid_task":1}'::jsonb
     or exists (select from upgrade.guest_intake where closed_at is not null) then
    raise exception 'Broken links or non-sample output must stop cutover: %', report;
  end if;
end $$;
rollback to corrupt;

do $$
declare
  prior record;
  closed timestamptz;
  known jsonb := (select manifest from approved);
begin
  select * into strict prior from original;
  perform rehearsal.close_intake(known);
  select closed_at into strict closed from upgrade.guest_intake where closed_at is not null;
  perform rehearsal.close_intake(known);
  if (select closed_at from upgrade.guest_intake) is distinct from closed then
    raise exception 'Repeat cutover changed the cutoff';
  end if;
  begin
    perform upgrade.receive_observation(prior.owner_id, gen_random_uuid(), repeat('c',64), 100);
    raise exception 'An old API accepted a new receipt after cutover';
  exception when insufficient_privilege then null;
  end;
  if (select id from upgrade.receive_observation(prior.owner_id, prior.submission_id,
      prior.upload_sha256, prior.upload_bytes)) is distinct from prior.id then
    raise exception 'Lost replay of the original receipt';
  end if;
end $$;

do $$
declare report jsonb := rehearsal.inventory((select manifest from approved));
begin
  if (report->>'anonymous_identities')::bigint is distinct from
      (select count(*) from auth.users where is_anonymous)
    or report - 'anonymous_identities' is distinct from '{"owners":1,"receipts":6,"photos":6,"tasks":6,"cards":1,
      "artworks":1,"unresolved_calls":4,"issues":{}}'::jsonb then
    raise exception 'Wrong or unsanitized inventory: %', report;
  end if;
  if exists (
    select observation_id::text || case when species_id is null then '/recognition' else '/illustration' end
      from tasks_before where stage in ('recognizing','drawing','review')
    except select call_id from rehearsal.unresolved_calls
  ) then raise exception 'Lost an unresolved call'; end if;
  if exists (table tasks_before except table upgrade.pending_tasks)
    or exists (table cards_before except table upgrade.cards)
    or exists (select from receipts_before b full join upgrade.observations o using(id)
        where to_jsonb(b) is distinct from (to_jsonb(o) - 'source_version'))
    or (select count(*) from upgrade.cards) <> 1
    or (select count(*) from upgrade.pending_tasks) <> 6 then
    raise exception 'Upgrade changed historical evidence';
  end if;
end $$;
select 'guest-upgrade';
