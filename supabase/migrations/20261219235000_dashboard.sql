-- Only foreground session opens advance this day. Polling, jobs and ordinary session renewals do not.
alter table public.players add column last_visit_day date;
create function public.open_player_session(session_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  profile jsonb;
  today date := (now() at time zone 'UTC')::date;
begin
  perform from public.players p join public.player_sessions s on s.player_id=p.id
    where s.token_hash=session_hash and p.last_visit_day is distinct from today for update of p;
  profile := public.read_player_session(session_hash);
  if profile is not null then
    update public.players set last_visit_day=today
      where id=(profile#>>'{player,id}')::uuid and (last_visit_day is null or last_visit_day<today);
  end if;
  return profile;
end $$;

-- Preserve the registration count after privacy cleanup without retaining any account identifier.
create table public.retired_registrations (
  day date primary key,
  registrations bigint not null
);
alter table public.retired_registrations enable row level security;
revoke all on public.retired_registrations from public,anon,authenticated,service_role;

create function public.count_retired_registration()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.retired_registrations values ((old.joined_at at time zone 'UTC')::date,1)
    on conflict(day) do update set registrations=public.retired_registrations.registrations+1;
  return old;
end $$;
create trigger count_retired_registration after delete on public.players
  for each row execute function public.count_retired_registration();

create index on public.collection_ledger(collected_at);
create index on public.player_cards(created_at);

create function public.dashboard_report(cutoff timestamptz, days integer)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  today date;
  first_day date;
  midnight timestamptz;
  period_start timestamptz;
begin
  today := (cutoff at time zone 'UTC')::date;
  first_day := today-days+1;
  midnight := today::timestamp at time zone 'UTC';
  period_start := first_day::timestamp at time zone 'UTC';
  return (
    with registrations as (
      select (joined_at at time zone 'UTC')::date as day,count(*) n
      from public.players where joined_at<=cutoff group by 1
      union all
      select day,registrations from public.retired_registrations where day<=today
    ), activity as (
      select count(*) filter(where last_visit_day=today) dau,
        count(*) filter(where last_visit_day between today-29 and today) mau,
        count(*) filter(where last_visit_day=today and joined_at>=midnight-interval '24 hours'
          and joined_at<midnight) returned
      from public.players
    ), received as (
      select (received_at at time zone 'UTC')::date as day,count(*) scans
      from public.player_scans where received_at between period_start and cutoff group by 1
    ), costs as (
      select budget_day as day,sum(paid) paid,sum(unknown) unknown,sum(reserved) reserved
      from public.scan_costs where budget_day between first_day and today group by 1
    ), series as (
      select day,coalesce((select sum(n) from registrations r where r.day=d.day),0) as players,
        coalesce(scans,0) scans,
        case when unknown>0 or reserved>0 then nullif(paid,0) else coalesce(paid,0) end settled,
        coalesce(unknown,0) as unknown,coalesce(reserved,0) as reserved
      from (select first_day+i as day from generate_series(0,days-1) i) d
      left join received using(day) left join costs using(day)
    ), tasks as (
      select s.received_at,coalesce(c.created_at,t.settled_at) finished_at,
        t.result_reason,t.species_id,t.alerted_at,t.stage,t.drawing,c.id card,
        (select i.status from public.scan_calls i where i.observation_id=s.id and i.step='illustration'
          order by i.attempt desc limit 1) illustration
      from public.player_scans s join public.scan_tasks t on t.observation_id=s.id
        left join public.player_cards c on c.observation_id=s.id
      where s.received_at between midnight and cutoff
    ), processing as (
      select count(*) received,count(finished_at) finished,
        count(*) filter(where finished_at is not null and (card is not null or species_id is not null
          or result_reason in ('outside','paused') or illustration is not null)) identified,
        count(card) generated,
        count(*) filter(where illustration='saved' or card is not null or
          (finished_at is not null and (illustration='failed' or
            (result_reason='failed' and illustration in ('not_sent','rejected'))))) illustrations,
        count(*) filter(where illustration='saved' or card is not null) illustrated,
        avg(extract(epoch from finished_at-received_at)) seconds,
        count(*) filter(where result_reason='failed' or (finished_at is null and
          (stage='unknown' or drawing='unknown' or alerted_at is not null))) exceptions
      from tasks
    ), cohort as (
      select count(*) made,count(*) filter(where l.method='manual') manual,
        count(*) filter(where l.method='automatic') automatic,
        count(*) filter(where l.card_id is null and d.card_id is not null) discarded,
        count(*) filter(where l.card_id is null and d.card_id is null and t.stage<>'deleted') pending,
        count(*) filter(where l.card_id is null and d.card_id is null and t.stage='deleted') cancelled
      from public.player_cards c join public.scan_tasks t on t.observation_id=c.observation_id
        left join public.collection_ledger l on l.card_id=c.id
        left join public.card_discards d on d.card_id=c.id
      where c.created_at between midnight and cutoff
    ), saves as (
      select count(*) total,count(*) filter(where l.deleted_at is null and p.id is not null and p.deleted_at is null) held,
        count(*) filter(where l.method='manual') manual,count(*) filter(where l.method='automatic') automatic,
        count(*) filter(where l.method='manual' and collected_at>=midnight) as "todayManual",
        count(*) filter(where l.method='automatic' and collected_at>=midnight) as "todayAutomatic"
      from public.collection_ledger l left join public.players p on p.id=l.player_id where collected_at<=cutoff
    ), popular as (
      select l.species_id, count(distinct l.player_id) players
      from public.collection_ledger l
      where l.collected_at between period_start and cutoff and l.player_id is not null
      group by l.species_id order by players desc,l.species_id limit 10
    ), feedback as (
      select count(*) n,max(f.created_at) latest
      from public.player_feedback f join public.players p on p.id=f.player_id and p.deleted_at is null
        join auth.users u on u.id=p.identity_id and u.deleted_at is null
      where f.created_at between midnight and cutoff and f.expires_at>cutoff
    )
    select jsonb_build_object(
      'asOf',cutoff,'day',today,'firstDay',first_day,
      'registered',coalesce((select sum(n) from registrations),0),
      'yesterday',coalesce((select sum(n) from registrations where day=today-1),0),
      'activity',activity,'processing',processing,'cohort',cohort,'saves',saves,
      'trend',(select jsonb_agg(series order by day) from series),
      'top',array(select jsonb_build_object('id',r.species_id,'en',s.en,'zh',s.zh,'players',r.players)
        from popular r left join public.published_scan_species s using(species_id)
        order by r.players desc,r.species_id),
      'feedback',feedback.n,'latestFeedback',feedback.latest,
      'scan',public.daily_budget('scan',today),'catalog',public.daily_budget('catalog',today))
    from activity,processing,cohort,saves,feedback
  );
end $$;

revoke execute on function public.dashboard_report from public,anon,authenticated,service_role;

create function public.admin_dashboard(session_hash text, days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if days in (7,30) and public.read_admin_session(session_hash,false) is not null then
    return public.dashboard_report(clock_timestamp(),days);
  end if;
  return null;
end $$;

revoke execute on function public.open_player_session,public.count_retired_registration,
  public.admin_dashboard from public,anon,authenticated;
grant execute on function public.open_player_session,public.admin_dashboard to service_role;
