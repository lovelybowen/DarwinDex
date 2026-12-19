#!/usr/bin/env bash
# Exercise the old receipt and pending task across all schema versions, without
# touching the service's tables. Auth users are also rolled back.
set -euo pipefail
export LC_ALL=C
migrations=(supabase/migrations/*.sql)
# The two fixture injection points depend on the original schema versions.
[[ ${migrations[0]} == supabase/migrations/20261212000100_observation_queue.sql ]]
[[ ${migrations[1]} == supabase/migrations/20261212000200_discovery.sql ]]
rehearse_migration() {
  sed 's/public\./upgrade./g; s/guest_upgrade/rehearsal/g' "$1"
  echo
}
check_admin() {
  cat <<'SQL'
do $$
begin
  if exists (select from upgrade.admin_grants) or exists (select from upgrade.admin_sessions)
    or has_table_privilege('authenticated', 'upgrade.admin_grants', 'insert')
    or has_function_privilege('anon', 'upgrade.login_admin(uuid,uuid,text,text)', 'execute') then
    raise exception 'Unexpected administrator access after migration';
  end if;
end $$;
SQL
}
{
  echo 'begin; create schema upgrade;'
  for migration in "${migrations[@]}"; do
    rehearse_migration "$migration"
  done
  check_admin
  cat <<'SQL'
do $$
begin
  if rehearsal.close_intake('{}') - 'anonymous_identities' is distinct from
    '{"owners":0,"receipts":0,"photos":0,"tasks":0,"cards":0,"artworks":0,
      "unresolved_calls":0,"issues":{}}'::jsonb
    or exists (select from upgrade.species) then
    raise exception 'Unexpected sample data on clean install';
  end if;
  if has_schema_privilege('authenticated', 'rehearsal', 'usage')
    or has_schema_privilege('service_role', 'rehearsal', 'usage')
    or has_table_privilege('service_role', 'upgrade.guest_intake', 'update') then
    raise exception 'Application role can control guest cutover';
  end if;
end $$;
select 'clean-install';
rollback;
SQL

  echo 'begin; create schema upgrade;'
  rehearse_migration "${migrations[0]}"
  cat <<'SQL'
insert into auth.users(id, is_anonymous) values (:'guest', true);
insert into upgrade.eligible_guests(owner_id) values (:'guest');
create temporary table original as
  select * from upgrade.receive_observation(:'guest', (:'submissions'::uuid[])[1], :'digest', :'size');
SQL
  rehearse_migration "${migrations[1]}"
  cat tests/migration/legacy-tasks.sql
  for migration in "${migrations[@]:2}"; do
    rehearse_migration "$migration"
  done
  check_admin
  cat <<'SQL'
do $$
declare prior record; replay record;
begin
  select * into strict prior from original;
  select * into strict replay from upgrade.receive_observation(
    prior.owner_id, prior.submission_id, prior.upload_sha256, prior.upload_bytes);
  if replay.source_version <> 'guest-v0' or replay.photo_key <> prior.photo_key then
    raise exception 'Legacy source or photo reference lost';
  end if;
  if exists (select from upgrade.players) or exists (select from upgrade.player_sessions)
    or has_table_privilege('authenticated','upgrade.players','insert')
    or has_function_privilege('anon','upgrade.login_player(uuid,text,text,text,text)','execute') then
    raise exception 'Player access granted during guest upgrade';
  end if;
  if prior.id <> replay.id or prior.received_at <> replay.received_at or replay.status <> 'queued'
    or not exists (select from upgrade.pending_tasks where observation_id = prior.id and stage = 'queued')
    then raise exception 'Old receipt or task lost during upgrade'; end if;
end $$;
SQL
  cat tests/migration/guest-cutover.sql
  echo "select photo_key from upgrade.observations union all select artwork_key from upgrade.cards; rollback;"
} | node --import tsx tests/migration/upgrade-assets.ts
