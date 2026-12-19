create index scan_received on public.player_scans(received_at desc,id desc);
create index cleaned_scan on public.private_cleanup(observation_id) where kind='outcome';

-- Financial records survive account scrubbing. Never derive them from the active-player directory.
create view public.scan_call_costs with (security_invoker=true) as
select i.observation_id,i.step,i.attempt,i.model,i.status,i.sent_at,i.reported_at,i.actual_micros,
  case when i.actual_micros is not null then 'settled'
       when i.status='prepared' then 'reserved'
       when i.status='sent' and t.settled_at is null and t.drawing is distinct from 'ready'
         and t.stage not in ('discarded','deleted') then 'reserved'
       else 'reviewing' end as billing
from public.scan_calls i join public.scan_tasks t using(observation_id);

create view public.scan_costs with (security_invoker=true) as
select r.observation_id,r.budget_day,coalesce(r.original_micros,r.micros) initial_micros,r.reconciled_at,
  fee.paid,fee.unknown,
  case when fee.unknown=0 then fee.held else 0 end reserved,
  case when fee.unknown>0 then fee.held else 0 end reviewing
from public.scan_reservations r
cross join lateral (
  select sum(actual_micros) paid,count(*) filter(where billing='reviewing') unknown,
    greatest(0,r.micros-coalesce(sum(actual_micros),0)) held
  from public.scan_call_costs where observation_id=r.observation_id
) fee;
revoke all on public.scan_call_costs,public.scan_costs from public,anon,authenticated;
grant select on public.scan_call_costs,public.scan_costs to service_role;

