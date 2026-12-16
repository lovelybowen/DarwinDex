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
