create table public.game_rules (
  version text primary key,
  published_at timestamptz not null default clock_timestamp(),
  allowance integer not null check (allowance between 0 and 9999),
  level_step integer not null check (level_step between 1 and 9999),
  rewards jsonb not null
);
create index on public.game_rules(published_at desc);
alter table public.game_rules enable row level security;
revoke all on public.game_rules from public,anon,authenticated;
insert into public.game_rules values ('xp-v1','-infinity',5,100,
  '{"common":10,"uncommon":20,"rare":40,"epic":80,"legendary":150,"first":50}');
alter table public.scan_policy add foreign key (reward_version) references public.game_rules(version);

alter table public.player_growth drop constraint player_growth_check,
  alter column progress type bigint,
  add check(total_xp>=0 and level>=1 and progress>=0 and longest>=streak and streak>=0);
alter table public.xp_events drop constraint xp_events_xp_check, add check(xp>=0);

create function public.current_game_settings() returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('registration',r.enabled,'scanning',s.enabled,
    'allowance',g.allowance,'levelStep',g.level_step,'rewards',g.rewards)
  from public.scan_policy s join public.game_rules g on g.version=s.reward_version
  cross join public.player_registration r
$$;
revoke execute on function public.current_game_settings from public,anon,authenticated;
grant execute on function public.current_game_settings to service_role;

create function public.admin_settings(session_hash text, change jsonb default null, lookup uuid default null)
returns jsonb language plpgsql set search_path='' as $$
declare
  settings jsonb:=change->'settings';
  prior jsonb;
  reward text;
  category text:=change->>'kind';
  owner_id uuid;
  previous_policy public.budget_policies;
  cap bigint:=(change->>'limitMicros')::bigint;
  levels integer[]:=array(select jsonb_array_elements_text(change->'thresholds')::integer);
  operation uuid:=coalesce((change->>'requestId')::uuid,lookup);
  stamp uuid:=gen_random_uuid();
  receipt public.budget_changes;
  cutoff timestamptz;
  outcome text;
  today date;
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  select grant_id into strict owner_id from public.admin_sessions where token_hash=session_hash;
  if operation is not null then
    perform pg_advisory_xact_lock(hashtextextended(owner_id::text || operation::text,0));
    select * into receipt from public.budget_changes
      where actor=owner_id and requested->>'requestId'=operation::text and result='saved';
  end if;
  if change is not null then
    if category='scan' then
      perform from public.player_registration for update;
      select reward_version into strict reward from public.scan_policy for update;
      prior:=public.current_game_settings();
    else
      perform from public.catalog_policy for update;
    end if;
    select * into strict previous_policy from public.budget_policies where kind=category;
    if receipt.id is null or receipt.requested<>change then
      if receipt.id is not null or previous_policy.revision<>(change->>'revision')::uuid or (
        select requested<>change from public.budget_changes
          where actor=owner_id and requested->>'requestId'=operation::text order by id limit 1
      ) then
        outcome:='conflict';
      else
        begin
          if category='scan' then
            if settings is not null then
              if change->>'email' is null and (previous_policy.notify_email is not null or
                  previous_policy.daily_limit_micros<>cap or previous_policy.thresholds<>levels) then
                raise exception 'Notification address required for budget changes';
              end if;
              if (prior-'registration'-'scanning')<>(settings-'registration'-'scanning') then
                reward:=stamp::text;
                insert into public.game_rules(version,allowance,level_step,rewards)
                  values(reward,(settings->>'allowance')::int,(settings->>'levelStep')::int,settings->'rewards');
              end if;
              update public.player_registration set enabled=(settings->>'registration')::boolean where singleton;
            end if;
            update public.scan_policy set daily_limit_micros=cap,thresholds=levels,
              enabled=coalesce((settings->>'scanning')::boolean,enabled),reward_version=reward,
              notify_email=change->>'email',revision=stamp where singleton;
          else
            update public.catalog_policy set daily_limit_micros=cap,thresholds=levels,
              notify_email=change->>'email',revision=stamp where singleton;
          end if;
          perform public.queue_budget_alerts(category,(clock_timestamp() at time zone 'UTC')::date);
          outcome:='saved';
        exception when others then outcome:='failed';
        end;
      end if;
      insert into public.budget_changes(actor,kind,previous,requested,result,saved_revision)
        values(owner_id,category,to_jsonb(previous_policy) ||
          case when prior is null then '{}'::jsonb else jsonb_build_object('settings',prior) end,
          change,outcome,case when outcome='saved' then stamp end)
        returning * into receipt;
    end if;
  end if;
  if outcome in ('conflict','failed') then return jsonb_build_object('error',outcome); end if;
  cutoff:=clock_timestamp();
  today:=(cutoff at time zone 'UTC')::date;
  return jsonb_build_object('day',today,'asOf',cutoff,
    'receipt',case when receipt.id is not null then jsonb_build_object(
      'revision',receipt.saved_revision,'change',receipt.requested,
      'effective',array_remove(array[
        case when receipt.previous->'daily_limit_micros'<>receipt.requested->'limitMicros'
          or receipt.previous->'thresholds'<>receipt.requested->'thresholds'
          or receipt.previous->'notify_email'<>receipt.requested->'email' then 'budget_immediate' end,
        case when receipt.previous#>'{settings,registration}'<>receipt.requested#>'{settings,registration}' then 'new_registrations' end,
        case when receipt.previous#>'{settings,scanning}'<>receipt.requested#>'{settings,scanning}' then 'new_scans' end,
        case when receipt.previous#>'{settings,allowance}'<>receipt.requested#>'{settings,allowance}' then 'next_game_day' end,
        case when receipt.previous#>'{settings,rewards}'<>receipt.requested#>'{settings,rewards}' then 'new_cards' end,
        case when receipt.previous#>'{settings,levelStep}'<>receipt.requested#>'{settings,levelStep}' then 'next_level' end
      ],null),
      'previous',jsonb_build_object('limitMicros',receipt.previous->'daily_limit_micros',
        'thresholds',receipt.previous->'thresholds','email',receipt.previous->'notify_email') ||
        case when receipt.requested ? 'settings' then jsonb_build_object('settings',receipt.previous->'settings')
             else '{}'::jsonb end) end,
    'settings',public.current_game_settings(),
    'scan',public.daily_budget('scan',today),
    'catalog',public.daily_budget('catalog',today));
