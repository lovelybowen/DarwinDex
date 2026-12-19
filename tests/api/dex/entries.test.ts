import { collectedCard } from '../../fixtures/collection.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { beforeReply } from '../../helpers/concurrency.js'
import { bucket, localSql } from '../../fixtures/services.js'
import { player, readyCard } from '../../fixtures/player.js'

test('Dex separates paused holdings and replaces an obsolete cursor after a collection or catalog change', async (t) => {
  const { p, id } = await readyCard()
  const prefix = randomUUID()
  const species = 'f883c440-473b-4983-80a0-c04a13095108'
  const vars = { id, prefix, species }
  t.after(() => {
    localSql(
      `delete from public.scan_pauses where species_id=:'species';
      delete from public.published_scan_species where species_id like :'prefix'||'%'`,
      vars,
    )
  })
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity)
    select :'prefix'||n,gen_random_uuid(),array[:'prefix'||n], 'Fixture '||n,'匿名','Private',true,'rare'
    from generate_series(1,35)n`,
    vars,
  )
  const first = await (await p.request('dex')).json()
  assert.equal(first.entries.length, 30)
  assert.ok(first.next)
  const next = () => p.request('dex?after=' + first.next)
  const second = await (await next()).json()
  assert.equal(second.restart, false)
  assert.equal(second.entries.length, 6)
  assert.ok(!JSON.stringify(first).includes('Private'))
  localSql(
    "update public.published_scan_species set category_id='fish' where species_id=:'prefix'||'1'",
    vars,
  )
  assert.equal((await (await next()).json()).restart, true)
  const changed = await (await p.request('dex')).json()
  assert.equal((await (await p.request('dex?sort=ovr&after=' + changed.next)).json()).restart, true)
  localSql(
    "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
    vars,
  )
  const updated = await (await next()).json()
  assert.equal(updated.restart, true)
  assert.partialDeepStrictEqual(updated.entries[0], { coverId: id, unread: true })
  localSql("insert into public.scan_pauses(species_id) values (:'species')", vars)
  const open = await (await p.request('dex?after=' + updated.next)).json()
  assert.partialDeepStrictEqual(open, {
    section: 'open',
    order: 'recent',
    restart: true,
    collectedSpecies: 0,
    pausedSpecies: 1,
    openSpecies: 35,
  })
  assert.ok(!JSON.stringify(open.entries).includes(id))
  const paused = await (await p.request('dex?section=paused')).json()
  assert.equal(paused.entries.length, 1)
  assert.partialDeepStrictEqual(paused.entries[0], { coverId: id, unread: true, available: false })
})

test('Dex filters and individual reads preserve both dog cards, the cat and the latest cover after a rebuild', async (t) => {
  const p = player()
  const dog = randomUUID()
  const vars = { dog, owner: p.id }
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity,category_id,card_profile)
    select :'dog',gen_random_uuid(),array[:'dog'],'Canis familiaris','家犬','Domestic Dog',true,'rare','mammals',
      jsonb_set(card_profile,'{stats}','[10,10,10,10,10,10]') from public.published_scan_species where 'fixture:cat'=any(source_ids)`,
    vars,
  )
  t.after(() => {
    localSql("delete from public.published_scan_species where species_id=:'dog'", vars)
  })
  const golden = collectedCard(p, { species: dog, trait: 'Golden retriever' })
  const card = await readyCard(p)
  const corgi = card.id
  localSql(
    `update public.player_cards set species_id=:'dog' where id=:'id';
    update public.scan_tasks set identification=jsonb_set(identification,'{traits,0,en}','"Corgi"') where observation_id=:'task'`,
    { dog, id: corgi, task: card.observation },
  )
  await card.save()
  const cat = collectedCard(p)
  const list = async (filters = '') => (await p.request('dex?' + filters)).json()
  const all = await list()
  assert.equal(all.collectedSpecies, 2)
  assert.deepEqual(
    all.entries.map((e: { coverId: string }) => e.coverId),
    [cat, corgi],
  )
  const dogs = all.entries[1]
  assert.partialDeepStrictEqual(dogs, { copies: 2, rarity: 'rare', unread: true })
  assert.deepEqual((await list('collection=collected&category=mammals&rarity=rare&q=DoG')).entries, [
    dogs,
  ])
  assert.equal((await list('q=' + encodeURIComponent('家犬'))).entries.length, 1)
  assert.equal((await list('sort=rarity')).entries[0].coverId, corgi)
  assert.equal((await list('sort=ovr')).entries[0].coverId, cat)
  assert.equal((await list('collection=undiscovered')).entries.length, 0)
  assert.equal((await p.request('dex?sort=invalid')).status, 400)
  const path = 'dex/' + dogs.key + '/cards'
  const latest = await (await p.request(path)).json()
  assert.partialDeepStrictEqual(latest, {
    id: corgi,
    position: 1,
    copies: 2,
    next: golden,
    rarity: 'common',
    stats: [10, 10, 10, 10, 10, 10],
    identification: { commonName: { en: 'Domestic Dog' } },
  })
  assert.equal(latest.identification.traits[0].en, 'Corgi')
  const older = await (await p.request(path + '?cardId=' + golden)).json()
  assert.equal(older.identification.traits[0].en, 'Golden retriever')
  assert.equal(older.position, 2)
  assert.equal((await p.request(path + '?cardId=' + cat)).status, 404)
  const other = player()
  assert.equal((await other.request(path)).status, 404)
  for (const action of ['illustration', 'original']) {
    const image = 'cards/' + corgi + '/' + action
    assert.equal((await other.request(image)).status, 404)
    assert.equal((await p.request(image)).status, 200)
  }
  const read = (id: string) => p.request('cards/' + id + '/read', {})
  assert.equal((await other.request('cards/' + corgi + '/read', {})).status, 404)
  const count = () =>
    localSql(
      "select unread_count from public.dex_entries where player_id=:'owner' and species_id=:'dog'",
      vars,
    )
  assert.equal(count(), '2')
  const results = await Promise.all([read(corgi), read(corgi)])
  for (const result of results) assert.equal(result.status, 200)
  assert.equal(count(), '1')
  assert.equal((await list()).entries[1].unread, true)
  localSql(
    `delete from public.dex_entries where player_id=:'owner'; select public.rebuild_dex(:'owner');select public.rebuild_dex(:'owner')`,
    vars,
  )
  assert.equal(count(), '1')
  assert.deepEqual((await list()).entries, all.entries)
  await read(golden)
  assert.equal((await list()).entries[1].unread, false)
  assert.equal((await p.scanner()).unread, true)
  await read(cat)
  assert.equal((await p.scanner()).unread, false)
  assert.equal((await list()).unread, false)
  assert.equal(
    localSql("select not has_function_privilege('authenticated','public.rebuild_dex(uuid)','execute')"),
    't',
  )
})

