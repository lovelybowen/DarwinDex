-- Retain the minimal disposition, scan usage and accounting links. No
-- discarded observation can be read through the active or collected routes.
create table public.card_discards (
  card_id uuid primary key references public.player_cards,
  discarded_at timestamptz not null,
  cleanup_at timestamptz not null default now(),
  cleaned_at timestamptz
);
create index due_discards on public.card_discards(cleanup_at) where cleaned_at is null;
create table public.card_operations (
  player_id uuid not null references public.players,
  request_id uuid not null,
  action text not null check (action in ('save','discard')),
  card_id uuid not null references public.player_cards,
  primary key(player_id,request_id)
);
alter table public.card_discards enable row level security;
alter table public.card_operations enable row level security;
revoke all on public.card_discards,public.card_operations from public,anon,authenticated;
alter table public.scan_tasks drop constraint scan_tasks_stage_check,
  add constraint scan_tasks_stage_check check (stage in
    ('queued','identifying','identified','unconfirmed','outside','paused','unknown','failed','discarded'));

create function public.pending_decision(owner_id uuid,session_hash text,browser_id uuid,
  target uuid,operation uuid,action text)
returns jsonb language plpgsql set search_path='' as $$
declare
  item public.player_cards;
  prior public.card_operations;
  discarded timestamptz;
  decision timestamptz;
begin
  -- Use exactly the collection lock order. A stale discard is never a delete.
  perform from public.players where id=owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return '{"code":"unauthorized"}'; end if;
  select c.* into item from public.player_cards c join public.player_scans s on s.id=c.observation_id
    where c.id=target and s.player_id=owner_id and s.instance_id=browser_id for update of c;
  if not found then return '{"code":"not_found"}'; end if;
  -- An operation binds the request ID to both the action and the card.
  -- Older saves only have a save_requests row. Checks never bind a new ID.
  select * into prior from public.card_operations where player_id=owner_id and request_id=operation;
  if found and (prior.card_id<>target or action not in ('check',prior.action)) then
    return '{"code":"conflict"}';
  end if;
  if exists(select from public.save_requests
      where player_id=owner_id and request_id=operation and (card_id<>target or action='discard')) then
    return '{"code":"conflict"}';
  end if;
  if action in ('save','discard') and prior.card_id is null then
    insert into public.card_operations(player_id,request_id,action,card_id) values(owner_id,operation,action,target);
  end if;
  select discarded_at into discarded from public.card_discards where card_id=target;
  if action='discard' and prior.card_id is null then
    if discarded is null and not exists(select from public.card_collections where card_id=target) then
      perform from public.player_scans where id=item.observation_id and released_at is null for update;
      if not found then raise exception 'Card no longer pending'; end if;
      decision:=clock_timestamp();
      if decision>=item.expires_at then
        perform public.collect_player_cards(owner_id,null);
      else
        discarded:=decision;
        insert into public.card_discards(card_id,discarded_at) values(target,discarded);
        -- drawing='ready' still counts as a scan. Never reverse the hold or
        -- write a collection, a reward or a carryover for a discarded card.
        update public.scan_tasks set stage='discarded',identification=null
          where observation_id=item.observation_id and drawing='ready';
        if not found then raise exception 'Missing completed drawing'; end if;
        update public.player_scans set released_at=decision where id=item.observation_id;
      end if;
    end if;
  end if;
  if discarded is not null then
    return jsonb_build_object('id',target,'status','discarded','original',false,
      'receipt',null,'expiresAt',item.expires_at,'discardedAt',discarded);
  end if;
  return public.card_decision(owner_id,session_hash,browser_id,target,
    case when action='discard' then null else operation end,action='save');
end $$;

-- A lease allows a subsequent scheduler tick to finish an interrupted sweep.
-- Recheck incoming objects once the original five-minute PUT cannot be reused.
create function public.claim_discard_cleanup(target uuid default null)
returns table(card uuid,observation uuid,photo text,art text,incoming text,final_pass boolean)
language sql set search_path='' as $$
  with due as (
    select card_id from public.card_discards
      where cleaned_at is null and cleanup_at<=now() and (target is null or card_id=target)
      order by cleanup_at limit 25 for update skip locked
  ), claimed as (
    update public.card_discards d set cleanup_at=now()+interval '1 minute'
      from due where d.card_id=due.card_id returning d.card_id
  )
  select c.id,s.id,s.photo_key,c.illustration_key,
    'incoming/players/' || s.player_id || '/' || s.submission_id || '/' || s.upload_sha256,
    now()>=s.received_at + interval '5 minutes'
    from claimed join public.player_cards c on c.id=claimed.card_id
    join public.player_scans s on s.id=c.observation_id
$$;
revoke execute on function public.pending_decision,public.claim_discard_cleanup from public,anon,authenticated;
grant execute on function public.pending_decision,public.claim_discard_cleanup to service_role;
