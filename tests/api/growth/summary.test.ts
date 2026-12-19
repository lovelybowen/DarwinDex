import { collectedCard } from '../../fixtures/collection.js'
import { identifyScan } from '../../../apps/api/src/modules/scans/index.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../../../apps/api/src/app.js'
import { localSql, sample } from '../../fixtures/services.js'
import { app, player, readyCard } from '../../fixtures/player.js'
import { growth } from '../../helpers/player.js'

test('growth summary starts empty and accounts for 190 XP, three species, four cards and five scans', async () => {
  const p = player()
  const empty = await growth(p)
  assert.partialDeepStrictEqual(empty, {
    today: { scans: 0, used: 0, returned: 0, xp: 0, discoveries: 0, cards: 0, thumbnails: [] },
    level: 1,
    progress: 0,
    totalXp: 0,
    nextLevelXp: 100,
    streak: 0,
    longest: 0,
    cards: 0,
    species: 0,
    rare: 0,
    unread: false,
  })
  assert.equal(empty.days.length, 7)
  assert.ok(empty.days.every((day: { explored: boolean }) => !day.explored))
  assert.equal((await app.request('/v1/player/growth')).status, 401)
  const ids: string[] = []
  for (const [species, tier, points] of [
    ['cat', 'common', 60],
    ['cat', 'common', 0],
    ['dog', 'common', 60],
    ['bird', 'uncommon', 70],
  ] as const) {
    const card = await readyCard(p)
    ids.unshift(card.id)
    localSql("update public.player_cards set species_id=:'species',rarity=:'tier' where id=:'id'", {
      id: card.id,
      species,
      tier,
    })
    const { receipt } = await (await card.save()).json()
    assert.equal(receipt.dailyXp + receipt.firstXp, points)
    assert.equal(receipt.levelUp, species === 'dog')
  }
  const { id } = await (await p.request('observations', await p.put((await sample()).photo))).json()
  await identifyScan(id, async () => ({ clear: false, reason: 'no_animal' }))
  const result = await growth(p)
  assert.deepEqual(
    result.today.thumbnails.map((card: { id: string }) => card.id),
    ids,
  )
  assert.partialDeepStrictEqual(result, {
    today: { scans: 5, used: 5, returned: 0, xp: 190, discoveries: 3, cards: 4 },
    totalXp: 190,
    level: 2,
    progress: 90,
    nextLevelXp: 200,
    streak: 1,
    longest: 1,
    species: 3,
    cards: 4,
    rare: 0,
    dailyRemaining: 0,
    unread: true,
  })
  assert.equal((await growth(player())).totalXp, 0)
  assert.equal(
    localSql(
      "select not has_function_privilege('anon','public.growth_summary(uuid,timestamptz)','execute') and not has_function_privilege('authenticated','public.growth_summary(uuid,timestamptz)','execute')",
    ),
    't',
  )
})

test('growth rewards match the five acquisition tiers, with carryover across levels', async () => {
  const p = player()
  const rules = (await growth(p)).rewards
  assert.equal(rules.first, 50)
  for (const [tier, daily] of Object.entries({
    common: 10,
    uncommon: 20,
    rare: 40,
    epic: 80,
    legendary: 150,
  })) {
    const card = await readyCard(p)
    localSql("update public.player_cards set species_id=:'tier',rarity=:'tier' where id=:'id'", {
      id: card.id,
      tier,
    })
    const { receipt } = await (await card.save()).json()
    assert.equal(receipt.dailyXp, daily)
    assert.equal(rules[tier], daily)
    assert.equal(receipt.firstXp, rules.first)
  }
  assert.partialDeepStrictEqual(await growth(p), {
    totalXp: 550,
    level: 3,
    progress: 250,
    nextLevelXp: 300,
    species: 5,
    rare: 3,
    cards: 5,
    streak: 1,
    longest: 1,
  })
})

test('growth history uses account dates across short and long DST days and preserves the best after a gap', async () => {
  for (const [start, first, second, reset, after] of [
    ['2026-03-07', '2026-03-08T07:59Z', '2026-03-08T08:00Z', '2026-03-09T07:00Z', '2026-03-10T07:00Z'],
    ['2026-10-31', '2026-11-01T06:59Z', '2026-11-01T07:00Z', '2026-11-02T08:00Z', '2026-11-03T08:00Z'],
  ] as const) {
    const p = player()
    localSql("update public.players set time_zone='America/Los_Angeles' where id=:'id'", { id: p.id })
    const at = (instant: string) =>
      growth(
        player(
          p.id,
          createApp(undefined, () => Date.parse(instant)),
        ),
      )
    collectedCard(p, { deadline: first })
    const id = collectedCard(p, { deadline: second })
    assert.partialDeepStrictEqual((await at(first)).today, {
      scans: 2,
      used: 2,
      cards: 1,
      discoveries: 1,
      xp: 60,
    })
    const day = await at(second)
    assert.partialDeepStrictEqual(day.today, {
      scans: 0,
      used: 0,
      cards: 1,
      discoveries: 0,
      xp: 10,
      thumbnails: [{ id }],
    })
    assert.equal(Date.parse(day.resetAt), Date.parse(reset))
    assert.equal(day.days[5].date, start)
    assert.deepEqual(
      day.days.map((d: { explored: boolean }) => d.explored),
      [false, false, false, false, false, true, true],
    )
    assert.partialDeepStrictEqual(day, { streak: 2, longest: 2, totalXp: 70, cards: 2, species: 1 })
    assert.equal((await at(reset)).streak, 2)
    assert.equal((await at(after)).streak, 0)
    collectedCard(p, { deadline: after })
    const restarted = await at(after)
    assert.partialDeepStrictEqual(restarted, { streak: 1, longest: 2, totalXp: 80 })
    assert.deepEqual(
      restarted.days.map((d: { explored: boolean }) => d.explored),
      [false, false, false, true, true, false, true],
    )
  }
})

test('growth summary checks the current player and admission without extending idle sessions', async () => {
  const p = player()
  const vars = { id: p.id }
  localSql(
    "update public.player_sessions set active_at=now()-interval '29 days' where player_id=:'id'",
    vars,
  )
  assert.equal((await p.request('growth', undefined, randomUUID())).status, 403)
  assert.equal((await p.request('growth')).status, 200)
  assert.equal((await p.request('scan-balance')).status, 200)
  assert.equal(localSql("select last_visit_day is null from public.players where id=:'id'", vars), 't')
  assert.equal(
    localSql(
      "select active_at < now()-interval '28 days' from public.player_sessions where player_id=:'id'",
      vars,
    ),
    't',
  )
  localSql(
    "update public.player_sessions set active_at=now()-interval '30 days' where player_id=:'id'",
    vars,
  )
  assert.equal((await p.request('growth')).status, 401)
  const removed = player()
  localSql("delete from public.player_admissions where email=:'email'", {
    email: removed.id + '@example.test',
  })
  assert.equal((await removed.request('growth')).status, 401)
})
