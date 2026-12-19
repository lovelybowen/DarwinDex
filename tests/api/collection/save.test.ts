import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { localSql, sample } from '../../fixtures/services.js'
import { player, readyCard } from '../../fixtures/player.js'
import { growth, offlineTick, tickWithoutModels } from '../../helpers/player.js'

test('manual save exposes one private receipt, one lit entry and 60 XP even after replay', async () => {
  const { p, id, path, observation, key, save, decision } = await readyCard()
  const stranger = player()
  const other = player(p.id)
  const art = path + '/illustration'
  assert.equal((await p.request(art)).status, 404)
  assert.equal((await stranger.request(path + '/save', key)).status, 404)
  assert.equal(
    (await other.request(path + '/save', { ...key, instanceId: other.instanceId })).status,
    404,
  )
  assert.equal((await p.request(path + '/save', { ...key, xp: 600 })).status, 400)
  assert.partialDeepStrictEqual(await (await decision()).json(), {
    status: 'pending',
    receipt: null,
    original: false,
  })
  assert.equal((await p.scanner()).unread, false)
  const [first, retry] = await Promise.all([save(), save()])
  assert.equal(first.status, 200)
  const body = await first.json()
  assert.match(first.headers.get('cache-control')!, /no-store/)
  assert.deepEqual(await retry.json(), body)
  assert.deepEqual(await (await decision()).json(), body)
  assert.deepEqual(await (await save(randomUUID())).json(), { ...body, original: false })
  assert.partialDeepStrictEqual(body, {
    id,
    original: true,
    status: 'collected',
    receipt: {
      method: 'manual',
      dailyXp: 10,
      firstXp: 50,
      totalXp: 60,
      level: 1,
      progress: 60,
      levelUp: false,
      copies: 1,
      collectedSpecies: 1,
    },
  })
  assert.partialDeepStrictEqual(await p.scanner(), { active: null, used: 1, remaining: 4, unread: true })
  assert.equal((await other.scanner()).unread, true)
  assert.equal((await other.request(art)).status, 200)
  assert.equal((await stranger.request(art)).status, 404)
  assert.equal((await stranger.request(path + '?' + new URLSearchParams(key))).status, 404)
  assert.equal(
    (await p.request('observations/' + observation + '/photo?instanceId=' + p.instanceId)).status,
    404,
  )
  assert.equal(
    localSql(
      `select card_count,cover_id=:'id',unread_count,category_id,discovered_at=collected_at,
    (select sum(xp) from public.xp_events where card_id=:'id'),
    (select count(*) from public.collection_events where card_id=:'id'),
    (select count(*) from public.exploration_days where player_id=:'owner')
    from public.dex_entries e join public.first_discoveries d using(player_id,species_id)
    join public.card_collections c using(player_id,species_id,card_id)
    where e.player_id=:'owner' and read_at is null`,
      { owner: p.id, id },
    ),
    '1|t|1|mammals|t|60|1|1',
  )
  const next = await readyCard(p)
  assert.equal((await next.save(key.requestId)).status, 409)
  assert.equal((await (await next.decision()).json()).status, 'pending')
  assert.equal(
    localSql(`select not has_function_privilege('authenticated','public.card_decision(uuid,text,uuid,uuid,uuid,boolean)','execute')
    and not has_table_privilege('anon','public.card_collections','select')
    and not has_table_privilege('authenticated','public.xp_events','insert')`),
    't',
  )
})

test('a collection outbox fault rolls back all rewards, the dex, unread and camera release', async () => {
  const { id, p, save, decision, observation } = await readyCard()
  const name = 'test_fault_' + id.replaceAll('-', '')
  localSql(
    `alter table public.collection_events add constraint ${name} check(card_id<>:'id') not valid`,
    { id },
  )
  try {
    assert.equal((await save()).status, 503)
    assert.equal((await (await decision()).json()).status, 'pending')
    assert.partialDeepStrictEqual(await p.scanner(), { active: { id: observation }, unread: false })
    for (const table of [
      'card_collections',
      'dex_entries',
      'player_growth',
      'xp_events',
      'first_discoveries',
      'exploration_days',
      'save_requests',
      'card_operations',
    ]) {
      assert.equal(
        localSql(`select count(*) from public.${table} where player_id=:'owner'`, { owner: p.id }),
        '0',
        table,
      )
    }
    assert.equal(
      localSql("select count(*) from public.collection_events where card_id=:'id'", { id }),
      '0',
    )
  } finally {
    localSql(`alter table public.collection_events drop constraint ${name}`)
  }
  assert.equal((await (await save()).json()).receipt.totalXp, 60)
})

