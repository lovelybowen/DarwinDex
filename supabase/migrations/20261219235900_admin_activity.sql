create function public.admin_activity(session_hash text, filters jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  cutoff timestamptz := statement_timestamp();
  first_row integer := ((filters->>'page')::integer-1)*8;
  object_key text := lower(filters->>'object');
begin
  if public.read_admin_session(session_hash,false) is null then return null; end if;
  return (
    with events(at_time, actor, action, object_id, event_id, outcome, context) as (
      select v.occurred_at,v.administrator,'original',s.id::text,v.id::text,v.result,'{}'::jsonb
      from public.original_views v
      left join (public.player_scans s join public.players p on p.id=s.player_id and p.deleted_at is null
        join auth.users u on u.id=p.identity_id and u.deleted_at is null) on s.id=v.observation_id
      union all
      select occurred_at,administrator,'grant',player_id::text,id::text,result,
        jsonb_build_object('quantity',quantity,'before',before_balance,'after',after_balance,
          'resetAt',reset_at,'reason',case when player_id is not null then reason end)
      from public.scan_grant_events
      union all
      select occurred_at,administrator,action,player_id::text,id::text,result,'{}'
      from public.player_access_events
      union all
      select occurred_at,actor,'settings',kind,id::text,result,
        jsonb_build_object('revision',previous->'revision','savedRevision',saved_revision,
          'before',jsonb_strip_nulls(jsonb_build_object('limitMicros',previous->'daily_limit_micros',
            'thresholds',previous->'thresholds','settings',previous->'settings')),
          'requested',jsonb_strip_nulls(jsonb_build_object('limitMicros',requested->'limitMicros',
            'thresholds',requested->'thresholds','settings',requested->'settings')),
          'emailChanged',previous->>'notify_email' is distinct from requested->>'email')
      from public.budget_changes
      union all
      select finished_at,publisher,case when target_version is null then 'publish' else 'rollback' end,
        'v'||(base_version+case when status='published' then 1 else 0 end),request_id::text,status,
        jsonb_build_object('base',base_version,'target',target_version,'count',jsonb_array_length(selection))
      from public.catalog_releases where status<>'preview'
      union all
      select finished_at,administrator,action,
        case when species_id ~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then species_id end,request_id::text,result,
        jsonb_build_object('base',base_version,'revision',revision)
      from public.catalog_availability_events where action is not null
    ), filtered as (
      select *,outcome in ('viewed','applied','saved','published') as success
      from events
      where at_time>cutoff-interval '365 days' and at_time<=cutoff
        and at_time>=(filters->>'from')::timestamptz and at_time<(filters->>'until')::timestamptz
        and (not filters ? 'actor' or starts_with(actor::text,lower(filters->>'actor')))
        and (object_key is null or (action not in ('publish','rollback') and starts_with(lower(object_id),object_key))
          or event_id=object_key
          or (action in ('publish','rollback') and object_key in (object_id,'v'||(context->>'base'),'v'||(context->>'target'))))
        and (not filters ? 'action' or action=filters->>'action')
    ), matched as (
      select * from filtered where not filters ? 'result' or success=(filters->>'result'='success')
    ), page as (
      select * from matched order by at_time desc,action,event_id limit 8 offset first_row
    )
    select jsonb_build_object('asOf',cutoff,'total',(select count(*) from matched),
      'items',coalesce(jsonb_agg(jsonb_build_object('at',at_time,'actor',actor,'action',action,
        'object',object_id,'id',event_id,'success',success,'outcome',outcome) || context
        order by at_time desc,action,event_id),'[]')) from page
  );
end $$;
revoke execute on function public.admin_activity from public,anon,authenticated;
grant execute on function public.admin_activity to service_role;
