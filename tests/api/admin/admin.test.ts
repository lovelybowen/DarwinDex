import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../../../apps/api/src/app.js'
import { localSql } from '../../fixtures/services.js'
import { adminCode } from '../../helpers/mail.js'

function setup() {
  const email = randomUUID() + '@example.test'
  let now = Date.now()
  const app = createApp(undefined, () => now)
  const origin = process.env.ADMIN_ORIGIN!
  let challengeId: string
  const post = (action: string, body: object) =>
    app.request('/v1/admin/auth/' + action, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const send = async (language = 'en') => {
    const response = await post('challenges', { email, language })
    if (response.ok) challengeId = (await response.clone().json()).challengeId
    return response
  }
  const verify = (code: string, id = challengeId) => post('sessions', { email, challengeId: id, code })
  const login = async () => {
    assert.equal((await send()).status, 200)
    const response = await verify(await adminCode(email))
    assert.equal(response.status, 200)
    assert.equal((await response.json()).email, email)
    const cookie = response.headers.get('set-cookie')!
    assert.match(cookie, /^admin=.*Path=\/v1\/admin.*HttpOnly.*SameSite=Strict/)
    return cookie.split(';')[0]!
  }
  return {
    email,
    send,
    verify,
    login,
    advance: (ms: number) => {
      now += ms
    },
    grant: () => localSql("insert into public.admin_grants(email) values (:'email')", { email }),
    revoke: () => localSql("delete from public.admin_grants where email=:'email'", { email }),
    session: (cookie: string, method = 'GET', source = origin) =>
      app.request('/v1/admin/session', { method, headers: { cookie, origin: source } }),
    age: (assignment: string) =>
      localSql(
        'update public.admin_sessions set ' +
          assignment +
          " where grant_id=(select id from public.admin_grants where email=:'email')",
        { email },
      ),
  }
}

test('no admin registration, no Auth identity on denial, no H5 access', async () => {
  const a = setup()
  assert.equal((await a.send()).status, 403)
  assert.equal(localSql("select count(*) from auth.users where email=:'email'", { email: a.email }), '0')
  assert.equal((await a.session('player=invalid')).status, 401)
  const response = await a.session('', 'GET', process.env.H5_ORIGIN)
  assert.equal(response.status, 403)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null)
  assert.equal(
    localSql(
      "select has_table_privilege('authenticated','public.admin_grants','select'), has_function_privilege('anon','public.login_admin(uuid,uuid,text,text)','execute')",
    ),
    'f|f',
  )
})

test('only the latest challenge works, with 60s resend, 5 guesses and 10min expiry', async () => {
  const a = setup()
  a.grant()
  const sends = await Promise.all([a.send(), a.send()])
  assert.deepEqual(sends.map((r) => r.status).sort(), [200, 429])
  const old = await sends.find((r) => r.ok)!.json()
  a.advance(59999)
  assert.equal((await a.send()).status, 429)
  a.advance(1)
  assert.equal((await a.send('zh')).status, 200)
  const code = await adminCode(a.email, 'zh')
  assert.deepEqual(await (await a.verify(code, old.challengeId)).json(), { code: 'expired_code' })
  for (let i = 1; i <= 5; i++)
    assert.deepEqual(await (await a.verify(code === '000000' ? '111111' : '000000')).json(), {
      code: i < 5 ? 'wrong_code' : 'expired_code',
    })
  assert.equal((await a.verify(code)).status, 422)
  a.advance(60000)
  assert.equal((await a.send()).status, 200)
  a.advance(600000)
  assert.deepEqual(await (await a.verify(await adminCode(a.email))).json(), { code: 'expired_code' })
})

test('revocation removes all sessions and pending codes even after reauthorization', async () => {
  const a = setup()
  a.grant()
  const first = await a.login()
  assert.equal((await a.verify(await adminCode(a.email))).status, 422)
  a.advance(60000)
  const second = await a.login()
  a.advance(60000)
  await a.send()
  const code = await adminCode(a.email)
  a.revoke()
  a.grant()
  for (const cookie of [first, second]) {
    assert.equal((await a.session(cookie)).status, 401)
    assert.equal((await a.session(cookie, 'POST')).status, 401)
  }
  assert.equal((await a.verify(code)).status, 422)
})

