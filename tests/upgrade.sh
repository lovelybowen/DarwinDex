#!/usr/bin/env bash
# Exercise the old receipt and pending task across both schema versions, without
# touching the service's tables. Auth users are also rolled back.
set -euo pipefail
{
  echo 'begin; create schema upgrade;'
  sed 's/public\./upgrade./g' supabase/migrations/20261212000100_observation_queue.sql
  cat <<'SQL'
select gen_random_uuid() as guest, gen_random_uuid() as submission \gset
insert into auth.users(id) values (:'guest');
insert into upgrade.eligible_guests(owner_id) values (:'guest');
create temporary table original as
  select * from upgrade.receive_observation(:'guest', :'submission', repeat('a',64), 100);
SQL
  sed 's/public\./upgrade./g' supabase/migrations/20261212000200_discovery.sql
  cat <<'SQL'
do $$
declare prior record; replay record;
begin
  select * into strict prior from original;
  select * into strict replay from upgrade.receive_observation(
    prior.owner_id, prior.submission_id, prior.upload_sha256, prior.upload_bytes);
  if prior.id <> replay.id or prior.received_at <> replay.received_at or replay.status <> 'queued'
    or not exists (select from upgrade.pending_tasks where observation_id = prior.id and stage = 'queued')
    then raise exception 'Old receipt or task lost during upgrade'; end if;
end $$;
rollback;
SQL
} | docker exec -i supabase_db_darwindex-t01 psql -U postgres -v ON_ERROR_STOP=1