test('earlier automatic deadline beats a manual save, and two same-day cats share a single award', async () => {
  const a = await readyCard()
  const b = await readyCard(player(a.p.id))
  localSql(
    `update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'`,
    { id: a.id },
  )
  const manual = await (await b.save()).json()
  const automatic = await (await a.save()).json()
  assert.partialDeepStrictEqual(manual, {
    original: true,
    receipt: { method: 'manual', copies: 2, dailyXp: 0, firstXp: 0, totalXp: 60 },
  })
  assert.partialDeepStrictEqual(automatic, {
    original: false,
    receipt: { method: 'automatic', copies: 1, dailyXp: 10, firstXp: 50, totalXp: 60 },
  })
  assert.equal(automatic.receipt.collectedAt, automatic.expiresAt)
  assert.equal(
    localSql(
      `select card_count,unread_count,cover_id=:'id',total_xp,streak,longest
    from public.dex_entries join public.player_growth using(player_id) where player_id=:'owner'`,
      { id: b.id, owner: a.p.id },
    ),
    '2|2|t|60|1|1',
  )
})

test('simultaneous manual saves serialize per player and report a combined first discovery and level', async () => {
  const a = await readyCard()
  const b = await readyCard(player(a.p.id))
  localSql(`insert into public.player_growth(player_id,total_xp,progress) values(:'id',90,90)`, {
    id: a.p.id,
  })
  const values = await Promise.all(
    [a.save(), b.save()].map(async (r) => (await (await r).json()).receipt),
  )
  values.sort((x, y) => x.copies - y.copies)
  assert.partialDeepStrictEqual(values[0], {
    firstXp: 50,
    dailyXp: 10,
    levelUp: true,
    level: 2,
    progress: 50,
    totalXp: 150,
  })
  assert.partialDeepStrictEqual(values[1], {
    firstXp: 0,
    dailyXp: 0,
    levelUp: false,
    level: 2,
    progress: 50,
    totalXp: 150,
  })
  assert.equal((await a.p.scanner()).active, null)
  assert.equal((await b.p.scanner()).active, null)
})

test('exactly at the deadline automatic settlement wins, and delayed processing uses the earlier catalog', async (t) => {
  const { id, p, save } = await readyCard()
  const vars = { id, owner: p.id, species: 'f883c440-473b-4983-80a0-c04a13095108' }
  assert.equal(
    localSql(
      `begin;
    select public.apply_collection(:'owner',c,'Asia/Tokyo',c.expires_at)
      from public.player_cards c where id=:'id' for update;
    select method,processed_at=collected_at from public.card_collections where card_id=:'id';
    rollback`,
      vars,
    ),
    'automatic|t',
  )
  t.after(() => {
    localSql(
      `delete from public.scan_pauses where species_id=:'species';
      update public.published_scan_species set category_id='mammals' where species_id=:'species'`,
      vars,
    )
  })
  localSql(
    `begin;
    update public.published_scan_species set category_id='changed' where species_id=:'species';
    -- The deadline falls between the two writes of one unpublished revision.
    with cutoff as (select clock_timestamp() as instant)
    update public.player_cards set created_at=instant-interval '30 minutes',expires_at=instant
      from cutoff where id=:'id';
    insert into public.scan_pauses(species_id) values(:'species');
    commit`,
    vars,
  )
  const { receipt } = await (await save()).json()
  assert.partialDeepStrictEqual(receipt, { method: 'automatic', collectedSpecies: 1, nextLevelXp: 100 })
  assert.equal(
    localSql("select category_id from public.first_discoveries where card_id=:'id'", vars),
    'mammals',
  )
  assert.partialDeepStrictEqual(await p.scanner(), { returning: true, collectedToday: 1, unread: true })
})