test('Dex anonymous search never locates a silhouette by name or leaks an unsafe clue', async (t) => {
  const p = player()
  const hidden = randomUUID()
  t.after(() => {
    localSql("delete from public.published_scan_species where species_id=:'hidden'", { hidden })
  })
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity,category_id,card_profile)
    select :'hidden',gen_random_uuid(),array['secret:ref'],'Example avis','金雕','Golden eagle',true,'epic','birds',
      card_profile||'{"clue":{"zh":"金雕","en":"A golden eagle"}}'::jsonb from public.published_scan_species where 'fixture:cat'=any(source_ids)`,
    { hidden },
  )
  const query = 'dex?category=birds&collection=undiscovered&rarity=epic'
  const result = await (await p.request(query)).json()
  assert.equal(result.entries.length, 1)
  assert.partialDeepStrictEqual(result.entries[0], {
    silhouette: 'bird',
    rarity: 'epic',
    commonName: null,
    coverId: null,
    unread: false,
    copies: 0,
  })
  assert.ok(!JSON.stringify(result).includes(hidden))
  assert.doesNotMatch(JSON.stringify(result), /eagle|金雕|Example avis|secret:ref/i)
  for (const name of ['金雕', 'eagle', 'Example avis', '%', '_']) {
    assert.deepEqual(
      (await (await p.request(query + '&q=' + encodeURIComponent(name))).json()).entries,
      [],
    )
  }
  assert.equal((await p.request('dex/' + result.entries[0].key + '/cards')).status, 404)
})

test('card detail binds private assets to the session, current card and browser without new calls', async () => {
  const { p, id, observation, save } = await readyCard()
  const other = player()
  const before = 'observations/' + observation
  const query = '?instanceId=' + p.instanceId
  const stored = 'cards/' + id
  const calls = () =>
    localSql(
      "select string_agg(step,',' order by step) from public.scan_calls where observation_id=:'id'",
      { id: observation },
    )
  assert.equal(calls(), 'identification,illustration')
  for (const source of ['photo', 'illustration']) {
    const path = before + '/' + source
    assert.equal((await other.request(path + query)).status, 404)
    assert.equal((await p.request(path + '?instanceId=' + randomUUID())).status, 404)
    const asset = await p.request(path + query)
    assert.equal(asset.status, 200)
    assert.equal(asset.headers.get('cache-control'), 'private, no-store')
    assert.equal(
      (await p.request(stored + '/' + (source === 'photo' ? 'original' : source))).status,
      404,
    )
  }
  const activeCheck = before + '/photo' + query + '&verify=1'
  const savedCheck = stored + '/original?verify=1'
  async function passiveAccess(url: string, illustration: string, original: string) {
    localSql(
      "update public.player_sessions set active_at=now()-interval '1 day' where player_id=:'id'",
      { id: p.id },
    )
    const check = await p.request(url)
    assert.equal(check.status, 204)
    assert.equal(await check.text(), '')
    assert.equal(check.headers.get('cache-control'), 'private, no-store')
    assert.equal((await other.request(url)).status, 404)
    for (const path of ['dex', 'profile', illustration]) {
      assert.equal((await p.request(path)).status, 200)
    }
    const idle = () =>
      localSql(
        "select active_at<now()-interval '23 hours' from public.player_sessions where player_id=:'id'",
        { id: p.id },
      )
    assert.equal(idle(), 't')
    assert.equal((await p.request(original)).status, 200)
    assert.equal(idle(), 'f')
  }
  await passiveAccess(activeCheck, before + '/illustration' + query, before + '/photo' + query)
  assert.equal((await p.request(savedCheck)).status, 404)
  const identity = (await (await p.request(before + query)).json()).identification
  const key = localSql("select photo_key from public.player_scans where id=:'observation'", {
    observation,
  })
  const photoPath = new URL(bucket + '/' + key).pathname
  const released = await beforeReply(
    photoPath,
    async () => p.request(before + '/photo' + query),
    async () => {
      assert.equal((await save()).status, 200)
    },
  )
  assert.equal(released.status, 404)
  assert.equal(released.headers.get('cache-control'), 'private, no-store')
  await passiveAccess(savedCheck, stored + '/illustration', stored + '/original')
  assert.equal((await p.request(activeCheck)).status, 404)
  const grid = await (await p.request('dex')).json()
  const slot = 'dex/' + grid.entries[0].key + '/cards'
  for (let i = 0; i < 2; i++) {
    const detail = await (await p.request(slot)).json()
    assert.equal(detail.id, id)
    assert.deepEqual(detail.identification.guide, identity.guide)
    assert.deepEqual(detail.identification.traits, identity.traits)
    assert.deepEqual(detail.stats, [58, 62, 44, 86, 65, 70])
    const original = await p.request(stored + '/original')
    assert.equal(original.status, 200)
    assert.equal(original.headers.get('cache-control'), 'private, no-store')
    assert.equal(original.headers.get('content-type'), 'image/jpeg')
    assert.equal((await p.request(stored + '/illustration')).status, 200)
  }
  for (const source of ['photo', 'illustration', 'card']) {
    assert.equal((await p.request(before + '/' + source + query)).status, 404)
  }
  assert.equal((await other.request(slot)).status, 404)
  const revoked = await beforeReply(
    photoPath,
    async () => p.request(stored + '/original'),
    async () => {
      localSql("update public.players set disabled=true where id=:'owner'", { owner: p.id })
    },
  )
  assert.equal(revoked.status, 401)
  assert.deepEqual(await revoked.json(), { code: 'unauthorized', retryable: false })
  for (const path of [slot, stored + '/original', stored + '/illustration', activeCheck, savedCheck])
    assert.equal((await p.request(path)).status, 401)
  assert.equal(calls(), 'identification,illustration')
})
