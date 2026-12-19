create table public.email_verification_locks (
  mailbox text primary key,
  owner uuid not null,
  expires_at timestamptz not null
);
alter table public.email_verification_locks enable row level security;
revoke all on public.email_verification_locks from public, anon, authenticated;

create function public.claim_email_verification(address_key text, challenge uuid)
returns boolean language plpgsql set search_path = '' as $$
begin
  insert into public.email_verification_locks as held (mailbox, owner, expires_at)
    values (address_key, challenge, clock_timestamp() + interval '30 seconds')
    on conflict (mailbox) do update set owner = excluded.owner, expires_at = excluded.expires_at
    where held.expires_at <= clock_timestamp();
  return found;
end $$;
revoke execute on function public.claim_email_verification from public, anon, authenticated;
grant execute on function public.claim_email_verification to service_role;
