create function public.receive_scan(
  owner_id uuid, session_hash text, browser_id uuid, submission uuid,
  digest text, size_bytes integer, asset_key text
) returns jsonb language plpgsql set search_path = '' as $$
declare
  zone text;
  decision timestamptz;
  balance jsonb;
  cost bigint;
  observation public.player_scans;
begin
  -- Serialize a player's receipts before looking for duplicates or taking a slot.
  select time_zone into zone from public.players where id = owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash) #>> '{player,id}')::uuid
     is distinct from owner_id then return '{"code":"unauthorized"}'; end if;

  select * into observation from public.player_scans
    where player_id = owner_id and submission_id = submission;
  if found then
    if observation.instance_id <> browser_id or observation.upload_sha256 <> digest
       or observation.upload_bytes <> size_bytes then
      return '{"code":"conflict"}';
    end if;
  else
    if exists (select from public.player_scans where player_id = owner_id
        and instance_id = browser_id and released_at is null) then
      return '{"code":"occupied"}';
    end if;

    -- Policy changes and all writers of the shared UTC budget take this lock.
    select reserve_micros into strict cost from public.scan_policy for update;
    decision := clock_timestamp();
    balance := public.scan_availability(owner_id, zone, decision);
    if balance->>'restriction' is not null then
      return jsonb_build_object('code',balance->>'restriction');
    end if;
    insert into public.player_scans(player_id, instance_id, submission_id, received_at, photo_key,
        upload_sha256, upload_bytes, game_day, remaining)
      values (owner_id, browser_id, submission, decision, asset_key,
        digest, size_bytes, (decision at time zone zone)::date, (balance->>'remaining')::integer - 1)
      returning * into observation;
    insert into public.scan_reservations(observation_id, budget_day, micros)
      values (observation.id, (decision at time zone 'UTC')::date, cost);
    insert into public.scan_tasks(observation_id) values (observation.id);
  end if;
  return jsonb_build_object('id', observation.id, 'submissionId', submission,
    'receivedAt', observation.received_at, 'remaining', observation.remaining,
    'photoKey', observation.photo_key);
end $$;
revoke execute on function public.receive_scan from public, anon, authenticated;
grant execute on function public.receive_scan to service_role;
