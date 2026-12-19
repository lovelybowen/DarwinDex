-- A controlled card and four calls whose external outcome is unknown.
insert into upgrade.species values ('test-001', 'Felis catus', '家猫', 'Cat', '', '', true);
insert into upgrade.observations(id,owner_id,submission_id,upload_sha256,upload_bytes,photo_key)
  select case when n = 6 then :'ready'::uuid else gen_random_uuid() end,
    :'guest', submission, :'digest', :'size', 'photos/' || :'guest' || '/' || submission || '/' || :'digest'
  from unnest(:'submissions'::uuid[]) with ordinality as sample(submission, n)
  where n > 1;
insert into upgrade.pending_tasks(observation_id,stage,species_id,dispatched_at)
  select o.id, stage, species, clock_timestamp()
  from (values (2,'recognizing',null), (3,'drawing','test-001'),
               (4,'review',null), (5,'review','test-001'), (6,'drawing','test-001')) as t(n,stage,species)
    join upgrade.observations o on o.submission_id = (:'submissions'::uuid[])[n];
select upgrade.issue_card(:'ready', 'illustrations/' || :'ready' || '/illustration.png', 'controlled-D-1') \gset
create temporary table receipts_before as table upgrade.observations;
create temporary table tasks_before as table upgrade.pending_tasks;
create temporary table cards_before as table upgrade.cards;
