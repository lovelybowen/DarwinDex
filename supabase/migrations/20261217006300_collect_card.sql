-- Acquisition and collection are distinct. An immutable receipt survives
-- later changes to rarity, taxonomy, active holdings and unread state.
alter table public.published_scan_species add column category_id text;
create table public.card_collections (
  card_id uuid primary key references public.player_cards,
  player_id uuid not null references public.players,
  species_id text not null,
  method text not null check (method in ('manual','automatic')),
  collected_at timestamptz not null,
  processed_at timestamptz not null,
  game_day date not null,
  read_at timestamptz,
  receipt jsonb not null
);
create index collection_history on public.card_collections(player_id,species_id,collected_at desc,card_id desc);
create index unread_cards on public.card_collections(player_id) where read_at is null;

create table public.save_requests (
  player_id uuid not null references public.players,
  request_id uuid not null,
  card_id uuid not null references public.card_collections,
  original boolean not null,
  primary key(player_id,request_id)
);
create unique index original_save on public.save_requests(card_id) where original;

create table public.dex_entries (
  player_id uuid not null references public.players,
  species_id text not null,
  card_count integer not null check (card_count>0),
  cover_id uuid not null references public.card_collections,
  unread_count integer not null check (unread_count between 0 and card_count),
  primary key(player_id,species_id)
);
create table public.first_discoveries (
  player_id uuid not null references public.players,
  species_id text not null,
  category_id text,
  card_id uuid not null unique references public.card_collections,
  discovered_at timestamptz not null,
  method text not null check (method in ('manual','automatic')),
  primary key(player_id,species_id)
);
create table public.xp_events (
  card_id uuid not null references public.card_collections,
  player_id uuid not null references public.players,
  species_id text not null,
  game_day date not null,
  source text not null check (source in ('first','daily')),
  xp int not null check (xp>0),
  primary key(card_id,source)
);
create unique index first_xp on public.xp_events(player_id,species_id) where source='first';
create unique index daily_xp on public.xp_events(player_id,species_id,game_day) where source='daily';
create table public.exploration_days (
  player_id uuid not null references public.players,
  game_day date not null,
  primary key(player_id,game_day)
);
create table public.player_growth (
  player_id uuid primary key references public.players,
  total_xp bigint not null default 0,
  level int not null default 1,
  progress int not null default 0,
  latest_day date,
  streak int not null default 0,
  longest int not null default 0,
  check(total_xp>=0 and level>=1 and progress>=0 and progress<100*level and longest>=streak and streak>=0)
);
create table public.collection_events (
  card_id uuid primary key references public.card_collections,
  created_at timestamptz not null default clock_timestamp(),
  processed_at timestamptz
);
create index pending_collection_events on public.collection_events(created_at) where processed_at is null;

alter table public.card_collections enable row level security;
alter table public.save_requests enable row level security;
alter table public.dex_entries enable row level security;
alter table public.first_discoveries enable row level security;
alter table public.xp_events enable row level security;
alter table public.exploration_days enable row level security;
alter table public.player_growth enable row level security;
alter table public.collection_events enable row level security;
revoke all on public.card_collections,public.save_requests,public.dex_entries,public.first_discoveries,
  public.xp_events,public.exploration_days,public.player_growth,public.collection_events
  from public,anon,authenticated;

-- Called with the player and card locked, in collection order. In particular,
-- the level, progress, cover and species count in a receipt are never recomputed.
create function public.apply_collection(owner_id uuid, item public.player_cards, zone text,
  decision timestamptz) returns void language plpgsql set search_path='' as $$
declare
  mode text := case when decision>=item.expires_at then 'automatic' else 'manual' end;
  earned_at timestamptz := least(decision,item.expires_at);
  day_key date := (earned_at at time zone zone)::date;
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
  if item.reward_version <> 'xp-v1' then raise exception 'Unknown card reward version'; end if;
  insert into public.card_collections(card_id,player_id,species_id,method,collected_at,processed_at,game_day,receipt)
    values(item.id,owner_id,item.species_id,mode,earned_at,decision,day_key,'{}');

  select category_id into category from public.published_scan_species where species_id=item.species_id;
  insert into public.first_discoveries values(owner_id,item.species_id,category,item.id,earned_at,mode)
    on conflict(player_id,species_id) do nothing;
  if found then
    bonus:=50;
    insert into public.xp_events values(item.id,owner_id,item.species_id,day_key,'first',bonus);
  end if;
  daily := case item.rarity when 'common' then 10 when 'uncommon' then 20 when 'rare' then 40
    when 'epic' then 80 when 'legendary' then 150 end;
  insert into public.xp_events values(item.id,owner_id,item.species_id,day_key,'daily',daily)
    on conflict(player_id,species_id,game_day) where source='daily' do nothing;
  if not found then daily:=0; end if;

  insert into public.player_growth(player_id) values(owner_id) on conflict do nothing;
  select * into strict growth from public.player_growth where player_id=owner_id for update;
  old_level := growth.level;
  growth.total_xp := growth.total_xp + daily + bonus;
  growth.progress := growth.progress + daily + bonus;
  while growth.progress >= growth.level * 100 loop
    growth.progress := growth.progress - growth.level * 100;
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
    from public.published_scan_species s
    left join public.dex_entries e on e.player_id=owner_id and e.species_id=s.species_id
    where s.collecting and not exists (select from public.scan_pauses where species_id=s.species_id);
  update public.card_collections set receipt=jsonb_build_object(
    'method',mode,'collectedAt',earned_at,'gameDay',day_key,'commonName',labels,'rarity',item.rarity,
    'dailyXp',daily,'firstXp',bonus,'level',growth.level,'levelUp',growth.level>old_level,
    'progress',growth.progress,'totalXp',growth.total_xp,'copies',copies,
    'collectedSpecies',visible_count,'openSpecies',catalog_count)
    where card_id=item.id;
  update public.player_scans set released_at=decision where id=item.observation_id;
  insert into public.collection_events(card_id) values(item.id);
