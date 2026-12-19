create table public.player_feedback (
  player_id uuid not null references public.players,
  request_id uuid not null,
  message text not null check (length(message) between 1 and 500 and message ~ '[^[:space:]]'),
  card_id uuid references public.player_cards,
  attachments uuid[] not null check (cardinality(attachments) <= 5),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '365 days',
  primary key (player_id, request_id)
);
create index feedback_expiry on public.player_feedback(expires_at);

create table public.feedback_attachments (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players,
  ready boolean not null default false,
  request_id uuid,
  expires_at timestamptz not null default now() + interval '24 hours',
  foreign key (player_id, request_id) references public.player_feedback on delete set null (request_id)
);
create index attachment_expiry on public.feedback_attachments(expires_at);
alter table public.player_feedback enable row level security;
alter table public.feedback_attachments enable row level security;
revoke all on public.player_feedback,public.feedback_attachments from public,anon,authenticated;
grant select,insert,update,delete on public.player_feedback,public.feedback_attachments to service_role;

create function public.submit_feedback(owner_id uuid,session_hash text,operation uuid,
    content text,images uuid[],target uuid default null)
returns text language plpgsql set search_path='' as $$
declare
  matched integer;
  prior public.player_feedback;
  submitted timestamptz;
begin
  perform from public.players where id=owner_id and not disabled for update;
  if not found or (public.read_player_session(session_hash)#>>'{player,id}')::uuid
    is distinct from owner_id then return 'unauthorized'; end if;

  select * into prior from public.player_feedback where player_id=owner_id and request_id=operation;
  if found then
    if prior.message=content and prior.card_id is not distinct from target and prior.attachments=images
      then return 'sent'; end if;
    return 'conflict';
  end if;
  if target is not null and not exists (
    select from public.card_collections where player_id=owner_id and card_id=target
  ) then return 'not_found'; end if;

  submitted:=clock_timestamp();
  perform from public.feedback_attachments where player_id=owner_id and id=any(images)
    and ready and request_id is null and expires_at>submitted for update;
  get diagnostics matched = row_count;
  if matched<>cardinality(images)
    then return 'invalid_request'; end if;
  insert into public.player_feedback(player_id,request_id,message,card_id,attachments,created_at,expires_at)
    values(owner_id,operation,content,target,images,submitted,submitted+interval '365 days');
  update public.feedback_attachments set request_id=operation,expires_at=submitted+interval '90 days'
    where player_id=owner_id and id=any(images);
  return 'sent';
end $$;
revoke execute on function public.submit_feedback from public,anon,authenticated;
grant execute on function public.submit_feedback to service_role;
