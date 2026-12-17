-- Execute only while all three business domains still use their bootstrap targets.
-- Reject a legacy database instead of making a cutover decision for it.
do $$
begin
  if guest_upgrade.close_intake('{}') is distinct from
    '{"anonymous_identities":0,"owners":0,"receipts":0,"photos":0,"tasks":0,
      "cards":0,"artworks":0,"unresolved_calls":0,"issues":{}}'::jsonb then
    raise exception 'Unexpected legacy data in production';
  end if;
  update public.player_registration set enabled = false where singleton and enabled;
end $$;
