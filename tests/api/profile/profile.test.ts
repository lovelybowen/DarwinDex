import { beforeReply } from '../../helpers/concurrency.js'
import { collectedCard } from '../../fixtures/collection.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localSql } from '../../fixtures/services.js'
import { player, readyCard } from '../../fixtures/player.js'
import { growth, tickWithoutModels } from '../../helpers/player.js'

test('profile editing allows duplicate names and updates only the current owner and card credits', async () => {
  const p = player()
  const id = collectedCard(p)
  const other = player()
  const rename = { nickname: '  River  ' }
  for (const account of [p, other]) {
    const response = await account.request('profile', rename)
    assert.equal(response.status, 200)
    assert.equal((await response.json()).nickname, 'River')
  }
  assert.equal((await p.request('profile', { nickname: 'Fox' }, other.id)).status, 403)
  assert.equal((await p.request('profile', { nickname: '  ' })).status, 400)
  assert.equal(
    (await p.request('profile', { nickname: 'A', email: 'example@example.test' })).status,
    400,
  )
  await p.request('profile', { nickname: '林间' })
  assert.equal((await (await other.request('profile')).json()).nickname, 'River')
  const result = await (await p.request('profile?section=cards')).json()
  assert.equal(result.cards.length, 1)
  assert.equal(result.cards[0].id, id)
  const card = await (await p.request('dex/' + result.cards[0].speciesId + '/cards')).json()
  assert.equal(card.nickname, '林间')
  assert.equal((await (await p.request('growth')).json()).totalXp, 60)
})

test('profile avatar is a private independent copy of an owned collection, never a supplied image', async () => {
  const { id, p, observation, save } = await readyCard()
  const other = player()
  const choice = { avatar: { cardId: id } }
  assert.equal((await p.request('profile', choice)).status, 404)
  await save()
  for (const avatar of [
    { url: 'https://example.test/photo.png' },
    { official: 'custom' },
    { cardId: id, photo: true },
    { cardId: id, official: 'fox' },
  ]) {
    assert.equal((await p.request('profile', { avatar })).status, 400)
  }
  assert.equal((await other.request('profile', choice)).status, 404)
  const result = await p.request('profile', choice)
  assert.equal(result.status, 200)
  const change = await result.json()
  assert.partialDeepStrictEqual(change.avatar, { cardId: id })
  const asset = 'profile/avatar/' + change.avatar.version
  const response = await p.request(asset)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const bytes = Buffer.from(await response.arrayBuffer())
  assert.equal((await sharp(bytes).metadata()).width, 256)
  assert.equal((await other.request(asset)).status, 404)
  await privatePhotos().discard('illustrations/players/' + observation)
  assert.equal((await p.request('cards/' + id + '/illustration')).status, 404)
  assert.ok(bytes.equals(Buffer.from(await (await p.request(asset)).arrayBuffer())))
  const next = await p.request('profile', { avatar: { official: 'rabbit' } })
  assert.equal(next.status, 200)
  assert.deepEqual((await next.json()).avatar, { official: 'rabbit' })
  assert.equal((await p.request(asset)).status, 404)
  assert.equal(await privatePhotos().find('avatars/players/' + p.id + '/' + change.avatar.version), null)
  assert.equal(
    localSql(
      "select not has_table_privilege('authenticated','public.player_avatars','select') and not has_function_privilege('anon','public.set_player_profile(uuid,text,text,text,uuid)','execute')",
    ),
    't',
  )
})

test('profile rare list uses the acquired tier of each individual even for a paused or reclassified species', async (t) => {
  const p = player()
  const species = 'f883c440-473b-4983-80a0-c04a13095108'
  t.after(() => {
    localSql(
      "delete from public.scan_pauses where species_id=:'species';update public.published_scan_species set rarity='common' where species_id=:'species'",
      { species },
    )
  })
  const ids = (['epic', 'legendary', 'rare', 'common'] as const)
    .map((rarity) => collectedCard(p, { rarity }))
    .reverse()
  localSql(
    "update public.published_scan_species set rarity='uncommon' where species_id=:'species';insert into public.scan_pauses(species_id) values(:'species')",
    { species },
  )
  const { cards, total } = await (await p.request('profile?section=rare')).json()
  assert.equal(total, 3)
  assert.deepEqual(
    cards.map((c: { rarity: string }) => c.rarity),
    ['rare', 'legendary', 'epic'],
  )
  assert.deepEqual(
    cards.map((c: { id: string }) => c.id),
    ids.slice(1),
  )
  assert.partialDeepStrictEqual(await growth(p), { species: 1, rare: 3, cards: 4 })
  const path = 'dex/' + cards[0].speciesId + '/cards?cardId=' + cards[0].id
  assert.partialDeepStrictEqual(await (await p.request(path)).json(), {
    rarity: 'rare',
    position: 2,
    copies: 4,
  })
  assert.equal((await (await player().request('profile?section=rare')).json()).total, 0)
})

async function savedAvatar() {
  const { p, id, save } = await readyCard()
  await save()
  const result = await p.request('profile', { avatar: { cardId: id } })
  assert.equal(result.status, 200)
  const { avatar } = await result.json()
  const key = 'avatars/players/' + p.id + '/' + avatar.version
  return {
    p,
    key,
    read: async () => p.request('profile/avatar/' + avatar.version),
    path: new URL(process.env.R2_BUCKET_URL + '/' + key).pathname,
  }
}

test('avatar reads reject a session that changed players during storage access', async () => {
  const { p, read, path } = await savedAvatar()
  const other = player()
  const response = await beforeReply(path, read, async () => {
    localSql("update public.player_sessions set player_id=:'other' where player_id=:'owner'", {
      owner: p.id,
      other: other.id,
    })
  })
  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { code: 'unauthorized', retryable: false })
})

test('avatar replacement invalidates an in-flight read and retries failed cleanup offline', async () => {
  const { p, read, path, key } = await savedAvatar()
  const response = await beforeReply(path, read, async () => {
    const prior = process.env.R2_SECRET_ACCESS_KEY
    try {
      process.env.R2_SECRET_ACCESS_KEY = 'invalid-fixture-key'
      const replacement = await p.request('profile', { avatar: { official: 'fox' } })
      assert.equal(replacement.status, 200)
      assert.deepEqual((await replacement.json()).avatar, { official: 'fox' })
    } finally {
      process.env.R2_SECRET_ACCESS_KEY = prior
    }
  })
  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { code: 'not_found', retryable: false })
  assert.ok(await privatePhotos().find(key))
  assert.equal((await read()).status, 404)
  await tickWithoutModels()
  assert.equal(await privatePhotos().find(key), null)
  assert.deepEqual((await (await p.request('profile')).json()).avatar, { official: 'fox' })
})

test('only profile lists collect expired cards before reading', async () => {
  for (const section of ['cards', 'rare']) {
    const { p, id } = await readyCard()
    localSql(
      "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now(),rarity='rare' where id=:'id'",
      { id },
    )
    const collected = () =>
      localSql("select count(*) from public.card_collections where card_id=:'id'", { id })
    assert.equal((await p.request('profile')).status, 200)
    assert.equal(collected(), '0')
    const list = await p.request('profile?section=' + section)
    assert.equal(list.status, 200)
    assert.partialDeepStrictEqual(await list.json(), { total: 1, cards: [{ id }] })
    assert.equal(collected(), '1')
  }
})
