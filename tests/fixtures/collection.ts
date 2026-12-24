import { randomUUID } from 'node:crypto'
import { localSql } from './services.js'
import type { player } from './player.js'
import type { components } from '@darwindex/contracts/player'

export function collectedCard(
  owner: Pick<ReturnType<typeof player>, 'id' | 'instanceId'>,
  {
    species = 'f883c440-473b-4983-80a0-c04a13095108',
    trait = 'Stripes',
    rarity = 'common',
    deadline,
  }: {
    species?: string
    trait?: string
    rarity?: components['schemas']['PendingCard']['rarity']
    deadline?: string
  } = {},
) {
  const id = randomUUID()
  localSql(
    `begin;
    insert into public.player_scans(id,player_id,instance_id,submission_id,received_at,
      photo_key,upload_sha256,upload_bytes,game_day,remaining)
    select :'scan',id,:'instance',gen_random_uuid(),instant,'fixture/photo/'||:'scan',
      repeat('0',64),1,(instant at time zone time_zone)::date,4
    from public.players, (select coalesce(nullif(:'deadline','')::timestamptz-interval '30 minutes',now()) as instant) t where id=:'owner';

    insert into public.scan_tasks(observation_id,stage,drawing,species_id,release_id,identification)
    select :'scan','identified','ready',species_id,release_id,jsonb_build_object(
      'commonName',jsonb_build_object('zh',zh,'en',en),'scientificName',scientific_name,
      'traits',jsonb_build_array(jsonb_build_object('zh','特征','en',:'trait')),
      'guide',jsonb_build_object('zh','观察特征','en','Look for markings'))
    from public.published_scan_species where species_id=:'species';

    insert into public.player_cards(id,observation_id,species_id,release_id,illustration_key,
      created_at,expires_at,rarity,reward_version)
    select :'id',observation_id,species_id,release_id,'fixture/art/'||:'scan',
      received_at,received_at+interval '30 minutes',:'rarity','xp-v1'
    from public.scan_tasks join public.player_scans on id=observation_id where id=:'scan';

    select public.apply_collection(p.id,c,p.time_zone,coalesce(nullif(:'deadline','')::timestamptz,now()))
    from public.players p, public.player_cards c where p.id=:'owner' and c.id=:'id';
    commit;`,
    {
      owner: owner.id,
      instance: owner.instanceId,
      scan: randomUUID(),
      id,
      species,
      rarity,
      trait,
      deadline: deadline ?? '',
    },
  )
  return id
}
