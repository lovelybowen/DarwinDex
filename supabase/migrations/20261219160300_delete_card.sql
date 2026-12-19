alter table public.card_collections rename to collection_ledger;
alter table public.collection_ledger add column deleted_at timestamptz;

create view public.card_collections with (security_invoker=true) as
  select card_id,player_id,species_id,method,collected_at,processed_at,game_day,read_at,receipt
  from public.collection_ledger where deleted_at is null
  with local check option;
revoke all on public.card_collections from public,anon,authenticated;
grant select,insert,update on public.card_collections to service_role;

alter table public.scan_tasks drop constraint scan_tasks_stage_check,
  add constraint scan_tasks_stage_check check (stage in
    ('queued','identifying','identified','unconfirmed','outside','paused','unknown','failed','discarded','deleted'));

alter table public.card_operations drop constraint card_operations_action_check,
  add column confirmed_copies integer,
  add constraint card_operations_action_check check (
    (action in ('save','discard') and confirmed_copies is null) or
    (action='delete' and confirmed_copies is not null and confirmed_copies>0));

create function public.delete_collected_card(owner_id uuid,session_hash text,target uuid,
    operation uuid,expected_copies integer)
returns jsonb language plpgsql set search_path='' as $$
declare
  item public.collection_ledger;
  prior public.card_operations;
  observation uuid;
  removed_at timestamptz;
  remaining uuid;
begin
  perform from public.players where id=owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return '{"code":"unauthorized"}'; end if;
  select * into item from public.collection_ledger where card_id=target and player_id=owner_id for update;
  if not found then return '{"code":"not_found"}'; end if;

  select * into prior from public.card_operations where player_id=owner_id and request_id=operation;
  if found then
    if prior.action<>'delete' or prior.card_id<>target or prior.confirmed_copies<>expected_copies then
      return '{"code":"conflict"}';
    end if;
  elsif exists(select from public.save_requests where player_id=owner_id and request_id=operation) then
    return '{"code":"conflict"}';
  else
    insert into public.card_operations(player_id,request_id,action,card_id,confirmed_copies)
      values(owner_id,operation,'delete',target,expected_copies);
  end if;
  if item.deleted_at is null then
    if expected_copies is distinct from (select card_count from public.dex_entries
        where player_id=owner_id and species_id=item.species_id) then
      return '{"code":"conflict"}';
    end if;
    removed_at:=clock_timestamp();
    select observation_id into strict observation from public.player_cards where id=target;
    update public.collection_ledger set deleted_at=removed_at,receipt='{}' where card_id=target;
    delete from public.discovery_locations where observation_id=observation;
    update public.scan_tasks set stage='deleted',identification=null
      where observation_id=observation and drawing='ready';
    if not found then raise exception 'Missing completed drawing'; end if;
    insert into public.card_discards(card_id,discarded_at) values(target,removed_at);
    delete from public.dex_entries where player_id=owner_id and species_id=item.species_id;
    insert into public.dex_entries(player_id,species_id,card_count,cover_id,unread_count)
      select player_id,species_id,count(*),(array_agg(card_id order by collected_at desc,card_id desc))[1],
        count(*) filter(where read_at is null)
      from public.card_collections where player_id=owner_id and species_id=item.species_id
      group by player_id,species_id;
  end if;
  select cover_id into remaining from public.dex_entries where player_id=owner_id and species_id=item.species_id;
  return jsonb_build_object('remaining',remaining,'deletedAt',coalesce(item.deleted_at,removed_at));
end $$;
revoke execute on function public.delete_collected_card from public,anon,authenticated;
grant execute on function public.delete_collected_card to service_role;

create or replace function public.pending_decision(owner_id uuid,session_hash text,browser_id uuid,
  target uuid,operation uuid,action text)
returns jsonb language plpgsql set search_path='' as $$
declare
  item public.player_cards;
  prior public.card_operations;
  discarded timestamptz;
  decision timestamptz;
begin
  perform from public.players where id=owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return '{"code":"unauthorized"}'; end if;
  select c.* into item from public.player_cards c join public.player_scans s on s.id=c.observation_id
    where c.id=target and s.player_id=owner_id and s.instance_id=browser_id for update of c;
  if not found then return '{"code":"not_found"}'; end if;
  if exists(select from public.collection_ledger where card_id=target and deleted_at is not null) then
    return '{"code":"not_found"}';
  end if;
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

create or replace function public.daily_budget(category text, day_key date) returns jsonb
language sql stable set search_path='' as $$
  with scans as (
    select r.observation_id,r.micros,c.id as card,a.method,
      coalesce(sum(i.actual_micros),0) as paid,
      count(*) filter (where i.actual_micros is null and i.status not in ('prepared','sent')) as pending
    from public.scan_reservations r
    left join public.scan_calls i using(observation_id)
    left join public.player_cards c using(observation_id)
    left join public.collection_ledger a on a.card_id=c.id
    where category='scan' and r.budget_day=day_key
    group by r.observation_id,c.id,a.method
  ), production as (
    select * from public.catalog_calls where category='catalog' and budget_day=day_key
  ), amounts as (
    select paid,greatest(0,micros-paid) as held,pending from scans
    union all
    select coalesce(actual_micros,0),case when actual_micros is null then reserved_micros else 0 end,
      (status='unknown')::int from production
  ), totals as (
    select coalesce(sum(paid),0) as used,
      coalesce(sum(held) filter(where pending=0),0) as reserved,
      coalesce(sum(held) filter(where pending>0),0) as reviewing,
      coalesce(sum(pending),0) as unknown_calls from amounts
  ), calls as (
    select i.step,i.attempt,i.actual_micros,i.actual_micros is null and i.status not in ('prepared','sent') as pending
      from public.scan_calls i join scans using(observation_id)
    union all
    select work,attempt,actual_micros,status='unknown' from production
  ), ledger as (
    select step,count(*) as calls,count(*) filter(where attempt>1) as retries,
      sum(actual_micros) as settled,count(*) filter(where pending) as unknown,
      count(*) filter(where actual_micros is null and not pending) as reserved
      from calls group by step
  )
  select jsonb_build_object(
    'revision',revision,'limitMicros',daily_limit_micros,'thresholds',thresholds,'email',notify_email,
    'settled',used,'reserved',reserved,'reviewing',reviewing,'unknownCalls',unknown_calls,
    'available',greatest(0,daily_limit_micros-used-reserved-reviewing),
    'limited',daily_limit_micros-used-reserved-reviewing < greatest(1,reserve_micros),
    'scans',(select count(*) from scans),'cards',(select count(card) from scans),
    'manual',(select count(*) from scans where method='manual'),
    'ledger',coalesce((select jsonb_agg(ledger order by step) from ledger),'[]'),
    'alerts',coalesce((select jsonb_agg(jsonb_build_object('threshold',threshold,
      'sentAt',sent_at,'claimed',claimed_at is not null) order by threshold)
      from public.budget_alerts where kind=category and budget_day=day_key),'[]'))
  from public.budget_policies cross join totals where kind=category;
$$;
