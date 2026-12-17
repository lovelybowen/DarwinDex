-- Seven calendar dates in the registration zone, never seven 24-hour intervals.
-- Yesterday's streak stays live until a whole game day has been missed.
create function public.growth_summary(owner_id uuid, decision timestamptz)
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
    'progress',coalesce(g.progress,0),'nextLevelXp',100*coalesce(g.level,1),
    'rewards',jsonb_build_object('common',10,'uncommon',20,'rare',40,'epic',80,'legendary',150,'first',50),
    'streak',case when g.latest_day in (a.today,a.today-1) then g.streak else 0 end,
    'longest',coalesce(g.longest,0),
    'days',(select jsonb_agg(jsonb_build_object('date',a.today-n,'explored',d.game_day is not null)
                            order by n desc)
            from generate_series(0,6) n left join public.exploration_days d
              on d.player_id=a.id and d.game_day=a.today-n))
  from account a cross join holdings h left join public.player_growth g on g.player_id=a.id
$$;
revoke execute on function public.growth_summary from public,anon,authenticated;
grant execute on function public.growth_summary to service_role;

-- A deadline can refresh an open profile without a new player action.
-- Require the same session and admission as read_player_session, without
-- updating active_at or moving the 30-day idle deadline.
create function public.peek_player_session(session_hash text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'player',jsonb_build_object('id',p.id,'email',u.email,'nickname',p.nickname,
      'avatar',p.avatar,'timeZone',p.time_zone),
    'expiresAt',least(s.started_at + interval '180 days',s.active_at + interval '30 days'),
    'absoluteExpiresAt',s.started_at + interval '180 days')
  from public.player_sessions s join public.players p on p.id=s.player_id
    join auth.users u on u.id=p.identity_id
    join public.player_admissions a on a.email=lower(u.email)
  where s.token_hash=session_hash and not p.disabled
    and s.active_at + interval '30 days'>now() and s.started_at + interval '180 days'>now()
$$;
revoke execute on function public.peek_player_session from public,anon,authenticated;
grant execute on function public.peek_player_session to service_role;
