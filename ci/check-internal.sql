-- Read back committed state. Leave this gate in place until public launch is approved.
do $$
begin
  if (select enabled from public.player_registration where singleton) is distinct from false
     or not exists (select from public.guest_intake
                    where source_version = 'guest-v0' and closed_at is not null) then
    raise exception 'Internal release requires closed registration and guest intake';
  end if;
end $$;
