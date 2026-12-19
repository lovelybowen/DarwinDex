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
    'today',jsonb_build_object(
      'scans',(select count(*) from public.player_scans where player_id=a.id and game_day=a.today),
      'used',a.balance->'used',
      'returned',(select count(*) from public.player_scans s join public.scan_tasks t on t.observation_id=s.id
        where s.player_id=a.id and s.game_day=a.today and t.settlement='returned')
        + (select coalesce(sum(quantity),0) from public.scan_credits
          where player_id=a.id and game_day=a.today and source='carryover'),
      'xp',(select coalesce(sum(xp),0) from public.xp_events where player_id=a.id and game_day=a.today),
      'discoveries',(select count(*) from public.first_discoveries f
        join public.collection_ledger l using(card_id,player_id) where f.player_id=a.id and l.game_day=a.today),
      'cards',(select count(*) from public.card_collections where player_id=a.id and game_day=a.today),
      'thumbnails',(select coalesce(jsonb_agg(jsonb_build_object('id',card_id,'commonName',receipt->'commonName')
        order by collected_at desc,card_id desc),'[]') from (
          select card_id,collected_at,receipt from public.card_collections where player_id=a.id and game_day=a.today
          order by collected_at desc,card_id desc limit 4
        ) latest)),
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