test('a missed collection tick settles in deadline order across Tokyo midnight without a session or visit', async () => {
  const p = player()
  const older = await readyCard(p)
  const later = await readyCard(player(p.id))
  const vars = { owner: p.id, older: older.id, later: later.id }
  localSql(
    `begin;
    update public.player_cards set created_at=case when id=:'older'
      then '2026-12-14 23:29+09'::timestamptz else '2026-12-14 23:50+09' end,
      expires_at=case when id=:'older' then '2026-12-14 23:59+09'::timestamptz
      else '2026-12-15 00:20+09' end where id in (:'older',:'later');
    update public.player_scans s set received_at=c.created_at-interval '5 minutes',
      game_day='2026-12-14' from public.player_cards c where c.observation_id=s.id and s.player_id=:'owner';
    delete from public.player_sessions where player_id=:'owner';
    commit;`,
    vars,
  )
  await tickWithoutModels()
  assert.equal(
    localSql(
      `select s.game_day,c.game_day,c.method,c.collected_at=p.expires_at,c.processed_at>p.expires_at,
      c.receipt->>'dailyXp',c.receipt->>'firstXp',c.read_at is null
    from public.card_collections c join public.player_cards p on c.card_id=p.id
    join public.player_scans s on s.id=p.observation_id
    where s.player_id=:'owner' and s.released_at is not null order by c.collected_at`,
      vars,
    ),
    '2026-12-14|2026-12-14|automatic|t|t|10|50|t\n2026-12-14|2026-12-15|automatic|t|t|10|0|t',
  )
  await offlineTick()
  assert.equal(
    localSql(
      `select total_xp,streak,longest,card_count,unread_count,cover_id=:'later',
    (select count(*) from public.player_sessions where player_id=:'owner')
    from public.player_growth join public.dex_entries using(player_id) where player_id=:'owner'`,
      vars,
    ),
    '70|2|2|2|2|t|0',
  )
  assert.equal((await older.save()).status, 401)
  const visitor = player(p.id)
  assert.partialDeepStrictEqual(await visitor.scanner(), { active: null, unread: true })
  const dex = await (await visitor.request('dex')).json()
  assert.partialDeepStrictEqual(dex.entries[0], { coverId: later.id, unread: true, copies: 2 })
  assert.equal((await visitor.scanner()).unread, true)
  const stranger = await (await player().request('dex')).json()
  assert.equal(stranger.unread, false)
  assert.equal(
    stranger.entries.some((e: { commonName: unknown; coverId: unknown }) => e.commonName || e.coverId),
    false,
  )
})

test('minute 29 remains pending, the scheduler processes disabled accounts and never touches session activity', async () => {
  const { id, observation, p, decision } = await readyCard()
  const vars = { id, owner: p.id }
  localSql(
    `update public.player_cards set created_at=now()-interval '29 minutes',expires_at=now()+interval '1 minute'
    where id=:'id'`,
    vars,
  )
  const pending = await (await decision()).json()
  await offlineTick()
  assert.equal((await (await decision()).json()).expiresAt, pending.expiresAt)
  const nextDeadline = pending.expiresAt
  assert.partialDeepStrictEqual(await p.scanner(), { active: { id: observation }, nextDeadline })
  assert.partialDeepStrictEqual(await (await p.request('dex')).json(), { unread: false, nextDeadline })
  assert.equal((await growth(p)).nextDeadline, nextDeadline)
  const active = () =>
    localSql("select active_at from public.player_sessions where player_id=:'owner'", vars)
  const time = active()
  localSql(
    `update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'`,
    vars,
  )
  await offlineTick()
  assert.equal(active(), time)
  assert.equal(
    localSql("select method from public.card_collections where card_id=:'id'", vars),
    'automatic',
  )
  const b = await readyCard()
  localSql(
    `update public.players set disabled=true where id=:'owner';
    update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'`,
    { id: b.id, owner: b.p.id },
  )
  await offlineTick()
  assert.equal(
    localSql("select count(*) from public.card_collections where card_id=:'id'", { id: b.id }),
    '1',
  )
  assert.equal((await b.p.request('dex')).status, 401)
})