end $$;

-- All decisions for one player use the same clock after acquiring locks.
-- A manual action cannot overtake a still-unprocessed earlier deadline.
create function public.collect_player_cards(owner_id uuid, target uuid)
returns void language plpgsql set search_path='' as $$
declare
  zone text;
  decision timestamptz;
  item public.player_cards;
begin
  select time_zone into strict zone from public.players where id=owner_id for update;
  perform from public.player_cards c join public.player_scans s on s.id=c.observation_id
    where s.player_id=owner_id and s.released_at is null
    order by c.expires_at,c.id for update of c;
  decision:=clock_timestamp();
  for item in select c.* from public.player_cards c join public.player_scans s on s.id=c.observation_id
    where s.player_id=owner_id and s.released_at is null and (c.expires_at<=decision or c.id=target)
    order by c.expires_at,c.id
  loop
    perform public.apply_collection(owner_id,item,zone,decision);
  end loop;
end $$;

-- A query never creates a collection. Its request id lets the original tab
-- distinguish a lost acknowledgement from another tab's successful save.
create function public.card_decision(owner_id uuid, session_hash text, browser_id uuid,
    target uuid, operation uuid, save boolean)
returns jsonb language plpgsql set search_path='' as $$
declare
  item public.player_cards;
  prior public.save_requests;
  result jsonb;
  released boolean;
  original boolean:=false;
begin
  perform from public.players where id=owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return '{"code":"unauthorized"}'; end if;
  select c.* into item from public.player_cards c join public.player_scans s on s.id=c.observation_id
    where c.id=target and s.player_id=owner_id and s.instance_id=browser_id;
  if not found then return '{"code":"not_found"}'; end if;

  select * into prior from public.save_requests where player_id=owner_id and request_id=operation;
  if found and prior.card_id<>target then return '{"code":"conflict"}'; end if;
  select receipt into result from public.card_collections where card_id=target;
  select released_at is not null into released from public.player_scans where id=item.observation_id;
  if released and result is null then return '{"code":"not_found"}'; end if;
  if save and prior.card_id is null then
    if result is null then
      perform public.collect_player_cards(owner_id,target);
      select receipt into strict result from public.card_collections where card_id=target;
      original:=result->>'method'='manual';
    end if;
    insert into public.save_requests values(owner_id,operation,target,original);
  else
    original:=coalesce(prior.original,false);
  end if;
  return jsonb_build_object('id',target,'expiresAt',item.expires_at,'receipt',result,
    'original',original,'status',case when result is null then 'pending' else 'collected' end);
end $$;

revoke execute on function public.apply_collection,public.collect_player_cards,public.card_decision
  from public,anon,authenticated;
grant execute on function public.apply_collection,public.collect_player_cards,public.card_decision to service_role;

create or replace function public.scanner_state(owner_id uuid, browser_id uuid, zone text, decision timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  select public.scan_availability(owner_id,zone,decision) ||
    jsonb_build_object('active',case when recent.released_at is null and recent.id is not null then
      jsonb_build_object('id',recent.id,'submissionId',recent.submission_id,
        'receivedAt',recent.received_at,'remaining',recent.remaining,'charged',1,'status','queued') end,
      'resultId',case when recent.settled_at is not null then recent.id end,
      'unread',exists(select from public.card_collections where player_id=owner_id and read_at is null))
  from (select 1) seed left join lateral (
    select s.*,t.settled_at from public.player_scans s join public.scan_tasks t on t.observation_id=s.id
      where s.player_id = owner_id and s.instance_id = browser_id
      order by s.received_at desc limit 1
  ) recent on true
$$;