end $$;

revoke execute on function public.admin_settings from public,anon,authenticated;
grant execute on function public.admin_settings to service_role;

create or replace function public.admin_budgets(session_hash text, change jsonb default null, lookup uuid default null)
returns jsonb language plpgsql set search_path='' as $$
declare
  summary jsonb:=public.admin_settings(session_hash,change,lookup)-'settings';
begin
  if summary#>'{receipt,change,settings}' is not null then
    return summary || '{"receipt":null}';
  end if;
  return jsonb_set(summary,'{receipt,effective}','"immediate"');
end $$;

create or replace function public.scan_availability(owner_id uuid, zone text, decision timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  with today as (
    select (decision at time zone zone)::date as game_day, g.allowance
    from public.game_rules g
    where (g.published_at at time zone zone)::date < (decision at time zone zone)::date
    order by g.published_at desc limit 1
  ), boundary as (
    -- PostgreSQL resolves ambiguous midnight to the later occurrence. Also
    -- try the current offset, but only if that instant reaches the new date.
    select game_day, allowance,
      (game_day + 1)::timestamp at time zone zone as midnight,
      decision + ((game_day + 1)::timestamp - (decision at time zone zone)) as candidate
    from today
  ), usage as (
    select count(*) filter (where allowance_kind = 'free' and settlement is distinct from 'returned') as daily_used,
           count(*) filter (where allowance_kind = 'extra' and settlement is distinct from 'returned') as extra_used,
           count(*) filter (where settlement = 'used' or drawing = 'ready') as settled
    from public.player_scans s join today using (game_day)
    left join public.scan_tasks t on t.observation_id = s.id
    where s.player_id = owner_id
  ), balance as (
    select allowance, settled,
      least(midnight, case when (candidate at time zone zone)::date > game_day then candidate end) as reset_at,
      greatest(0, allowance - daily_used) as daily,
      greatest(0, coalesce((select sum(quantity) from public.scan_credits c
        where c.player_id = owner_id and c.game_day = boundary.game_day),0) - extra_used) as extra
    from boundary cross join usage
  )
  select jsonb_build_object('remaining',daily + extra, 'allowance',allowance,
    'dailyRemaining',daily, 'extraRemaining',extra, 'used',settled,
    'resetAt',reset_at,
    'restriction',
    case when daily + extra = 0 then 'exhausted'
         when not enabled then 'paused'
         when reserve_micros + (select coalesce(sum(micros),0) from public.scan_reservations
              where budget_day = (decision at time zone 'UTC')::date) > daily_limit_micros
           then 'budget' end)
  from balance cross join public.scan_policy
$$;

create or replace function public.apply_collection(owner_id uuid, item public.player_cards, zone text,
  decision timestamptz) returns void language plpgsql set search_path='' as $$
declare
  mode text := case when decision>=item.expires_at then 'automatic' else 'manual' end;
  earned_at timestamptz := least(decision,item.expires_at);
  day_key date := (earned_at at time zone zone)::date;
  rewards jsonb;
  first_discovery boolean;
  step bigint;
  daily integer := 0;
  bonus integer := 0;
  growth public.player_growth;
  old_level integer;
  copies integer;
  visible_count integer;
  catalog_count integer;
  labels jsonb;
  category text;
begin
  select t.identification->'commonName' into strict labels
    from public.player_scans s join public.scan_tasks t on t.observation_id=s.id
    where s.id=item.observation_id and s.player_id=owner_id and s.released_at is null and t.drawing='ready';
  select earned.rewards,active.level_step into strict rewards,step
    from public.game_rules earned cross join public.scan_policy s
    join public.game_rules active on active.version=s.reward_version
    where earned.version=item.reward_version;
  insert into public.card_collections(card_id,player_id,species_id,method,collected_at,processed_at,game_day,receipt)
    values(item.id,owner_id,item.species_id,mode,earned_at,decision,day_key,'{}');

  select category_id into category from public.scan_catalog_history
    where species_id=item.species_id and effective_at<=earned_at
    order by effective_at desc,revision desc limit 1;
  insert into public.first_discoveries values(owner_id,item.species_id,category,item.id,earned_at,mode)
    on conflict(player_id,species_id) do nothing;
  first_discovery:=found;
  if first_discovery then
    bonus:=(rewards->>'first')::integer;
    insert into public.xp_events values(item.id,owner_id,item.species_id,day_key,'first',bonus);
  end if;
  daily := (rewards->>item.rarity)::integer;
  insert into public.xp_events values(item.id,owner_id,item.species_id,day_key,'daily',daily)
    on conflict(player_id,species_id,game_day) where source='daily' do nothing;
  if not found then daily:=0; end if;

  insert into public.player_growth(player_id) values(owner_id) on conflict do nothing;
  select * into strict growth from public.player_growth where player_id=owner_id for update;
  old_level := growth.level;
  growth.total_xp := growth.total_xp + daily + bonus;
  growth.progress := growth.progress + daily + bonus;
  while growth.progress >= growth.level * step loop
    growth.progress := growth.progress - growth.level * step;
    growth.level := growth.level + 1;
  end loop;
  insert into public.exploration_days values(owner_id,day_key) on conflict do nothing;
  if found then
    growth.streak := case when growth.latest_day=day_key-1 then growth.streak+1 else 1 end;
    growth.longest := greatest(growth.longest,growth.streak);
    growth.latest_day := day_key;
  end if;
  update public.player_growth set total_xp=growth.total_xp,level=growth.level,progress=growth.progress,
    streak=growth.streak,longest=growth.longest,latest_day=growth.latest_day where player_id=owner_id;

  insert into public.dex_entries as entry values(owner_id,item.species_id,1,item.id,1)
    on conflict (player_id,species_id) do update
      set card_count=entry.card_count+1,unread_count=entry.unread_count+1,cover_id=item.id
    returning card_count into copies;
  select count(e.species_id),count(*) into visible_count,catalog_count
    from (
      select distinct on (species_id) species_id,available from public.scan_catalog_history
        where effective_at<=earned_at order by species_id,effective_at desc,revision desc
    ) s left join public.dex_entries e on e.player_id=owner_id and e.species_id=s.species_id
    where s.available;
  update public.card_collections set receipt=jsonb_build_object(
    'method',mode,'collectedAt',earned_at,'gameDay',day_key,'commonName',labels,'rarity',item.rarity,
    'firstDiscovery',first_discovery,'dailyXp',daily,'firstXp',bonus,'level',growth.level,'levelUp',growth.level>old_level,
    'progress',growth.progress,'nextLevelXp',growth.level*step,'totalXp',growth.total_xp,'copies',copies,
    'collectedSpecies',visible_count,'openSpecies',catalog_count)
    where card_id=item.id;
  update public.player_scans set released_at=decision where id=item.observation_id;
  insert into public.collection_events(card_id) values(item.id);
end $$;

create or replace function public.growth_summary(owner_id uuid, decision timestamptz)
returns jsonb language sql stable set search_path='' as $$
  with account as (
    select id, (joined_at at time zone time_zone)::date as joined_on,
      (decision at time zone time_zone)::date as today,
      public.scan_availability(id,time_zone,decision) as balance
    from public.players where id=owner_id and not disabled
  ), holdings as (
    select count(distinct cc.species_id) as species, count(*) as cards,
      count(*) filter (where c.rarity in ('rare','epic','legendary')) as rare,
      coalesce(bool_or(cc.read_at is null),false) as unread
    from public.card_collections cc join public.player_cards c on c.id=cc.card_id
    where cc.player_id=owner_id
  )
  select jsonb_build_object(
    'joinedOn',a.joined_on,'serverTime',decision,
    'resetAt',a.balance->'resetAt','nextDeadline',public.next_collection_check(a.id),
    'dailyRemaining',a.balance->'dailyRemaining','extraRemaining',a.balance->'extraRemaining',
    'allowance',a.balance->'allowance','unread',h.unread,
    'species',h.species,'cards',h.cards,'rare',h.rare,
    'level',coalesce(g.level,1),'totalXp',coalesce(g.total_xp,0),
    'progress',coalesce(g.progress,0),
    'nextLevelXp',rules.level_step::bigint*coalesce(g.level,1),
    'rewards',rules.rewards,
    'streak',case when g.latest_day in (a.today,a.today-1) then g.streak else 0 end,
    'longest',coalesce(g.longest,0),
    'days',(select jsonb_agg(jsonb_build_object('date',a.today-n,'explored',d.game_day is not null)
                            order by n desc)
            from generate_series(0,6) n left join public.exploration_days d
              on d.player_id=a.id and d.game_day=a.today-n))
  from account a cross join holdings h
    cross join public.scan_policy policy join public.game_rules rules on rules.version=policy.reward_version
    left join public.player_growth g on g.player_id=a.id
$$;

create or replace function public.admin_player(session_hash text, owner_id uuid, before_time timestamptz, before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  return coalesce((
    select jsonb_build_object(
      'id',p.id,'nickname',p.nickname,'email',u.email,'disabled',p.disabled,'accessVersion',p.access_version,
      'joinedAt',p.joined_at,'lastLoginAt',p.last_login_at,'timeZone',p.time_zone,
      'level',coalesce(g.level,1),'xp',coalesce(g.total_xp,0),'progress',coalesce(g.progress,0),
      'nextLevelXp',rules.level_step::bigint*coalesce(g.level,1),
      'streak',case when g.latest_day in (d.today,d.today-1) then g.streak else 0 end,
      'longest',coalesce(g.longest,0),
      'species',(select count(distinct species_id) from public.card_collections where player_id=p.id),
      'cards',(select count(*) from public.card_collections where player_id=p.id),
      'balance',d.balance-'restriction',
      'grants',(select coalesce(sum(quantity),0) from public.scan_credits
        where player_id=p.id and game_day=d.today and source='manual'),
      'returned',(select count(*) from public.player_scans
        join public.scan_tasks on observation_id=player_scans.id
        where player_id=p.id and game_day=d.today and settlement='returned')
        + (select coalesce(sum(quantity),0) from public.scan_credits
          where player_id=p.id and game_day=d.today and source='carryover'),
      'total',(select count(*) from public.player_scans where player_id=p.id),
      'first',(select count(*) from public.player_scans where player_id=p.id and (received_at,id)>=(before_time,before_id)),
      'items',array(
        select jsonb_build_object('cursor',(to_jsonb(s.received_at)#>>'{}')||'|'||s.id,
          'scanId',s.id,'receivedAt',s.received_at,
          'name',case when t.stage not in ('deleted','discarded') then t.identification->'commonName' end,
          'cardId',cc.card_id,'readyAt',c.created_at,'savedAt',cc.collected_at,
          'outcome',case when cc.card_id is not null then cc.method
            when t.stage in ('deleted','discarded') then t.stage
            when c.id is not null then 'pending'
            when t.settled_at is null then 'processing' else 'no_card' end,
          'xp',(select coalesce(sum(xp),0) from public.xp_events where card_id=c.id and player_id=p.id))
        from public.player_scans s
        left join public.scan_tasks t on t.observation_id=s.id
        left join public.player_cards c on c.observation_id=s.id
        left join public.card_collections cc on cc.card_id=c.id and cc.player_id=p.id
        where s.player_id=p.id and (s.received_at,s.id)<(before_time,before_id)
        order by s.received_at desc,s.id desc limit 8))
    from public.players p join auth.users u on u.id=p.identity_id
    cross join lateral (select (now() at time zone p.time_zone)::date today,
      public.scan_availability(p.id,p.time_zone,now()) balance) d
    cross join public.scan_policy policy join public.game_rules rules on rules.version=policy.reward_version
    left join public.player_growth g on g.player_id=p.id
    where p.id=owner_id and p.deleted_at is null and u.deleted_at is null
  ),'"not_found"'::jsonb);
end $$;