test('automatic tick racing a manual save never doubles a same-species first reward or cover', async () => {
  const a = await readyCard()
  const b = await readyCard(player(a.p.id))
  localSql(
    "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
    { id: a.id },
  )
  const [manual] = await Promise.all([b.save(), offlineTick()])
  assert.partialDeepStrictEqual(await manual.json(), {
    original: true,
    receipt: { method: 'manual', dailyXp: 0, firstXp: 0, copies: 2 },
  })
  assert.partialDeepStrictEqual(await (await a.save()).json(), {
    original: false,
    currentCopies: 2,
    receipt: { method: 'automatic', dailyXp: 10, firstXp: 50, copies: 1 },
  })
  assert.equal(
    localSql(
      `select card_count,unread_count,total_xp,cover_id=:'later',
    (select count(*) from public.xp_events where player_id=:'owner')
    from public.dex_entries join public.player_growth using(player_id) where player_id=:'owner'`,
      { owner: a.p.id, later: b.id },
    ),
    '2|2|60|t|2',
  )
})

test('returning to the scanner or Dex catches up an overdue card even before a missed tick runs', async () => {
  for (const screen of ['scanner', 'dex']) {
    const { p, id } = await readyCard()
    localSql(
      "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
      { id },
    )
    const response = screen === 'scanner' ? await p.scanner() : await (await p.request('dex')).json()
    assert.partialDeepStrictEqual(response, { unread: true, nextDeadline: null })
    assert.equal((await p.scanner()).active, null)
    assert.equal(
      localSql(
        "select count(*) from public.card_collections where card_id=:'id' and method='automatic'",
        { id },
      ),
      '1',
    )
  }
  assert.equal(
    localSql(`select not has_function_privilege('anon','public.collect_due(uuid)','execute')
    and not has_function_privilege('authenticated','public.dex_page(uuid,text,text)','execute')`),
    't',
  )
})

test('an invalid reward snapshot defers only its owner and can be retried without duplicating the healthy account', async (t) => {
  const a = await readyCard()
  const b = await readyCard()
  const vars = { a: a.id, b: b.id }
  t.after(() => {
    localSql("update public.player_cards set reward_version='xp-v1' where id=:'a'", vars)
  })
  localSql(
    `update public.player_cards set created_at=now()-interval '31 minutes',
     expires_at=now()-interval '1 minute' where id in (:'a',:'b');
     update public.player_cards set reward_version='invalid' where id=:'a'`,
    vars,
  )
  const first = await offlineTick(503)
  assert.equal(first.errors, 1)
  assert.equal(
    localSql("select card_id=:'b' from public.card_collections where card_id in (:'a',:'b')", vars),
    't',
  )
  assert.equal(
    localSql("select retry_collection_at>now() from public.player_cards where id=:'a'", vars),
    't',
  )
  localSql(
    "update public.player_cards set reward_version='xp-v1',retry_collection_at=now() where id=:'a'",
    vars,
  )
  await offlineTick()
  assert.equal(
    localSql(`select count(*),sum(xp) from public.xp_events where card_id in (:'a',:'b')`, vars),
    '4|120',
  )
})

test('growth, card detail, receipt lookup and new submissions catch up only the current player', async () => {
  const cards = await Promise.all([readyCard(), readyCard(), readyCard(), readyCard()])
  const [summary, detail, receipt, scan] = cards
  const slot = localSql(
    "select dex_key from public.published_scan_species join public.player_cards using(species_id) where id=:'id'",
    { id: detail.id },
  )
  for (const { id } of cards) {
    localSql(
      "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
      { id },
    )
  }
  assert.partialDeepStrictEqual(await growth(summary.p), { cards: 1, nextDeadline: null })
  assert.equal((await (await detail.p.request('dex/' + slot + '/cards')).json()).id, detail.id)
  assert.partialDeepStrictEqual(await (await receipt.decision()).json(), {
    status: 'collected',
    receipt: { method: 'automatic' },
  })
  const upload = await scan.p.put((await sample()).photo)
  const method = () =>
    localSql("select method from public.card_collections where card_id=:'id'", { id: scan.id })
  assert.equal(method(), '')
  assert.equal((await scan.p.request('observations', upload)).status, 200)
  assert.equal(method(), 'automatic')
})
