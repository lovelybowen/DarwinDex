-- Only the API may request or redeem a player sign-in challenge.
-- Store keyed digests, never the mailbox, source address or OTP.
create table public.player_codes (
  mailbox text primary key,
  challenge_id uuid not null default gen_random_uuid(),
  source_key text not null,
  issued_at timestamptz not null,
  proof text,
  failures int not null default 0 check (failures between 0 and 5)
);
create index on public.player_codes (source_key, issued_at);
alter table public.player_codes enable row level security;
revoke all on public.player_codes from public, anon, authenticated;

create function public.reserve_player_code(address_key text, origin_key text, at_time timestamptz)
returns uuid language plpgsql set search_path = '' as $$
declare challenge uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(origin_key, 0));
  if (select count(*) from public.player_codes where source_key = origin_key
      and issued_at > at_time - interval '60 seconds') >= 20 then
    return null;
  end if;
  insert into public.player_codes (mailbox, source_key, issued_at)
    values (address_key, origin_key, at_time)
  on conflict (mailbox) do update set source_key = excluded.source_key,
    challenge_id = excluded.challenge_id, issued_at = excluded.issued_at, proof = null, failures = 0
    where player_codes.issued_at <= at_time - interval '60 seconds'
    returning challenge_id into challenge;
  return challenge;
end $$;

create function public.redeem_player_code(address_key text, requested_id uuid, answer text, at_time timestamptz)
returns text language plpgsql set search_path = '' as $$
declare challenge public.player_codes;
begin
  select * into challenge from public.player_codes where mailbox = address_key and challenge_id = requested_id for update;
  if challenge.proof is null or challenge.issued_at + interval '10 minutes' <= at_time then
    return 'expired_code';
  end if;
  if challenge.proof <> answer then
    update public.player_codes set failures = failures + 1,
      proof = case when failures < 4 then proof end where mailbox = address_key;
    if challenge.failures < 4 then return 'wrong_code'; end if;
    return 'expired_code';
  end if;
  update public.player_codes set proof = null where mailbox = address_key;
  return 'accepted';
end $$;

revoke execute on function public.reserve_player_code, public.redeem_player_code from public, anon, authenticated;
grant execute on function public.reserve_player_code, public.redeem_player_code to service_role;