create or replace function public.daily_budget(category text, day_key date) returns jsonb
language sql stable set search_path='' as $$
  with scans as (
    select r.observation_id,r.paid,r.reserved,r.reviewing,r.unknown,c.id as card,a.method
    from public.scan_costs r
    left join public.player_cards c using(observation_id)
    left join public.collection_ledger a on a.card_id=c.id
    where category='scan' and r.budget_day=day_key
  ), production as (
    select * from public.catalog_calls where category='catalog' and budget_day=day_key
  ), amounts as (
    select paid,reserved,reviewing,unknown from scans
    union all
    select actual_micros,case when status='reserved' then reserved_micros else 0 end,
      case when status='unknown' then reserved_micros else 0 end,(status='unknown')::int from production
  ), totals as (
    select coalesce(sum(paid),0) as used,coalesce(sum(reserved),0) as reserved,
      coalesce(sum(reviewing),0) as reviewing,coalesce(sum(unknown),0) as unknown_calls from amounts
  ), calls as (
    select i.step,i.attempt,i.actual_micros,i.billing
      from public.scan_call_costs i join scans using(observation_id)
    union all
    select work,attempt,actual_micros,case when status='unknown' then 'reviewing' else status end from production
  ), ledger as (
    select step,count(*) as calls,count(*) filter(where attempt>1) as retries,
      sum(actual_micros) as settled,count(*) filter(where billing='reviewing') as unknown,
      count(*) filter(where billing='reserved') as reserved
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

-- The ledger survives deletion. A discard tombstone alone cannot identify the player's choice.
create view public.admin_scan_records with (security_invoker=true) as
select s.id,s.player_id,s.received_at,s.game_day,s.allowance_kind,p.time_zone,p.nickname,
  t.stage,t.result_reason,t.settled_at,coalesce(t.settlement,case when c.id is null then 'reserved' else 'used' end) balance,
  cr.game_day credit_day,c.id card_id,c.created_at ready_at,l.collected_at saved_at,l.deleted_at,
  case when l.card_id is null then d.discarded_at end discarded_at,
  case when l.card_id is not null then l.method when d.card_id is not null then 'discarded'
    when c.id is not null then 'pending' when t.settled_at is null then 'processing' else 'no_card' end outcome,
  coalesce(t.result_species,t.identification)->'commonName' labels,
  coalesce(t.result_species,t.identification)->>'scientificName' scientific_name,t.species_id,
  d.card_id is null and t.stage not in ('discarded','deleted') and t.cleanup_queued_at is null
    and (t.settled_at is null or now()<t.settled_at+interval '22 hours') readable,
  coalesce(d.cleaned_at,q.cleaned_at) cleaned_at,
  r.budget_day,r.initial_micros,r.reconciled_at,r.paid,coalesce(r.unknown,0) as unknown,r.reserved,r.reviewing
from public.player_scans s
join public.players p on p.id=s.player_id and p.deleted_at is null
join auth.users u on u.id=p.identity_id and u.deleted_at is null
join public.scan_tasks t on t.observation_id=s.id
left join public.player_cards c on c.observation_id=s.id
left join public.collection_ledger l on l.card_id=c.id and l.player_id=s.player_id
left join public.card_discards d on d.card_id=c.id
left join public.scan_credits cr on cr.player_id=s.player_id and cr.source='carryover' and cr.source_id=s.id
left join public.scan_costs r on r.observation_id=s.id
left join public.private_cleanup q on q.observation_id=s.id and q.kind='outcome';
revoke all on public.admin_scan_records from public,anon,authenticated,service_role;

create function public.scan_summary(item public.admin_scan_records)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('scanId',item.id,'playerId',item.player_id,'receivedAt',item.received_at,
    'cursor',(to_jsonb(item.received_at)#>>'{}')||'|'||item.id,'name',item.labels,
    'scientificName',item.scientific_name,'speciesId',item.species_id,'outcome',item.outcome,
    'deletedAt',item.deleted_at,'reason',item.result_reason,'balance',item.balance,
    'paid',item.paid,'unknown',item.unknown,
    'reviewing',item.reviewing,'reserved',item.reserved)
$$;

create function public.admin_scans(session_hash text, search_text text, day_filter text,
  outcome_filter text, species_filter text, before_time timestamptz, before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  return (
    with matches as (
      select id,received_at,species_id from public.admin_scan_records a
      where (search_text='' or starts_with(a.id::text,lower(search_text)) or starts_with(a.player_id::text,lower(search_text)))
        and (day_filter='' or (received_at at time zone 'UTC')::date=nullif(day_filter,'')::date)
        and (outcome_filter='' or outcome=outcome_filter or result_reason=outcome_filter
          or (outcome_filter='deleted' and deleted_at is not null))
    ), filtered as (
      select id,received_at from matches where species_filter='' or species_id=species_filter
    ), page as (
      select id from filtered where (received_at,id)<(before_time,before_id)
        order by received_at desc,id desc limit 8
    )
    select jsonb_build_object('total',count(*),'first',count(*) filter(where (received_at,id)>=(before_time,before_id)),
      'filters',jsonb_build_object('q',search_text,'day',day_filter,'outcome',outcome_filter,'species',species_filter),
      'species',array(select distinct species_id from matches where species_id is not null order by 1),
      'items',array(select public.scan_summary(a) from page join public.admin_scan_records a using(id)
        order by a.received_at desc,a.id desc))
    from filtered
  );
end $$;

create function public.admin_scan(session_hash text,target uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  return coalesce((
    select public.scan_summary(a)||jsonb_build_object('nickname',nickname,'timeZone',time_zone,
      'gameDay',game_day,'creditDay',credit_day,'allowance',allowance_kind,'stage',stage,'settledAt',settled_at,
      'cardId',card_id,'readyAt',ready_at,'savedAt',saved_at,'discardedAt',discarded_at,
      'readable',readable,'cleanedAt',cleaned_at,'budgetDay',budget_day,'initialMicros',initial_micros,
      'reconciledAt',reconciled_at,'calls',array(
        select jsonb_build_object('step',step,'attempt',attempt,'model',model,'status',status,
          'sentAt',sent_at,'reportedAt',reported_at,'actualMicros',actual_micros,'billing',billing)
        from public.scan_call_costs where observation_id=target order by step,attempt))
    from public.admin_scan_records a where id=target
  ),'"not_found"'::jsonb);
end $$;

create table public.original_views (
  id uuid primary key default gen_random_uuid(),
  administrator uuid,
  observation_id uuid not null,
  occurred_at timestamptz not null default clock_timestamp(),
  result text not null check(result in ('denied','unavailable','failed','viewed'))
);
create index on public.original_views(occurred_at);
alter table public.original_views enable row level security;
revoke all on public.original_views from public,anon,authenticated,service_role;

-- Record a failed attempt before touching storage. Only a second live access check can mark it viewed.
create function public.admin_scan_asset(session_hash text,target uuid,original boolean,
  request_id uuid,phase text)
returns text language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  object_key text;
  result_code text;
begin
  if public.read_admin_session(session_hash,false) is not null then
    select grant_id into actor from public.admin_sessions where token_hash=session_hash;
    select case when original then s.photo_key else c.illustration_key end into object_key
      from public.admin_scan_records a join public.player_scans s on s.id=a.id
      left join public.player_cards c on c.id=a.card_id where a.id=target and a.readable;
  end if;
  result_code:=case when actor is null then 'denied' when object_key is null or phase='missing' then 'unavailable'
    when phase='loaded' then 'viewed' else 'failed' end;
  if original then
    if phase='start' then
      insert into public.original_views(id,administrator,observation_id,result) values(request_id,actor,target,result_code);
    else
      update public.original_views set result=result_code where id=request_id and observation_id=target
        and result='failed' and (administrator=actor or actor is null);
      if not found then return 'denied'; end if;
    end if;
  end if;
  return case when actor is null then 'denied' when phase='missing' then null else object_key end;
end $$;

alter function public.prepare_private_cleanup(timestamptz) rename to prepare_asset_cleanup;
revoke execute on function public.prepare_asset_cleanup from service_role;
create function public.prepare_private_cleanup(cutoff timestamptz default now())
returns timestamptz language plpgsql security definer set search_path='' as $$
begin
  delete from public.original_views where occurred_at<=cutoff-interval '365 days';
  return public.prepare_asset_cleanup(cutoff);
end $$;
revoke execute on function public.scan_summary,public.admin_scans,public.admin_scan,public.admin_scan_asset,
  public.prepare_private_cleanup from public,anon,authenticated;
grant execute on function public.admin_scans,public.admin_scan,public.admin_scan_asset,
  public.prepare_private_cleanup to service_role;
