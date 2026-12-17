-- The session still carries the original default for older clients. The
-- profile is authoritative for the current selection. No source is required
-- to display a copy after the original card has been removed.
create table public.player_avatars (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players,
  official text check(official in ('fox','rabbit','cat')),
  source_card_id uuid references public.player_cards on delete set null,
  cleanup_at timestamptz default now()+interval '1 hour',
  check(official is null or source_card_id is null)
);
alter table public.player_avatars enable row level security;
revoke all on public.player_avatars from public,anon,authenticated;
create unique index current_avatar on public.player_avatars(player_id) where cleanup_at is null;
create index retired_avatars on public.player_avatars(cleanup_at) where cleanup_at is not null;

create function public.player_profile(owner_id uuid, section text default null, after_card uuid default null)
returns jsonb language sql stable set search_path='' as $$
  with cards as (
    select c.card_id, s.dex_key, c.game_day, card.rarity, s.en, s.zh,
      row_number() over(order by c.collected_at desc,c.card_id desc) as position
    from public.card_collections c join public.player_cards card on c.card_id=card.id
      join public.published_scan_species s on s.species_id=c.species_id
    where c.player_id=owner_id and (section='cards' or
      (section='rare' and card.rarity in ('rare','epic','legendary')))
  ), boundary as (
    select coalesce((select position from cards where card_id=after_card),0) as offset_from
  ), page as (
    select * from cards where position>(select offset_from from boundary) order by position limit 24
  )
  select jsonb_build_object(
    'nickname',p.nickname,
    'avatar',case when a.id is null or a.official is not null then
      jsonb_build_object('official',coalesce(a.official,p.avatar))
      else jsonb_build_object('version',a.id,'cardId',(
        select card_id from public.card_collections where player_id=p.id and card_id=a.source_card_id)) end,
    'total',(select count(*) from cards),
    'next',case when (select max(position) from page)<(select count(*) from cards)
      then (select card_id from page order by position desc limit 1) end,
    'restart',after_card is not null and (select offset_from from boundary)=0,
    'cards',coalesce((select jsonb_agg(jsonb_build_object(
       'id',card_id,'speciesId',dex_key,'commonName',jsonb_build_object('en',en,'zh',zh),
       'collectedOn',game_day,'rarity',rarity) order by position) from page),'[]'::jsonb))
  from public.players p left join public.player_avatars a on a.player_id=p.id and a.cleanup_at is null
  where p.id=owner_id and not p.disabled
$$;
revoke execute on function public.player_profile from public,anon,authenticated;
grant execute on function public.player_profile to service_role;

-- Stage a private PNG before taking the player lock. The staging record also
-- covers a crash between storage and commit. Expired copies cannot be adopted.
create function public.set_player_profile(owner_id uuid,session_hash text,display_name text default null,
    official_name text default null,image_id uuid default null)
returns jsonb language plpgsql set search_path='' as $$
begin
  perform from public.players where id=owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return '{"code":"unauthorized"}'; end if;
  if num_nonnulls(display_name,official_name,image_id)<>1 or btrim(display_name)='' then
    raise exception 'Expected exactly one profile change';
  end if;
  if display_name is not null then
    update public.players set nickname=display_name where id=owner_id;
  else
    if image_id is not null then
      perform from public.player_avatars a join public.card_collections c
        on c.player_id=a.player_id and c.card_id=a.source_card_id
        where a.player_id=owner_id and a.id=image_id and a.cleanup_at>clock_timestamp() for update of a,c;
      if not found then return '{"code":"not_found"}'; end if;
    end if;
    delete from public.player_avatars where player_id=owner_id and official is not null;
    update public.player_avatars set cleanup_at=clock_timestamp()
      where player_id=owner_id and cleanup_at is null;
    if image_id is null then
      insert into public.player_avatars(player_id,official,cleanup_at) values(owner_id,official_name,null);
    else
      update public.player_avatars set cleanup_at=null where id=image_id;
    end if;
  end if;
  return public.player_profile(owner_id);
end $$;
revoke execute on function public.set_player_profile from public,anon,authenticated;
grant execute on function public.set_player_profile to service_role;
