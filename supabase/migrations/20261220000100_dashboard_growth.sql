create table public.dashboard_coverage (
  singleton boolean primary key default true check (singleton),
  first_day date not null
);
create table public.dashboard_daily (
  day date primary key,
  active bigint not null default 0,
  returned7 bigint not null default 0,
  retired_first_cards bigint not null default 0
);
create table public.dashboard_times (
  day date not null,
  moment time not null,
  active bigint not null default 0,
  retired_registrations bigint not null default 0,
  primary key (day,moment)
);
alter table public.dashboard_coverage enable row level security;
alter table public.dashboard_daily enable row level security;
alter table public.dashboard_times enable row level security;
revoke all on public.dashboard_coverage,public.dashboard_daily,public.dashboard_times
  from public,anon,authenticated,service_role;

create function public.count_dashboard_visits()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  joined date := (new.joined_at at time zone 'UTC')::date;
begin
  if new.last_visit_day is null or new.last_visit_day<=old.last_visit_day then return new; end if;
  insert into public.dashboard_daily(day,active,returned7)
    values(new.last_visit_day,1,(new.last_visit_day=joined+7)::int)
    on conflict(day) do update set active=public.dashboard_daily.active+1,
      returned7=public.dashboard_daily.returned7+excluded.returned7;
  insert into public.dashboard_times(day,moment,active)
    values(new.last_visit_day,(now() at time zone 'UTC')::time,1)
    on conflict(day,moment) do update set active=public.dashboard_times.active+1;
  delete from public.dashboard_times where day<new.last_visit_day-1;
  return new;
end $$;
create trigger count_dashboard_visits after insert or update of last_visit_day on public.players
  for each row execute function public.count_dashboard_visits();

create function public.keep_dashboard_registration()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  joined timestamp := old.joined_at at time zone 'UTC';
begin
  if joined::date >= (now() at time zone 'UTC')::date-1 then
    insert into public.dashboard_times(day,moment,retired_registrations)
      values(joined::date,joined::time,1)
      on conflict(day,moment) do update set
        retired_registrations=public.dashboard_times.retired_registrations+1;
  end if;
  return old;
end $$;
create trigger keep_dashboard_registration after delete on public.players
  for each row execute function public.keep_dashboard_registration();

create function public.count_first_cards_on_account_scrub()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.dashboard_daily(day,retired_first_cards)
    select (p.joined_at at time zone 'UTC')::date,count(distinct p.id)
    from previous_scans s join updated_scans u using(id)
    join public.players p on p.id=s.player_id
    join public.player_cards c on c.observation_id=s.id
    where u.player_id is null
      and (c.created_at at time zone 'UTC')::date=(p.joined_at at time zone 'UTC')::date
    group by 1 order by 1
    on conflict(day) do update set
      retired_first_cards=public.dashboard_daily.retired_first_cards+excluded.retired_first_cards;
  return null;
end $$;
create trigger count_first_cards_on_account_scrub after update on public.player_scans
  referencing old table as previous_scans new table as updated_scans
  for each statement execute function public.count_first_cards_on_account_scrub();
revoke execute on function public.count_dashboard_visits,public.keep_dashboard_registration,
  public.count_first_cards_on_account_scrub from public,anon,authenticated,service_role;

insert into public.dashboard_coverage(first_day)
  select today + case when exists(select from public.players where last_visit_day=today)
    or exists(select from public.retired_activity where day=today)
    then 1 else 0 end
  from (select (clock_timestamp() at time zone 'UTC')::date today) d;

create function public.dashboard_growth(cutoff timestamptz, days integer)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  today date := (cutoff at time zone 'UTC')::date;
  first_day date := today-days+1;
  yesterday_start timestamptz := (today-1)::timestamp at time zone 'UTC';
  yesterday_end timestamptz := cutoff-interval '24 hours';
  through_time time := (cutoff at time zone 'UTC')::time;
  covered date := (select c.first_day from public.dashboard_coverage c);
begin
  return (
    with registrations as (
      select (joined_at at time zone 'UTC')::date as day,count(*) players
      from public.players
      where joined_at >= (first_day-7)::timestamp at time zone 'UTC'
        and joined_at < (today-6)::timestamp at time zone 'UTC'
      group by 1
    ), first_cards as (
      select (p.joined_at at time zone 'UTC')::date as day,count(distinct p.id) players
      from public.player_cards c join public.player_scans s on s.id=c.observation_id
      join public.players p on p.id=s.player_id
      where c.created_at between (first_day::timestamp at time zone 'UTC') and cutoff
        and (c.created_at at time zone 'UTC')::date=(p.joined_at at time zone 'UTC')::date
      group by 1
    ), series as (
      select d.day,
        case when d.day>=covered then coalesce(a.active,0) end active,
        case when d.day>=covered then coalesce(f.players,0)+coalesce(a.retired_first_cards,0) end "firstCards",
        case when d.day>=covered then coalesce(a.returned7,0) end "returned7",
        coalesce(r.players,0)+coalesce(h.registrations,0) as "registered7"
      from (select first_day+i as day from generate_series(0,days-1) i) d
      left join public.dashboard_daily a using(day)
      left join first_cards f using(day)
      left join registrations r on r.day=d.day-7
      left join public.retired_activity h on h.day=d.day-7
    ), times as (
      select coalesce(sum(retired_registrations),0) retired,
        coalesce(sum(retired_registrations) filter(where moment<=through_time),0) retired_before,
        coalesce(sum(active),0) visits,
        coalesce(sum(active) filter(where moment<=through_time),0) visits_before
      from public.dashboard_times where day=today-1
    ), previous as (
      select case when retired=coalesce((select registrations from public.retired_activity where day=today-1),0)
        then retired_before+(select count(*) from public.players where joined_at between yesterday_start and yesterday_end)
        end players,
        case when today-1>=covered and visits=coalesce((select active from public.dashboard_daily where day=today-1),0)
          then visits_before end active,
        (select count(*) from public.player_scans where received_at between yesterday_start and yesterday_end) scans,
        (select count(*) from public.collection_ledger where collected_at between yesterday_start and yesterday_end) saves
      from times
    )
    select jsonb_build_object('previous',previous,'days',(select jsonb_agg(series order by day) from series))
    from previous
  );
end $$;

create function public.admin_dashboard_growth(session_hash text, days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  cutoff timestamptz;
begin
  if days in (7,30) and public.read_admin_session(session_hash,false) is not null then
    cutoff := clock_timestamp();
    return public.dashboard_report(cutoff,days)
      || jsonb_build_object('growth',public.dashboard_growth(cutoff,days));
  end if;
  return null;
end $$;
revoke execute on function public.dashboard_growth,public.admin_dashboard_growth
  from public,anon,authenticated,service_role;
grant execute on function public.admin_dashboard_growth to service_role;