test('passive checks do not extend 30min idle, activity never extends 12h, logout rejects replay', async () => {
  const a = setup()
  a.grant()
  const cookie = await a.login()
  const app = createApp()
  for (const credential of [cookie, cookie.replace('admin=', 'player=')]) {
    const response = await app.request('/v1/player/session', { headers: { cookie: credential } })
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { code: 'unauthorized', retryable: false })
  }
  a.age("active_at=now()-interval '29 minutes', started_at=now()-interval '1 hour'")
  const before = await a.session(cookie)
  assert.equal(before.headers.get('cache-control'), 'private, no-store')
  const old = await before.json()
  assert.deepEqual(await (await a.session(cookie)).json(), old)
  const updated = await (await a.session(cookie, 'POST')).json()
  assert.ok(Date.parse(updated.expiresAt) > Date.parse(old.expiresAt))
  assert.equal(updated.absoluteExpiresAt, old.absoluteExpiresAt)
  a.age("active_at=now()-interval '30 minutes'")
  assert.equal((await a.session(cookie, 'POST')).status, 401)
  a.age("active_at=now(), started_at=now()-interval '11 hours 59 minutes'")
  const capped = await (await a.session(cookie, 'POST')).json()
  assert.ok(capped.expiresAt && capped.expiresAt === capped.absoluteExpiresAt)
  a.age("started_at=now()-interval '12 hours'")
  assert.equal((await a.session(cookie)).status, 401)
  a.advance(60000)
  const next = await a.login()
  assert.equal((await a.session(next, 'DELETE')).status, 204)
  assert.equal((await a.session(next)).status, 401)
})

