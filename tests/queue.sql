-- Run only on the disposable local database.
begin;
do $$
declare
  guest uuid := gen_random_uuid();
  submission uuid := gen_random_uuid();
  first_receipt record;
  replay record;
begin
  insert into auth.users (id, is_anonymous) values (guest, true);
  insert into public.eligible_guests (owner_id) values (guest);
  select * into strict first_receipt from public.receive_observation(guest, submission, repeat('a',64), 100);
  select * into strict replay from public.receive_observation(guest, submission, repeat('a',64), 100);
  if first_receipt.id <> replay.id or first_receipt.received_at <> replay.received_at
    or (select count(*) from public.pending_tasks where observation_id = replay.id) <> 1 then
    raise exception 'Replay changed the receipt or queue';
  end if;
end $$;
rollback;

-- Force failure at the last write. A second connection must never see a receipt.
begin;
alter table public.pending_tasks add constraint simulate_queue_failure check (false) not valid;
do $$
declare guest uuid := gen_random_uuid();
begin
  insert into auth.users (id, is_anonymous) values (guest, true);
  insert into public.eligible_guests (owner_id) values (guest);
  begin
    perform public.receive_observation(guest, gen_random_uuid(), repeat('b',64), 100);
    raise exception 'Queue failure went unnoticed';
  exception when check_violation then
    if exists (select from public.observations where owner_id = guest) then
      raise exception 'Orphan observation';
    end if;
  end;
end $$;
rollback;

-- Reject the final player outbox write. The slot, debit and reservation must all roll back.
begin;
alter table public.scan_tasks add constraint simulate_scan_failure check (false) not valid;
do $$
declare
  owner_id uuid := gen_random_uuid();
  address text := owner_id::text || '@example.test';
  held bigint := (select count(*) from public.scan_reservations);
begin
  insert into auth.users(id,email) values (owner_id,address);
  insert into public.player_admissions values (address);
  insert into public.players(id,identity_id,nickname,time_zone) values (owner_id,owner_id,'Scout','UTC');
  insert into public.player_sessions(token_hash,player_id) values ('test-scan',owner_id);
  begin
    perform public.receive_scan(owner_id,'test-scan',gen_random_uuid(),gen_random_uuid(),repeat('a',64),100,'synthetic');
    raise exception 'Expected the task write to fail';
  exception when check_violation then
    if exists (select from public.player_scans where player_id=owner_id)
       or (select count(*) from public.scan_reservations) <> held then
      raise exception 'Failed scan was partially accepted';
    end if;
  end;
end $$;
rollback;
