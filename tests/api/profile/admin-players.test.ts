import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { app, player, readyCard } from '../../fixtures/player.js'
import { localSql } from '../../fixtures/services.js'
import { collectedCard } from '../../fixtures/collection.js'
import { AdminPlayers, AdminPlayer, AdminDex } from '../../../packages/contracts/admin.js'

test('admin lookup separates namesakes and reads only live cards with their original tier and source', async () => {
  const { p, id, observation, save } = await readyCard()
  const other = player()
  const email = p.id + '@example.test'
  const token = randomUUID()
  const name = 'Sam' + token.slice(0, 6)
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('admin-login:' + token)
    .digest('hex')
  localSql(
    `insert into public.admin_grants(email) values(:'email');
    insert into public.admin_sessions(token_hash,grant_id,identity_id)
      select :'hash',id,:'owner' from public.admin_grants where email=:'email';
    update public.players set nickname=:'name' where id in (:'owner',:'other');
    update public.players set disabled=true where id=:'other';`,
    { email, hash, owner: p.id, other: other.id, name },
  )
  const read = (path: string, cookie = 'admin=' + token, origin = process.env.ADMIN_ORIGIN!) =>
    app.request('/v1/admin/' + path, { headers: { cookie, origin } })
  const path = 'players/' + p.id
  const art = 'cards/' + id + '/illustration'
  const list = async (q: string) => AdminPlayers.parse(await (await read('players?q=' + q)).json())
  const dex = async () => AdminDex.parse(await (await read(path + '/dex')).json())
  const detail = async () => AdminPlayer.parse(await (await read(path)).json())
  for (const route of ['players', path, path + '/dex', art]) {
    assert.equal((await read(route, 'player=' + token)).status, 401)
    assert.equal((await read(route, 'admin=' + token, process.env.H5_ORIGIN)).status, 403)
  }
  assert.equal((await read('players?page=0')).status, 400)
  assert.equal((await list(name + 'missing')).total, 0)
  assert.deepEqual(
    new Set((await list(name.toLowerCase())).items.map((x) => x.id)),
    new Set([p.id, other.id]),
  )
  assert.equal((await list(email.toUpperCase())).items[0]?.id, p.id)
  const disabled = (await list(name + '&access=disabled')).items
  assert.equal(disabled.length, 1)
  assert.equal(disabled[0]?.id, other.id)
  assert.ok(disabled[0]?.lastLoginAt)
  assert.equal((await read('players/' + other.id)).status, 200)
  assert.equal((await dex()).cards, 0)
  assert.equal((await read(art)).status, 404)
  assert.equal((await save()).status, 200)
  const deadline = new Date(Date.now() - 60000).toISOString()
  const automatic = collectedCard(p, { rarity: 'epic', deadline })
  assert.equal((await list(p.id)).items[0]?.cards, 2)
  const profile = await detail()
  assert.equal(profile.species, 1)
  assert.equal(profile.cards, 2)
  assert.equal(profile.items[0]?.scanId, observation)
  assert.equal(profile.items[0]?.outcome, 'manual')
  const page = await dex()
  assert.equal(page.species.length, 1)
  assert.deepEqual(
    page.items.map((row) => row.cardId),
    [id, automatic],
  )
  assert.equal(page.items[0]?.scanId, observation)
  const auto = page.items[1]!
  assert.equal(auto.outcome, 'automatic')
  assert.equal(auto.rarity, 'epic')
  assert.equal(Date.parse(auto.savedAt) - Date.parse(auto.readyAt), 1800000)
  assert.equal(Date.parse(auto.savedAt), Date.parse(deadline))
  const filtered = await read(path + '/dex?species=missing')
  assert.deepEqual(AdminDex.parse(await filtered.json()).items, [])
  assert.equal((await read(path + '/dex?page=0')).status, 400)
  assert.equal((await read(path + '?page=0')).status, 400)
  for (const route of ['players?q=' + name, path, path + '/dex']) {
    const res = await read(route)
    assert.match(res.headers.get('cache-control')!, /no-store/)
    assert.doesNotMatch(
      await res.text(),
      /latitude|longitude|original|storage|photo_key|illustration_key|https?:|location|coordinates/i,
    )
  }
  assert.equal((await read(art)).headers.get('content-type'), 'image/png')
  assert.equal(
    (
      await p.request(
        'cards/' + id + '?confirm=delete&copies=2&requestId=' + randomUUID(),
        undefined,
        p.id,
        'DELETE',
      )
    ).status,
    200,
  )
  assert.equal((await read(art)).status, 404)
  assert.equal((await dex()).cards, 1)
  assert.equal((await detail()).xp, profile.xp)
  assert.equal((await detail()).items[0]?.outcome, 'deleted')
  localSql("update public.players set deleted_at=now() where id=:'owner'", { owner: p.id })
  assert.equal((await list(email)).total, 0)
  for (const route of [path, path + '/dex', 'cards/' + automatic + '/illustration'])
    assert.equal((await read(route)).status, 404)
  localSql("delete from public.admin_grants where email=:'email'", { email })
  for (const route of ['players', path, path + '/dex', art])
    assert.equal((await read(route)).status, 401)
})