test('catalog identity preserves provenance, rejects conflicts and serializes competing editors', async (t) => {
  const editor = setup()
  const peer = setup()
  editor.grant()
  peer.grant()
  const cookie = await editor.login()
  const other = await peer.login()
  const app = createApp()
  const post = (
    query: string,
    draft?: object,
    credential = cookie,
    origin = process.env.ADMIN_ORIGIN!,
  ) =>
    app.request('/v1/admin/catalog/identity', {
      method: 'POST',
      headers: { cookie: credential, origin, 'content-type': 'application/json' },
      body: JSON.stringify({ query, draft }),
    })
  const identity = async (query: string, draft?: object, credential?: string) => {
    const response = await post(query, draft, credential)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    return response.json()
  }
  const source = {
    provider: 'gbif',
    externalId: '900053',
    url: 'https://www.gbif.org/species/900053',
    date: '2026-12-19',
    version: 'fixture v1',
    license: 'CC BY 4.0',
    attribution: 'Fixture author',
    processing: 'Reviewed by editor',
  }
  const name = 'Vulpes fixture'
  const draft = { scientificName: name, synonyms: ['Canis fixture'], source }
  const published = randomUUID()
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,synonyms,zh,en,collecting,rarity)
    values (:'id',gen_random_uuid(),array['inat:900051'],'Fixture first',array['Fixture alias'],'一','First',false,'rare'),
    (:'id'||'b',gen_random_uuid(),array['inat:900052'],'Fixture second',array['Fixture alias'],'二','Second',false,'rare')`,
    { id: published },
  )
  t.after(() => {
    localSql(
      `delete from public.catalog_drafts where source_id='gbif:900053';
      delete from public.published_scan_species where species_id in (:'id',:'id'||'b')`,
      { id: published },
    )
  })
  assert.equal((await post(name, draft, 'player=invalid')).status, 401)
  assert.equal((await post(name, draft, cookie, process.env.H5_ORIGIN)).status, 403)
  assert.equal(
    localSql(
      "select has_table_privilege('authenticated','public.catalog_drafts','select'), has_function_privilege('anon','public.catalog_identity(text,text,jsonb,boolean)','execute')",
    ),
    'f|f',
  )
  for (const patch of [
    { license: ' ' },
    { date: 'invalid' },
    { url: 'https://gbif.org.example.test' },
    { url: 'https://www.gbif.org/species/900057' },
    { version: '' },
    { attribution: '' },
    { processing: '' },
  ]) {
    assert.equal((await post(name, { ...draft, source: { ...source, ...patch } })).status, 400)
  }
  const inat = { ...source, provider: 'inat', externalId: '900051' }
  for (const path of ['900051', '900051-Fixture-first']) {
    const existing = await identity('Fixture first', {
      scientificName: 'Fixture first',
      synonyms: [],
      source: { ...inat, url: 'https://www.inaturalist.org/taxa/' + path },
    })
    assert.equal(existing.status, 'existing')
    assert.equal(existing.records[0].speciesId, published)
  }
  assert.equal(
    (
      await post(name, {
        ...draft,
        source: { ...inat, url: 'https://www.inaturalist.org/taxa/900052-Fixture-second' },
      })
    ).status,
    400,
  )
  assert.equal((await identity('Fixture alias')).status, 'ambiguous')
  assert.equal((await identity('inat:900051')).records[0].state, 'paused')
  assert.equal(
    (await identity('Fixture alias', { ...draft, synonyms: ['Fixture alias'] })).status,
    'ambiguous',
  )
  assert.equal((await identity('Felis catus', draft)).status, 'ambiguous')
  assert.equal((await identity(name)).status, 'missing')
  const receipts = await Promise.all([identity(name, draft), identity('Canis fixture', draft, other)])
  assert.deepEqual(receipts.map((r) => r.status).sort(), ['created', 'existing'])
  const id = receipts[0].records[0].speciesId
  assert.ok(id)
  assert.equal(receipts[1].records[0].speciesId, id)
  for (const [query, basis] of [
    ['  VULPES   fixture ', 'scientificName'],
    ['Canis fixture', 'synonym'],
    ['GBIF:900053', 'source'],
  ] as const) {
    const result = await identity(query)
    assert.equal(result.status, 'existing')
    assert.deepEqual(result.records, [
      { ...draft, speciesId: id, state: 'draft', sourceIds: ['gbif:900053'], matchedBy: basis },
    ])
  }
  assert.equal(
    (
      await identity(name, {
        ...draft,
        source: { ...source, externalId: '900055', url: 'https://www.gbif.org/species/900055' },
      })
    ).status,
    'ambiguous',
  )
  assert.equal(
    (await identity('Fixture first', { ...draft, scientificName: 'Fixture first', synonyms: [] }))
      .status,
    'ambiguous',
  )
  assert.equal(
    (await identity('')).records.filter((r: { speciesId: string }) => r.speciesId === id).length,
    1,
  )
  assert.equal(
    localSql("select count(*) from public.published_scan_species where 'gbif:900053'=any(source_ids)"),
    '0',
  )
  editor.revoke()
  assert.equal((await post(name, draft)).status, 401)
})

test('source outages and uncertain matches leave the live catalog and drafts unchanged', async (t) => {
  const editor = setup()
  editor.grant()
  const cookie = await editor.login()
  const app = createApp()
  const original = fetch
  const controlled = process.env.CONTROLLED_SPECIES
  delete process.env.CONTROLLED_SPECIES
  t.after(() => {
    if (controlled) process.env.CONTROLLED_SPECIES = controlled
  })
  const usage = {
    key: '900054',
    canonicalName: 'Fixture candidate',
    status: 'ACCEPTED',
    rank: 'SPECIES',
  }
  let reply: Response | undefined
  t.mock.method(globalThis, 'fetch', async (...args: Parameters<typeof fetch>) => {
    if (String(args[0]).startsWith('https://api.gbif.org/')) {
      if (!reply) throw new DOMException('Timed out', 'TimeoutError')
      return reply
    }
    return original(...args)
  })
  const search = async () => {
    const response = await app.request('/v1/admin/catalog/identity', {
      method: 'POST',
      headers: { origin: process.env.ADMIN_ORIGIN!, cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ query: usage.canonicalName }),
    })
    assert.equal(response.status, 200)
    return response.json()
  }
  assert.deepEqual(await search(), { status: 'missing', records: [], lookup: 'unavailable' })
  reply = new Response(null, { status: 503 })
  assert.equal((await search()).lookup, 'unavailable')
  reply = Response.json({ usage, diagnostics: { matchType: 'EXACT', alternatives: [{}] } })
  assert.equal((await search()).lookup, 'ambiguous')
  reply = Response.json({ usage, diagnostics: { matchType: 'EXACT' } })
  const match = await search()
  assert.equal(match.lookup, 'matched')
  assert.equal(match.candidate.sourceId, 'gbif:900054')
  assert.equal(
    localSql("select count(*) from public.published_scan_species where 'gbif:900054'=any(source_ids)"),
    '0',
  )
  assert.equal(localSql("select count(*) from public.catalog_drafts where source_id='gbif:900054'"), '0')
})

test('category retirement follows publication and concurrent manual drafts preserve the winner', async (t) => {
  const a = setup(),
    b = setup()
  a.grant()
  b.grant()
  const first = await a.login(),
    second = await b.login()
  const id = randomUUID()
  const app = createApp()
  function request(path: string, body?: object, cookie = first) {
    return app.request('/v1/admin/' + path, {
      method: body ? (path === 'categories' ? 'POST' : 'PATCH') : 'GET',
      headers: { origin: process.env.ADMIN_ORIGIN!, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  }
  const settings = { en: 'Coastal', zh: '海岸', position: 11, icon: 'fish', enabled: true }
  const creation = { ...settings, requestId: randomUUID() }
  assert.equal((await request('categories', creation, 'player=invalid')).status, 401)
  const replies = await Promise.all([request('categories', creation), request('categories', creation)])
  const created = await replies[0]!.json()
  assert.equal((await replies[1]!.json()).selected, created.selected)
  assert.equal((await request('categories', { ...creation, position: 2 })).status, 409)
  const category = created.selected
  assert.ok(category)
  localSql(
    `update public.category_changes set saved_at='2001-01-01Z' where category_id=:'category';
    select count(*) from public.claim_private_cleanup('2002-01-01Z')`,
    { category },
  )
  assert.equal(
    localSql("select saved_at is null from public.category_changes where category_id=:'category'", {
      category,
    }),
    't',
  )
  assert.equal((await (await request('categories', creation)).json()).selected, category)
  assert.equal((await request('categories', { ...creation, position: 2 })).status, 409)
  t.after(() => {
    localSql(
      `delete from public.catalog_revisions where species_id=:'id';
    delete from public.published_scan_species where species_id=:'id';
    delete from public.category_changes where category_id=:'category';
    delete from public.catalog_categories where id=:'category'`,
      { id, category },
    )
  })
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity,category_id)
   values (:'id',gen_random_uuid(),array['inat:900054'],'Fixture coastal','海岸','Coastal',false,'rare',:'category')`,
    { id, category },
  )
  const path = 'drafts/' + id
  const disable = { ...settings, enabled: false, version: 1 }
  const retire = () => request('categories/' + category, disable)
  const { version, content } = await (await request(path)).json()
  assert.equal(version, 0)
  assert.equal(content.name.zh, '海岸')
  assert.equal(
    (await request(path, { version, content: { ...content, stats: [101, 1, 2, 3, 4, 5] } })).status,
    400,
  )
  assert.equal((await request(path, { version, content, ovr: 99 })).status, 400)
  const edit = (text: string, cookie: string) =>
    request(
      path,
      {
        version,
        content: {
          ...content,
          categoryId: 'birds',
          introduction: { en: text, zh: '' },
          stats: [58, 62, 44, 86, 65, 70],
          clues: [{ en: 'Look nearby', zh: '' }],
        },
      },
      cookie,
    )
  const results = await Promise.all([edit('One', first), edit('Two', second)])
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409])
  const saved = await results.find((x) => x.ok)!.json()
  const conflict = await results.find((x) => !x.ok)!.json()
  assert.equal(saved.ovr, 64)
  assert.equal(saved.version, 1)
  assert.equal(conflict.status, 'conflict')
  assert.deepEqual(conflict.content, saved.content)
  assert.deepEqual(await (await request(path)).json(), saved)
  const blocked = await retire()
  assert.equal(blocked.status, 409)
  const stillLive = (await blocked.json()).categories.find((x: { id: string }) => x.id === category)
  assert.deepEqual(stillLive.species, ['Fixture coastal'])
  assert.equal(stillLive.enabled, true)
  localSql("update public.published_scan_species set category_id='birds' where species_id=:'id'", { id })
  assert.equal((await retire()).status, 200)
  assert.equal((await request(path, { version: 1, content })).status, 409)
  const next = await request(path, {
    version: 1,
    content: { ...saved.content, stats: [58, 62, 44, 86, 65, 72] },
  })
  assert.equal((await next.json()).ovr, 65)
  a.revoke()
  assert.equal((await request(path, { version: 2, content })).status, 401)
})
