create table public.catalog_categories (
  id text primary key default gen_random_uuid()::text,
  en text not null,
  zh text not null,
  icon text not null check (icon in ('paw','fish','bird','turtle')),
  position integer not null,
  enabled boolean not null default true,
  version integer not null default 1
);
insert into public.catalog_categories(id,en,zh,icon,position) values
  ('mammals','Mammals','哺乳动物','paw',1),
  ('birds','Birds','鸟类','bird',2),
  ('reptiles','Reptiles','爬行动物','turtle',3),
  ('amphibians','Amphibians','两栖动物','turtle',4),
  ('fish','Fish','鱼类','fish',5),
  ('insects','Insects','昆虫','paw',6),
  ('arachnids','Arachnids','蛛形动物','paw',7),
  ('crustaceans','Crustaceans','甲壳动物','fish',8),
  ('mollusks','Mollusks','软体动物','fish',9),
  ('others','Others','其他动物','paw',10);

create table public.catalog_revisions (
  species_id text not null,
  version integer not null,
  content jsonb not null,
  editor uuid not null,
  saved_at timestamptz not null default clock_timestamp(),
  primary key(species_id, version)
);
create table public.category_changes (
  category_id text not null,
  version integer not null,
  settings jsonb not null,
  request_id uuid,
  unique(editor,request_id),
  editor uuid not null,
  saved_at timestamptz not null default clock_timestamp(),
  primary key(category_id, version)
);
alter table public.catalog_categories enable row level security;
alter table public.catalog_revisions enable row level security;
alter table public.category_changes enable row level security;
revoke all on public.catalog_categories, public.catalog_revisions, public.category_changes
  from public, anon, authenticated, service_role;

create function public.check_published_category() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (select from public.catalog_categories
      where id=coalesce(new.category_id,'others') and not enabled) then
    raise exception 'Category disabled';
  end if;
  return new;
end $$;
revoke execute on function public.check_published_category from public, anon, authenticated, service_role;
create trigger check_published_category before insert or update of category_id on public.published_scan_species
  for each row execute function public.check_published_category();

create function public.edit_categories(session_hash text, target text default null, settings jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item public.catalog_categories;
  result text := 'ok';
  categories jsonb;
  actor uuid;
  receipt public.category_changes;
  request uuid := (settings->>'requestId')::uuid;
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  if settings is not null then
    select grant_id into strict actor from public.admin_sessions where token_hash=session_hash;
    if target is null then
      perform pg_advisory_xact_lock(hashtextextended('category:'||actor||':'||request,0));
      select * into receipt from public.category_changes where editor=actor and request_id=request;
      if found then
        select * into strict item from public.catalog_categories where id=receipt.category_id;
        if (receipt.settings - 'id' - 'version') <> (settings - 'requestId') then
          result := 'stale';
        end if;
      else
        insert into public.catalog_categories(en,zh,icon,position,enabled)
          values(settings->>'en',settings->>'zh',settings->>'icon',(settings->>'position')::int,
            (settings->>'enabled')::boolean) returning * into item;
      end if;
    else
      lock table public.published_scan_species in share mode;
      select * into item from public.catalog_categories where id=target for update;
      if not found or item.version is distinct from (settings->>'version')::int then
        result := 'stale';
      elsif not (settings->>'enabled')::boolean and exists (
          select from public.published_scan_species where coalesce(category_id,'others')=target) then
        result := 'in_use';
      else
        update public.catalog_categories set en=settings->>'en',zh=settings->>'zh',icon=settings->>'icon',
          position=(settings->>'position')::int, enabled=(settings->>'enabled')::boolean,version=version+1
          where id=target returning * into item;
      end if;
    end if;
    if result='ok' and receipt.category_id is null then
      insert into public.category_changes(category_id,version,settings,editor,request_id)
        values(item.id,item.version,to_jsonb(item),actor,request);
    end if;
  end if;
  select jsonb_agg(to_jsonb(c) || jsonb_build_object('species',coalesce((
    select jsonb_agg(s.scientific_name order by s.scientific_name)
    from public.published_scan_species s where coalesce(s.category_id,'others')=c.id
  ),'[]')) order by c.position,c.id) into categories from public.catalog_categories c;
  return jsonb_build_object('status',result,'categories',categories,'selected',item.id);
end $$;

create function public.edit_catalog_draft(session_hash text, target text, changes jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  live public.published_scan_species;
  current_version integer;
  profile jsonb;
  result text := 'ok';
  blank jsonb := '{"en":"","zh":""}';
begin
  if public.read_admin_session(session_hash,true) is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('catalog:'||target,0));
  select * into live from public.published_scan_species where species_id=target for share;
  if not found and not exists (select from public.catalog_drafts where species_id=target) then
    return '{"status":"missing"}';
  end if;
  select version,content into current_version,profile from public.catalog_revisions
    where species_id=target order by version desc limit 1;
  if not found then
    current_version := 0;
    profile := jsonb_build_object(
      'categoryId',live.category_id,'rarity',live.rarity,
      'name',jsonb_build_object('en',coalesce(live.en,''),'zh',coalesce(live.zh,'')),
      'introduction',coalesce(live.card_profile->'introduction',blank),
      'trait',coalesce(live.card_profile->'trait',blank),
      'stats',coalesce(live.card_profile->'stats','[null,null,null,null,null,null]'),
      'facts',coalesce(live.card_profile->'facts',case when live.card_profile->>'fact' is null
        then '[]'::jsonb else jsonb_build_array(live.card_profile->'fact') end),
      'clues',coalesce(live.card_profile->'clues',case when live.card_profile->>'clue' is null
        then '[]'::jsonb else jsonb_build_array(live.card_profile->'clue') end)
    );
  end if;
  if changes is not null then
    if (changes->>'version')::int is distinct from current_version then
      result := 'conflict';
    elsif changes#>>'{content,categoryId}' is not null and not exists (
        select from public.catalog_categories where id=changes#>>'{content,categoryId}' and enabled for share) then
      result := 'disabled';
    else
      current_version := current_version+1;
      profile := changes->'content';
      insert into public.catalog_revisions(species_id,version,content,editor)
        select target,current_version,profile,grant_id from public.admin_sessions where token_hash=session_hash;
    end if;
  end if;
  return jsonb_build_object('status',result,'version',current_version,'content',profile);
end $$;
revoke execute on function public.edit_categories, public.edit_catalog_draft from public, anon, authenticated;
grant execute on function public.edit_categories, public.edit_catalog_draft to service_role;
