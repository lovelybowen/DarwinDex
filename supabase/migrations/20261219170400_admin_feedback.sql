alter table public.players add column deleted_at timestamptz;
alter table public.player_feedback add column id uuid not null default gen_random_uuid() unique;
create index feedback_newest on public.player_feedback(created_at desc,id desc);

create function public.admin_feedback(session_hash text, search_text text, start_at timestamptz,
  end_at timestamptz, page_number integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  checked_at timestamptz;
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  checked_at := clock_timestamp();
  return (
    with matches as (
      select f.*,p.nickname,u.email
      from public.player_feedback f
      join public.players p on p.id=f.player_id and p.deleted_at is null
      join auth.users u on u.id=p.identity_id and u.deleted_at is null
      where f.expires_at>checked_at and f.created_at>=start_at and f.created_at<end_at
        and (search_text='' or strpos(lower(p.nickname),lower(search_text))>0
          or strpos(lower(u.email),lower(search_text))>0 or p.id::text=lower(search_text))
    ), page as (
      select * from matches order by created_at desc,id desc limit 7 offset (page_number-1)*7
    )
    select jsonb_build_object('asOf',checked_at,'total',(select count(*) from matches),
      'items',coalesce(jsonb_agg(jsonb_build_object(
        'id',f.id,'playerId',f.player_id,'nickname',f.nickname,'email',f.email,
        'createdAt',f.created_at,'expiresAt',f.expires_at,'message',f.message,
        'card',case when f.card_id is null then null
          when c.card_id is null then 'deleted' else c.card_id::text end,
        'attachmentCount',cardinality(f.attachments),
        'attachments',array(
          select jsonb_build_object('id',a.id,'expiresAt',a.expires_at)
          from public.feedback_attachments a
          where a.player_id=f.player_id and a.request_id=f.request_id and a.id=any(f.attachments)
            and a.ready and a.expires_at>checked_at
          order by array_position(f.attachments,a.id))
      ) order by f.created_at desc,f.id desc),'[]'::jsonb))
    from page f left join public.card_collections c on c.card_id=f.card_id and c.player_id=f.player_id
  );
end $$;

create function public.feedback_image_owner(session_hash text, feedback_id uuid, asset_id uuid)
returns text language plpgsql security definer set search_path='' as $$
begin
  if public.read_admin_session(session_hash,false) is null then return 'unauthorized'; end if;
  return (
    select f.player_id::text from public.player_feedback f
    join public.players p on p.id=f.player_id and p.deleted_at is null
    join auth.users u on u.id=p.identity_id and u.deleted_at is null
    join public.feedback_attachments a using (player_id,request_id)
    where f.id=feedback_id and a.id=asset_id and a.id=any(f.attachments) and a.ready
      and a.expires_at>clock_timestamp() and f.expires_at>clock_timestamp()
  );
end $$;
revoke execute on function public.admin_feedback,public.feedback_image_owner from public,anon,authenticated;
grant execute on function public.admin_feedback,public.feedback_image_owner to service_role;
